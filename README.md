# Sistem Pelaporan dan Monitoring Shipment Coal

Antarmuka untuk pelaporan dan monitoring shipment coal. Data awal berisi 387 baris dari workbook `Monitoring DP KAI 2026.xlsx`; Admin mengimpornya sekali ke Firestore saat login pertama. Data yang tidak ada di sumber tidak direka: status ditampilkan sebagai tidak tersedia, dan data impor hanya terlihat oleh Admin.

## Menjalankan aplikasi lokal

Untuk mencoba autentikasi, profil, dan upload dokumen tanpa mengirim permintaan ke project Firebase produksi, pasang Java 21 atau lebih baru, lalu jalankan emulator Auth dan Firestore dengan project demo:

```bash
Copy-Item .env.emulator.example .env.development.local
npm run emulators
```

Perintah `npm run emulators` menjalankan emulator Authentication dan Firestore; frontend tidak memanggil Cloud Functions atau Firebase Storage. Jalankan di terminal pertama dan biarkan tetap aktif. Pastikan `java -version` berhasil; jika baru memasang JDK, buka terminal baru. Di terminal kedua:

```bash
npm run dev
```

Emulator UI tersedia di `http://127.0.0.1:4000`. Pendaftaran Surveyor memakai email/password, membuat profil Firestore sendiri, dan menetapkan role tetap `surveyor`. NPP `JP07327`, `JP10362`, dan `22228` dicadangkan untuk tiga identitas Admin yang ditetapkan. Untuk menguji bootstrap Admin berbasis custom claims, emulator harus menyediakan akun dengan UID dan email persis sama seperti daftar tersebut.

```powershell
Set-Location functions
npm install
$env:GOOGLE_CLOUD_PROJECT="demo-coaltrack-system"
$env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"
$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
npm run bootstrap:admin -- JP07327 andi.p@sucofindo.co.id "ANDI PRASETIO"
```

Gunakan email dan password Admin yang dibuat di Emulator UI untuk login. Pendaftaran Surveyor dan reset password memakai Firebase Client SDK. Data emulator terpisah dari Firebase Console dan akan hilang jika emulator dijalankan ulang tanpa persistence. Jika `java -version` belum berhasil, emulator belum dapat dimulai. Jangan mengisi kredensial project produksi pada file konfigurasi demo ini.

## Firebase Authentication dan Firestore

1. Buat satu project Firebase, aktifkan **Authentication > Email/Password**, buat database Cloud Firestore, dan daftarkan aplikasi Web. Auth, Firestore, dan upload dokumen memakai layanan gratis Firebase selama penggunaan berada dalam kuota Spark. Aplikasi sengaja tidak memakai Firebase Storage karena akses bucket mewajibkan paket Blaze sejak 3 Februari 2026.
2. Salin `.firebaserc.example` menjadi `.firebaserc`, lalu isi project ID yang benar. Isi `.env` dari `.env.example` dengan Firebase Web config; `VITE_USE_FIREBASE_EMULATORS` harus `false` untuk project Firebase sebenarnya.
3. Admin yang diizinkan hanya:
   - UID `CwDMcx2guUQ5JCAYEYZe4u6Qba92`, email `andi.p@sucofindo.co.id`, nama `ANDI PRASETIO`, NPP `JP07327`
   - UID `RjGn19VyaYTHMx3kDXtGSbljM422`, email `m.ashar@sucofindo.co.id`, nama `MUHAMMAD ASHAR`, NPP `JP10362`
   - UID `Fz4o33KHiae9PuOmhG6uiokldwI3`, email `siti.n@sucofindo.co.id`, nama `SITI NUR AISYAH`, NPP `22228`

   Validasi aplikasi mencocokkan UID, email, nama, NPP, role Admin, dan status aktif; profil Admin Firestore memakai `role: 'admin'` dan `isActive: true`. Tidak ada password Admin yang disimpan dalam source code atau bootstrap.
4. Untuk provisioning Admin jalur custom claims, pastikan akun Authentication yang sudah ada mempunyai UID/email persis sesuai daftar. Dari folder `functions`, siapkan Application Default Credentials pada mesin operator tepercaya (mis. `gcloud auth application-default login`), set `GOOGLE_CLOUD_PROJECT`, lalu jalankan bootstrap dengan NPP, email, dan nama Admin yang persis cocok. Skrip memeriksa UID akun Auth sebelum memberi custom claim `npp` dan `role: 'ADMIN'` serta menyimpan dokumen `employees/{NPP}`. Skrip tidak membuat atau menghapus akun Auth. Jangan menyimpan kredensial Google Cloud atau password di source code, environment file, maupun repository.

   Alternatif tanpa custom claims: buat `users/{UID Auth}` melalui Firestore Console dengan keenam field persis sesuai daftar di atas, `role: 'admin'`, dan `isActive: true`. Jangan membuat atau mengubah profil Admin lama yang tidak termasuk daftar.
5. Dari root project jalankan `firebase deploy --only firestore:rules` (Firebase CLI harus tersedia), lalu `npm run dev`. Admin dapat melihat direktori Surveyor dan mengatur status akses melalui **Manajemen Pengguna**. Pendaftaran umum hanya dapat membuat role `surveyor`; role Admin tidak dapat ditetapkan dari browser.

Email digunakan untuk login dan reset password; NPP dimasukkan saat pendaftaran dan dijaga unik oleh aturan Firestore. Tambahkan domain production ke **Authentication > Settings > Authorized domains**. Jangan memakai konfigurasi demo emulator untuk produksi.

## Hosting frontend di Vercel

Impor repository ini di Vercel dengan root directory repository, framework preset Vite, build command `npm run build`, dan output directory `dist`. Atur environment variables production di Vercel menggunakan nilai dari Firebase Web App:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_USE_FIREBASE_EMULATORS=false`

Tambahkan domain production Vercel ke **Firebase Authentication > Settings > Authorized domains**, lalu redeploy frontend setelah mengubah environment variables. Jangan arahkan frontend production ke `127.0.0.1` atau mengaktifkan emulator.
Koneksi emulator hanya diaktifkan pada build development; build production selalu memakai Firebase cloud meskipun flag emulator terisi keliru.

Vercel hanya menjalankan frontend. Firebase Authentication dan Firestore menyediakan layanan backend. Dokumen memakai Firestore, tidak membutuhkan bucket Storage maupun Cloud Functions. Firestore Rules perlu dideploy mengikuti langkah di atas. Emulator hanya diperlukan untuk development lokal dan tidak perlu dijalankan 24/7. Akun emulator juga terpisah dari akun project Firebase production.

Pastikan Email/Password, domain production, dan Firestore Rules sudah dikonfigurasi sebelum membuka pendaftaran production.

Pendaftaran menggunakan `createUserWithEmailAndPassword` dan `updateProfile`, lalu menyimpan profil privat pada `users/{uid}`. Profil berisi nama, email, NPP, dan role; hanya pemilik yang dapat membacanya. Direktori admin terpisah tidak menyimpan email, sedangkan Rules mengunci role ke `surveyor`, membatasi NPP Admin, dan menjaga keunikan NPP.

Pendaftaran Surveyor terbuka untuk umum dan tidak membuktikan bahwa pendaftar adalah pegawai atau pemilik NPP yang dimasukkan. Jangan gunakan akun hasil pendaftaran terbuka sebagai verifikasi identitas pegawai atau untuk membuka data sensitif; sebelum produksi yang membatasi akses pegawai, aktifkan verifikasi email kantor/daftar pegawai yang disetujui Admin.

### Penyimpanan shipment

Repository aplikasi membaca dan menulis dokumen di koleksi `shipments` Firestore; pembaruan disubscribe secara realtime. Surveyor hanya mendapat dokumen dengan `createdByUid` yang sama dengan UID Auth-nya, sedangkan Admin dapat melihat semua shipment. Arsip, perubahan, dokumen metadata, dan timeline tetap berada dalam dokumen shipment yang sama. Pada login pertama Admin, seed 387 baris diimpor satu kali dengan marker Firestore; data seed yang sudah ada tidak ditimpa. Saat Surveyor login, data lokal non-seed miliknya dimigrasikan ke Firestore bila dokumen cloud belum ada. Setelah migrasi, Firestore menjadi sumber utama dan progress tersedia lintas browser/perangkat.

Rules memvalidasi skema dan ukuran field tingkat atas, batas panjang list, pemilik, status dasar, dan transisi status Surveyor. Dokumen `users` yang berisi email hanya dapat dibaca oleh pemilik. Isi dokumen disimpan sebagai potongan terpisah di Firestore; aturan file membatasi akses ke Surveyor pemilik dan Admin. Rules ini perlu ditinjau dan diuji di Firebase Emulator sebelum dipakai luas.

## Kesiapan produksi

Aplikasi belum sepenuhnya siap untuk peluncuran operasional: Firestore Rules harus dideploy dan diuji pada project yang benar, dan aturan akses perlu ditinjau. Perubahan shipment dan progress login berikutnya disimpan di Firestore, tetapi data lama di perangkat hanya dapat dimigrasikan saat akun terkait login di browser yang menyimpan data itu.

## Penyimpanan dokumen

Upload menerima PDF, DOC, dan DOCX hingga 10 MiB per file. Isi dokumen dipecah menjadi potongan 512 KiB di subkoleksi Firestore dengan metadata pemilik; Rules menolak akses pengguna lain. Ini menghindari paket Blaze/Firebase Storage dan tidak menambahkan layanan berbayar. Batas Spark Firestore tetap berlaku: 1 GiB data, 20.000 penulisan/hari, 50.000 pembacaan/hari, dan 10 GiB transfer keluar/bulan; data Base64 juga memakai ruang lebih besar daripada file asli. Jika kuota gratis habis, penulisan/pembacaan dapat gagal sampai kuota reset—jangan aktifkan billing bila targetnya benar-benar tanpa biaya. Dokumen yang sebelumnya memiliki path Firebase Storage perlu diunggah ulang agar tersimpan dalam format baru. Dokumen impor yang memiliki `driveUrl` tetap membuka tautan Drive.

## Pengujian

- `npm run typecheck` memeriksa tipe TypeScript.
- `npm run lint` memeriksa kualitas kode.
- `npm run test` menjalankan pengujian format MT, tanggal, seed data, input tanggal/waktu, wizard, export, serta edit/arsip shipment.
- `npm run build` membuat build produksi.

## Format angka MT

Nilai MT disimpan sebagai integer kilogram dan selalu ditampilkan sebagai `#,##0.000`. Parser menerima koma untuk ribuan dan titik untuk desimal. Untuk mengganti font, ubah nilai `--font-sans` di `src/index.css` dan keluarga font di `tailwind.config.js`.

## Toleransi Cargo LP/DP

Cargo Discharge Port (DP) diperiksa terhadap Cargo Loading Port (LP) dalam kedua arah. Batas default diatur oleh `CARGO_TOLERANCE_PERMILLE` pada `src/config/app.ts`: nilai `5` berarti 5 per mille atau 0,5%. Selisih tepat 0,5% masih dalam batas; selisih yang lebih besar menampilkan peringatan, tetapi tidak menghalangi penyimpanan. Jika di luar batas, keterangan opsional maksimal 300 karakter dapat disimpan. Status peringatan selalu dihitung dari nilai LP dan DP tersimpan, bukan disimpan terpisah.

Total Sub Lot tidak dibandingkan dengan Cargo Discharge Port (keputusan klien).

Fitur ini hanya menampilkan peringatan di dalam aplikasi; tidak mengirim email atau pesan WhatsApp. Kolom export dan statistik Dashboard tidak berubah.

## Format tanggal

Semua tanggal ditampilkan dengan nama bulan, bukan angka bulan (contoh: `07 Oktober 2026`). Format dikendalikan oleh konfigurasi di `src/config/app.ts`:

- **`MONTH_NAME_STYLE`** — Gaya nama bulan. Nilai: `'id-long'` (default, contoh: Januari, Februari), `'id-short'` (Jan, Feb), `'en-short'` (Jan, Feb dengan nama Inggris).
- **`SHOW_TIME_IN_TABLES`** — `true` (default) menampilkan tanggal dan waktu dalam satu baris pada kolom tanggal di Master Shipment Tracking dan kartu shipment. Set ke `false` untuk kembali menampilkan tanggal saja.
- **`SHOW_TIME_IN_EXPORT`** — `true` (default) menulis empat kolom tanggal Excel/CSV sebagai teks tanggal dan waktu dalam satu nilai. Set ke `false` untuk kembali menulis tanggal saja; empat kolom `(sort)` tetap berupa tanggal Excel.
- **`SHOW_REMARKS_COLUMN`** — `false` (default) menyembunyikan kolom Remarks pada tabel Master Shipment Tracking tanpa menghapus nilai dari data. Set ke `true` untuk menampilkan kolom setelah Cargo (MT).
- **`TIME_SUFFIX`** — `'LT'` (default) ditambahkan setelah waktu. Set ke `''` untuk menyembunyikan.

Contoh tampilan waktu: `01 Juni 2026, 23:00 LT`. Kedua flag waktu dapat diatur secara independen di `src/config/app.ts`. Kolom tanggal tabel Master menggunakan lebar minimum 210px dan menggulir di dalam kontainer tabel; halaman tidak perlu melebar.

Mengubah salah satu nilai di atas hanya memerlukan edit `src/config/app.ts`. Logika format tanggal berada di `src/lib/date.ts` dan tidak bergantung pada bahasa browser atau sistem operasi.

Form input tanggal menggunakan `DateTimeField`: input tanggal dan waktu native berdampingan, dengan pratinjau tanggal-waktu lokal berformat nama bulan. Nilai kosong tidak memiliki tanggal/waktu bawaan. Pada layar di bawah 340px, kedua input tersusun vertikal.

Tanggal dibatasi antara 1 Januari 2020 dan 31 Desember 2099. Nilai waktu disimpan sebagai local ISO `YYYY-MM-DDTHH:mm`; perubahan tidak dikonversi ke UTC.

Initial Draft dan Final Draft masing-masing disimpan sebagai satu nilai tanggal-waktu. `initialDraftEnd` dan `finalDraftEnd` tetap tersedia hanya untuk kompatibilitas data lama dan tidak ditampilkan atau diedit. Saat data localStorage lama dimuat, nilai akhir digunakan untuk mengisi field kanonis yang kosong. Untuk satu rentang Final lama yang sebelumnya menampilkan nilai akhir di Master, nilai tampilan lama dipertahankan pada field kanonis dan waktu mulai aslinya disimpan di `finalDraftRangeStart`. Import baru tetap menyimpan waktu mulai pada field kanonis dan waktu akhir di field legacy.

## Grafik dashboard dan PNG

Setiap kartu grafik di Dashboard memiliki menu **Unduh PNG**. File PNG menyertakan judul, subtitle, filter aktif, tanggal unduh, dan catatan footer. Untuk mengganti catatan footer, ubah `PNG_FOOTER_NOTE` di `src/config/app.ts`; gunakan string kosong untuk menyembunyikan catatan tersebut.

Pemeriksaan manual sebelum rilis:

- [x] Pada lebar 375px, 768px, dan 1440px, semua label grafik terbaca dan halaman tidak memiliki scroll horizontal.
- [x] Pada lebar 375px dan laptop, input tanggal dan waktu tetap satu baris, picker dapat dibuka, dan field baru kosong.
- [ ] Jalankan `rg -n -i -P '(?<!Sub )\bLot\s+\d+' src/`; tidak boleh ada hasil user-visible "Lot N" tanpa "Sub".
- [ ] Unduh ketiga grafik dan pastikan label nilai/status ikut terlihat di PNG.
- [ ] Pastikan PNG ber-background putih, memiliki judul, subtitle, filter aktif, tanggal unduh, dan nama file berformat `<chart-slug>_YYYY-MM-DD.png`.

## Export Excel dan CSV

- Excel diekspor dengan ExcelJS yang dimuat secara lazy. Sheet pertama bernama **Master Tracking** dan memakai urutan kolom: `No.`, `File no`, `Nama Barge`, `Origin/Asal`, `Initial`, `Commenced Discharge`, `Completed Discharge`, `Final`, `Cargo (MT)`, `LP`, `DP`, `COA`, `BAST TTD`, `Status`, lalu empat kolom tanggal `(sort)`. Satu-satunya sumber nama dan urutan kolom Excel/CSV adalah array `EXPORT_COLUMNS` di `src/services/export.ts`.
- Kolom tanggal tampilan berupa teks dengan nama bulan; kolom `(sort)` selalu berupa tanggal Excel lokal `yyyy-mm-dd hh:mm`. Cargo berupa angka MT tiga desimal, kecuali opsi **Tulis Cargo sebagai teks** dipilih. Nama Barge menggabungkan barge/tugboat secara default; atur `EXPORT_BARGE_INCLUDES_TUGBOAT` di `src/config/app.ts` ke `false` untuk hanya mengekspor barge.
- Sheet **Dashboard** disertakan secara default dan menggunakan filter serta statistik yang sama dengan Dashboard web. Gambar grafik berasal dari komponen grafik yang sama; jika render gambar gagal, catatan ditulis di sheet dan aplikasi menampilkan peringatan.
- Warna baris dan legenda diatur oleh `ORIGIN_COLORS` dalam `src/config/origins.ts`. Untuk menambahkan atau mengubah warna, atur `fill` sebagai enam digit hex RGB tanpa `#` dan `legendLabel` sebagai teks legenda. Origin yang belum memiliki warna memakai abu-abu `E7E6E6`.
- CSV memakai 18 kolom yang sama, UTF-8 dengan BOM, dan Cargo sebagai teks; CSV tidak menyertakan warna, gambar, maupun sheet Dashboard. Untuk Cargo, gunakan export Excel.
- Tabel Master Shipment Tracking menampilkan dokumen `LP` (LP Provisional Report) dan `DP` (DP Provisional Report) di antara Remarks dan COA. Jika ada beberapa dokumen sejenis, yang ditampilkan adalah versi tertinggi, lalu unggahan terbaru; indikator membuka `driveUrl` pada tab baru jika tersedia.

## Edit dan arsip shipment

Hanya Admin Operasional yang dapat mengedit atau mengarsipkan shipment. Edit tersedia dari halaman detail dan menu aksi pada Master Shipment Tracking; status tetap mengikuti alur status yang ada. Arsip dapat ditampilkan melalui **Tampilkan arsip**, lalu dipulihkan dari tabel arsip. Shipment arsip tidak tampil di daftar aktif, antrean, dashboard, atau export kecuali export dibuka saat **Tampilkan arsip** aktif.

Penghapusan permanen dinonaktifkan secara default. Untuk mengaktifkannya, ubah `ALLOW_PERMANENT_DELETE` menjadi `true` di `src/config/app.ts`. Hanya shipment arsip yang dapat dihapus permanen dan UI meminta konfirmasi dengan mengetik File No.

Pemeriksaan manual yang sudah dilakukan: sebagai Admin, edit Cargo DP pada shipment Complete, pastikan riwayat dan pemberitahuan BAST tampil, arsipkan dengan alasan, lihat pada Arsip, lalu pulihkan. Sebagai Surveyor, pastikan detail shipment tidak menampilkan tombol Edit. Form edit juga diperiksa pada lebar 375px tanpa scroll horizontal.

## Data dan penggantian storage

`ShipmentRepository` di `src/types.ts` adalah batas antara tampilan dan data. Implementasi Firestore dan migrasi data lokal lama berada di `src/services/repository.ts`; cache tampilan hanya di memori. Importer mempertahankan waktu akhir sumber sebagai legacy; metadata dokumen yang tidak diberikan sumber (ukuran, MIME type, pengunggah, tanggal unggah, dan versi) bersifat opsional.

Seed impor dapat diregenerasi dari workbook sumber yang diberikan:

```bash
node scripts/import-kai-monitoring.mjs "C:\Users\asus\Downloads\Monitoring DP KAI 2026.xlsx"
```

Importer hanya mengambil baris dengan nilai numerik pada kolom `No.`; ID internal memakai nomor baris Excel karena `No.` berulang. Kolom `COA DP`, `BAST FULLSIGNED`, `LP`, dan dokumentasi `Initial/Final` dipetakan ke tipe dokumen masing-masing. File No kosong tetap kosong dan ditampilkan sebagai `-`; kolom yang tidak tersedia (termasuk GAR, Cargo LP, Sub Lot, dan status) tetap tidak tersedia. Tanggal `20 Mar 2026, 4505:30 LT` pada baris Excel 67 dibiarkan kosong karena waktunya tidak valid. Seed mempertahankan ID stabil agar impor satu kali ke koleksi Firestore tidak membuat dokumen duplikat.

## Pemeriksaan manual export

- [ ] Buka file `.xlsx` di Microsoft Excel dan Google Sheets atau LibreOffice; pastikan warna/legenda, header beku, filter, Cargo numerik, dan tiga gambar grafik terlihat benar.
- [ ] Uji mode Cargo sebagai teks dan tanggal sorting.
- [ ] Pastikan kolom LP/DP menampilkan nama/indikator dokumen terbaru, tautan terbuka di tab baru, dan workbook memiliki 18 kolom berwarna hingga kolom R.
- [ ] Pastikan export kosong tetap berisi legenda dan header.

Data awal berasal dari workbook Monitoring DP KAI 2026; nilai yang tidak ada atau tidak valid tetap tidak tersedia.
