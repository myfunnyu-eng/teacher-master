/* =====================================================================
 * data.js : 로그인, 세 앱 자료 읽기(읽기 전용), 통합앱 자료 저장
 *  - 원다이어리(one-diary) / 칭찬밭(praise-class2) : 읽기만 함
 *  - 포트폴리오(smart-portfolio-2026) : 읽기 + 통합앱 전용 공간(tm)에 저장
 * ===================================================================== */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, doc, getDoc, getDocs, setDoc, collection, collectionGroup, deleteDoc } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const CFG = window.TM_CONFIG;
const TOKEN_KEY = 'tm_gtoken';

export const FB = {};
export function initFirebase() {
  for (const k of ['hub', 'diary', 'praise']) {
    const app = initializeApp(CFG[k], k === 'hub' ? undefined : k);
    FB[k] = { app, auth: getAuth(app), db: getFirestore(app) };
    FB[k].auth.languageCode = 'ko';
  }
}

function provider(hint) {
  const p = new GoogleAuthProvider();
  p.setCustomParameters(hint ? { login_hint: hint } : { prompt: 'select_account' });
  return p;
}
function keepToken(result) {
  const c = GoogleAuthProvider.credentialFromResult(result);
  if (c && c.accessToken) try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ t: c.accessToken, exp: Date.now() + 50 * 60000 })); } catch (e) {}
}
function token() {
  try { const o = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null'); return o && o.exp > Date.now() ? o.t : null; } catch (e) { return null; }
}

export async function hubUser() { await FB.hub.auth.authStateReady(); return FB.hub.auth.currentUser; }
export async function loginHub() { const r = await signInWithPopup(FB.hub.auth, provider()); keepToken(r); return r.user; }
export async function logoutAll() {
  try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) {}
  for (const k of ['hub', 'diary', 'praise']) await signOut(FB[k].auth).catch(() => {});
}

/** 원다이어리·칭찬밭 연결 상태: 이미 로그인 상태면 true. 아니면 로그인 토큰 재사용 → 안 되면 팝업(사용자 클릭 필요) */
export async function isConnected(k) { await FB[k].auth.authStateReady(); return !!FB[k].auth.currentUser; }
export async function connectSource(k, allowPopup) {
  const a = FB[k].auth;
  await a.authStateReady();
  const hubEmail = FB.hub.auth.currentUser && FB.hub.auth.currentUser.email;
  if (a.currentUser && (!hubEmail || a.currentUser.email === hubEmail)) return true;
  const t = token();
  if (t) {
    try { await signInWithCredential(a, GoogleAuthProvider.credential(null, t)); return true; } catch (e) { console.warn(k, '토큰 재사용 실패', e.code || e.message); }
  }
  if (!allowPopup) return false;
  const r = await signInWithPopup(a, provider(hubEmail)); keepToken(r);
  return true;
}

/* ---------------- 원다이어리 읽기 ---------------- */
const DIARY_SHEETS = ['학생명부', '관찰일지_DB', '출결_DB', '학교행사', 'AI평가_DB', '설정_DB', '주간/일일기록_DB', '범용기록_DB', '교무메모_DB', '알림장_DB'];
function dVal(v) {
  if (v && typeof v === 'object' && v.$d) return String(v.$d).slice(0, 10);
  return v === null || v === undefined ? '' : v;
}
export async function loadDiary() {
  const { db, auth } = FB.diary;
  const uid = auth.currentUser.uid;
  const ms = await getDoc(doc(db, 'users', uid, 'book', 'meta'));
  if (!ms.exists()) return { sheets: {}, settings: {}, empty: true };
  const meta = ms.data();
  const sheets = {};
  await Promise.all((meta.sheets || []).filter(s => DIARY_SHEETS.includes(s.name)).map(async s => {
    const parts = await Promise.all((s.chunks || []).map(id => getDoc(doc(db, 'users', uid, 'chunks', id))));
    const rows = [];
    parts.forEach(p => { if (p.exists()) JSON.parse(p.data().d).forEach(r => rows.push((Array.isArray(r) ? r : (r.v || [])).map(dVal))); });
    sheets[s.name] = rows;
  }));
  const settings = {};
  (sheets['설정_DB'] || []).slice(1).forEach(r => { if (r[0]) settings[String(r[0])] = r[1]; });
  return { sheets, settings, rev: meta.rev, updatedAt: meta.updatedAt };
}

/* ---------------- 칭찬밭 읽기 ---------------- */
export async function loadPraise() {
  const { db } = FB.praise;
  const snap = await getDocs(collection(db, 'classroom', 'main', 'records'));
  const groups = new Map();
  snap.docs.forEach(d => { const v = d.data(); if (!groups.has(v.key)) groups.set(v.key, []); groups.get(v.key).push(v); });
  const students = []; let config = null;
  groups.forEach((parts, key) => {
    parts.sort((a, b) => a.k - b.k);
    let obj; try { obj = JSON.parse(parts.map(p => p.data).join('')); } catch (e) { return; }
    if (key === 'config') config = obj;
    else if (key.indexOf('student.') === 0 && obj && obj.id) students.push(Object.assign(obj, { _order: parts[0].order }));
  });
  students.sort((a, b) => a._order - b._order);
  return { students, config: config || {} };
}

/* ---------------- 포트폴리오 읽기 ---------------- */
export async function loadPortfolio() {
  const { db } = FB.hub;
  const [cls, subs, evals, set] = await Promise.all([
    getDocs(collection(db, 'pf_classes')),
    getDocs(collectionGroup(db, 'subs')),
    getDocs(collectionGroup(db, 'evals')),
    getDoc(doc(db, 'pf_settings', 'main')).catch(() => null)
  ]);
  const evalMap = new Map(evals.docs.map(d => [d.id, d.data().text || '']));
  const classes = cls.docs.map(d => Object.assign({ id: d.id }, d.data()));
  const byId = new Map(classes.map(c => [c.id, c]));
  const works = subs.docs.map(d => {
    const s = d.data(), cid = d.ref.parent.parent.id, c = byId.get(cid) || {};
    return { id: d.id, cid, name: s.name || '', comment: s.comment || '', photos: s.photos || [], createdAt: s.createdAt || 0, ts: s.ts || '',
      compliments: s.compliments || [], eval: evalMap.get(d.id) || '', date: c.date || '', title: c.title || '', subject: c.subject || '', category: c.category || '' };
  });
  const settings = set && set.exists() ? set.data() : {};
  return { classes, works, categories: settings.categories || [], geminiKey: settings.geminiApiKey || '', geminiModel: settings.geminiModel || '' };
}

const photoCache = new Map();
export async function photoSrc(ref) {
  if (!ref) return '';
  if (!/^fs:/.test(ref)) return ref;
  if (photoCache.has(ref)) return photoCache.get(ref);
  const s = await getDoc(doc(FB.hub.db, 'pf_photos', ref.slice(3))).catch(() => null);
  const v = s && s.exists() ? s.data().data : '';
  photoCache.set(ref, v);
  return v;
}

/* ---------------- 통합앱 저장 공간 (tm) ---------------- */
// tm/settings , tm/y{학년도} (명부), tm/y{학년도}/drafts/{학생ID}, tm/bank_{종류}
export const store = {
  demo: false,
  async get(path) {
    if (this.demo) { try { return JSON.parse(localStorage.getItem('tmdemo:' + path) || 'null'); } catch (e) { return null; } }
    const s = await getDoc(doc(FB.hub.db, ...path.split('/')));
    return s.exists() ? s.data() : null;
  },
  async set(path, data) {
    if (this.demo) { localStorage.setItem('tmdemo:' + path, JSON.stringify(data)); return; }
    await setDoc(doc(FB.hub.db, ...path.split('/')), data);
  },
  async del(path) {
    if (this.demo) { localStorage.removeItem('tmdemo:' + path); return; }
    await deleteDoc(doc(FB.hub.db, ...path.split('/')));
  },
  async list(colPath) {
    if (this.demo) {
      const out = {}; const pre = 'tmdemo:' + colPath + '/';
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.indexOf(pre) === 0 && k.slice(pre.length).indexOf('/') === -1) out[k.slice(pre.length)] = JSON.parse(localStorage.getItem(k)); }
      return out;
    }
    const snap = await getDocs(collection(FB.hub.db, ...colPath.split('/')));
    const out = {}; snap.docs.forEach(d => { out[d.id] = d.data(); }); return out;
  }
};
