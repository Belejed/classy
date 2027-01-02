# Analitik kelas

## Penyimpanan

Server memilih satu sumber data untuk membaca laporan dan mencatat aktivitas.

- Jika `CLASSY_ANALYTICS_CREDENTIALS` tersedia, server menggunakan database Firestore `classy-analytics` di proyek yang sama dan jalur lama `classes/{classId}/usage`. Terapkan `analytics.rules` di database ini.
- Jika kredensial khusus kosong, server memakai `CLASSY_LOGIN_CREDENTIALS` dan koleksi privat `classAnalytics/{classId}/usage` di Firestore utama. Aturan `firestore.rules` menutup akses langsung dari browser. Jalur ini memakai kuota baca dan tulis Firestore utama.

Simpan kredensial JSON hanya di server. Akun layanan perlu izin verifikasi Auth, baca keanggotaan kelas, serta baca dan tulis aktivitas. Pertahankan konfigurasi penyimpanan saat memperbarui aplikasi agar riwayat tetap terbaca. Perubahan konfigurasi tidak memindahkan dokumen lama.

Setiap dokumen harian memiliki kolom `expiresAt`. Aktifkan kebijakan TTL pada kolom ini di grup koleksi `usage` pada database yang dipilih untuk menghapus data kedaluwarsa secara otomatis. Laporan menampilkan maksimal 30 hari WIB.

## Pemakaian

Pencatatan dimulai ketika anggota membuka kelas. Durasi dihitung saat tab fokus dan pengguna masih aktif dalam satu menit terakhir. Informasi pencatatan tersedia di halaman masuk. Riwayat sebelum pencatatan aktif tidak tersedia.

Hanya Komti dan Wakomti yang disetujui dalam kelas yang dapat membuka **Kelola Kelas → Analitik Kelas**. Server memeriksa identitas Firebase, status kelas, dan peran setiap kali laporan diminta. Anggota yang keluar tidak muncul dalam laporan. Waktu aktif merupakan perkiraan dan tidak cocok untuk bukti kehadiran.
