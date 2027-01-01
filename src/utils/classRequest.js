import {auth} from '../firebase.js';

export async function classRequest(path, payload) {
  const user = auth.currentUser;
  if (!user) throw Error('Silakan masuk kembali.');
  const token = await user.getIdToken();
  return fetch(path, {
    method:'POST',
    headers:{'Content-Type':'application/json', Authorization:'Bearer ' + token},
    body:JSON.stringify(payload)
  });
}
