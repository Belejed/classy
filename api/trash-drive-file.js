// Bulk moves lack a verified file-to-member binding. Preserve the original files.
export default function handler(req, res) {
  res.setHeader('Cache-Control','no-store');
  return res.status(403).json({error:'Pemindahan berkas Drive dinonaktifkan sementara.'});
}
