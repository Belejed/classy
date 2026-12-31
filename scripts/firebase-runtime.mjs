// jwks-rsa 4.1.0 loads ESM-only jose via require(). Vercel's CJS loader
// rejects that on cold start. Keep the same package and load it via import()
// inside its async function until upstream ships a compatible entry point.
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
const require=createRequire(import.meta.url);
const adminRequire=createRequire(require.resolve('firebase-admin/auth'));
const file=join(dirname(adminRequire.resolve('jwks-rsa')),'utils.js');
const source=await readFile(file,'utf8');
const cjs="const jose = require('jose');";
const fn='async function retrieveSigningKeys(jwks) {';
if (source.includes(cjs)) {
  if(!source.includes(fn)) throw Error('Review jwks-rsa compatibility before building.');
  await writeFile(file,source.replace(cjs,'').replace(fn,fn+"\n  const jose = await import('jose');"));
}
// Firebase uses JwksClient, never Passport. Delay loading that optional
// integration until its export is accessed.
const entry=adminRequire.resolve('jwks-rsa');
const index=await readFile(entry,'utf8');
const eager="const { passportJwtSecret } = require('./integrations/passport');";
const assign='module.exports.passportJwtSecret = passportJwtSecret;';
if(index.includes(eager) && index.includes(assign)) {
  await writeFile(entry,index.replace(eager,'').replace(assign,
    "Object.defineProperty(module.exports,'passportJwtSecret',{enumerable:true,get:()=>require('./integrations/passport').passportJwtSecret});"));
}
