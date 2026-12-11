/**
 * Pita IKB kontekstual untuk Timnas Esport Indonesia (persiapan IESF WEC 2026).
 *
 * indeks-esports.mjs hanya melihat nilai IKB hari itu (ambang PITA_NORMAL/PITA_PERHATIAN dari parameterApp.ts).
 * Berkas ini menambah dua aturan yang memakai riwayat atlet sendiri, tanpa mengubah indeks-esports.mjs:
 *   - Turun tajam: IKB turun >= TURUN_POIN dari rata-rata IKB JENDELA_RATA hari kalender sebelumnya
 *     (minimal MIN_DATA_RATA nilai) -> pita naik dari "normal" ke "perhatian".
 *   - Rendah berturut: IKB hari ini dan hari kalender sebelumnya sama-sama < BATAS_BERTURUT -> "rendah".
 *
 * Dasar angka (data WHOOP 4 atlet di repo, Des 2025 - Nov 2026, 1.181 hari IKB):
 *   - SD IKB per atlet 6,2-7,3 poin; SD selisih hari ke hari 6,1-8,9 poin, jadi galat tipikal sekitar 4-6 poin.
 *     Perubahan 10 poin kira-kira dua kali galat tipikal, sehingga lebih mungkin perubahan nyata daripada noise.
 *   - Ambang lama (normal >= 45, rendah < 35): 25,5% hari jatuh ke "perhatian", 3,0% ke "rendah".
 *   - Aturan ini (normal >= 42 + dua aturan di atas): sekitar 12% "perhatian", sekitar 5% "rendah".
 * Komponen BEBAN belum pernah terisi (belum ada log sesi), jadi angka ini perlu ditinjau ulang setelah log sesi masuk.
 *
 * Dihitung per atlet per sumber perangkat, karena nilai lintas vendor tidak boleh dicampur (lihat kamus harmonizer).
 */
import type { HasilIkb } from "./indeks-esports.mjs";

export const ATURAN_PITA = Object.freeze({
  /** Hari kalender sebelum hari ini yang dipakai untuk rata-rata pembanding. */
  JENDELA_RATA: 7,
  /** Jumlah nilai IKB minimal dalam jendela agar aturan turun tajam berlaku. */
  MIN_DATA_RATA: 4,
  /** Penurunan (poin IKB) dari rata-rata jendela yang dianggap tajam. */
  TURUN_POIN: 10,
  /** Dua hari kalender berturut-turut di bawah nilai ini -> "rendah". */
  BATAS_BERTURUT: 40,
});

export type AlasanPita = "ambang_harian" | "turun_tajam" | "rendah_berturut";

export interface HasilIkbApp extends HasilIkb {
  /** Pita dari ambang harian saja, sebelum aturan riwayat. */
  pita_harian?: HasilIkb["pita"];
  /** Aturan yang menentukan pita akhir. */
  alasan_pita?: AlasanPita;
  /** Rata-rata IKB dalam jendela sebelum hari ini (null bila data kurang). */
  rata_sebelum?: number | null;
}

const HARI_MS = 86400000;
const nomorHari = (t: string): number => Date.parse(`${t}T00:00:00Z`) / HARI_MS;
const bulat = (x: number, d = 2): number => Math.round(x * 10 ** d) / 10 ** d;

/**
 * Menambahkan aturan riwayat ke pita IKB. Mengembalikan salinan dengan urutan yang sama seperti masukan.
 * Aturan hanya bisa memperburuk pita, tidak pernah memperbaiki pita harian.
 */
export function terapkanPitaKontekstual(ikb: HasilIkb[], aturan = ATURAN_PITA): HasilIkbApp[] {
  const grup = new Map<string, HasilIkb[]>();
  for (const k of ikb) {
    if (k.status !== "ok" || k.nilai === null) continue;
    const kunci = `${k.athlete_id}|${k.sumber}`;
    const g = grup.get(kunci);
    if (g) g.push(k);
    else grup.set(kunci, [k]);
  }

  return ikb.map((k): HasilIkbApp => {
    if (k.status !== "ok" || k.nilai === null || !k.pita) return { ...k };
    const g = grup.get(`${k.athlete_id}|${k.sumber}`) ?? [];
    const hariIni = nomorHari(k.tanggal);

    const sebelum = g
      .filter((x) => {
        const d = hariIni - nomorHari(x.tanggal);
        return d >= 1 && d <= aturan.JENDELA_RATA;
      })
      .map((x) => x.nilai as number);
    const rata = sebelum.length >= aturan.MIN_DATA_RATA ? sebelum.reduce((a, b) => a + b, 0) / sebelum.length : null;
    const kemarin = g.find((x) => hariIni - nomorHari(x.tanggal) === 1);

    let pita = k.pita;
    let alasan: AlasanPita = "ambang_harian";
    if (rata !== null && rata - k.nilai >= aturan.TURUN_POIN && pita === "normal") {
      pita = "perhatian";
      alasan = "turun_tajam";
    }
    if (k.nilai < aturan.BATAS_BERTURUT && kemarin && (kemarin.nilai as number) < aturan.BATAS_BERTURUT && pita !== "rendah") {
      pita = "rendah";
      alasan = "rendah_berturut";
    }
    return { ...k, pita, pita_harian: k.pita, alasan_pita: alasan, rata_sebelum: rata === null ? null : bulat(rata) };
  });
}

/** Kalimat singkat untuk layar: kenapa pita ini keluar. */
export function teksAlasanPita(k: HasilIkbApp): string | null {
  if (k.alasan_pita === "turun_tajam" && k.rata_sebelum != null) {
    return `Turun ${bulat(k.rata_sebelum - (k.nilai ?? 0), 1)} poin dari rata-rata ${ATURAN_PITA.JENDELA_RATA} hari sebelumnya (${bulat(k.rata_sebelum, 1)})`;
  }
  if (k.alasan_pita === "rendah_berturut") {
    return `Dua hari berturut-turut di bawah ${ATURAN_PITA.BATAS_BERTURUT}`;
  }
  return null;
}
