# Kalender pribadi Classy

- Aktifkan Google Calendar API di Google Cloud, lalu buat OAuth client tipe Web application. Daftarkan origin yang dipakai, misalnya https://classy.exars.my.id dan http://127.0.0.1:5173 untuk pengujian. Tambahkan akun penguji jika aplikasi masih dalam mode testing.
- Atur VITE_GOOGLE_CALENDAR_CLIENT_ID pada lingkungan build dan jalankan build ulang. Jangan menaruh client secret di aplikasi. Tanpa ID, ekspor .ics tetap tersedia.
- Di Jadwal → Agenda, pilih pekan, atur pengingat dan buka Google Calendar. Hubungkan Google lalu pilih Izinkan & sinkronkan. Akses calendar.events.owned dipakai untuk mencari dan memperbarui acara Classy di kalender utama. Token digunakan di memori browser selama operasi.
- Waktu mengikuti WIB. Setiap entri pekanan diubah menjadi acara bertanggal untuk pekan yang dipilih. Hanya acara dengan penanda kelas, pekan dan ID jadwal yang sama yang diperbarui. Penghapusan tidak diteruskan. Berkas .ics adalah salinan manual dan tidak ditautkan ke sinkronisasi API.
- Pengingat lokal bekerja saat ruang kelas tersebut terbuka. Setelah mengubah durasi pengingat, sinkronkan kembali pekan terkait agar pengingat di Google ikut berubah.
