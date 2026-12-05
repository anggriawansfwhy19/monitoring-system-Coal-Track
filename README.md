# Sistem Pelaporan dan Monitoring Shipment Coal

Antarmuka untuk pelaporan dan monitoring shipment coal. Data awal berisi 387 baris dari workbook `Monitoring DP KAI 2026.xlsx`; Admin mengimpornya sekali ke Firestore saat login pertama. Data yang tidak ada di sumber tidak direka: status ditampilkan sebagai tidak tersedia, dan data impor hanya terlihat oleh Admin.

## Menjalankan aplikasi lokal

Untuk mencoba autentikasi dan profil tanpa mengirim permintaan ke project Firebase produksi, pasang Java 21 atau lebih baru, lalu jalankan emulator Auth dan Firestore dengan project demo:

```bash
Copy-Item .env.emulator.example .env.development.local
npm run emulators
```

Perintah `npm run emulators` hanya menjalankan emulator Authentication dan Firestore; frontend tidak memanggil Cloud Functions. Jalankan di terminal pertama dan biarkan tetap aktif. Pastikan `java -version` berhasil; jika baru memasang JDK, buka terminal baru. Di terminal kedua:

```bash
npm run dev
```

Emulator UI tersedia di `http://127.0.0.1:4000`. Pendaftaran Surveyor memakai email/password, membuat profil Firestore sendiri, dan menetapkan role tetap `surveyor`. NPP `B827994`, `B827995`, dan `B827996` dicadangkan untuk Admin. Untuk pengujian Admin lama berbasis custom claims, buat akun Auth melalui Emulator UI, lalu dari terminal ketiga pasang dependencies Functions (hanya untuk skrip bootstrap Admin tepercaya, bukan Cloud Functions) dan siapkan salah satu NPP Admin:

```powershell
Set-Location functions
npm install
$env:GOOGLE_CLOUD_PROJECT="demo-coaltrack-system"
$env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"
$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
npm run bootstrap:admin -- B827994 admin@local.test "Admin CoalTrack"
```

Gunakan email dan password Admin yang dibuat di Emulator UI untuk login. Pendaftaran Surveyor dan reset password memakai Firebase Client SDK. Data emulator terpisah dari Firebase Console dan akan hilang jika emulator dijalankan ulang tanpa persistence. Jika `java -version` belum berhasil, emulator belum dapat dimulai. Jangan mengisi kredensial project produksi pada file konfigurasi demo ini.

## Firebase Authentication dan Firestore

1. Buat satu project Firebase, aktifkan **Authentication > Email/Password**, buat database Cloud Firestore, dan daftarkan aplikasi Web. Alur autentikasi dan profil aplikasi memakai Firebase Client SDK dan tidak memerlukan Cloud Functions atau paket Blaze.
2. Salin `.firebaserc.example` menjadi `.firebaserc`, lalu isi project ID yang benar. Isi `.env` dari `.env.example` dengan Firebase Web config; `VITE_USE_FIREBASE_EMULATORS` harus `false` untuk project Firebase sebenarnya.
3. Admin utama menggunakan UID `GsVQEw4WejTZlR40J31Uyl5qlE72`, email `awannnnnnnn19@gmail.com`, nama `Anggriawan Sifa Wahyusesa`, dan NPP `B827994`. Setelah login, frontend mengganti `users/{UID}` dengan profil tepat berisi `uid`, `email`, `name`, `npp`, `role: 'admin'`, dan `isActive: true`. Rules mengizinkan create/update profil tersebut hanya untuk pasangan UID/email ini dan memvalidasi keenam field. Jika identitas Admin utama berubah, sinkronkan `src/services/auth.ts` dan `firestore.rules`. Akun Admin lama berbasis custom claims tetap didukung melalui `employees/{NPP}`.
4. Untuk Admin berbasis custom claims, dari folder `functions` siapkan Application Default Credentials (mis. `gcloud auth application-default login`), set `GOOGLE_CLOUD_PROJECT`, lalu jalankan `npm run bootstrap:admin -- <NPP> <email> "<nama>"` untuk salah satu NPP `B827994`, `B827995`, atau `B827996`. Skrip tepercaya ini memberikan custom claim ADMIN dan membuat dokumen `employees/{NPP}` dengan `uid`, `npp`, `name`, `email`, `role: 'ADMIN'`, `isActive: true`, dan `activationStatus: 'active'`; ia menggunakan Admin SDK, bukan Cloud Functions. Batasi kredensial Google Cloud administrator pada mesin/operator tepercaya; jangan simpan service-account JSON di frontend atau repository.
   Jika akun Auth sudah ada dan Anda hanya membuat dokumen `employees/{NPP}` secara manual di Console, itu belum cukup untuk login: role pada skema lama harus `ADMIN` (huruf besar) dan token Auth juga harus memiliki custom claims `npp` serta `role: 'ADMIN'`. Gunakan bootstrap di atas agar keduanya disiapkan dengan UID akun Auth yang benar. Alternatif tanpa custom claims: buat `users/{UID Auth}` secara manual di Firestore Console dengan field `uid` (UID Auth), `npp` (salah satu NPP Admin yang diizinkan), `name` (tidak kosong), `email` (sama persis dengan email Auth), `role: 'admin'` (huruf kecil), dan `isActive: true`. Jangan membuat profil Admin untuk akun yang tidak Anda kendalikan.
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

Vercel hanya menjalankan frontend. Firebase Authentication dan Firestore menyediakan layanan backend; seluruh alur aplikasi tidak memerlukan Cloud Functions atau paket Blaze. Deploy Firestore Rules secara terpisah mengikuti langkah di atas. Emulator hanya diperlukan untuk development lokal dan tidak perlu dijalankan 24/7. Akun emulator juga terpisah dari akun project Firebase production.

Pastikan Email/Password, domain production, dan Firestore Rules sudah dikonfigurasi sebelum membuka pendaftaran production.

Pendaftaran menggunakan `createUserWithEmailAndPassword` dan `updateProfile`, lalu menyimpan profil privat pada `users/{uid}`. Profil berisi nama, email, NPP, dan role; hanya pemilik yang dapat membacanya. Direktori admin terpisah tidak menyimpan email, sedangkan Rules mengunci role ke `surveyor`, membatasi NPP Admin, dan menjaga keunikan NPP.

Pendaftaran Surveyor terbuka untuk umum dan tidak membuktikan bahwa pendaftar adalah pegawai atau pemilik NPP yang dimasukkan. Jangan gunakan akun hasil pendaftaran terbuka sebagai verifikasi identitas pegawai atau untuk membuka data sensitif; sebelum produksi yang membatasi akses pegawai, aktifkan verifikasi email kantor/daftar pegawai yang disetujui Admin.

### Penyimpanan shipment

Repository aplikasi membaca dan menulis dokumen di koleksi `shipments` Firestore; pembaruan disubscribe secara realtime. Surveyor hanya mendapat dokumen dengan `createdByUid` yang sama dengan UID Auth-nya, sedangkan Admin dapat melihat semua shipment. Arsip, perubahan, dokumen metadata, dan timeline tetap berada dalam dokumen shipment yang sama. Pada login pertama Admin, seed 387 baris diimpor satu kali dengan marker Firestore; data seed yang sudah ada tidak ditimpa. Saat Surveyor login, data lokal non-seed miliknya dimigrasikan ke Firestore bila dokumen cloud belum ada. Setelah migrasi, Firestore menjadi sumber utama dan progress tersedia lintas browser/perangkat.

Rules memvalidasi skema dan ukuran field tingkat atas, batas panjang list, pemilik, status dasar, dan transisi status Surveyor. Dokumen `users` yang berisi email hanya dapat dibaca oleh pemilik. Rules ini adalah prototipe yang perlu ditinjau dan diuji di Firebase Emulator sebelum dipakai luas. Perubahan file yang diunggah tetap hanya menyimpan metadata—isi file tidak tersimpan karena Firebase Storage belum diintegrasikan.

## Kesiapan produksi

Aplikasi belum sepenuhnya siap untuk peluncuran operasional: aturan Firestore harus dideploy dan diuji pada project yang benar, aturan akses perlu ditinjau, serta unggahan belum menyimpan isi file. Perubahan shipment dan progress login berikutnya disimpan di Firestore, tetapi data lama di perangkat hanya dapat dimigrasikan saat akun terkait login di browser yang menyimpan data itu.

## Penyimpanan dokumen

`FILE_STORAGE_ENABLED` di `src/config/app.ts` bernilai `false`. Upload mencatat metadata saja (nama, ukuran, tanggal, dan versi); isi file tidak disimpan dan dokumen tanpa tautan Drive tidak dapat diunduh. Dokumen impor yang memiliki `driveUrl` tetap membuka tautan Drive.

Tahap berikutnya memerlukan integrasi penyimpanan file untuk menerima isi upload, menyimpan kunci atau URL file beserta metadata, menerbitkan akses unduhan yang terotorisasi, dan menghubungkan hasil penyimpanan itu dengan dokumen shipment. Setelah alur tersebut tersedia, flag dapat diaktifkan.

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
