import {auth} from '../firebase.js';

export async function classRequest(path, payload) {
  const user = auth.currentUser;
  if (!user) throw Error('Silakan masuk kembali.');
  const classRead = path === '/api/class-data' && !payload.action;
  const token = await user.getIdToken().catch(error => {
    if (classRead && error.code === 'auth/network-request-failed') {
      throw Object.assign(Error('Koneksi ke Classy terputus.'), {code:'class-network'});
    }
    throw error;
  });
  const request = fetch(path, {
    method:'POST',
    headers:{'Content-Type':'application/json', Authorization:'Bearer ' + token},
    body:JSON.stringify(payload)
  });
  if (!classRead) return request;
  return request.catch(error => {
    if (error instanceof TypeError) {
      throw Object.assign(Error('Koneksi ke Classy terputus.'), {code:'class-network'});
    }
    throw error;
  });
}

export async function classWrite(classId, semester, action, payload = {}) {
  const response = await classRequest('/api/class-data', {...payload,classId,semester,action});
  const data = await response.json();
  if (!response.ok) {
    if (typeof data.error === 'string') throw Error(data.error);
    throw Error('Gagal menyimpan. Periksa koneksi dan akses kelas.');
  }
  return data.result;
}
