import {createPrivateKey} from 'node:crypto';

export function drivePrivateKey(value) {
  let key = value?.trim();
  if (!key) throw new Error('GOOGLE_PRIVATE_KEY belum tersedia.');
  try {
    if (key.startsWith('{')) key = JSON.parse(key).private_key;
    if (key.startsWith('"') && key.endsWith('"')) key = key.slice(1,-1);
    if (key.startsWith("'") && key.endsWith("'")) key = key.slice(1,-1);
    key = key.replace(/(?:\\+r)?\\+n/g, '\n').trim();
    const pem = key.match(/^-----BEGIN PRIVATE KEY-----([\s\S]+)-----END PRIVATE KEY-----$/);
    if (!pem) throw new Error();
    const body = pem[1].replace(/\s/g, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body)) throw new Error();
    const normalized = ['-----BEGIN PRIVATE KEY-----', ...body.match(/.{1,64}/g), '-----END PRIVATE KEY-----'].join('\n');
    if (createPrivateKey(normalized).asymmetricKeyType !== 'rsa') throw new Error();
    return normalized;
  } catch {
    throw new Error('Format GOOGLE_PRIVATE_KEY tidak valid. Gunakan private_key dari JSON akun layanan Google.');
  }
}
