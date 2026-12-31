# AI Office

AI Office menggunakan Firebase Auth dan database Firestore bernama `classy-analytics` di proyek Classy. Ikuti [konfigurasi analitik](ANALYTICS.md) untuk database ini dan pastikan `analytics.rules` aktif hanya di sana. Aturan itu menolak akses langsung dari aplikasi pengguna. Jangan terapkan aturan tersebut di database kelas.

Server menggunakan `CLASSY_ANALYTICS_CREDENTIALS`. Endpoint admin memverifikasi token Firebase, status pencabutan token, dan email terverifikasi dalam daftar Superadmin. Gateway status juga membutuhkan `AI_OFFICE_GATEWAY_TOKEN` minimal 32 karakter. Simpan keduanya sebagai rahasia server.

Pengaturan awal nonaktif. Saat pertama kali disimpan, transaksi membuat dokumen `ai_office_settings/global` dan entri audit di `ai_office_logs`. Jika versi berubah, muat ulang panel sebelum menyimpan. Tidak perlu menjalankan SQL. Data lama di Supabase, jika ada, tidak disalin atau dihapus.

Panel menampilkan 20 aktivitas terakhir. Saat integrasi model ditambahkan, catat setiap panggilan sekali dengan kind=request, request_at dan created_at berupa timestamp server, cost_idr berupa angka rupiah, actor, provider, dan feature. Jangan simpan isi prompt atau kunci API. Total bulanan menggunakan request_at sejak awal bulan WIB. Sebelum mengaktifkan panggilan model, implementasikan pemeriksaan izin, persetujuan dan batas penggunaan di server. Gateway saat ini hanya melayani status.
