# Login mahasiswa

Halaman masuk memakai NIM anggota yang telah disetujui di `workspaces.members`. NIM harus unik antar akun Firebase. Gunakan nilai teks untuk mempertahankan angka nol di depan. Direktori disimpan di memori fungsi hingga 60 detik. Jika UID hilang, tidak cocok dengan Firebase, atau satu NIM dipakai beberapa UID, perbaiki data anggota terlebih dahulu. Jalur email tetap tersedia untuk dosen dan akun tanpa NIM.

## Konfigurasi server

- Atur `CLASSY_LOGIN_CREDENTIALS` di Vercel sebagai JSON service account dengan akses baca workspace dan Firebase Auth getUser. Jika kosong, fungsi memakai `CLASSY_ANALYTICS_CREDENTIALS`. Jangan gunakan awalan VITE untuk kredensial server.
- Pastikan `VITE_FIREBASE_API_KEY` sesuai dengan proyek Firebase, metode email/password aktif, dan template reset password serta domain tindakan email benar. Uji di staging dengan fungsi Vercel. Vite saja tidak menjalankan API.
- Aktifkan pembatasan permintaan di edge untuk POST /api/nim-login. Pembatasan lokal berlaku per instans. Jangan rekam isi request di log atau alat pemantauan.
- NIM di kedua kolom memicu tautan reset Firebase ke email akun. Tidak ada sesi sebelum mahasiswa membuat password lalu masuk. Akun dengan password pribadi tetap dapat masuk tanpa reset. Jangan gunakan NIM atau 123456 sebagai password pribadi.
- Skrip provisioning menggunakan password acak untuk akun baru. Akun lama tidak dirotasi. Pastikan akun lama dengan password bawaan direset secara aman sebelum peluncuran. Periksa UID akun lama secara terpisah karena skrip melewati akun yang sudah ada.

## Login cadangan di perangkat

Jika layanan NIM mengembalikan 5xx, aplikasi mencari pasangan NIM dan email yang sudah tersimpan dari profil di browser ini. Firebase tetap memeriksa password. Jika tidak ada kecocokan unik, gunakan email terdaftar. Aktivasi saat layanan bermasalah memakai formulir reset email. Riwayat perangkat tidak boleh dipakai untuk memberikan akses tanpa autentikasi.

Saat npm install, scripts/firebase-runtime.mjs menyesuaikan pemuatan modul jose pada jwks-rsa 4.1.0 untuk lingkungan Vercel. Hapus penyesuaian setelah dependensi mendukung import ESM dan tes cold start lolos tanpa skrip.
