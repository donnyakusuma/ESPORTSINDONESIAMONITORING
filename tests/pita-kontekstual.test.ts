import { describe, expect, it } from "vitest";
import { terapkanPitaKontekstual, teksAlasanPita } from "../web/src/lib/pitaKontekstual.js";
import type { HasilIkb } from "../web/src/lib/indeks-esports.mjs";

/** IKB "ok" dengan pita harian ambang aplikasi (normal >= 42, rendah < 35). */
function ikb(tanggal: string, nilai: number, athlete_id = "a1", sumber = "whoop"): HasilIkb {
  const pita = nilai >= 42 ? "normal" : nilai >= 35 ? "perhatian" : "rendah";
  return { athlete_id, tanggal, sumber, nilai, status: "ok", pita, n_komponen: 4, komponen: {}, reaksi: null };
}

const tgl = (hari: number) => `2026-12-${String(hari).padStart(2, "0")}`;

describe("Pita IKB kontekstual (WEC 2026)", () => {
  it("nilai di atas ambang tanpa penurunan tajam tetap normal", () => {
    const masuk = [1, 2, 3, 4, 5, 6, 7].map((d) => ikb(tgl(d), 50)).concat(ikb(tgl(8), 45));
    const hasil = terapkanPitaKontekstual(masuk);
    expect(hasil.at(-1)!.pita).toBe("normal");
    expect(hasil.at(-1)!.alasan_pita).toBe("ambang_harian");
  });

  it("turun >= 10 poin dari rata-rata 7 hari sebelumnya menjadi perhatian walau masih di atas 42", () => {
    const masuk = [1, 2, 3, 4, 5, 6, 7].map((d) => ikb(tgl(d), 55)).concat(ikb(tgl(8), 44));
    const akhir = terapkanPitaKontekstual(masuk).at(-1)!;
    expect(akhir.pita).toBe("perhatian");
    expect(akhir.pita_harian).toBe("normal");
    expect(akhir.alasan_pita).toBe("turun_tajam");
    expect(akhir.rata_sebelum).toBe(55);
    expect(teksAlasanPita(akhir)).toContain("Turun 11");
  });

  it("aturan turun tajam butuh minimal 4 nilai dalam jendela", () => {
    const masuk = [ikb(tgl(5), 60), ikb(tgl(6), 60), ikb(tgl(7), 60), ikb(tgl(8), 44)];
    expect(terapkanPitaKontekstual(masuk).at(-1)!.pita).toBe("normal");
  });

  it("dua hari kalender berturut-turut di bawah 40 menjadi rendah", () => {
    const hasil = terapkanPitaKontekstual([ikb(tgl(1), 39), ikb(tgl(2), 38)]);
    expect(hasil[0]!.pita).toBe("perhatian");
    expect(hasil[1]!.pita).toBe("rendah");
    expect(hasil[1]!.alasan_pita).toBe("rendah_berturut");
  });

  it("hari bolong memutus aturan berturut-turut", () => {
    const hasil = terapkanPitaKontekstual([ikb(tgl(1), 39), ikb(tgl(3), 38)]);
    expect(hasil[1]!.pita).toBe("perhatian");
  });

  it("di bawah 35 tetap rendah dari ambang harian", () => {
    const akhir = terapkanPitaKontekstual([ikb(tgl(1), 30)])[0]!;
    expect(akhir.pita).toBe("rendah");
    expect(akhir.alasan_pita).toBe("ambang_harian");
  });

  it("riwayat atlet lain dan perangkat lain tidak dicampur", () => {
    const lain = [1, 2, 3, 4, 5, 6, 7].map((d) => ikb(tgl(d), 60, "a2"));
    const garmin = [1, 2, 3, 4, 5, 6, 7].map((d) => ikb(tgl(d), 60, "a1", "garmin"));
    const hasil = terapkanPitaKontekstual([...lain, ...garmin, ikb(tgl(8), 44)]);
    expect(hasil.at(-1)!.pita).toBe("normal");
  });

  it("IKB data_kurang dibiarkan apa adanya", () => {
    const kurang: HasilIkb = { athlete_id: "a1", tanggal: tgl(1), sumber: "whoop", nilai: null, status: "data_kurang", n_komponen: 2, komponen: {}, reaksi: null };
    expect(terapkanPitaKontekstual([kurang])[0]).toEqual(kurang);
  });
});
