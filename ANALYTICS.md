# Analitik kelas

## Konfigurasi sebelum aktivasi

1. Verifikasi aturan database utama untuk workspaces. Pengguna biasa tidak boleh dapat mengubah peran atau status persetujuan sendiri. API memeriksa anggota berdasarkan UID Firebase pada setiap permintaan. Jangan aktifkan jika data keanggotaan belum dapat dipercaya.
2. Buat database Firestore Native terpisah bernama `classy-analytics` di proyek Firebase yang sama. Terapkan `analytics.rules` hanya di database baru tersebut. Jangan mengganti aturan database utama. Aktifkan TTL untuk `expiresAt` pada grup koleksi `usage`. Penghapusan oleh TTL dapat tertunda.
3. Atur `CLASSY_ANALYTICS_CREDENTIALS` sebagai secret server berisi JSON service account Firebase. Batasi izinnya untuk membaca pengguna Auth dan keanggotaan database utama serta membaca dan menulis database analitik. Jangan gunakan prefiks VITE atau menyimpan kunci ke Git. Tanpa konfigurasi ini API mengembalikan 503.
4. Uji dahulu di staging dengan akun Komti, Wakomti, mahasiswa, dan kelas berbeda. Pastikan pembacaan langsung database analitik ditolak dan perubahan peran berlaku saat laporan dimuat ulang.

## Pemakaian

Berbagi aktivitas wajib untuk masuk ke ruang kelas di aplikasi. Pilihan aktif sebelumnya tetap berlaku per akun, kelas, dan perangkat. Jika belum aktif, anggota dapat memilih Aktifkan dan masuk atau kembali ke lobi tanpa memulai pencatatan. Laporan di Kelola Kelas → Analitik Kelas menampilkan maksimal 30 hari kalender WIB. Laporan tidak memuat anggota yang sudah keluar. Durasi berdasarkan tab yang fokus dan interaksi terakhir. Pengukuran bersifat perkiraan, tidak cocok sebagai bukti kehadiran. Aktivitas sebelum fitur aktif tidak tersedia.
