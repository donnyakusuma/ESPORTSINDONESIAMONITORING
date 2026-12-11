# Sistem Monitoring Readiness & Wellness Atlet Esport — Tahap 1

Implementasi Tahap 1 dari PRD (30 Oktober 2026): Check-in Harian, Sesi/sRPE,
Wellness Score, Papan Tim, Catatan + Thread + Tindak Lanjut, Persetujuan dan
wali, Akses/Visibilitas, dan Log Audit.

```bash
npm install
npm test          # 56 tes skenario lewat seam Layanan Monitoring
npm run typecheck # backend + frontend
npm run dev       # prototipe UI web di http://localhost:5173
```

## Menjalankan di komputer lain

```bash
git clone https://github.com/donnyakusuma/ESPORTSINDONESIAMONITORING.git
cd ESPORTSINDONESIAMONITORING
npm install
npm run dev        # http://localhost:5173
```

Cukup itu. Dashboard langsung menampilkan data yang sama: ekspor Garmin dan **snapshot data Whoop**
([web/src/data/whoop-snapshot.json](web/src/data/whoop-snapshot.json)) ikut ada di repo. Snapshot dipakai otomatis
bila server Whoop lokal tidak aktif.

Database akun dan data WHOOP/Garmin ikut di repo, di folder `data/` (`data/whoop`, `data/garmin`, `data/garmin-resmi`).
Setelah atlet login, server otomatis commit dan push `data/` (ditunda 60 detik; matikan dengan `SIMPAN_DATA_OTOMATIS=false`). `npm run simpan-data` tetap bisa dijalankan manual. Token tersimpan terenkripsi.
Yang **tidak** ikut di repo: `.env` dan file kunci enkripsi (`data/**/.kunci`, atau `TOKEN_ENC_KEY`/`GARMIN_ENC_KEY`).
Salin kunci itu manual ke komputer lain, kalau tidak token tidak bisa dibaca di sana.

### Menyambungkan Whoop langsung (opsional)

Server Whoop ada di [servers/whoop-esport/](servers/whoop-esport/) (OAuth 2.0 resmi, port 3201, dialihkan oleh proxy Vite).

```bash
cd servers/whoop-esport
npm install
cp .env.example .env     # isi PORT=3201, TOKEN_ENC_KEY (openssl rand -hex 32), dan WHOOP_REDIRECT_URI
npm run dev
```

Lalu buka **Integrasi Device > Whoop** di aplikasi dan ikuti panduannya (Client ID/Secret dari developer-dashboard.whoop.com).
Akun yang terhubung di satu komputer tidak otomatis terhubung di komputer lain, karena token disimpan lokal.
Untuk menyegarkan snapshot: ambil `/api/athletes/<id>/records?days=400&limit=5000` dari server Whoop lalu simpan ke berkas snapshot.

## Prototipe UI web

Frontend React + Vite ada di [web/](web/). Karena HTTP API dan penyimpanan
persisten belum dibangun, `MonitoringService` berjalan langsung di browser
dengan `MemoryStorage`. Data demo ([web/src/demo.ts](web/src/demo.ts)) berisi
satu tim MLBB dengan riwayat 3 minggu dan dibuat ulang setiap halaman dimuat.

Pilih persona lewat "Masuk sebagai" di kanan atas, atau buka langsung dengan
`?sebagai=<userId>`:

| Persona | Peran | Yang bisa dicoba |
| --- | --- | --- |
| `budi` | Staf Pelatih | Papan Tim, detail atlet + tren, jadwalkan sesi, konfigurasi skor |
| `sari` | Tim Support · Fisioterapis | Catatan Klinis, Tindak Lanjut yang ditugaskan kepadanya |
| `dimas` | Tim Support · Psikolog | Catatan, notifikasi sebutan |
| `raka` | Atlet | Check-in pagi (belum diisi), RPE sesi kemarin, tren pribadi |
| `dinda` | Atlet, 16 tahun | Persetujuan dengan wali |
| `rina` | Manajer Tim | Anggota tim, daftarkan/arsipkan atlet, Log Audit |

## Arsitektur

Semua perilaku melewati satu seam: `MonitoringService`
([src/service/monitoringService.ts](src/service/monitoringService.ts)). Setiap
panggilan membawa `Actor` dan mengembalikan `{ ok: true, data }` atau
`{ ok: false, reason }` dengan alasan penolakan dalam bahasa Indonesia.

| Lapisan | Berkas | Sifat |
| --- | --- | --- |
| Layanan Monitoring | `src/service/` | Fasad tunggal, satu-satunya seam uji |
| Instrumen | `src/modules/instrumen.ts` | Fungsi murni, berversi |
| Skor | `src/modules/skor.ts` | Fungsi murni, berversi (`v1`) |
| Akses & Persetujuan | `src/modules/akses.ts` | Fungsi murni keputusan izin |
| Kolaborasi | `src/modules/kolaborasi.ts` | Parsing sebutan @, kategori |
| Port | `src/ports/` | Penyimpanan, Jam, Notifikasi |
| Adapter | `src/adapters/` | Versi memori + jam palsu untuk tes |

## Operasi yang tersedia

- **Tim & anggota:** `buatTim`, `daftarkanManajerAwal`, `undangAnggota`, `ubahPeran`, `daftarkanAtlet`, `arsipkanAtlet`, `infoTim`, `anggotaTim`
- **Persetujuan:** `berikanPersetujuan`, `cabutPersetujuan`, `setujuiSebagaiWali`, `persetujuanSaya`
- **Check-in:** `kirimCheckIn`, `ubahCheckIn`, `checkInKemarin`, `checkInHariIni`
- **Sesi:** `jadwalkanSesi`, `catatSesi`, `sesiMenungguRpe`
- **Skor:** `skorHarian`, `trenAtlet`, `papanTim`, `ubahKonfigurasiSkor`
- **Kolaborasi:** `tulisCatatan`, `ubahCatatan`, `balasThread`, `thread`, `buatTindakLanjut`, `selesaikanTindakLanjut`, `tindakLanjutSaya`, `cariCatatan`, `notifikasiSaya`
- **Linimasa & audit:** `linimasaAtlet`, `logAudit`

## Keputusan implementasi Tahap 1

- **Readiness sudah memakai rumus v1 lengkap**, tetapi hanya komponen Wellness,
  Tidur, dan Beban yang punya sumber data. Reaksi (Tahap 2) dan Fisiologis
  (Tahap 3) selalu "tidak tersedia" sehingga bobot dinormalisasi ulang sesuai
  PRD. Status Merah/Kuning belum mempertimbangkan Penanda karena modul
  Penanda baru ada di Tahap 2.
- **Check-in terkunci** dihitung langsung dari ada/tidaknya Sesi hari itu yang
  waktu mulainya sudah lewat, bukan flag yang disimpan.
- **Baseline Beban** hanya memakai hari yang punya Check-in, agar hari sebelum
  atlet bergabung tidak terhitung sebagai beban nol.
- **Penghitungan ulang** hanya untuk hari data itu masuk (PRD #76). Sesi yang
  dicatat terlambat tidak menghitung ulang skor 1–2 hari setelahnya, meski
  jendela beban 3 hari mencakupnya.
- **Satu Atlet = satu pengguna:** `athleteId` dipakai juga sebagai `userId`.
- **Wali** bukan anggota Tim, jadi `setujuiSebagaiWali` dipanggil dengan
  `guardianUserId`, bukan `Actor`.
- **Pita IKB untuk Timnas Esport (IESF WEC 2026)**: Normal ≥ 42, Perhatian 35–41,9, Rendah < 35
  ([web/src/lib/parameterApp.ts](web/src/lib/parameterApp.ts)), ditambah dua aturan riwayat di
  [web/src/lib/pitaKontekstual.ts](web/src/lib/pitaKontekstual.ts): turun ≥ 10 poin dari rata-rata 7 hari
  sebelumnya menjadi Perhatian, dua hari berturut-turut < 40 menjadi Rendah. Pada data WHOOP di repo
  (4 atlet, 1.181 hari) ambang lama 45/35 memberi 25,5% hari Perhatian; aturan baru sekitar 12% Perhatian
  dan 5% Rendah. Ditinjau ulang setelah log sesi (komponen Beban) mulai masuk.
- **SD minimum per komponen** (Wellness 5, Tidur 1, Beban 50 AU) adalah nilai
  awal pilihan saya, bukan dari PRD; perlu dievaluasi saat pilot.

## Belum dibangun (Tahap 2–3)

Tes Reaksi, modul Penanda dan antrean per peran, Penanganan, adapter wearable
(Garmin Starter, agregator, manual), `ringkasanManajer`, `eksporDataAtlet`,
`hapusDataAtlet`, ringkasan harian, pengingat terjadwal, penyimpanan
persisten, HTTP API, login sungguhan, dan UI web yang terhubung ke API
(prototipe di `web/` masih memanggil layanan langsung di browser).
