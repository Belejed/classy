// Tambahkan rilis terbaru di urutan pertama. Nomor versi dipakai untuk menandai rilis yang sudah dibaca.
export const CHANGELOG = [
  {
    version: 'v2.7.0',
    releaseDate: '2027-01-02',
    title: 'Pengumpulan tugas kembali dibuka',
    changes: [
      ['Tugas individu dan kelompok', 'Kamu bisa mengumpulkan berkas atau tautan, mengirim revisi, dan menarik pengumpulan. Untuk tugas yang dikumpulkan di kelas, kamu bisa menandainya selesai.'],
      ['Revisi tersimpan', 'Classy menyimpan versi sebelumnya. Kalau pengumpulan berubah saat kamu membuka formulir, muat ulang tugas sebelum mengirim lagi.'],
      ['Semester aktif', 'Cek pilihan semester di kelas. Kamu bisa melihat tugas semester lalu dan mengumpulkan tugas di semester yang aktif.'],
      ['Akses kelas', 'Classy memeriksa keanggotaan sebelum membuka data kelas, mengunggah ke Drive, atau mengirim email kelas.']
    ]
  },
  {
    version: 'v2.6.0',
    releaseDate: '2026-09-14',
    title: 'Peran pengurus dan pengelolaan anggota',
    changes: [
      ['Pembagian peran', 'Wakil Komti dapat mengelola jadwal, tugas, pengumuman, dan materi. Kepala Divisi bisa menambahkan tugas dan materi.'],
      ['Daftar anggota', 'Filter anggota berdasarkan peran, salin email atau nomor WhatsApp, dan ekspor rekap kelas.'],
      ['Bantuan kata sandi', 'Komti dan Wakil Komti bisa membantu anggota meminta tautan ganti kata sandi lewat email.'],
      ['Panggung Suara Kelas', 'Sesi suara dipisahkan per perangkat agar laptop dan HP bisa bergabung bersamaan.'],
      ['Berkas tugas', 'Anggota kelompok bisa membuka berkas yang dikumpulkan lewat tombol “Buka di Google Drive”.'],
      ['Rincian tugas', 'Tombol yang muncul dua kali di bagian atas rincian tugas sudah dirapikan.']
    ]
  },
  {
    version: 'v2.5.0',
    releaseDate: '2026-09-14',
    title: 'Diskusi suara di kelas',
    changes: [
      ['Giliran bicara', 'Peserta bisa mengangkat tangan untuk meminta giliran. Moderator dapat memilih siapa yang berbicara di panggung.']
    ]
  }
];

export const CURRENT_CHANGELOG = CHANGELOG[0];

const seenKey = uid => `classy_changelog_seen_version_${uid}`;

export function shouldShowChangelogAuto(uid) {
  if (!uid || typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(seenKey(uid)) !== CURRENT_CHANGELOG.version;
  } catch {
    return false;
  }
}

export function markChangelogSeen(uid) {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(seenKey(uid), CURRENT_CHANGELOG.version);
  } catch {
    // Riwayat tetap tersedia lewat profil saat penyimpanan perangkat dibatasi.
  }
}
