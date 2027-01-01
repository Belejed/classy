# Login mahasiswa

Halaman masuk memakai NIM anggota yang telah disetujui di `workspaces.members`. NIM harus unik antar akun Firebase. Gunakan nilai teks untuk mempertahankan angka nol di depan. Direktori disimpan di memori fungsi hingga 60 detik. Jika UID hilang, tidak cocok dengan Firebase, atau satu NIM dipakai beberapa UID, perbaiki data anggota terlebih dahulu. Jalur email tetap tersedia untuk dosen dan akun tanpa NIM.

## Konfigurasi server

- Atur `CLASSY_LOGIN_CREDENTIALS` di Vercel sebagai JSON service account dengan akses baca workspace dan Firebase Auth getUser. Jika kosong, fungsi memakai `CLASSY_ANALYTICS_CREDENTIALS`. Jangan gunakan awalan VITE untuk kredensial server.
- Pastikan `VITE_FIREBASE_API_KEY` sesuai dengan proyek Firebase, metode email/password aktif, dan template reset password serta domain tindakan email benar. Uji di staging dengan fungsi Vercel. Vite saja tidak menjalankan API.
- Aktifkan pembatasan permintaan di edge untuk POST /api/nim-login. Pembatasan lokal berlaku per instans. Jangan rekam isi request di log atau alat pemantauan.
- Akun baru memakai NIM dan password sementara unik dari admin. Verifikasi identitas mahasiswa secara pribadi sebelum menyerahkannya. Firebase memeriksa password serta UID sebelum popup dan saat menyimpan perubahan. Setelah disimpan, masuk ulang dengan password pribadi.
- Untuk akun mahasiswa yang belum pernah masuk, jalankan `node scripts/issue_temporary_password.mjs UID_FIREBASE` di terminal privat dengan CLASSY_LOGIN_CREDENTIALS yang berwenang mengubah password. Kode baru menggantikan password awal dan berlaku sampai diganti. Jalankan hanya setelah UID serta identitas mahasiswa dikonfirmasi. Jangan membagikan kode ke grup.
- Memasukkan NIM di kedua kolom membuka petunjuk. Akun lama tetap memakai password pribadi. Lupa password tetap melalui email Firebase.

## Login NIM di perangkat pribadi

Untuk password pribadi, browser mencoba pasangan NIM dan email lokal lebih dulu. Firebase Auth memverifikasi email dan password. Jika NIM belum dikenali, API mencari direktori kelas. Saat API mengembalikan 5xx, pengguna dapat menambahkan email terdaftar dan memilih untuk mengingat NIM setelah autentikasi berhasil. Pilihan ini hanya memengaruhi browser tersebut. Aktivasi dan reset tetap melalui Firebase. Menghapus data situs akan menghapus pintasan.

## Direktori NIM gabungan di proyek Supabase lama

Jalankan `supabase/preflight.sql` untuk mengecek izin lama. Migrasi awal direktori sudah diterapkan di Supabase. File kedua yang berakhiran `_sync.sql` perlu diuji lalu diterapkan sebelum mengaktifkan mode gabungan. Hindari menjalankan ulang `supabase_schema.sql` lama yang membuka izin publik.

Di Vercel, simpan `CLASSY_SUPABASE_SECRET_KEY` sebagai variabel server sensitif. URL proyek lama sudah ditentukan di `server/nimDirectory.js`. Atur `CLASSY_NIM_SOURCE=hybrid` hanya saat siap melakukan sinkronisasi data. Gunakan proyek pengujian terpisah untuk data simulasi. Untuk kembali ke Firestore, hapus pengaturan sumber lalu deploy ulang.

Saat direktori kosong atau berumur lima menit, permintaan login NIM berikutnya mengambil proyeksi workspace di Firestore. Fungsi server menyimpan ID, nama, pemilik dan nomor semester kelas serta UID, NIM dan peran anggota yang disetujui secara atomik. Entri dari snapshot sebelumnya tetap ada dan dikecualikan dari pencarian. Perubahan keanggotaan bisa tertunda hingga lima menit. Kata sandi diperiksa di Firebase Auth. Saat Supabase gagal diakses, pencarian kembali ke Firestore. Saat direktori kedaluwarsa dan Firestore habis kuota, gunakan login email atau pintasan perangkat.

## Indeks log Firestore

Untuk membatasi pembacaan log dari server, buat indeks koleksi `notes` dengan `workspace_id ASC`, `category ASC`, `updated_at DESC`. Selama indeks belum siap, aplikasi masih menyaring dan membatasi hasil secara lokal.
