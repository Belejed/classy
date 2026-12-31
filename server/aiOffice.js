import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { AggregateField, FieldValue, getFirestore } from 'firebase-admin/firestore';
import { features, validSettings } from '../src/utils/aiOffice.js';

export function officeApp() {
  return getApps().find(app => app.name === 'ai-office') ||
    initializeApp({credential:cert(JSON.parse(process.env.CLASSY_ANALYTICS_CREDENTIALS))}, 'ai-office');
}

export function officeDB(app) {
  return getFirestore(app, 'classy-analytics');
}

function settingsRef(db) {
  return db.collection('ai_office_settings').doc('global');
}

export function readSettings(snapshot) {
  if (!snapshot.exists) return {
    enabled:false, provider:'dots', monthly_requests:0, monthly_idr:0, revision:0,
    permissions:Object.fromEntries(Object.keys(features).map(key=>[key,false]))
  };
  const value = snapshot.data();
  if (!validSettings(value) || value.approval_required !== true ||
      !Number.isSafeInteger(value.revision) || value.revision < 1) throw Error('Invalid AI settings');
  const {enabled, provider, monthly_requests, monthly_idr, permissions, revision} = value;
  return {enabled, provider, monthly_requests, monthly_idr, permissions, revision};
}

export async function getSettings(db) {
  return readSettings(await settingsRef(db).get());
}

export async function saveSettings(db, input, actor) {
  const ref = settingsRef(db);
  const log = db.collection('ai_office_logs').doc();
  return db.runTransaction(async tx => {
    const before = readSettings(await tx.get(ref));
    if (input.revision !== before.revision) return null;
    const {enabled, provider, monthly_requests, monthly_idr, permissions} = input;
    const after = {enabled, provider, monthly_requests, monthly_idr, permissions, revision:before.revision+1};
    const timestamp = FieldValue.serverTimestamp();
    tx.set(ref, {...after, approval_required:true, updated_by:actor, updated_at:timestamp});
    tx.create(log, {actor, kind:'settings', provider, created_at:timestamp, before, after});
    return after;
  });
}

export function monthStart(now = Date.now()) {
  const offset = 7 * 3600000;
  const wib = new Date(now + offset);
  return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), 1) - offset);
}

export async function dashboard(db) {
  const logs = db.collection('ai_office_logs');
  // Only billable/usage events have request_at. Settings changes never count as calls.
  const [settings, totals, history] = await Promise.all([
    getSettings(db),
    logs.where('request_at','>=',monthStart()).aggregate({
      requests:AggregateField.count(), cost_idr:AggregateField.sum('cost_idr')
    }).get(),
    logs.orderBy('created_at','desc').limit(20).get()
  ]);
  const events = history.docs.map(doc=>{
    const {actor,kind,provider,feature,cost_idr,created_at} = doc.data();
    return {id:doc.id,actor,kind,provider,feature,cost_idr,created_at:created_at.toDate().toISOString()};
  });
  return {settings,usage:totals.data(),events};
}
