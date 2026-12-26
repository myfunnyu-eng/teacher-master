/* =====================================================================
 * data.js : 로그인, 세 앱 자료 읽기(읽기 전용), 통합앱 자료 저장
 *  - 원다이어리(one-diary) / 칭찬밭(praise-class2) : 읽기만 함
 *  - 포트폴리오(smart-portfolio-2026) : 읽기 + 통합앱 전용 공간(tm)에 저장
 * ===================================================================== */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, doc, getDoc, getDocFromServer, getDocs, setDoc, collection, collectionGroup, deleteDoc, runTransaction } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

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
/* 칭찬밭은 v1(classroom/main)과 ver2(classroom/v2)가 저장 공간이 따로. classroom/active 의 표시를 보고 정식인 쪽 하나만 읽고 씀.
 * 표시를 확인하지 못하면 짐작하지 않고 오류를 냄 (다른 쪽 기록과 섞이지 않도록) */
let praiseRoot = null;
async function activeRoot(db) { const s = await getDocFromServer(doc(db, 'classroom', 'active')); return s.exists() && s.data().use === 'v2' ? 'v2' : 'main'; }
async function samePraise(db) { if (await activeRoot(db) !== praiseRoot) throw new Error('그 사이 칭찬밭이 교체되었습니다. 통합앱을 새로고침한 뒤 다시 눌러 주세요.'); return praiseRoot; }
const linkName = root => (root === 'v2' ? 'rosterLink-v2' : 'rosterLink');
/** ver2에서 새로 만든 미션 기록은 구분이 모두 '미션'이라, 미션 이름을 붙여 따로 세게 함 */
export const missionCategory = (config, mid, title) => '미션 「' + ((((config || {}).missions || []).find(m => m.id === mid) || {}).name || title || '이름 없음') + '」';
export async function loadPraise() {
  const { db } = FB.praise;
  const root = await activeRoot(db);
  const snap = await getDocs(collection(db, 'classroom', root, 'records'));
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
  students.forEach(s => (s.missionHistory || []).forEach(h => { if (h && h.category === '미션' && h.mid) h.category = missionCategory(config, h.mid, h.title); }));
  praiseRoot = root;
  let link = null; try { const ls = await getDoc(doc(db, 'classroom', linkName(root))); link = ls.exists() ? ls.data() : null; } catch (e) {}
  return { students, config: config || {}, link, ver2: root === 'v2' };
}

/* ---------------- 포트폴리오 읽기 ---------------- */
export async function loadPortfolio() {
  const { db } = FB.hub;
  const [cls, subs, evals, set, ros] = await Promise.all([
    getDocs(collection(db, 'pf_classes')),
    getDocs(collectionGroup(db, 'subs')),
    getDocs(collectionGroup(db, 'evals')),
    getDoc(doc(db, 'pf_settings', 'main')).catch(() => null),
    getDoc(doc(db, 'pf_roster', 'main')).catch(() => null)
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
  const roster = ros && ros.exists() ? (ros.data().students || []) : [];
  const rosterMeta = ros && ros.exists() ? { state: ros.data().state || 'open', closedLabel: ros.data().closedLabel || '', closedAt: ros.data().closedAt || 0, grade: ros.data().grade || '', cls: ros.data().cls || '' } : { state: 'open' };
  return { classes, works, roster, rosterMeta, categories: settings.categories || [], geminiKey: settings.geminiApiKey || '', geminiModel: settings.geminiModel || '' };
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
  demo: false, pre: 'tmdemo:',
  async get(path) {
    if (this.demo) { try { return JSON.parse(localStorage.getItem(this.pre + path) || 'null'); } catch (e) { return null; } }
    const s = await getDoc(doc(FB.hub.db, ...path.split('/')));
    return s.exists() ? s.data() : null;
  },
  async set(path, data) {
    if (this.demo) { localStorage.setItem(this.pre + path, JSON.stringify(data)); return; }
    await setDoc(doc(FB.hub.db, ...path.split('/')), data);
  },
  async del(path) {
    if (this.demo) { localStorage.removeItem(this.pre + path); return; }
    await deleteDoc(doc(FB.hub.db, ...path.split('/')));
  },
  async list(colPath) {
    if (this.demo) {
      const out = {}; const pre = this.pre + colPath + '/';
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.indexOf(pre) === 0 && k.slice(pre.length).indexOf('/') === -1) out[k.slice(pre.length)] = JSON.parse(localStorage.getItem(k)); }
      return out;
    }
    const snap = await getDocs(collection(FB.hub.db, ...colPath.split('/')));
    const out = {}; snap.docs.forEach(d => { out[d.id] = d.data(); }); return out;
  }
};

/* ---------------- 다른 앱 명부 고치기 (선생님이 고른 것만, 명부 칸만) ----------------
 * ops: [{ op: 'add' | 'update' | 'remove', key(그 앱에서의 학생 열쇠), no, name, gender }]
 */
/** 포트폴리오: 학생 제출 화면의 이름 목록 (pf_roster/main) 을 통째로 바꿈 (학년·반·마감 상태 칸은 그대로, extra 로 덧붙일 수 있음) */
export async function writePfRoster(list, extra) {
  const students = list.map(s => ({ no: Number(s.no) || 0, name: String(s.name || '').trim() })).filter(s => s.name).sort((a, b) => a.no - b.no);
  await setDoc(doc(FB.hub.db, 'pf_roster', 'main'), Object.assign({ students, updatedAt: Date.now() }, extra || {}), { merge: true });
  return students;
}
/** 칭찬밭: 학년도 마감(waiting) 상태일 때 새 명부를 보냄 → 칭찬밭을 열면 학생 기록을 비우고 이 명부로 새 학년도를 시작함 */
export async function sendPraiseNewRoster(students, link, year) {
  const list = students.map(s => ({ no: Number(s.no) || 0, name: String(s.name || '').trim(), gender: s.gender || '' })).filter(s => s.name).sort((a, b) => a.no - b.no);
  const out = Object.assign({}, link || {}, { state: 'incoming', students: list, sentAt: Date.now(), year: String(year || '') });
  await setDoc(doc(FB.praise.db, 'classroom', linkName(await samePraise(FB.praise.db))), out);
  return out;
}

/** 칭찬밭: 학생 기록(classroom/<main 또는 v2>/records/student.*)의 이름·번호만 고치거나, 새 학생을 넣거나, 학생 기록을 지움.
 *  지우는 학생의 기록 전체를 돌려줌(통합앱에 백업용) */
export async function writePraiseRoster(ops) {
  const { db } = FB.praise;
  const root = await samePraise(db);
  const recRef = (key, k) => doc(db, 'classroom', root, 'records', key + '.' + k);
  const snap = await getDocs(collection(db, 'classroom', root, 'records'));
  const groups = new Map();
  snap.docs.forEach(d => { const v = d.data(); if (!groups.has(v.key)) groups.set(v.key, []); groups.get(v.key).push(v); });
  const byId = new Map(); let maxOrder = 0, sample = null;
  groups.forEach((parts, key) => {
    if (key === 'config') return;
    parts.sort((a, b) => a.k - b.k); maxOrder = Math.max(maxOrder, Number(parts[0].order) || 0);
    if (key.indexOf('student.') !== 0) return;
    try { const o = JSON.parse(parts.map(p => p.data).join('')); byId.set(String(o.id), { key, n: parts.length, order: parts[0].order }); if (!sample) sample = o; } catch (e) {}
  });
  const split = t => { const out = []; for (let i = 0; i < t.length; i += 200000) out.push(t.slice(i, i + 200000)); return out.length ? out : ['']; };
  const removed = [];
  await runTransaction(db, async tx => {
    const plans = [];
    for (const o of ops) {
      if (o.op === 'add') { plans.push({ o }); continue; }
      const cur = byId.get(String(o.key)); if (!cur) throw new Error('칭찬밭에서 학생을 찾지 못했습니다: ' + o.name);
      const parts = [];
      for (let k = 0; k < cur.n; k++) { const s = await tx.get(recRef(cur.key, k)); if (!s.exists()) throw new Error('칭찬밭 자료가 그 사이 바뀌었습니다. [자료 새로 읽기] 뒤 다시 해 주세요.'); parts.push(s.data()); }
      plans.push({ o, cur, obj: JSON.parse(parts.map(p => p.data).join('')), rev: Number(parts[0].rev) || 0, n: parts.length });
    }
    let order = maxOrder;
    for (const pl of plans) {
      const o = pl.o;
      if (o.op === 'remove') { removed.push(pl.obj); for (let k = 0; k < pl.n; k++) tx.delete(recRef(pl.cur.key, k)); continue; }
      let obj, key, ord, rev;
      if (o.op === 'add') {
        const id = Date.now() + Math.floor(Math.random() * 1000);
        obj = { id, name: o.name, gender: o.gender || '', grade: sample ? sample.grade || '' : '', cls: sample ? sample.cls || '' : '', num: String(o.no || ''), speechCount: 0, roleDailyCheck: {}, morningDailyCheck: {}, angelCount: 0, coupons: {}, assignedRole1: '', assignedRole2: '', initialBoardLevel: 0, zeroWasteDailyCheck: {}, angelReasons: [], drawCountUsed: 0, homeworkCheck: {}, auto1DailyCheck: {}, auto2DailyCheck: {}, redCardCount: 0, redCardReasons: [], accumulatedPoints: 0, missionHistory: [], totalPraise: 0, totalRed: 0, rewardGauge: 0 };
        key = 'student.' + encodeURIComponent(String(id)); ord = ++order; rev = 1;
      } else {
        obj = Object.assign(pl.obj, { name: o.name, num: String(o.no || '') }); if (o.gender) obj.gender = o.gender;
        key = pl.cur.key; ord = pl.cur.order; rev = pl.rev + 1;
      }
      const parts = split(JSON.stringify(obj));
      parts.forEach((data, k) => tx.set(recRef(key, k), { key, k, n: parts.length, order: ord, rev, data }));
      if (pl.n) for (let k = parts.length; k < pl.n; k++) tx.delete(recRef(key, k));
    }
  });
  return removed;
}

/** 원다이어리: 학생명부 표의 번호·이름·성별 칸만 고치고, 새 학생 줄을 넣거나, 학생 줄을 지움 (다른 칸·다른 표는 그대로) */
export async function writeDiaryRoster(ops) {
  const { db, auth } = FB.diary; const uid = auth.currentUser.uid;
  const metaRef = doc(db, 'users', uid, 'book', 'meta'), cref = id => doc(db, 'users', uid, 'chunks', id);
  const rid = () => { const a = '0123456789abcdefghijklmnopqrstuvwxyz', r = crypto.getRandomValues(new Uint8Array(24)); let s = ''; r.forEach(x => { s += a[x % 36]; }); return s; };
  await runTransaction(db, async tx => {
    const ms = await tx.get(metaRef); if (!ms.exists()) throw new Error('원다이어리 자료를 찾지 못했습니다.');
    const meta = ms.data(), si = (meta.sheets || []).findIndex(s => s.name === '학생명부');
    if (si < 0) throw new Error('원다이어리에 학생명부 표가 없습니다.');
    const sh = meta.sheets[si], rows = [];
    for (const id of sh.chunks) { const c = await tx.get(cref(id)); if (!c.exists()) throw new Error('원다이어리 자료 일부를 읽지 못했습니다. 다시 해 주세요.'); JSON.parse(c.data().d).forEach(r => rows.push(r)); }
    const out = applyRosterOps(rows, ops);
    const chunks = [], part = []; let size = 0;
    out.forEach(r => { const t = JSON.stringify(r); if (part.length && size + t.length > 200000) { chunks.push('[' + part.join(',') + ']'); part.length = 0; size = 0; } part.push(t); size += t.length + 1; });
    if (part.length) chunks.push('[' + part.join(',') + ']');
    const ids = chunks.map(() => rid());
    ids.forEach((id, i) => tx.set(cref(id), { d: chunks[i] }));
    const sheets = meta.sheets.map((s, j) => j === si ? Object.assign({}, s, { chunks: ids, maxR: Math.max(Number(s.maxR) || 1000, out.length) }) : s);
    tx.set(metaRef, Object.assign({}, meta, { rev: (Number(meta.rev) || 0) + 1, updatedAt: new Date().toISOString(), sheets }));
    const keep = new Set(); sheets.forEach(s => (s.chunks || []).forEach(c => keep.add(c))); (meta.props || []).forEach(c => keep.add(c)); (meta.queue || []).forEach(c => keep.add(c));
    sh.chunks.filter(c => !keep.has(c)).forEach(c => tx.delete(cref(c)));
  });
}
/** 학생명부 표의 줄(저장 형식 그대로: 배열 또는 {v,f,b})에 바꾸기를 적용 — 시험하기 쉽게 따로 둠 */
export function applyRosterOps(rows, ops) {
  const V = r => (Array.isArray(r) ? r : ((r && r.v) || []));
  const put = (r, v) => (Array.isArray(r) ? v : Object.assign({}, r, { v }));
  const h = V(rows[0] || []).map(x => String(x === null || x === undefined ? '' : x));
  const col = re => h.findIndex(x => re.test(x));
  const cNo = col(/번호/), cName = col(/이름|성명/), cG = col(/성별/), cGr = col(/학년/), cCl = col(/^반$/);
  if (cName < 0) throw new Error('원다이어리 학생명부 첫 줄에 "이름" 칸이 없습니다.');
  const key = v => String(v || '').replace(/\d+\s*번/g, '').replace(/[^가-힣A-Za-z]/g, '');
  const find = k => rows.findIndex((r, i) => i > 0 && key(V(r)[cName]) === key(k));
  let out = rows.slice(); const drop = new Set();
  ops.forEach(o => {
    if (o.op === 'add') {
      const first = V(out[1] || []), v = new Array(Math.max(h.length, cName + 1)).fill('');
      if (cGr >= 0) v[cGr] = first[cGr] === undefined ? '' : first[cGr];
      if (cCl >= 0) v[cCl] = first[cCl] === undefined ? '' : first[cCl];
      if (cNo >= 0) v[cNo] = Number(o.no) || ''; v[cName] = o.name; if (cG >= 0) v[cG] = o.gender || '';
      while (v.length && v[v.length - 1] === '') v.pop();
      out.push(v); return;
    }
    const i = find(o.key); if (i < 0) throw new Error('원다이어리 학생명부에서 찾지 못했습니다: ' + o.key);
    if (o.op === 'remove') { drop.add(i); return; }
    const v = V(out[i]).slice(); while (v.length <= Math.max(cName, cNo, cG)) v.push('');
    if (cNo >= 0) v[cNo] = Number(o.no) || v[cNo]; v[cName] = o.name; if (cG >= 0 && o.gender) v[cG] = o.gender;
    out[i] = put(out[i], v);
  });
  out = out.filter((r, i) => !drop.has(i));
  // 번호 순서로 (첫 줄 제목은 그대로)
  if (cNo >= 0) { const body = out.slice(1); body.sort((a, b) => (Number(V(a)[cNo]) || 999) - (Number(V(b)[cNo]) || 999)); out = [out[0]].concat(body); }
  return out;
}
