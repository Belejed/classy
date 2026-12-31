import { google } from 'googleapis';

export const featureKeys = ['tasks','schedule','drive','summaries','exam_prep','reports'];
export const defaults = () => ({ enabled:false, provider:'dots', approvalRequired:true, permissions:Object.fromEntries(featureKeys.map(k=>[k,false])) });

async function client() {
  const project = process.env.AI_FIREBASE_PROJECT_ID;
  const credentials = JSON.parse(process.env.AI_FIREBASE_SERVICE_ACCOUNT_JSON || '{}');
  if (!project || credentials.project_id !== project || !credentials.client_email || !credentials.private_key) throw new Error('not_configured');
  const auth = new google.auth.GoogleAuth({ credentials, scopes:['https://www.googleapis.com/auth/datastore'] });
  return { api:google.firestore({version:'v1',auth}), name:'projects/'+project+'/databases/(default)/documents/aiOfficePrivate/settings' };
}

export async function readSettings() {
  const {api,name} = await client();
  try {
    const {data} = await api.projects.databases.documents.get({name});
    const raw = JSON.parse(data.fields?.config?.stringValue || '{}');
    return normalize(raw);
  } catch(e) {
    if (e.code === 404 || e.response?.status === 404) return defaults();
    throw e;
  }
}

export function normalize(raw) {
  return { enabled:raw.enabled === true, provider:'dots', approvalRequired:true,
    permissions:Object.fromEntries(featureKeys.map(k=>[k,raw.permissions?.[k] === true])) };
}

export async function saveSettings(raw) {
  const config = normalize(raw);
  const {api,name} = await client();
  await api.projects.databases.documents.patch({name,requestBody:{fields:{config:{stringValue:JSON.stringify(config)}}}});
  return config;
}
