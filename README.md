# GoTrip — Sistem Pakar Rekomendasi Wisata Indonesia (Budget Mahasiswa)

## 1. Judul, Deskripsi & Identitas

- **Nama Aplikasi:** GoTrip
- **Domain Sistem Pakar:** Rekomendasi Jenis Wisata Indonesia dan Rencana Perjalanan untuk Budget Mahasiswa
- **Metode Inferensi:** *Forward Chaining* Bertingkat (*Multi-Step Forward Chaining*)
- **Pembuat:** **Hikmah Amalia** (`241011402045`)
- **Mata Kuliah:** Kecerdasan Buatan

### Ringkasan Fungsi
**GoTrip** menggunakan alur **pilih sebab $\rightarrow$ rekomendasi**: pengguna mencentang satu atau beberapa sebab/kondisi perjalanan (`S01–S16`) dari 5 kelompok (*Dana*, *Waktu*, *Teman Perjalanan*, *Minat*, dan *Kondisi Fisik* opsional). Mesin inferensi memeriksa pertentangan, menurunkan fakta antara secara bertingkat, lalu menghasilkan satu atau lebih rekomendasi wisata Indonesia berbudget mahasiswa beserta jejak penalaran (*Explanation Facility*).

---

## 2. Teknologi & Cara Menjalankan

### Prasyarat Lingkungan
- **Node.js** versi `v18.0.0` LTS atau lebih baru (diuji pada Node.js `v26.14.0`).
- **Tanpa dependensi eksternal (`npm install` tidak diperlukan):** Seluruh kode memakai modul bawaan Node.js (`fs`, `path`, `http`, `readline`, `process`, `assert/strict`).

### Struktur Direktori
```text
c:\antygrafity\
├── README.md                      # Dokumentasi teknis utama (pengganti laporan)
├── package.json                   # Metadata proyek dan skrip npm
├── knowledge_base/
│   └── rules.json                 # Basis pengetahuan: 16 sebab, 13 fakta antara, 30 aturan, 13 rekomendasi
├── engine/
│   └── inference_engine.js        # Mesin inferensi Forward Chaining (himpunan fakta + supersedes)
├── app/
│   ├── main.js                    # Antarmuka CLI interaktif (input nomor sebab dipisah koma)
│   ├── server.js                  # Server HTTP lokal & REST API (/api/infer, /api/knowledge-base)
│   └── public/                    # Website UI (Lembar Pilihan & Hasil Penelusuran)
│       ├── index.html
│       ├── styles.css
│       ├── app.js
│       └── assets/
└── tests/
    ├── test_cases.json            # 10 skenario kasus uji terstruktur (TC01–TC10)
    ├── knowledge_base.test.js     # Uji struktur KB, keunikan ID, bebas konflik & siklus
    ├── engine.test.js             # Uji unit mesin Forward Chaining, konflik, supersedes, insufficient
    ├── coverage.test.js           # Uji menyeluruh 1.620 kombinasi input & sifat monoton
    ├── cli.test.js                # Uji parser koma & formatter 3 status CLI
    ├── server.test.js             # Uji endpoint HTTP API, HTML, dan keamanan path
    ├── wording.test.js            # Uji bebas kata "pakar" pada UI web, CLI, dan package.json
    └── run_tests.js               # Runner seluruh tes unit, cakupan, dan 10 skenario uji
```

### Langkah Menjalankan Aplikasi
1. Buka terminal (PowerShell / Command Prompt) pada direktori proyek:
   ```powershell
   cd c:\antygrafity
   ```
2. Pastikan Node.js tersedia:
   ```powershell
   node -v
   ```
3. **Mode Website UI (Browser):**
   ```powershell
   node app/server.js
   ```
   Buka `http://127.0.0.1:3000` untuk Lembar Pilihan Sebab & Hasil Penelusuran.
4. **Mode CLI (Terminal Interaktif):**
   ```powershell
   node app/main.js
   ```
   Pilih menu `1` lalu masukkan nomor sebab dipisah koma (contoh: `2,5,8,11`), atau menu `2` untuk melihat Buku Aturan.
5. **Menjalankan Seluruh Pengujian Otomatis:**
   ```powershell
   node tests/run_tests.js
   ```

---

## 3. Basis Pengetahuan (*Knowledge Base*)

Seluruh pengetahuan tersimpan terpisah di [knowledge_base/rules.json](knowledge_base/rules.json).

### Sumber Rujukan Domain
1. **Kementerian Pariwisata dan Ekonomi Kreatif RI** — Klasifikasi Daya Tarik Wisata (Wisata Alam, Budaya, Buatan/Kota, dan Minat Khusus).
2. **UNWTO (*United Nations World Tourism Organization*)** — *Tourism Product Development & Tourist Typology Guidelines*.

### Daftar Sebab (`S01`–`S16`)

| ID | Kelompok | Keterangan Sebab |
| :--- | :--- | :--- |
| `S01` | Dana *(wajib, pilih 1)* | Uang saku terbatas (di bawah Rp300.000) |
| `S02` | Dana *(wajib, pilih 1)* | Uang saku cukup (Rp300.000 – Rp800.000) |
| `S03` | Dana *(wajib, pilih 1)* | Uang saku longgar (di atas Rp800.000) |
| `S04` | Waktu *(wajib, pilih 1)* | Hanya punya akhir pekan (1–2 hari) |
| `S05` | Waktu *(wajib, pilih 1)* | Punya waktu 3–4 hari |
| `S06` | Waktu *(wajib, pilih 1)* | Punya waktu 5 hari atau lebih |
| `S07` | Teman *(wajib, pilih 1)* | Pergi sendirian |
| `S08` | Teman *(wajib, pilih 1)* | Pergi berdua dengan pasangan |
| `S09` | Teman *(wajib, pilih 1)* | Pergi bersama rombongan teman |
| `S10` | Teman *(wajib, pilih 1)* | Membawa keluarga (anak, orang tua, atau lansia) |
| `S11` | Minat *(wajib, ≥ 1)* | Ingin alam dan petualangan |
| `S12` | Minat *(wajib, ≥ 1)* | Ingin kuliner dan jalan-jalan kota |
| `S13` | Minat *(wajib, ≥ 1)* | Ingin belajar sejarah dan budaya |
| `S14` | Minat *(wajib, ≥ 1)* | Butuh menenangkan diri dan istirahat |
| `S15` | Fisik *(opsional, pilih 1)* | Siap jalan jauh dan aktivitas berat |
| `S16` | Fisik *(opsional, pilih 1)* | Hanya mau aktivitas ringan |

### Pilihan yang Bertentangan
- **Kelompok Eksklusif:** Dua sebab dalam kelompok `dana`, `waktu`, `teman`, atau `fisik` tidak dapat dipilih bersamaan.
- **Pertentangan Eksplisit:**
  - `S10` ↔ `S15`: Membawa keluarga/lansia tidak cocok dengan aktivitas berat.
  - `S14` ↔ `S15`: Butuh menenangkan diri bertentangan dengan aktivitas berat.

### Fakta Antara (`F01`–`F13`)
`F01` Gaya biaya ekonomis · `F02` Gaya biaya seimbang · `F03` Gaya biaya premium · `F04` Jangkauan rute dekat · `F05` Jangkauan rute luas · `F06` Rombongan mandiri · `F07` Rombongan privat · `F08` Rombongan sosial · `F09` Rombongan keluarga · `F10` Ritme menantang · `F11` Ritme ringan · `F12` Fasilitas nyaman terjangkau · `F13` Rute fleksibel.

### Tabel Aturan `IF-THEN` (`R01`–`R30`)

| ID | Tahap | Kondisi (`IF`) | Hasil (`THEN`) |
| :--- | :---: | :--- | :--- |
| `R01` | 1 | `S01` | `F01` (Gaya biaya ekonomis) |
| `R02` | 1 | `S02` | `F02` (Gaya biaya seimbang) |
| `R03` | 1 | `S03` | `F03` (Gaya biaya premium) |
| `R04` | 1 | `S04` | `F04` (Jangkauan rute dekat) |
| `R05` | 1 | `S05` | `F05` (Jangkauan rute luas) |
| `R06` | 1 | `S06` | `F05` (Jangkauan rute luas) |
| `R07` | 1 | `S07` | `F06` (Rombongan mandiri) |
| `R08` | 1 | `S08` | `F07` (Rombongan privat) |
| `R09` | 1 | `S09` | `F08` (Rombongan sosial) |
| `R10` | 1 | `S10` | `F09` (Rombongan keluarga) |
| `R11` | 1 | `S15` | `F10` (Ritme menantang) |
| `R12` | 1 | `S16` | `F11` (Ritme ringan) |
| `R13` | 2 | `F02` | `F12` (Fasilitas nyaman terjangkau) |
| `R14` | 2 | `F03` | `F12` (Fasilitas nyaman terjangkau) |
| `R15` | 2 | `F06` | `F13` (Rute fleksibel) |
| `R16` | 2 | `F07` | `F13` (Rute fleksibel) |
| `R17` | 2 | `F08` | `F13` (Rute fleksibel) |
| `R18` | 3 | `S11 AND F01 AND F04` | `REC_ALAM_SINGKAT_HEMAT` (Eksplorasi Alam Dekat Kota) |
| `R19` | 3 | `S11 AND F01 AND F05` | `REC_ALAM_SANTAI_HEMAT` (Jelajah Alam Ekonomis Ritme Santai) |
| `R20` | 3 | `S11 AND F12` | `REC_EKOWISATA_NYAMAN` (Ekowisata & Jelajah Alam Nyaman) |
| `R21` | 3 | `S11 AND F13 AND F01 AND F05 AND F10` | `REC_BACKPACKING_ALAM` (Backpacking & Petualangan Alam Terbuka) |
| `R22` | 3 | `S11 AND F09` | `REC_ALAM_KELUARGA` (Wisata Alam Santai Ramah Keluarga) |
| `R23` | 3 | `S12 AND F01` | `REC_KULINER_HEMAT` (Wisata Kuliner Kaki Lima & Sudut Kota) |
| `R24` | 3 | `S12 AND F12 AND F04` | `REC_STAYCATION_KULINER` (Staycation & Kuliner Perkotaan) |
| `R25` | 3 | `S12 AND F12 AND F05` | `REC_CITY_TOUR_LENGKAP` (City Tour & Eksplorasi Kuliner Lintas Kota) |
| `R26` | 3 | `S13 AND F04` | `REC_EDUKASI_KOTA` (Wisata Edukasi & Budaya Dalam Kota) |
| `R27` | 3 | `S13 AND F05` | `REC_HERITAGE_TRIP` (Jelajah Warisan Budaya Lintas Daerah) |
| `R28` | 3 | `S14 AND F12` | `REC_RETREAT_RESOR` (Retreat & Relaksasi Resor) |
| `R29` | 3 | `S14 AND F01` | `REC_SANTAI_HEMAT` (Liburan Santai Hemat / Slow Travel) |
| `R30` | 3 | `S12 AND F01 AND F11` | `REC_KULINER_SANTAI` (Kuliner Santai & Kafe Pelan-Pelan) |

**Resolusi Kekhususan (`supersedes`):**
- `REC_ALAM_KELUARGA` menggantikan `REC_ALAM_SINGKAT_HEMAT`, `REC_ALAM_SANTAI_HEMAT`, `REC_EKOWISATA_NYAMAN`.
- `REC_BACKPACKING_ALAM` menggantikan `REC_ALAM_SANTAI_HEMAT`.
- `REC_KULINER_SANTAI` menggantikan `REC_KULINER_HEMAT`.

---

## 4. Metode Inferensi & Contoh Penelusuran

### Alur *Forward Chaining* Himpunan Fakta
Mesin inferensi pada [engine/inference_engine.js](engine/inference_engine.js) bekerja dalam 4 langkah:
1. **Normalisasi & Validasi:** Menyaring duplikat dan memisahkan ID yang tidak dikenal ke `ignored`.
2. **Pemeriksaan Pertentangan:** Jika ada pasangan eksklusif atau konflik eksplisit (`S10↔S15`, `S14↔S15`), mesin mengembalikan `status: "conflict"` dan menghentikan inferensi.
3. **Siklus *Forward Chaining*:** Menggunakan himpunan `workingMemory` dengan *snapshot* di awal tiap putaran dan *refractoriness* (setiap aturan menyala paling banyak satu kali) hingga tidak ada fakta baru lagi.
4. **Resolusi Kekhususan (`supersedes`):** Jika rekomendasi spesifik dan rekomendasi umum sama-sama tercapai, hanya rekomendasi spesifik yang tampil di `recommendations`, sedangkan yang ditekan dicatat di `suppressedRecommendations`.

### Contoh Penelusuran Langkah Demi Langkah (`TC02`)
Misalkan pengguna memilih sebab: `S01` (uang saku terbatas), `S06` ($\ge 5$ hari), `S07` (sendirian), `S11` (alam), `S15` (aktivitas berat).
- **Cek Pertentangan:** Aman (tidak ada pasangan konflik).
- **Memori Kerja Awal:** `{ S01, S06, S07, S11, S15 }`
- **Putaran ke-1:**
  1. `R01` (`S01`) $\rightarrow$ `F01` (biaya ekonomis)
  2. `R06` (`S06`) $\rightarrow$ `F05` (jangkauan luas)
  3. `R07` (`S07`) $\rightarrow$ `F06` (rombongan mandiri)
  4. `R11` (`S15`) $\rightarrow$ `F10` (ritme menantang)
- **Putaran ke-2:**
  5. `R15` (`F06`) $\rightarrow$ `F13` (rute fleksibel)
  6. `R19` (`S11 AND F01 AND F05`) $\rightarrow$ `REC_ALAM_SANTAI_HEMAT`
- **Putaran ke-3:**
  7. `R21` (`S11 AND F13 AND F01 AND F05 AND F10`) $\rightarrow$ `REC_BACKPACKING_ALAM`
- **Putaran ke-4:** Tidak ada aturan baru yang menyala $\rightarrow$ berhenti.
- **Resolusi Kekhususan:** `REC_BACKPACKING_ALAM` memiliki `supersedes: ["REC_ALAM_SANTAI_HEMAT"]`, sehingga rekomendasi akhir adalah **Backpacking & Petualangan Alam Terbuka** dengan sebab pendukung `[S01, S06, S07, S11, S15]`.

---

## 5. Fitur Penjelasan (*Explanation Facility*)

Baik di Web UI maupun CLI, setiap penelusuran menampilkan:
1. **Status Hasil (`ok` / `insufficient` / `conflict`):** Lengkap dengan daftar kelompok yang masih kurang (*hint*) atau pasangan sebab yang bertentangan.
2. **Sebab Pendukung per Rekomendasi:** Menelusuri mundur rantai aturan pemicu sampai ke sebab `S..` yang benar-benar menopang rekomendasi tersebut.
3. **Jejak Penalaran per Putaran:** Menampilkan seluruh aturan yang aktif (`firedRules`), syarat (`IF`), dan fakta yang diturunkan.
4. **Sebab Belum Terpakai (`unusedSebab`):** Menunjukkan sebab yang dicentang tetapi tidak ikut memicu aturan aktif.

---

## 6. Skenario Pengujian

Seluruh skenario di [tests/test_cases.json](tests/test_cases.json) diverifikasi otomatis bersama unit test & uji cakupan `1.620` kombinasi melalui `node tests/run_tests.js`:

| ID | Sebab Dipilih | Hasil yang Diharapkan | Hasil Keluaran Aktual | Status |
| :--- | :--- | :--- | :--- | :--- |
| `TC01` | `S02, S05, S08, S11` | `ok`: Ekowisata & Jelajah Alam Nyaman | `ok`: `REC_EKOWISATA_NYAMAN` (`R02, R05, R08, R13, R16, R20`) | **PASS** |
| `TC02` | `S01, S06, S07, S11, S15` | `ok` (`supersedes`): Backpacking Alam Terbuka | `ok`: `REC_BACKPACKING_ALAM` (`R01, R06, R07, R11, R15, R19, R21`) | **PASS** |
| `TC03` | `S02, S04, S10, S11, S16` | `ok` (`supersedes`): Wisata Alam Santai Ramah Keluarga | `ok`: `REC_ALAM_KELUARGA` (`R02, R04, R10, R12, R13, R22, R20`) | **PASS** |
| `TC04` | `S01, S04, S09, S12` | `ok`: Wisata Kuliner Kaki Lima & Sudut Kota | `ok`: `REC_KULINER_HEMAT` (`R01, R04, R09, R17, R23`) | **PASS** |
| `TC05` | `S03, S04, S08, S12` | `ok`: Staycation & Kuliner Perkotaan | `ok`: `REC_STAYCATION_KULINER` (`R03, R04, R08, R14, R16, R24`) | **PASS** |
| `TC06` | `S02, S06, S07, S13` | `ok`: Jelajah Warisan Budaya Lintas Daerah | `ok`: `REC_HERITAGE_TRIP` (`R02, R06, R07, R13, R15, R27`) | **PASS** |
| `TC07` | `S01, S05, S09, S13, S14` | `ok` (2 rekomendasi): Heritage Trip + Liburan Santai Hemat | `ok`: `REC_HERITAGE_TRIP, REC_SANTAI_HEMAT` (`R01, R05, R09, R17, R27, R29`) | **PASS** |
| `TC08` | `S01, S04, S07, S12, S16` | `ok` (`supersedes`): Kuliner Santai & Kafe Pelan-Pelan | `ok`: `REC_KULINER_SANTAI` (`R01, R04, R07, R12, R15, R23, R30`) | **PASS** |
| `TC09` | `S11` | `insufficient` (kurang `dana, waktu, teman`) | `insufficient` (`missingGroups: dana, waktu, teman`; `firedRules: []`) | **PASS** |
| `TC10` | `S01, S04, S10, S11, S15` | `conflict` (`S10 ↔ S15`) | `conflict` (`S10 ↔ S15`; `firedRules: []`) | **PASS** |
