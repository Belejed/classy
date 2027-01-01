# AI Office

AI Office menggunakan Firebase Auth dan database Firestore bernama `classy-analytics` di proyek Classy. Ikuti [konfigurasi analitik](ANALYTICS.md) untuk database ini dan pastikan `analytics.rules` aktif hanya di sana. Aturan itu menolak akses langsung dari aplikasi pengguna. Jangan terapkan aturan tersebut di database kelas.

Server menggunakan `CLASSY_ANALYTICS_CREDENTIALS`. Endpoint admin memverifikasi token Firebase, status pencabutan token, dan email terverifikasi dalam daftar Superadmin. Gateway status juga membutuhkan `AI_OFFICE_GATEWAY_TOKEN` minimal 32 karakter. Simpan keduanya sebagai rahasia server.

Pengaturan awal nonaktif. Saat pertama kali disimpan, transaksi membuat dokumen `ai_office_settings/global` dan entri audit di `ai_office_logs`. Jika versi berubah, muat ulang panel sebelum menyimpan. Tidak perlu menjalankan SQL. Data lama di Supabase, jika ada, tidak disalin atau dihapus.

## Draf tugas dari pesan dosen

Di Tugas → Tambah tugas → Isi dari pesan dosen, PJ bisa memilih Susun di perangkat. Mode ini menggunakan aturan teks lokal dan tidak memanggil penyedia AI. Kata seperti “Jumat depan” dibiarkan untuk dikonfirmasi. Jumlah anggota, format dan tujuan Drive masuk ke petunjuk tugas. Mahasiswa tetap memakai alur pengumpulan Classy. Publikasi memerlukan konfirmasi PJ di tahap Periksa.

Untuk merapikan judul dan deskripsi dengan OpenAI, siapkan variabel server OPENAI_API_KEY dan AI_TASK_RESERVE_IDR (bilangan bulat positif), lalu di Superadmin → AI Office pilih OpenAI, aktifkan Kelola tugas, isi kedua batas bulanan dan simpan. Pastikan akun layanan di atas juga bisa membaca workspaces pada Firestore default. Gunakan batas biaya pada akun penyedia sesuai kebutuhan.

POST /api/ai-task-draft memeriksa token Firebase, izin kelas, persetujuan pengiriman dan pengaturan. Hanya teks yang ditempel (maksimal 3.000 karakter) yang dikirim ke gpt-4.1-mini. Hapus informasi pribadi sebelum mengirim. Isi pesan asli tersedia untuk pemeriksaan di wizard. Saat menggunakan mode lokal, pesan asli juga menjadi deskripsi awal yang dapat disunting sebelum diterbitkan.

Setiap percobaan yang diizinkan dicatat sekali dalam ai_office_logs tanpa isi pesan. Transaksi ai_office_usage mereservasi nominal tetap AI_TASK_RESERVE_IDR per permintaan sejak awal bulan WIB, termasuk saat penyedia gagal. Angka panel adalah estimasi. Sesuaikan nominal dengan harga model dan kurs. Penghitung ini berlaku untuk endpoint draf tugas. Gateway status eksternal tetap hanya melayani status.
