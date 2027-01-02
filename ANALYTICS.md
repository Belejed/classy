# Analitik kelas

## Penyimpanan

Analitik aktif hanya saat server memiliki `CLASSY_ANALYTICS_CREDENTIALS` untuk database terpisah `classy-analytics`. Terapkan `analytics.rules` pada database tersebut. Data aktivitas disimpan di `classes/{classId}/usage`. Verifikasi keanggotaan tetap membaca kelas di database utama.

Saat kredensial khusus kosong, aplikasi menghentikan pencatatan dan laporan sebelum membaca Firestore. Riwayat lama di `classAnalytics/{classId}/usage` di database utama tetap tersimpan. Server tidak menyalin atau menghapusnya.

Simpan kredensial JSON hanya di server. Akun layanan perlu izin verifikasi Auth, baca keanggotaan kelas, serta baca dan tulis aktivitas. Pertahankan konfigurasi penyimpanan saat memperbarui aplikasi agar riwayat tetap terbaca. Perubahan konfigurasi tidak memindahkan dokumen lama.

Setiap dokumen harian memiliki kolom `expiresAt`. Aktifkan kebijakan TTL pada kolom ini di grup koleksi `usage` pada database yang dipilih untuk menghapus data kedaluwarsa secara otomatis. Laporan menampilkan maksimal 30 hari WIB.

## Pemakaian

Pencatatan dimulai ketika anggota membuka kelas. Durasi dihitung saat tab fokus dan pengguna masih aktif dalam satu menit terakhir. Informasi pencatatan tersedia di halaman masuk. Riwayat sebelum pencatatan aktif tidak tersedia.

Hanya Komti dan Wakomti yang disetujui dalam kelas yang dapat membuka **Kelola Kelas → Analitik Kelas**. Server memeriksa identitas Firebase, status kelas, dan peran setiap kali laporan diminta. Anggota yang keluar tidak muncul dalam laporan. Waktu aktif merupakan perkiraan dan tidak cocok untuk bukti kehadiran.
