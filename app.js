/* =====================================================================
 * app.js : 화면 (트리 메뉴 · 기초데이터 · 앱별 방 · 연말 종합)
 * ===================================================================== */
import { initFirebase, hubUser, loginHub, logoutAll, isConnected, connectSource, loadDiary, loadPraise, loadPortfolio, photoSrc, store, writePfRoster, writePraiseRoster, writeDiaryRoster, applyRosterOps, sendPraiseNewRoster } from './data.js';
import * as FL from './flow.js';
import { M, SUBJECTS, nameKey, ymd, yearRange, inYear, autoRoster, sourceRoster, autoLink, guessStudent, findStudent, unmatchedNames, schoolEvents, lessonsBySubject, attendanceOf, absentOn, praiseOf, collect, evidenceList, recordGaps, redStats, demoData, parsePlanTsv, plansFor, covered, parseCurriculum, unitsFor, currDate, transferOf, memoTransfer, beforeTransfer, monthOrder, parseGradeSheets, xlCovered, splitCounsel, noticeFor, flowOn, splitNo } from './model.js';
import * as AI from './ai.js';
import * as DY from './daily.js';
import { buildPrompts } from './prompts.js';
import { neisGuideHTML, bindNeisGuide } from './neis-guide.js';
import * as RP from './report.js';
import { subjUnits, chosenUnits, pickUnits, markPicked, sentsHi, parseBankText } from './subjsrc.js';

const CFG = window.TM_CONFIG;
const $ = id => document.getElementById(id);
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let route = { a: 'home', b: '', c: '' };
let user = null;

/* ---------------- 알림 · 진행 표시 ---------------- */
let toastT = null;
function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), ms || 2600); }
let stopFlag = false;
function busy(msg, pct, sub, canStop) {
  if (msg === null) { $('busy').classList.add('hidden'); return; }
  $('busy').classList.remove('hidden'); $('busyMsg').textContent = msg; $('busyBar').style.width = (pct || 0) + '%'; $('busySub').textContent = sub || '';
  $('busyStop').classList.toggle('hidden', !canStop);
}
AI.setWaitHandler(msg => { const el = $('busySub'); if (!el) return; if (el.dataset.base === undefined) el.dataset.base = el.textContent; el.textContent = msg ? el.dataset.base + ' · ⏳ ' + msg : el.dataset.base; if (!msg) delete el.dataset.base; });
$('busyStop').onclick = () => { stopFlag = true; $('busySub').textContent = '지금 작업이 끝나면 멈춥니다...'; };
function gate(html) { $('gate').innerHTML = '<div class="box">' + html + '</div>'; $('gate').classList.remove('hidden'); $('app').classList.add('hidden'); }
function showApp() { $('gate').classList.add('hidden'); $('app').classList.remove('hidden'); }

/* ---------------- 시작 ---------------- */
initFirebase();
const params = new URLSearchParams(location.search);
if (params.has('demo')) startDemo(); else boot();

async function boot() {
  user = await hubUser();
  if (!user) {
    gate('<h1>🌳 교사 마스터</h1><p class="muted">원다이어리 · 칭찬밭 · 포트폴리오의 1년 기록을 모아<br>교과·창체·행동발달 평어와 학부모용 성장 기록을 만듭니다.</p>' +
      '<button class="btn pri" id="loginBtn" style="margin-top:14px;padding:10px 22px">구글 계정으로 로그인</button>' +
      '<p class="small muted" style="margin-top:18px">선생님 계정만 쓸 수 있습니다. <a href="?demo=1">가상의 학생으로 체험해 보기</a></p>');
    $('loginBtn').onclick = async () => { try { user = await loginHub(); start(); } catch (e) { toast('로그인 실패: ' + (e.code || e.message), 5000); } };
    return;
  }
  start();
}

async function start() {
  gate('<h1>🌳 교사 마스터</h1><p class="muted">자료를 불러오는 중입니다...</p>');
  try {
    M.settings = (await store.get('tm/settings')) || {};
  } catch (e) {
    const denied = /permission|insufficient/i.test((e.code || '') + e.message);
    gate('<h1>🌳 교사 마스터</h1><p>' + (denied ? '저장 공간 접근이 거부되었습니다.<br><span class="small muted">포트폴리오 Firestore 보안 규칙에 통합앱(tm) 규칙이 들어갔는지 확인해 주세요.<br>계정: ' + esc(user.email) + '</span>' : '불러오지 못했습니다: ' + esc(e.message)) + '</p><button class="btn" onclick="location.reload()">다시 시도</button> <button class="btn" id="lo">로그아웃</button>');
    $('lo').onclick = () => logoutAll().then(() => location.reload());
    return;
  }
  M.year = Number(M.settings.year) || defaultYear(); M.homeYear = M.year;
  await loadSources(false);
  await loadYear();
  await rosterFlow();
  showApp(); window.onhashchange = onRoute; onRoute();
}

async function startDemo() {
  store.demo = true; M.demoMode = true;
  if (params.has('practice')) { // 2월 전환 연습: 체험 자료와도 섞이지 않게 따로 저장하고, 열 때마다 처음부터
    store.pre = 'tmprac:'; Object.keys(localStorage).filter(k => k.startsWith('tmprac:')).forEach(k => localStorage.removeItem(k));
  }
  M.settings = (await store.get('tm/settings')) || {};
  M.year = Number(M.settings.year) || defaultYear(); M.homeYear = M.year;
  demoData();
  await loadYear();
  if (!M.roster.length) { M.roster = autoRoster(); await saveRoster(true); }
  if (!M.plans.length) M.plans = parsePlanTsv('학기\t교과\t단원\t영역\t성취기준\t평가내용\t유형\t시기\t상\t중\t하\n' +
    '2학기\t국어\t6. 감상과 표현의 즐거움\t문학\t[4국05-05] 작품을 즐겨 감상하는 태도를 지닌다.\t재미나 감동을 느끼며 작품을 감상하기\t산출물\t11월\t작품을 읽고 감동을 자신의 경험과 연결해 표현할 수 있다.\t작품을 읽고 재미나 감동을 표현할 수 있다.\t작품을 읽고 느낌을 말하려 노력한다.\n' +
    '2학기\t국어\t3. 정확하게 글을 써요\t쓰기\t[4국03-02] 보고하는 글을 쓴다.\t순서나 방법을 설명하는 글쓰기\t서술\t10월\t순서가 잘 드러나게 정확히 쓸 수 있다.\t순서가 드러나게 쓸 수 있다.\t순서를 생각하며 쓰려 노력한다.');
  showApp(); window.onhashchange = onRoute; onRoute();
  if (!params.has('practice')) toast('체험 모드: 가상의 학생 자료입니다. 이 브라우저에만 저장됩니다.', 4000);
}

function defaultYear() { const d = new Date(); return d.getMonth() < 2 ? d.getFullYear() - 1 : d.getFullYear(); }

async function loadSources(popup) {
  M.errors = {};
  const tasks = [
    ['pf', async () => { M.pf = await loadPortfolio(); }],
    ['diary', async () => { if (await connectSource('diary', popup)) M.diary = await loadDiary(); else M.errors.diary = '연결 필요'; }],
    ['praise', async () => { if (await connectSource('praise', popup)) M.praise = await loadPraise(); else M.errors.praise = '연결 필요'; }]
  ];
  await Promise.all(tasks.map(async ([k, fn]) => { try { await fn(); } catch (e) { console.error(k, e); M.errors[k] = (/permission|insufficient/i.test((e.code || '') + e.message) ? '접근 거부(계정 확인)' : (e.code === 'auth/popup-blocked' ? '팝업 차단됨' : e.message)); } }));
  M.loadedAt = new Date();
}
async function connectOne(k) {
  if (M.demoMode) return toast('체험 모드에서는 실제 앱에 연결하지 않습니다.');
  try { busy(k === 'diary' ? '원다이어리 연결 중...' : '칭찬밭 연결 중...', 50); await connectSource(k, true); M[k] = k === 'diary' ? await loadDiary() : await loadPraise(); delete M.errors[k]; await syncRoster(); await ensureSeen(); toast('연결했습니다.'); }
  catch (e) { M.errors[k] = e.code === 'auth/popup-blocked' ? '팝업 차단됨' : (e.code || e.message); toast('연결 실패: ' + M.errors[k], 5000); }
  busy(null); render();
}

async function loadYear() {
  const y = await store.get('tm/y' + M.year);
  M.roster = (y && y.roster) || [];
  M.chang = (y && y.chang) || { events: {}, extra: [] };
  M.plans = (y && y.plans) || [];
  M.curr = (y && y.curr) || { units: [], chang: [], guides: {} };
  M.album = (y && y.album) || { opts: { works: true, praise: true, roles: true, letter: true, haeng: false, subj: false, chang: false } };
  M.drafts = await store.list('tm/y' + M.year + '/drafts');
  M.banks = await store.list('tm/banks/items');
  M.ignoreNames = (y && y.ignoreNames) || [];
  M.xlBank = (y && y.xlBank) || {};
  M.xlMeta = (y && y.xlMeta) || {};
  M.daily = await store.list('tm/y' + M.year + '/daily');
  M.seen = (y && y.seen) || {};
  await syncRoster();
  await ensureSeen();
}
/** 처음 연결한 자료는 지금 상태를 '확인함'으로 둠 (다음부터 바뀐 것만 알림) */
async function ensureSeen() {
  if (M.homeYear && M.year !== M.homeYear) return;
  const snap = FL.snapshot(); let add = false; M.seen = M.seen || {};
  Object.keys(snap).forEach(k => { if (!M.seen[k]) { M.seen[k] = snap[k]; add = true; } });
  if (add) await saveYear({ seen: M.seen }).catch(e => console.warn('seen', e.message));
}
async function markSeen(ids) {
  const snap = FL.snapshot(ids); M.seen = Object.assign(M.seen || {}, snap); await saveYear({ seen: M.seen }); toast('확인함으로 표시했습니다.');
}
/** 명부가 비었으면 원다이어리·칭찬밭으로 만들고, 다른 앱의 비슷한 이름(번호 붙은 이름, 오타, 이름만)을 자동으로 잇기 */
async function syncRoster() {
  if (M.homeYear && M.year !== M.homeYear) return; // 지난 학년도 보기: 그해 명부를 건드리지 않음
  if (!M.roster.length) { M.roster = autoRoster(); if (M.roster.length) return saveRoster(true); }
  if (M.roster.length && autoLink()) await saveRoster(true);
}
function rosterBloated() {
  const src = sourceRoster(); return src.length && M.roster.length > src.length + 2 ? src.length : 0;
}
/** 명부 정리: 원다이어리·칭찬밭 명부를 기준으로, 나머지 이름은 비슷한 학생의 "다른 이름"으로 합침 */
async function tidyRoster() {
  const old = M.roster, fresh = autoRoster(), dropped = [];
  const key = s => nameKey(s.name);
  const used = new Set();
  old.forEach(o => { const f = fresh.find(x => key(x) === key(o) && !used.has(x)); if (f) { used.add(f); f.id = o.id; f.aliases = (o.aliases || []).slice(); o._done = true; } });
  for (const o of old) {
    if (o._done) { delete o._done; continue; }
    const f = guessStudent(o.name, fresh);
    if (!f) { dropped.push(o.name); continue; }
    f.aliases = Array.from(new Set((f.aliases || []).concat(o.name, o.aliases || []))).filter(n => nameKey(n) !== key(f));
    const od = M.drafts[o.id], fd = M.drafts[f.id];
    const has = d => d && ['haeng', 'subj', 'chang', 'album'].some(k => d[k] && Object.keys(d[k]).length);
    if (has(od) && !has(fd)) { M.drafts[f.id] = od; await saveDraft(f.id, true); }
  }
  const merged = old.length - fresh.length - dropped.length;
  M.roster = fresh; autoLink(); await saveRoster(true);
  return { before: old.length, after: fresh.length, merged: Math.max(0, merged), dropped };
}
async function saveYear(fields) {
  const cur = (await store.get('tm/y' + M.year)) || {};
  await store.set('tm/y' + M.year, Object.assign(cur, fields, { updatedAt: Date.now() }));
}
async function saveRoster(quiet) { await saveYear({ roster: M.roster }); if (!quiet) toast('명부를 저장했습니다.'); schedulePush(); }

/* ---------------- 명부 흐름: 원다이어리 → 통합앱 → 칭찬밭 · 포트폴리오 ----------------
 * diaryGate { year, state }: closed = 원다이어리 명부를 받지 않음(학년도 마감) · open = 바뀌면 바로 받음 · 없음 = 예전처럼 화면에서 골라 가져오기
 *   통합앱 학년도를 새 해로 바꾸면 그해는 open 으로 시작함.
 * 칭찬밭 · 포트폴리오: 그 앱에서 [학년도 마감] → waiting. 통합앱 [새 명부 보내기] → 그 앱 명부가 새 명부로 바뀜(칭찬밭은 열 때 기록을 비우고 시작)
 *   → 그 뒤로는 rosterAuto 로 통합앱 명부가 바뀌면 바로 보냄 (추가 · 번호·이름 고치기만. 지우기는 화면에서 직접) */
const isHomeYear = () => !(M.homeYear && M.year !== M.homeYear);
function gateState() { const g = M.settings.diaryGate || {}; return Number(g.year) === M.year ? (g.state || '') : ''; }
function appLinkState(app) {
  if (app === 'praise') return (M.praise && M.praise.link && M.praise.link.state) || 'open';
  if (app === 'pf') return (M.pf && M.pf.rosterMeta && M.pf.rosterMeta.state) || 'open';
  return 'open';
}
const autoPushOn = app => !!(M.settings.rosterAuto || {})[app] && appLinkState(app) === 'open';
function pullDiaryRows() {
  if (!isHomeYear() || gateState() !== 'open' || !M.diary || !flowOn('d.roster>roster')) return [];
  const rows = (FL.rosterDiff('diary') || []).filter(r => r.type !== 'missing'), out = [];
  rows.forEach(r => {
    if (r.type === 'extra') { if (!r.a.name) return; M.roster.push({ id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), no: r.a.no || 0, name: r.a.name, gender: r.a.gender || '', aliases: [] }); out.push(r.a.name); return; }
    if (r.nameDiff) { r.s.aliases = Array.from(new Set((r.s.aliases || []).concat(r.s.name))).filter(n => nameKey(n) !== nameKey(r.a.name)); r.s.name = r.a.name; }
    if (r.noDiff && r.a.no) r.s.no = r.a.no;
    out.push(r.a.name);
  });
  return out;
}
/** 앱을 열 때 · 자료를 새로 읽을 때: 원다이어리(열림)에서 받고 → 칭찬밭 · 포트폴리오(자동)로 보냄 */
async function rosterFlow() {
  if (!isHomeYear()) return;
  try {
    const got = pullDiaryRows();
    if (got.length) { M.roster.sort((a, c) => a.no - c.no); await saveYear({ roster: M.roster }); toast('원다이어리 명부에서 ' + got.length + '명(' + got.slice(0, 4).join(', ') + (got.length > 4 ? ' 등' : '') + ')을 받았습니다.', 5000); }
    await pushAuto();
  } catch (e) { console.warn('rosterFlow', e); }
}
let pushTimer = null;
function schedulePush() { if (!isHomeYear()) return; clearTimeout(pushTimer); pushTimer = setTimeout(() => pushAuto().catch(e => console.warn(e)), 800); }
async function pushAuto() {
  for (const app of ['praise', 'pf']) {
    if (!autoPushOn(app)) continue;
    const rows = (FL.rosterDiff(app) || []).filter(r => r.type !== 'extra'); if (!rows.length) continue;
    try { await sendRosterRows(app, rows); toast(FL.APP_NAME[app] + '에 명부 ' + rows.length + '줄을 자동으로 보냈습니다.', 4000); }
    catch (e) { console.warn(e); toast(FL.APP_NAME[app] + ' 자동 보내기 실패: ' + e.message, 6000); }
  }
}
/** 고른 줄을 그 앱에 반영 (missing=추가, diff=고치기, extra=지우기) */
async function sendRosterRows(app, rows) {
  const adds = rows.filter(r => r.type === 'missing'), ups = rows.filter(r => r.type === 'diff'), dels = rows.filter(r => r.type === 'extra');
  if (app === 'pf') {
    let list = (M.pf.roster || []).map(x => ({ no: x.no, name: x.name }));
    dels.forEach(r => { list = list.filter(x => nameKey(x.name) !== r.a.key); });
    ups.forEach(r => { const x = list.find(y => nameKey(y.name) === r.a.key); if (x) { x.no = r.s.no; x.name = r.s.name; } });
    adds.forEach(r => list.push({ no: r.s.no, name: r.s.name }));
    if (M.demoMode) M.pf.roster = list.filter(x => x.name).sort((a, c) => a.no - c.no); else M.pf.roster = await writePfRoster(list);
  } else {
    const ops = adds.map(r => ({ op: 'add', no: r.s.no, name: r.s.name, gender: r.s.gender || '' }))
      .concat(ups.map(r => ({ op: 'update', key: r.a.key, no: r.s.no, name: r.s.name, gender: r.s.gender || '' })), dels.map(r => ({ op: 'remove', key: r.a.key, name: r.a.name })));
    if (M.demoMode) demoRosterWrite(app, ops);
    else if (app === 'praise') {
      const removed = await writePraiseRoster(ops);
      for (const o of removed) await store.set('tm/y' + M.year + '/backup/praise_' + o.id, { at: Date.now(), student: JSON.stringify(o) });
      M.praise = await loadPraise();
    } else { await writeDiaryRoster(ops); M.diary = await loadDiary(); }
  }
  const sid = { diary: 'd.roster', praise: 'p.roster', pf: 'f.roster' }[app];
  await ensureSeen(); M.seen[sid] = FL.snapshot([sid])[sid] || {};
  await saveYear({ seen: M.seen }).catch(() => {});
}
/** 학년도를 마감한 칭찬밭 · 포트폴리오에 통합앱 명부 전체를 새 명부로 보냄 */
async function sendNewRoster(app) {
  const nm = FL.APP_NAME[app], list = M.roster.slice().sort((a, c) => a.no - c.no);
  if (!list.length) return toast('통합앱 명부가 비어 있습니다.');
  if (!confirm(nm + '에 새 학년도 명부 ' + list.length + '명을 보냅니다.\n' + list.slice(0, 8).map(s => s.no + '. ' + s.name).join(', ') + (list.length > 8 ? ' …' : '') + '\n\n' + (app === 'praise' ? '칭찬밭을 열면 지난 학년도 학생 기록이 비워지고(마감 때 보관함 · PC 파일로 백업됨) 이 명부로 새로 시작합니다.' : '포트폴리오 학생 명부가 이 명부로 바뀝니다. (지난 작품은 수업 날짜로 학년도가 나뉘어 그대로 남습니다)') + '\n그 뒤로는 통합앱 명부를 고치면 ' + nm + '에도 바로 보냅니다. 진행할까요?')) return;
  busy(nm + '에 새 명부를 보내는 중...', 50);
  try {
    if (app === 'praise') {
      if (M.demoMode) { M.praise.students = list.map((s, i) => ({ id: Date.now() + i, name: s.name, num: String(s.no), gender: s.gender || '' })); M.praise.link = { state: 'open', appliedAt: Date.now() }; }
      else M.praise.link = await sendPraiseNewRoster(list, M.praise.link, M.year);
    } else {
      if (M.demoMode) M.pf.roster = list.map(s => ({ no: s.no, name: s.name }));
      else M.pf.roster = await writePfRoster(list, { state: 'open', sentAt: Date.now(), year: String(M.year) });
      M.pf.rosterMeta = Object.assign({}, M.pf.rosterMeta, { state: 'open' });
    }
    M.settings.rosterAuto = Object.assign({}, M.settings.rosterAuto, { [app]: true });
    await store.set('tm/settings', M.settings);
    const sid = { praise: 'p.roster', pf: 'f.roster' }[app]; await ensureSeen(); M.seen[sid] = FL.snapshot([sid])[sid] || {}; await saveYear({ seen: M.seen }).catch(() => {});
    toast(nm + '에 새 명부 ' + list.length + '명을 보냈습니다.' + (app === 'praise' && !M.demoMode ? ' 칭찬밭을 열면(새로고침) 들어갑니다.' : ''), 7000);
  } catch (e) { console.error(e); toast(nm + ' 새 명부 보내기 실패: ' + (/permission|insufficient/i.test((e.code || '') + e.message) ? '권한이 없습니다(그 앱의 보안 규칙·계정 확인)' : e.message), 8000); }
  busy(null); render(); setTimeout(() => { const r = $('rflow'); if (r) r.scrollIntoView(); }, 50);
}
/** 설정 저장 + 학년도가 바뀌면 새 해로 옮겨 감 (원다이어리 명부 받기가 저절로 열림) */
async function moveYear(newYear) {
  if (newYear !== M.homeYear) M.settings.diaryGate = { year: newYear, state: 'open' };
  await saveSettings();
  if (newYear !== M.year || newYear !== M.homeYear) { M.year = newYear; M.homeYear = newYear; await loadYear(); await rosterFlow(); }
}
async function saveSettings() { await store.set('tm/settings', M.settings); toast('설정을 저장했습니다.'); }

/* ---------------- 평어 초안 저장 (학생별 문서) ---------------- */
const saveTimers = {};
function D(sid) { return M.drafts[sid] = M.drafts[sid] || { haeng: {}, subj: {}, chang: {}, album: {} }; }
function saveDraft(sid, now) {
  clearTimeout(saveTimers[sid]);
  const go = () => store.set('tm/y' + M.year + '/drafts/' + sid, Object.assign(D(sid), { updatedAt: Date.now() })).catch(e => toast('저장 실패: ' + e.message, 5000));
  if (now) return go();
  saveTimers[sid] = setTimeout(go, 700);
}
function pushHist(obj, text) {
  if (!text) return;
  obj.hist = (obj.hist || []).filter(h => h.text !== text);
  obj.hist.unshift({ text, at: Date.now() }); obj.hist = obj.hist.slice(0, 6);
}

/* ---------------- 라우팅 ---------------- */
function onRoute() {
  const p = (location.hash.slice(1) || 'home').split('/');
  route = { a: p[0] || 'home', b: p[1] || '', c: decodeURIComponent(p[2] || '') };
  $('side').classList.remove('open');
  render();
}
function go(h) { if (location.hash === '#' + h) onRoute(); else location.hash = h; }
window.go = go;

function render() {
  renderSide();
  const v = { home: vHome, base: vBase, diary: vDiary, praise: vPraise, portfolio: vPortfolio, daily: vDaily, year: vYear, practice: vPractice }[route.a] || vHome;
  $('main').innerHTML = '';
  v($('main'));
  window.scrollTo(0, 0);
}

function renderSide() {
  const on = (a, b) => route.a === a && (b === undefined || route.b === b) ? ' class="on"' : '';
  const st = k => M.errors[k] ? ' <span class="tag warn" style="margin-left:auto">!</span>' : '';
  $('side').innerHTML = `<h1>🌳 교사 마스터</h1><div class="yr"><select id="yrSel" title="지난 학년도 기록 보기" style="width:auto;padding:2px 6px;background:transparent;color:inherit;border:1px solid rgba(255,255,255,.3)">${(() => { const base = M.homeYear || M.year, ys = []; for (let y = base; y >= base - 6; y--) ys.push(y); if (!ys.includes(M.year)) ys.push(M.year); return ys.map(y => `<option value="${y}" ${y === M.year ? 'selected' : ''}>${y}학년도${y !== base ? ' (지난 기록)' : ''}</option>`).join(''); })()}</select> ${M.demoMode ? '· 체험 모드' : ''}</div>${M.homeYear && M.year !== M.homeYear ? '<div class="small" style="background:#b7892d;color:#fff;border-radius:6px;padding:4px 8px;margin:4px 0">지난 학년도를 보는 중입니다. 고치면 그 학년도에 저장됩니다.</div>' : ''}
  <ul class="tree">
    <li><a href="#home"${on('home')}>🏠 한눈에 보기</a></li>
    <li><a href="#year/record"${on('year', 'record')}>📒 학생 기록 보기 (상담용)</a></li>
    <li><a href="#base/roster"${on('base')}><span class="num">1</span>기초데이터</a>
      <ul><li><a href="#base/roster"${on('base', 'roster')}>학생 명부</a></li><li><a href="#base/flow"${on('base', 'flow')}>자료 연결 지도${(() => { const n = Object.values(FL.changes()).reduce((a, c) => a + FL.changeCount(c), 0); return n ? ' <span class="tag gold" style="margin-left:auto">' + n + '</span>' : ''; })()}</a></li><li><a href="#base/plan"${on('base', 'plan')}>교육과정 · 평가계획</a></li><li><a href="#base/counsel"${on('base', 'counsel')}>상담 기록</a></li><li><a href="#base/settings"${on('base', 'settings')}>연결 · 설정</a></li><li><a href="#base/bank"${on('base', 'bank')}>문장 은행</a></li></ul></li>
    <li><a href="#diary"${on('diary')}><span class="num">2</span>원다이어리${st('diary')}</a></li>
    <li><a href="#praise"${on('praise')}><span class="num">3</span>칭찬밭${st('praise')}</a></li>
    <li><a href="#portfolio"${on('portfolio')}><span class="num">4</span>포트폴리오${st('pf')}</a></li>
    <li><a href="#daily/day"${on('daily')}><span class="num">5</span>하루 기록</a>
      <ul><li><a href="#daily/day"${on('daily', 'day')}>오늘 정리 · 문자</a></li><li><a href="#daily/log"${on('daily', 'log')}>학생별 누가기록</a></li><li><a href="#daily/guide"${on('daily', 'guide')}>녹음 안내</a></li></ul></li>
    <li><a href="#year/record"${on('year')}><span class="num">6</span>연말 종합</a>
      <ul>
        <li><a href="#year/record"${on('year', 'record')}>학생별 1년 기록</a></li>
        <li><a href="#year/subj"${on('year', 'subj')}>교과 평어</a></li>
        <li><a href="#year/chang"${on('year', 'chang')}>창체 평어</a></li>
        <li><a href="#year/haeng"${on('year', 'haeng')}>행동발달 평어</a></li>
        <li><a href="#year/report"${on('year', 'report')}>통지표 미리보기</a></li>
        <li><a href="#year/album"${on('year', 'album')}>학부모용 PDF</a></li>
        <li><a href="#year/neis"${on('year', 'neis')}>나이스 올리기</a></li>
        <li><a href="#year/close"${on('year', 'close')}>마감 · 백업</a></li>
      </ul></li>
  </ul>
  <div class="foot">${esc(M.demoMode ? '체험 모드 (가상 자료)' : (user && user.email) || '')}<br>
    <button id="reloadBtn" style="margin-top:6px">자료 새로 읽기</button> ${M.demoMode ? '<button onclick="location.href=location.pathname">체험 끝내기</button>' : '<button id="logoutBtn">로그아웃</button>'}</div>`;
  $('reloadBtn').onclick = async () => { if (params.has('practice')) return location.reload(); if (M.demoMode) { demoData(); render(); return; } busy('세 앱의 자료를 다시 읽는 중...', 40); await loadSources(false); await syncRoster(); await rosterFlow(); await ensureSeen(); busy(null); render(); toast('새로 읽었습니다.'); };
  $('yrSel').onchange = async () => { const y = Number($('yrSel').value); busy(y + '학년도 기록을 읽는 중...', 50); M.year = y; try { await loadYear(); } catch (e) { toast(e.message, 5000); } busy(null); render(); toast(y + '학년도 기록입니다.' + (y !== (M.homeYear || y) ? ' 원다이어리·칭찬밭·포트폴리오에 그해 자료가 남아 있을 때만 보입니다.' : ''), 5000); };
  if ($('logoutBtn')) $('logoutBtn').onclick = () => logoutAll().then(() => location.reload());
}

function head(el, title, sub, right) {
  el.insertAdjacentHTML('beforeend', `<div class="mtop"><div><button class="btn sm" id="menuBtn" onclick="document.getElementById('side').classList.toggle('open')">☰ 메뉴</button><h2>${title}</h2>${sub ? '<p>' + sub + '</p>' : ''}</div><div class="row">${right || ''}</div></div>`);
}
const hasText = (sid, k) => { const d = M.drafts[sid]; if (!d) return 0; const o = d[k] || {}; return o.locked ? 2 : (o.text || o.jayul) ? 1 : 0; };

/* ---------------- 📌 기록이 더 필요한 학생 ---------------- */
const GAP_WHY = { none: ['warn', '글 기록 없음'], few: ['gold', '다른 학생보다 적음'], old: ['blue', '최근 기록 없음'] };
function gapCard() {
  if (!isHomeYear() || !M.roster.length || (!M.diary && !M.praise)) return '';
  const G = recordGaps(), miss = [!M.diary && '원다이어리', !M.praise && '칭찬밭'].filter(Boolean);
  const note = miss.length ? '<p class="small muted" style="margin:8px 0 0">' + miss.join('·') + '이 연결되지 않아 그 앱의 기록은 빠져 있습니다.</p>' : '';
  if (!G.ready) return `<div class="card"><h3>📌 기록이 더 필요한 학생</h3><p class="small muted" style="margin:0">반에 기록이 쌓인 날이 10일이 되면 알려 드립니다. (지금 ${G.days}일)</p>${note}</div>`;
  return `<div class="card" id="gapCard"><h3>📌 기록이 더 필요한 학생 <span class="tag ${G.rows.length ? 'gold' : ''}">${G.rows.length}명</span></h3>
    ${G.rows.length ? `<p class="small muted" style="margin:0 0 6px">관찰일지·천사 칭찬·하루 기록처럼 글로 남긴 것만 셌습니다. 우리 반은 보통 한 학생에 ${G.median}개입니다. 지금 한두 줄 적어 두면 학기 말 평어가 쉬워집니다.</p>
    <div style="overflow:auto"><table class="t"><thead><tr><th>학생</th><th>까닭</th><th>관찰</th><th>칭찬</th><th>하루 기록</th><th>마지막 기록</th></tr></thead><tbody>${G.rows.map(r => `<tr><td><a href="#year/record/${encodeURIComponent(r.st.id)}">${r.st.no}. ${esc(r.st.name)}</a></td><td><span class="tag ${GAP_WHY[r.why][0]}">${GAP_WHY[r.why][1]}</span></td><td>${r.obs}</td><td>${r.angel}</td><td>${r.daily}</td><td>${r.last ? Number(r.last.slice(5, 7)) + '월 ' + Number(r.last.slice(8)) + '일' : '-'}</td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="margin-top:10px"><a class="btn sm pri" style="text-decoration:none" href="#daily/day">하루 기록에 적기</a></div>` : '<p class="small muted" style="margin:0">모든 학생에게 기록이 고르게 쌓여 있습니다.</p>'}${note}</div>`;
}

/* ================= 🏠 한눈에 보기 ================= */
function vHome(el) {
  head(el, '한눈에 보기', M.year + '학년도 (' + yearRange().start + ' ~ ' + yearRange().end + ')');
  const n = M.roster.length, bloat = rosterBloated();
  if (bloat) el.insertAdjacentHTML('beforeend', `<div class="note" style="margin-bottom:14px">명부가 ${n}명인데 원다이어리·칭찬밭 기준 학생은 ${bloat}명입니다. <a href="#base/roster">학생 명부 → 명부 정리하기</a>로 같은 학생을 하나로 합쳐 주세요.</div>`);
  const cnt = k => M.roster.filter(s => hasText(s.id, k)).length;
  const lock = k => M.roster.filter(s => hasText(s.id, k) === 2).length;
  const subjDone = M.roster.reduce((a, s) => a + Object.values((M.drafts[s.id] || {}).subj || {}).filter(x => x && x.text).length, 0);
  const src = (k, label, info) => `<div class="conn"><b>${label}</b><span class="small muted">${info}</span><span class="s">${M.errors[k] ? '<span class="tag warn">' + esc(M.errors[k]) + '</span>' + (k !== 'pf' ? ' <button class="btn sm pri" data-conn="' + k + '">연결</button>' : '') : '<span class="tag">연결됨</span>'}</span></div>`;
  const ev = M.diary ? schoolEvents().length : 0;
  el.insertAdjacentHTML('beforeend', `
  <div class="grid g4">
    <div class="stat"><b>${n}명</b><span>학생 명부</span></div>
    <div class="stat"><b>${cnt('haeng')}/${n}</b><span>행동발달 초안 (확정 ${lock('haeng')})</span></div>
    <div class="stat"><b>${cnt('chang')}/${n}</b><span>창체 초안 (확정 ${lock('chang')})</span></div>
    <div class="stat"><b>${subjDone}</b><span>교과 평어 작성 칸</span></div>
  </div>
  <div class="card" style="margin-top:14px"><h3>세 앱 연결 상태</h3>
    ${src('diary', '📔 원다이어리', M.diary ? '관찰일지 ' + Math.max(0, (M.diary.sheets['관찰일지_DB'] || []).length - 1) + '건 · 올해 학교행사 ' + ev + '건' : '')}
    ${src('praise', '🌱 칭찬밭', M.praise ? '학생 ' + M.praise.students.length + '명' + (M.praise.ver2 ? ' · ver2' : '') : '')}
    ${src('pf', '📁 포트폴리오', M.pf ? '수업 ' + M.pf.classes.length + '개 · 작품 ' + M.pf.works.length + '개' : '')}
    <p class="small muted" style="margin:8px 0 0">통합앱은 세 앱의 자료를 <b>읽기만</b> 합니다. 원래 앱의 자료는 바뀌지 않습니다. 통합앱에서 만든 평어는 따로 저장됩니다.</p>
  </div>
  ${gapCard()}
  ${(() => { const ch = FL.changes(), ks = Object.keys(ch); return `<div class="card"><h3>자료 변화 <span class="tag ${ks.length ? 'gold' : ''}">${ks.reduce((a, k) => a + FL.changeCount(ch[k]), 0)}</span></h3>${ks.length ? '<p class="small muted" style="margin:0 0 6px">지난번 확인한 뒤 다른 앱에서 바뀐 자료입니다.</p>' + ks.map(k => { const s = FL.srcById(k), a = FL.APPS.find(x => x.k === s.app); return `<div class="small">${a.icon} ${a.name} › ${esc(s.menu)} — ${ch[k].add.length ? '새로 ' + ch[k].add.length + ' ' : ''}${ch[k].chg.length ? '바뀜 ' + ch[k].chg.length + ' ' : ''}${ch[k].del.length ? '없어짐 ' + ch[k].del.length : ''}</div>`; }).join('') : '<p class="small muted" style="margin:0">지난번 확인한 뒤 바뀐 자료가 없습니다.</p>'}<div class="row" style="margin-top:8px"><a class="btn sm" href="#base/flow">자료 연결 지도 보기</a></div></div>`; })()}
  <div class="card"><h3>연말 종합 순서 안내</h3>
    <ol style="margin:0;padding-left:20px;line-height:1.9">
      <li><a href="#base/roster">학생 명부</a>에서 세 앱의 이름이 잘 이어졌는지 확인합니다.</li>
      <li><a href="#base/bank">문장 은행</a>에 참고 평어(가명 처리본)를 넣어 두면 AI가 선생님 문체를 따라 씁니다.</li>
      <li><a href="#year/record">학생별 1년 기록</a>으로 한 학생의 한 해를 훑어봅니다.</li>
      <li><a href="#year/subj">교과</a> → <a href="#year/chang">창체</a> → <a href="#year/haeng">행동발달</a> 순서로 초안을 만들고 다듬어 확정합니다.</li>
      <li><a href="#year/album">학부모용 PDF</a>를 만들어 보내고, <a href="#year/close">마감·백업</a>으로 한 해를 정리합니다.</li>
    </ol></div>`);
  el.querySelectorAll('[data-conn]').forEach(b => b.onclick = () => connectOne(b.dataset.conn));
}

/* ================= 1. 기초데이터 ================= */
function vBase(el) {
  if (route.b === 'settings') return vSettings(el);
  if (route.b === 'bank') return vBank(el);
  if (route.b === 'plan') return vPlan(el);
  if (route.b === 'counsel') return vCounsel(el);
  if (route.b === 'flow') return vFlow(el);
  head(el, '학생 명부', '세 앱의 자료를 이어 주는 기준입니다. 이름이 다르게 적힌 경우 "다른 이름"에 넣어 주세요.',
    `<button class="btn" id="tidy">명부 정리하기</button><button class="btn" id="rebuild">원다이어리 명부로 다시 만들기</button><button class="btn" id="addSt">학생 추가</button><button class="btn pri" id="saveR">저장</button>`);
  const rows = M.roster.map((s, i) => `<tr><td style="width:70px"><input type="number" value="${s.no}" data-i="${i}" data-f="no"></td>
    <td><input type="text" value="${esc(s.name)}" data-i="${i}" data-f="name"></td>
    <td style="width:80px"><input type="text" value="${esc(s.gender || '')}" data-i="${i}" data-f="gender"></td>
    <td style="width:150px">${(() => { const mt = memoTransfer(s); return `<input type="date" value="${esc(s.transferIn || '')}" data-i="${i}" data-f="transferIn" title="전입한 학생만. 비워 두면 교무메모에서 찾습니다">${!s.transferIn && mt ? '<div class="small" style="color:var(--accent)" title="' + esc(mt.memo) + '">교무메모: ' + mt.date + '</div>' : ''}`; })()}</td>
    <td><input type="text" value="${esc((s.aliases || []).join(', '))}" data-i="${i}" data-f="aliases" placeholder="예: 길동, 홍길동(3)"></td>
    <td class="small muted">${linkInfo(s)}</td>
    <td><button class="btn sm warn" data-del="${i}">빼기</button></td></tr>`).join('');
  const un = unmatchedNames(), bloat = rosterBloated();
  if (bloat) el.insertAdjacentHTML('beforeend', `<div class="note gold" style="margin-bottom:14px">명부에 <b>${M.roster.length}명</b>이 있지만 원다이어리·칭찬밭 기준 학생은 <b>${bloat}명</b>입니다. 포트폴리오에 학생이 직접 쓴 이름(번호 붙은 이름, 오타, 이름만 쓴 것 등)이 따로 들어간 것 같습니다. <button class="btn sm pri" id="tidy2">명부 정리하기</button></div>`);
  el.insertAdjacentHTML('beforeend', `<div class="card"><table class="t"><thead><tr><th>번호</th><th>이름</th><th>성별</th><th>전입일</th><th>다른 이름(쉼표로 구분)</th><th>연결된 자료</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="empty">명부가 비어 있습니다. [원다이어리 명부로 다시 만들기]를 눌러 주세요.</td></tr>'}</tbody></table></div>
  <div class="card"><h3>명부와 이어지지 않은 이름 <span class="tag ${un.length ? 'gold' : ''}">${un.length}</span></h3>
  ${un.length ? '<p class="small muted">다른 앱에 있는데 명부의 누구와도 이어지지 않은 이름입니다. 새 학생(전입생)이면 <b>명부에 넣기</b>, 오타·별명이면 <b>다른 학생으로 연결</b>(그 학생의 "다른 이름"으로 붙음), 다른 반·시험용 이름이면 <b>무시</b>를 고르세요.</p>' + un.map((u, i) => `<div class="row" style="margin:5px 0"><span class="tag gray">${esc(u.src)}</span><b>${esc(u.name)}</b>${u.count ? ' <span class="small muted">작품 ' + u.count + '개</span>' : ''}<span class="sp"></span><button class="btn sm pri" data-addun="${i}" title="새 학생으로 명부에 넣습니다">명부에 넣기</button><select data-un="${i}" style="width:190px"><option value="">다른 학생으로 연결...</option>${M.roster.map(s => '<option value="' + s.id + '">' + s.no + '. ' + esc(s.name) + '</option>').join('')}</select><button class="btn sm" data-ign="${i}" title="다른 반·시험용 이름 등은 목록에서 숨깁니다">무시</button></div>`).join('') : '<p class="muted small">모든 이름이 명부와 이어져 있습니다. 👍</p>'}
  ${(M.ignoreNames || []).length ? `<details style="margin-top:8px"><summary class="small muted">무시한 이름 ${M.ignoreNames.length}개</summary>${M.ignoreNames.map((n, i) => `<span class="tag gray" style="margin:4px 4px 0 0">${esc(n)} <a href="javascript:void 0" data-unign="${i}" title="다시 보이게">되돌리기</a></span>`).join('')}</details>` : ''}</div>
  ${rosterSyncHtml()}`);
  el.querySelectorAll('input[data-f]').forEach(inp => inp.onchange = () => {
    const s = M.roster[inp.dataset.i], f = inp.dataset.f;
    s[f] = f === 'no' ? Number(inp.value) || 0 : f === 'aliases' ? inp.value.split(',').map(x => x.trim()).filter(Boolean) : inp.value.trim();
  });
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (confirm(M.roster[b.dataset.del].name + ' 학생을 명부에서 뺄까요? (만든 평어 초안은 남아 있습니다)')) { M.roster.splice(b.dataset.del, 1); saveRoster(); render(); } });
  el.querySelectorAll('[data-un]').forEach(sel => sel.onchange = () => {
    const s = M.roster.find(x => x.id === sel.value); if (!s) return;
    s.aliases = (s.aliases || []).concat(un[sel.dataset.un].name); saveRoster(); render();
  });
  el.querySelectorAll('[data-ign]').forEach(b => b.onclick = async () => { M.ignoreNames = (M.ignoreNames || []).concat(un[b.dataset.ign].name); await saveYear({ ignoreNames: M.ignoreNames }); render(); });
  el.querySelectorAll('[data-unign]').forEach(b => b.onclick = async () => { M.ignoreNames.splice(Number(b.dataset.unign), 1); await saveYear({ ignoreNames: M.ignoreNames }); render(); });
  el.querySelectorAll('[data-addun]').forEach(b => b.onclick = async () => {
    const u = un[b.dataset.addun], sp = splitNo(u.name), name = sp.name.trim();
    const no = prompt(name + ' 학생을 명부에 넣습니다. 번호를 확인해 주세요.', String(sp.no || (Math.max(0, ...M.roster.map(x => Number(x.no) || 0)) + 1)));
    if (no === null) return;
    const st = { id: 's' + Date.now().toString(36), no: Number(no) || 0, name, gender: '', aliases: nameKey(u.name) !== nameKey(name) || u.name.trim() !== name ? [u.name.trim()] : [] };
    M.roster.push(st); M.roster.sort((a, c) => a.no - c.no); await saveRoster(true);
    toast(name + ' 학생을 명부에 넣었습니다.' + (FL.SRC.some(x => x.sync && FL.syncMode(x.sync) === 'two') ? ' 아래 "다른 앱 명부와 맞추기"에서 다른 앱에도 보낼 수 있습니다.' : ''), 5000); render();
  });
  bindRosterSync(el);
  const tidy = async () => {
    if (!sourceRoster().length) return toast('원다이어리나 칭찬밭을 먼저 연결해 주세요. 그 명부를 기준으로 정리합니다.', 5000);
    if (!confirm('원다이어리·칭찬밭 명부(' + sourceRoster().length + '명)를 기준으로 명부를 정리합니다. 번호가 붙은 이름, 오타, 이름만 쓴 것은 비슷한 학생의 "다른 이름"으로 합칩니다. 만든 평어 초안은 지워지지 않습니다. 진행할까요?')) return;
    busy('명부 정리 중...', 50); const r = await tidyRoster(); busy(null);
    toast(r.before + '명 → ' + r.after + '명으로 정리했습니다.' + (r.dropped.length ? ' 어느 학생인지 못 찾아 명부에서 뺀 이름: ' + r.dropped.join(', ') + ' (실제 학생이면 [학생 추가]로 넣어 주세요)' : ''), 9000); render();
  };
  $('tidy').onclick = tidy; if ($('tidy2')) $('tidy2').onclick = tidy;
  $('saveR').onclick = async () => {
    M.roster.sort((a, b) => a.no - b.no); await saveRoster(); render();
    const n = ['diary', 'praise', 'pf'].filter(a => FL.syncMode(a) === 'two').reduce((t, a) => t + ((FL.rosterDiff(a) || []).length), 0);
    if (n) { toast('명부를 저장했습니다. 양방향으로 이은 앱의 명부와 다른 곳이 ' + n + '곳 있습니다. 아래에서 보낼 것을 골라 주세요.', 7000); const r = $('rsync'); if (r) r.scrollIntoView({ behavior: 'smooth' }); }
  };
  $('addSt').onclick = () => { M.roster.push({ id: 's' + Date.now().toString(36), no: M.roster.length + 1, name: '', gender: '', aliases: [] }); render(); };
  $('rebuild').onclick = () => {
    if (M.roster.length && !confirm('지금 명부를 원다이어리(또는 칭찬밭) 명부로 다시 만듭니다. 이름이 같은 학생은 기존 연결과 초안이 그대로 이어집니다. 진행할까요?')) return;
    const old = M.roster, fresh = autoRoster();
    fresh.forEach(f => { const o = old.find(x => nameKey(x.name) === nameKey(f.name)); if (o) { f.id = o.id; f.aliases = o.aliases || []; } });
    M.roster = fresh; saveRoster(); render();
  };
}
/* 상담 기록: 붙여 넣은 상담 메모를 학생별로 나눠 각 학생 초안 문서(counsel)에 저장 → 행동발달 근거 */
let counselPreview = null;
async function pdfText(f) {
  const P = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
  P.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const doc = await P.getDocument({ data: await f.arrayBuffer() }).promise;
  let out = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    out += c.items.map(it => it.str + (it.hasEOL ? '\n' : '')).join('') + '\n';
  }
  return out;
}
function vCounsel(el) {
  head(el, '상담 기록', '상담 준비 메모를 붙여 넣으면 학생별로 나눠 행동발달 평어의 근거로 씁니다.');
  if (!M.roster.length) { el.insertAdjacentHTML('beforeend', '<div class="card empty">학생 명부를 먼저 만들어 주세요.</div>'); return; }
  const saved = M.roster.filter(s => ((M.drafts[s.id] || {}).counsel || {}).text).length;
  const lastLabel = (M.roster.map(s => (M.drafts[s.id] || {}).counsel).find(c => c && c.label) || {}).label || '2학기 상담';
  el.insertAdjacentHTML('beforeend', `<div class="card"><h3>1. 상담 메모 넣기 <span class="tag">${saved}명 저장됨</span></h3>
    <p class="small muted">구글 문서라면 문서에서 <b>Ctrl+A → Ctrl+C</b> 한 뒤 아래 칸에 붙여 넣으세요. txt·pdf 파일도 됩니다. 학생 이름(또는 번호 + 이름)으로 시작하는 줄부터 다음 학생 이름이 나올 때까지를 그 학생 기록으로 봅니다.
    붙여 넣은 원문은 저장하지 않고, 학생별로 나눈 내용만 선생님 계정에 저장합니다. AI에는 이름을 가려 보냅니다.</p>
    <div class="row" style="margin-bottom:6px"><label class="f" style="margin:0">이름표</label><input type="text" id="cLabel" value="${esc(lastLabel)}" style="width:180px"><span class="sp"></span>
      <label class="btn sm">파일에서 (txt·pdf)<input type="file" id="cFile" accept=".txt,.md,.pdf" class="hidden"></label></div>
    <textarea id="cTxt" style="min-height:160px" placeholder="예)&#10;1. 홍길동&#10;- 수학 시간에 끝까지 풀려고 노력함&#10;- 2학기 목표: 책 20권 읽기&#10;2. 김철수 ..."></textarea>
    <div class="row" style="margin-top:8px"><span class="sp"></span><button class="btn pri" id="cSplit">학생별로 나누기</button></div></div><div id="cPrev"></div>`);
  const show = () => {
    const P = counselPreview, box = $('cPrev');
    const val = s => P ? (P.by[s.id] || []).join('\n') : ((M.drafts[s.id] || {}).counsel || {}).text || '';
    const miss = P ? M.roster.filter(s => !(P.by[s.id] || []).length) : [];
    box.innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">2. ${P ? '나눈 결과 확인' : '저장된 상담 기록'}</h3><span class="sp"></span>${P ? '<button class="btn sm" id="cCancel">취소</button>' : ''}<button class="btn pri" id="cSave">저장</button></div>
      ${P ? `<p class="small muted">잘못 나뉜 줄은 칸 안에서 고치거나 옮겨 주세요. ${miss.length ? '<span class="tag gold">기록을 못 찾은 학생 ' + miss.length + '명</span> ' + miss.map(s => esc(s.name)).join(', ') : '<span class="tag">모든 학생 기록을 찾았습니다</span>'}</p>` : '<p class="small muted">한 줄이 근거 하나가 됩니다. 가정·건강·갈등 같은 낱말이 든 줄은 행동발달 화면에서 기본으로 빠져 있습니다(민감).</p>'}
      ${P && P.skipped.length ? `<details style="margin-bottom:8px"><summary class="small muted">어느 학생인지 몰라 뺀 줄 ${P.skipped.length}개</summary><div class="small muted" style="white-space:pre-wrap">${esc(P.skipped.join('\n'))}</div></details>` : ''}
      <div class="grid g2">${M.roster.map(s => `<div><label class="f">${s.no}. ${esc(s.name)} <span class="muted small">${val(s) ? val(s).split('\n').filter(Boolean).length + '줄' : ''}</span></label><textarea data-c="${s.id}" style="min-height:80px">${esc(val(s))}</textarea></div>`).join('')}</div></div>`;
    if ($('cCancel')) $('cCancel').onclick = () => { counselPreview = null; show(); };
    $('cSave').onclick = async () => {
      if (P && !confirm('나눈 상담 기록을 저장합니다. 이 화면의 칸이 빈 학생은 저장된 상담 기록이 지워집니다. 진행할까요?')) return;
      const label = $('cLabel').value.trim() || '상담';
      busy('상담 기록 저장 중...', 50);
      await Promise.all(M.roster.map(s => {
        const t = box.querySelector(`[data-c="${s.id}"]`).value.trim(), d = D(s.id), old = d.counsel || {};
        if (t === (old.text || '') && label === (old.label || label)) return null;
        d.counsel = t ? { text: t, label, at: Date.now() } : null;
        return saveDraft(s.id, true);
      }));
      busy(null); counselPreview = null; toast('상담 기록을 저장했습니다. 행동발달 평어 근거에 "상담 기록"으로 나옵니다.', 4000); render();
    };
  };
  $('cFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { busy('파일 읽는 중...', 50); $('cTxt').value = /\.pdf$/i.test(f.name) ? await pdfText(f) : await f.text(); } catch (er) { toast('파일을 읽지 못했습니다: ' + er.message, 5000); }
    busy(null);
  };
  $('cSplit').onclick = () => {
    const t = $('cTxt').value; if (!t.trim()) return toast('상담 메모를 붙여 넣어 주세요.');
    counselPreview = splitCounsel(t); $('cTxt').value = ''; show();
    toast(Object.keys(counselPreview.by).length + '명의 기록을 찾았습니다. 확인 후 [저장]을 눌러 주세요.', 4000);
  };
  show();
}
function linkInfo(s) {
  const out = [];
  const E = collect(s);
  if (M.diary) out.push('관찰 ' + E.obs.length);
  if (M.praise) out.push(praiseOf(s) ? '칭찬밭 ✓' : '<span style="color:var(--warn)">칭찬밭 ✗</span>');
  if (M.pf) out.push('작품 ' + E.works.length);
  return out.join(' · ');
}

function vSettings(el) {
  const S = M.settings, L = Object.assign({}, AI.DEFAULT_LIMITS, S.limits || {});
  head(el, '연결 · 설정', '학년도, AI 키, 글자 수, 기재 금지어를 정합니다.', '<button class="btn pri" id="saveS">설정 저장</button>');
  const ks = AI.keySource();
  el.insertAdjacentHTML('beforeend', `
  <div class="card"><h3>앱 연결</h3>
    ${['diary', 'praise'].map(k => `<div class="conn"><b>${k === 'diary' ? '📔 원다이어리' : '🌱 칭찬밭'}</b><span class="small muted">${k === 'diary' ? 'one-diary' : 'praise-class2'}</span><span class="s">${M[k] && !M.errors[k] ? '<span class="tag">연결됨</span>' : '<span class="tag warn">' + esc(M.errors[k] || '미연결') + '</span>'} <button class="btn sm" data-conn="${k}">${M[k] ? '다시 연결' : '연결'}</button></span></div>`).join('')}
    <div class="conn"><b>📁 포트폴리오</b><span class="small muted">smart-portfolio-2026 (통합앱 저장소)</span><span class="s">${M.errors.pf ? '<span class="tag warn">' + esc(M.errors.pf) + '</span>' : '<span class="tag">연결됨</span>'}</span></div>
    <p class="small muted">같은 구글 계정으로 각 앱에 한 번씩 로그인합니다. 팝업이 막히면 주소창 오른쪽의 팝업 허용을 눌러 주세요.</p></div>
  <div class="card"><h3>학년도</h3><div class="grid g3">
    <div><label class="f">학년도</label><input type="number" id="sYear" value="${M.year}"></div>
    <div><label class="f">시작일</label><input type="date" id="sStart" value="${S.start || yearRange().start}"></div>
    <div><label class="f">종료일</label><input type="date" id="sEnd" value="${S.end || yearRange().end}"></div></div>
    <p class="small muted">이 기간의 자료만 모아 평어를 만듭니다. 학년도를 바꾸면 명부와 초안도 그 학년도 것으로 바뀝니다.</p></div>
  <div class="card"><h3>AI 키</h3>
    <label class="f">Gemini API 키 ${ks ? '<span class="tag">' + ks + '</span>' : '<span class="tag warn">없음</span>'}</label>
    <input type="password" id="sKey" value="${esc(S.apiKey || '')}" placeholder="비워 두면 포트폴리오·원다이어리에 저장된 키를 씁니다">
    <label class="f">모델 이름 (선택, 쉼표로 여러 개)</label><input type="text" id="sModels" value="${esc(S.models || '')}" placeholder="비워 두면 gemini-3.8-flash → gemini-3.5-flash-lite 순서">
    <label class="f">AI 사용 방식</label><select id="sMode"><option value="auto" ${S.aiMode !== 'manual' ? 'selected' : ''}>자동: 키가 있으면 API로 바로, 없으면 Gemini 채팅에 복사·붙여 넣기</option><option value="manual" ${S.aiMode === 'manual' ? 'selected' : ''}>항상 Gemini 채팅에 복사·붙여 넣기 (API 키 안 씀)</option></select>
    <p class="small muted">복사·붙여 넣기 방식은 API 키 없이 학교 계정 Gemini(채팅)로 씁니다. 학생마다 붙여 넣는 수고가 있지만 비용이 없습니다.</p>
    <p class="small muted">🔒 AI에는 학생 이름을 보내지 않습니다. 대상 학생은 "학생", 다른 학생은 "친구"로 바꿔 보냅니다.</p></div>
  <div class="card"><h3>글자 수 제한 (학교 기재요령에 맞게 고쳐 주세요)</h3><div class="grid g4">
    ${Object.keys(AI.DEFAULT_LIMITS).map(k => `<div><label class="f">${AI.LIMIT_LABEL[k]}</label><input type="number" data-lim="${k}" value="${L[k]}"></div>`).join('')}</div></div>
  <div class="card"><h3>기재 금지어 점검 목록</h3><p class="small muted">한 줄에 하나씩. 평어에 들어 있으면 빨간 표시가 뜹니다. (정규식 사용 가능)</p>
    <textarea id="sForbid" style="min-height:160px">${esc(S.forbidden || AI.DEFAULT_FORBIDDEN)}</textarea></div>
  <div class="card"><h3>나만의 작성 지침 (AI에게 매번 함께 전달)</h3><div class="grid g3">
    <div><label class="f">행동발달</label><textarea id="tHaeng" placeholder="예: 첫 문장은 학생의 대표 강점으로 시작">${esc(S.tone_haeng || '')}</textarea></div>
    <div><label class="f">창체</label><textarea id="tChang" placeholder="예: 활동마다 느낀 점을 한 구절 넣기">${esc(S.tone_chang || '')}</textarea></div>
    <div><label class="f">교과 (모든 교과 공통)</label><textarea id="tSubj">${esc(S.tone_subj || '')}</textarea></div></div></div>`);
  el.querySelectorAll('[data-conn]').forEach(b => b.onclick = () => connectOne(b.dataset.conn));
  $('saveS').onclick = async () => {
    const newYear = Number($('sYear').value) || M.year;
    Object.assign(S, { year: newYear, start: $('sStart').value, end: $('sEnd').value, apiKey: $('sKey').value.trim(), aiMode: $('sMode').value, models: $('sModels').value.trim(), forbidden: $('sForbid').value, tone_haeng: $('tHaeng').value, tone_chang: $('tChang').value, tone_subj: $('tSubj').value, limits: {} });
    if (newYear !== M.year) { S.start = ''; S.end = ''; }
    el.querySelectorAll('[data-lim]').forEach(i => { S.limits[i.dataset.lim] = Number(i.value) || AI.DEFAULT_LIMITS[i.dataset.lim]; });
    await moveYear(newYear);
    render();
  };
}

const BANK_KINDS = () => [['haeng', '행동발달'], ['chang', '창체']].concat(SUBJECTS.map(s => ['subj_' + s, '교과 · ' + (s === '학교자율' ? '학교자율시간' : s)]));
const BANK_SRC = ['출판사 평어', '앱에서 확정한 평어', '기존 평어 예시', '기타'];
/** 은행 묶음 목록 (예전 한 덩어리 글은 "기존 자료" 묶음 하나로 보임) */
function bankPacks(kind) { const b = M.banks[kind] || {}; return Array.isArray(b.packs) ? b.packs : (b.text ? [{ id: 'old', name: '기존 자료', src: '기존 평어 예시', at: b.updatedAt || 0, text: b.text }] : []); }
async function saveBank(kind, packs) {
  const doc = { packs, text: '', updatedAt: Date.now() };
  if (new Blob([JSON.stringify(doc)]).size > 950000) throw new Error('이 칸의 은행이 너무 큽니다(1MB). 오래된 묶음을 지워 주세요.');
  M.banks[kind] = doc; await store.set('tm/banks/items/' + kind, doc);
}
/** 파일 이름으로 칸 맞추기 (국어·수학… / 창체 / 행발·종합의견) */
function bankKindOf(name) {
  const n = String(name || '').replace(/\s/g, '');
  if (/행발|행동특성|행동발달|종합의견/.test(n) && !/국어|도덕|수학|사회|과학|음악|미술|체육|영어/.test(n)) return 'haeng';
  if (/창체|창의적체험/.test(n)) return 'chang';
  const s = SUBJECTS.find(s => n.indexOf(s === '학교자율' ? '자율' : s) >= 0);
  return s ? 'subj_' + s : '';
}
function bankSrcOf(name) { return /비상|동아|천재|미래엔|지학사|아이스크림|금성|교학사|출판|교과평어/.test(name) ? '출판사 평어' : '기존 평어 예시'; }
function vBank(el) {
  const kind = BANK_KINDS().some(k => k[0] === route.c) ? route.c : 'haeng';
  const packs = bankPacks(kind);
  const cnt = p => String(p.text || '').split('\n').filter(s => s.trim()).length;
  head(el, '문장 은행', '평어 예시(출판사 평어, 지난해 확정 평어 등)를 묶음으로 쌓아 둡니다. AI가 평어를 쓸 때 문체와 표현의 예시로 씁니다. 해마다 더해 가세요.');
  el.insertAdjacentHTML('beforeend', `<div class="tabs">${BANK_KINDS().map(k => { const n = bankPacks(k[0]).length; return `<a href="#base/bank/${k[0]}" class="${k[0] === kind ? 'on' : ''}">${k[1]}${n ? ' <span class="muted small">' + n + '</span>' : ''}</a>`; }).join('')}</div>
  <div class="card"><div class="row"><h3 style="margin:0">${esc(BANK_KINDS().find(k => k[0] === kind)[1])} · 묶음 ${packs.length}개 <span class="tag">${packs.reduce((a, p) => a + cnt(p), 0)}줄</span></h3><span class="sp"></span>
    <label class="btn sm pri" title="여러 파일을 한 번에 고르면 파일 이름의 과목(국어·수학…·창체·행발)에 맞춰 칸을 나눠 넣습니다">파일 첨부 (txt·csv·xlsx, 여러 개)<input type="file" id="bFile" accept=".txt,.csv,.tsv,.xlsx" class="hidden" multiple></label></div>
    <p class="small muted">한 줄에 한 문장. "분류[탭]문장"이면 분류(단원 이름 등)로 단원에 맞춰 골라 씁니다. 기초자료/가명 폴더의 txt를 그대로 첨부해도 됩니다. <b>학생 이름이 없는 자료만</b> 넣어 주세요.</p>
    ${packs.length ? packs.map((p, i) => `<details class="ev" style="display:block"><summary class="row" style="gap:8px"><b>${esc(p.name)}</b><span class="tag ${p.src === '출판사 평어' ? 'gold' : p.src === '앱에서 확정한 평어' ? 'blue' : 'gray'}">${esc(p.src || '기타')}</span><span class="muted small">${cnt(p)}줄${p.at ? ' · ' + new Date(p.at).toLocaleDateString() : ''}</span><span class="sp"></span><button class="btn sm warn" data-bdel="${i}">삭제</button></summary>
      <div class="small" style="white-space:pre-wrap;max-height:260px;overflow:auto;margin-top:6px">${esc(String(p.text || '').slice(0, 6000))}${String(p.text || '').length > 6000 ? '\n…' : ''}</div></details>`).join('') : '<div class="empty">아직 묶음이 없습니다. 파일을 첨부하거나 아래에 붙여 넣으세요.</div>'}
  </div>
  <div class="card"><h3>붙여 넣어 묶음 추가</h3><div class="row"><input type="text" id="bName" placeholder="묶음 이름 (예: 비상교육 국어 3-2)" style="flex:1"><select id="bSrc" style="width:170px">${BANK_SRC.map(s => `<option>${s}</option>`).join('')}</select></div>
    <textarea id="bText" style="min-height:160px;margin-top:6px;font-size:13.5px" placeholder="한 줄에 한 문장"></textarea><div class="row" style="margin-top:6px"><span class="sp"></span><button class="btn pri" id="bAdd">묶음 추가</button></div></div>`);
  const leakOk = t => { const leak = AI.check(t, 0).filter(x => /이름/.test(x.msg)); return !leak.length || confirm('명부에 있는 학생 이름이 들어 있습니다: ' + leak.map(x => x.msg.split(': ')[1]).join(', ') + '\n그래도 넣을까요?'); };
  const addPacks = async list => {
    try {
      const by = {};
      list.forEach(x => (by[x.kind] = by[x.kind] || []).push({ id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: x.name, src: x.src, at: Date.now(), text: x.text }));
      for (const k of Object.keys(by)) await saveBank(k, bankPacks(k).concat(by[k]));
      toast(Object.keys(by).map(k => BANK_KINDS().find(b => b[0] === k)[1] + ' ' + by[k].length + '개').join(', ') + ' 묶음을 더했습니다.', 5000); render();
    } catch (e) { toast(e.message, 6000); }
  };
  $('bAdd').onclick = () => {
    const t = $('bText').value.trim(); if (!t) return toast('문장을 붙여 넣어 주세요.');
    if (!leakOk(t)) return;
    addPacks([{ kind, name: $('bName').value.trim() || '붙여 넣은 자료', src: $('bSrc').value, text: t }]);
  };
  $('bFile').onchange = async e => {
    const list = [];
    for (const f of e.target.files) { const t = (/[.](txt|md)$/i.test(f.name) ? parseBankText(await f.text()) : await fileToLines(f)).trim(); if (t) list.push({ kind: bankKindOf(f.name) || kind, name: f.name.replace(/\.[^.]+$/, ''), src: bankSrcOf(f.name), text: t }); }
    if (!list.length) return toast('읽은 문장이 없습니다.');
    if (!leakOk(list.map(x => x.text).join('\n'))) return;
    addPacks(list);
  };
  el.querySelectorAll('[data-bdel]').forEach(b => b.onclick = async ev => {
    ev.preventDefault();
    const p = packs[Number(b.dataset.bdel)];
    if (!confirm('"' + p.name + '" 묶음(' + cnt(p) + '줄)을 지울까요? 되돌릴 수 없습니다.')) return;
    await saveBank(kind, packs.filter(x => x !== p)); render();
  });
}
/** 마감: 올해 확정한 평어를 은행에 쌓기 (내년 예시로) */
async function bankThisYear() {
  const add = {};
  const push = (k, t) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length > 20) (add[k] = add[k] || []).push(t); };
  M.roster.forEach(s => {
    const d = M.drafts[s.id] || {};
    if (d.haeng && d.haeng.locked) push('haeng', d.haeng.text);
    if (d.chang && d.chang.locked) ['jayul', 'dong', 'jinro'].forEach(f => push('chang', d.chang[f]));
    SUBJECTS.forEach(x => { const o = (d.subj || {})[x]; if (o && o.locked) push('subj_' + x, o.text); });
  });
  const kinds = Object.keys(add);
  if (!kinds.length) return toast('확정한 평어가 없습니다. 확정한 글만 은행에 쌓습니다.', 5000);
  const name = M.year + '학년도 확정 평어';
  for (const k of kinds) {
    const text = add[k].map(t => AI.mask(t, null)).join('\n');
    await saveBank(k, bankPacks(k).filter(p => p.name !== name).concat([{ id: 'y' + M.year, name, src: '앱에서 확정한 평어', at: Date.now(), text }]));
  }
  toast(kinds.length + '개 칸에 "' + name + '" 묶음을 쌓았습니다(다시 누르면 새로 바꿉니다).', 6000);
}
async function fileToLines(f) {
  if (/\.xlsx$/i.test(f.name)) {
    const X = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
    const wb = X.read(await f.arrayBuffer());
    const out = [];
    wb.SheetNames.forEach(n => X.utils.sheet_to_json(wb.Sheets[n], { header: 1 }).forEach(r => { const long = r.map(String).filter(c => c.length > 15); if (long.length) out.push(long.join('\n')); }));
    return out.join('\n');
  }
  const t = await f.text();
  return t.split(/\r?\n/).map(l => l.split('\t').filter(c => c.trim().length > 15).join('\n')).filter(Boolean).join('\n');
}

/* ================= 2~4. 앱별 방 ================= */
function roomHead(el, k, title, desc, url) {
  head(el, title, desc, `<a class="btn pri" href="${url}" target="_blank" rel="noopener">${title.split(' ')[1] || title} 열기 ↗</a>`);
  if (M.errors[k]) el.insertAdjacentHTML('beforeend', `<div class="note red" style="margin-bottom:14px">연결되지 않았습니다 (${esc(M.errors[k])}). ${k !== 'pf' ? '<button class="btn sm" id="cn">연결하기</button>' : ''}</div>`);
  if ($('cn')) $('cn').onclick = () => connectOne(k);
}
function vDiary(el) {
  roomHead(el, 'diary', '📔 원다이어리', '학급경영 기록 → 행동발달(관찰일지·교사 의견), 창체(학교행사), 교과(수업 기록)에 쓰입니다.', CFG.apps.diary);
  if (!M.diary) return;
  const sh = M.diary.sheets, c = n => Math.max(0, (sh[n] || []).length - 1);
  const obs = (sh['관찰일지_DB'] || []).slice(1).filter(r => inYear(r[0])).sort((a, b) => String(ymd(b[0])).localeCompare(ymd(a[0]))).slice(0, 15);
  el.insertAdjacentHTML('beforeend', `<div class="grid g4">
    <div class="stat"><b>${c('관찰일지_DB')}</b><span>관찰일지 → 행동발달</span></div>
    <div class="stat"><b>${schoolEvents().length}</b><span>올해 학교행사 → 창체</span></div>
    <div class="stat"><b>${c('AI평가_DB')}</b><span>AI평어 교사 의견 → 행동발달</span></div>
    <div class="stat"><b>${c('주간/일일기록_DB')}</b><span>수업 기록 → 교과</span></div></div>
  <div class="card" style="margin-top:14px"><h3>최근 관찰일지</h3><table class="t"><thead><tr><th style="width:100px">날짜</th><th style="width:140px">학생</th><th>내용</th></tr></thead><tbody>
  ${obs.map(r => `<tr><td>${esc(ymd(r[0]))}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">올해 관찰일지가 없습니다.</td></tr>'}</tbody></table></div>`);
}
function vPraise(el) {
  roomHead(el, 'praise', '🌱 칭찬밭', '칭찬·역할·미션 누적 기록 → 행동발달 평어의 객관적 근거가 됩니다.', CFG.apps.praise);
  if (!M.praise) return;
  const rows = M.roster.map(s => { const E = collect(s); return { s, p: E.p }; });
  el.insertAdjacentHTML('beforeend', `<div class="card"><table class="t"><thead><tr><th>번호</th><th>이름</th><th>칭찬</th><th>발표</th><th>역할</th><th>미션</th><th>지도 기록</th></tr></thead><tbody>
  ${rows.map(({ s, p }) => p ? `<tr><td>${s.no}</td><td>${esc(s.name)}</td><td>${p.angel.length}</td><td>${p.speech}</td><td class="small">${esc(p.roles.map(r => r.text.split(' (')[0]).join(', '))}</td><td class="small">${esc(p.missions.map(m => m.text.split(' (')[0]).join(', '))}</td><td>${p.red.length || ''}</td></tr>` : `<tr><td>${s.no}</td><td>${esc(s.name)}</td><td colspan="5" class="muted small">칭찬밭에서 찾지 못함 (명부의 다른 이름 확인)</td></tr>`).join('')}</tbody></table></div>` + redClassHtml());
}
function vPortfolio(el) {
  roomHead(el, 'pf', '📁 포트폴리오', '수업 결과물·교사 평가 → 교과 평어, 학생별 1년 기록, 학부모용 PDF에 쓰입니다.', CFG.apps.portfolio);
  if (!M.pf) return;
  const ws = M.pf.works.filter(w => inYear(w.date)), bySub = {};
  ws.forEach(w => { const k = w.subject || '기타'; bySub[k] = bySub[k] || { n: 0, e: 0 }; bySub[k].n++; if (w.eval) bySub[k].e++; });
  el.insertAdjacentHTML('beforeend', `<div class="grid g3"><div class="stat"><b>${M.pf.classes.filter(c => inYear(c.date)).length}</b><span>올해 수업</span></div><div class="stat"><b>${ws.length}</b><span>올해 작품</span></div><div class="stat"><b>${ws.filter(w => w.eval).length}</b><span>교사 평가 작성</span></div></div>
  <div class="card" style="margin-top:14px"><h3>교과별 작품</h3><table class="t"><thead><tr><th>교과</th><th>작품 수</th><th>교사 평가</th></tr></thead><tbody>${Object.keys(bySub).map(k => `<tr><td>${esc(k)}</td><td>${bySub[k].n}</td><td>${bySub[k].e}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">올해 작품이 없습니다.</td></tr>'}</tbody></table></div>`);
}

/* ================= 5. 하루 기록 (녹음 → Gemini 정리 → 칭찬·지도 · 학부모 문자) ================= */
const dayTimers = {};
function dayDoc(date) { const d = M.daily[date] = M.daily[date] || { date, items: [], msgs: {} }; d.items = d.items || []; d.msgs = d.msgs || {}; return d; }
function saveDay(date, now) {
  clearTimeout(dayTimers[date]);
  const run = () => { const d = dayDoc(date); d.updatedAt = Date.now(); return store.set('tm/y' + M.year + '/daily/' + date, d).catch(e => toast('저장 실패: ' + e.message, 5000)); };
  if (now) return run();
  dayTimers[date] = setTimeout(run, 700);
}
const stById = id => M.roster.find(s => s.id === id);
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
function smsInfo(t) { const b = DY.smsBytes(t); return t ? [...String(t)].length + '자 · ' + b + 'byte · ' + (b <= 90 ? '단문' : '장문(LMS)') : ''; }

function vDaily(el) {
  const b = ['day', 'log', 'guide'].includes(route.b) ? route.b : 'day';
  head(el, '🎙️ 하루 기록', '하루 녹음을 Gemini로 정리한 글을 넣으면 학생별 칭찬 · 관찰 · 지도로 나누고, 칭찬 문자 초안을 만듭니다.');
  el.insertAdjacentHTML('beforeend', `<div class="tabs">${[['day', '오늘 정리 · 문자'], ['log', '학생별 누가기록'], ['guide', '녹음 안내']].map(t => `<a href="#daily/${t[0]}" class="${t[0] === b ? 'on' : ''}">${t[1]}</a>`).join('')}</div><div id="dv"></div>`);
  if (!M.roster.length) { $('dv').innerHTML = '<div class="card empty">학생 명부가 비어 있습니다. <a href="#base/roster">기초데이터 → 학생 명부</a>를 먼저 만들어 주세요.</div>'; return; }
  ({ day: dDay, log: dLog, guide: dGuide })[b]($('dv'));
}

/* ---------- 오늘 정리 · 문자 ---------- */
function dDay(el) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(route.c) ? route.c : today();
  const D0 = dayDoc(date), items = D0.items, S = M.settings;
  const days = DY.dailyDays().filter(d => d !== date && (M.daily[d].items || []).length).slice(-10).reverse();
  const cnt = k => items.filter(i => i.kind === k && i.on !== false).length;
  const unk = items.filter(i => i.kind !== '학급' && !i.sid && i.on !== false).length;
  const order = { 칭찬: 0, 관찰: 1, 지도: 2, 학급: 3 }, no = id => (stById(id) || { no: 999 }).no;
  const sorted = items.slice().sort((a, b) => (order[a.kind] - order[b.kind]) || ((a.sid ? 0 : 1) - (b.sid ? 0 : 1)) || (no(a.sid) - no(b.sid)));
  const row = it => `<tr data-id="${it.id}" class="${it.on === false ? 'off' : ''}" style="${it.on === false ? 'opacity:.45' : ''}">
    <td><input type="checkbox" data-f="on" ${it.on !== false ? 'checked' : ''} style="width:auto" title="체크를 빼면 기록에 쓰지 않음"></td>
    <td><select data-f="kind">${DY.KINDS.map(k => `<option ${k === it.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></td>
    <td>${it.kind === '학급' ? '<span class="muted small">학급 전체</span>' : `<select data-f="sid" style="${it.sid ? '' : 'border-color:var(--warn)'}"><option value="">이름 확인 필요</option>${M.roster.map(s => `<option value="${s.id}" ${s.id === it.sid ? 'selected' : ''}>${s.no}. ${esc(s.name)}</option>`).join('')}</select>${!it.sid && it.who && it.who !== '모름' ? '<div class="small" style="color:var(--warn)">받아 적힌 이름: ' + esc(it.who) + '</div>' : ''}`}</td>
    <td><input type="text" data-f="sit" value="${esc(it.sit || '')}" placeholder="상황"></td>
    <td><input type="text" data-f="text" value="${esc(it.text || '')}"></td>
    <td><button class="btn sm warn" data-del title="지우기">✕</button></td></tr>`;
  el.innerHTML = `
  <div class="card"><div class="row"><b>날짜</b><input type="date" id="dDate" value="${date}" style="width:170px">
    ${days.length ? '<span class="small muted">최근:</span>' + days.map(d => `<a class="tag gray" href="#daily/day/${d}">${d.slice(5)} · ${(M.daily[d].items || []).length}</a>`).join(' ') : ''}</div></div>
  <div class="grid g2">
    <div class="card"><h3>① Gemini에서 녹음 정리하기</h3>
      <ol class="small" style="margin:0 0 8px;padding-left:18px;line-height:1.8">
        <li>학교 계정 Gemini에 오늘 녹음 파일(또는 받아 적은 글)을 올립니다.</li>
        <li><b>지시문 복사</b>를 눌러 녹음과 함께 붙여 넣고 보냅니다.</li>
        <li>Gemini의 답을 통째로 복사해 ②에 붙여 넣습니다. 녹음이 길면 오전 · 오후로 나눠 여러 번 넣어도 됩니다.</li></ol>
      <label class="row small" style="gap:6px"><input type="checkbox" id="dNames" ${S.dailyNames ? 'checked' : ''} style="width:auto">지시문에 우리 반 이름 목록 넣기 <span class="muted">(이름 받아쓰기가 정확해지지만, 명단이 Gemini로 갑니다)</span></label>
      <details class="small" style="margin-top:6px"><summary class="muted">지시문에 덧붙일 말</summary><textarea id="dExtra" style="min-height:60px" placeholder="예: 우리 반은 칭찬할 때 '별 하나'라고 말합니다.">${esc(S.dailyExtra || '')}</textarea></details>
      <div class="row" style="margin-top:8px"><button class="btn pri" id="dCopy">지시문 복사</button><a class="btn" href="https://gemini.google.com/app" target="gemini" rel="noopener">Gemini 열기 ↗</a><a class="small" href="#daily/guide">녹음 요령 보기</a></div></div>
    <div class="card"><h3>② 정리 결과 넣기</h3>
      <textarea id="dRaw" style="min-height:128px" placeholder="[칭찬] 김하람 | 2교시 수학 | 친구에게 풀이를 설명해 줌&#10;처럼 생긴 Gemini의 답을 붙여 넣으세요"></textarea>
      <div class="row" style="margin-top:8px"><label class="btn sm">텍스트 파일에서<input type="file" id="dFile" accept=".txt,.md,.text" class="hidden"></label>${M.demoMode ? '<button class="btn sm" id="dDemo">예시 넣기</button>' : ''}<span class="sp"></span><button class="btn pri" id="dRead">읽어 들이기</button></div>
      <p class="small muted" style="margin:6px 0 0">읽어 들이면 <b>${date}</b> 기록에 이어서 추가됩니다.</p></div>
  </div>
  <div class="card"><div class="row"><h3 style="margin:0">③ 확인 · 고치기</h3><span class="muted small">${date}</span>
      <span class="tag gold">칭찬 ${cnt('칭찬')}</span><span class="tag blue">관찰 ${cnt('관찰')}</span><span class="tag warn">지도 ${cnt('지도')}</span><span class="tag gray">학급 ${cnt('학급')}</span>${unk ? '<span class="tag warn">이름 확인 필요 ' + unk + '</span>' : ''}
      <span class="sp"></span><button class="btn sm" id="dAdd">+ 직접 추가</button>${items.length ? '<button class="btn sm warn" id="dClear">이 날 기록 지우기</button>' : ''}</div>
    <p class="small muted" style="margin:6px 0 10px">고친 내용은 바로 저장됩니다. 체크를 빼면 누가기록 · 평어에 쓰이지 않습니다. <b>지도</b>는 학부모 문자에 쓰이지 않고, 행동발달 평어 근거에서도 기본으로 빠집니다. 이름을 고르면 받아 적힌 이름이 그 학생의 "다른 이름"으로 기억됩니다.</p>
    ${items.length ? `<div style="overflow:auto"><table class="t"><thead><tr><th style="width:30px"></th><th style="width:84px">구분</th><th style="width:170px">학생</th><th style="width:180px">상황</th><th>행동</th><th style="width:44px"></th></tr></thead><tbody>${sorted.map(row).join('')}</tbody></table></div>` : '<div class="empty">아직 기록이 없습니다. ① · ②를 따라 넣어 주세요.</div>'}
  </div>
  <div class="card" id="dMsg"></div>`;

  $('dDate').onchange = () => { if ($('dDate').value) go('daily/day/' + $('dDate').value); };
  const keepOpt = async () => { S.dailyNames = $('dNames').checked; S.dailyExtra = $('dExtra').value; await store.set('tm/settings', S).catch(() => {}); };
  $('dNames').onchange = keepOpt; $('dExtra').onchange = keepOpt;
  $('dCopy').onclick = async () => {
    await keepOpt();
    const p = DY.geminiPrompt({ withNames: S.dailyNames, extra: S.dailyExtra });
    navigator.clipboard.writeText(p).then(() => toast('지시문을 복사했습니다. Gemini에 녹음 파일과 함께 붙여 넣으세요.', 4000), () => { $('dRaw').value = p; toast('자동 복사가 막혔습니다. ② 칸에 넣어 두었으니 직접 복사해 주세요.', 5000); });
  };
  if ($('dDemo')) $('dDemo').onclick = () => { $('dRaw').value = DY.demoDailyText(); };
  $('dFile').onchange = async e => { const f = e.target.files[0]; if (f) $('dRaw').value = await f.text(); };
  $('dRead').onclick = () => {
    const raw = $('dRaw').value.trim(); if (!raw) return toast('Gemini의 답을 붙여 넣어 주세요.');
    const r = DY.parseDaily(raw);
    if (!r.items.length) return toast('읽을 줄이 없습니다. "[칭찬] 이름 | 상황 | 행동" 형식인지 확인해 주세요.', 6000);
    D0.items = D0.items.concat(r.items);
    D0.raw = ((D0.raw ? D0.raw + '\n\n' : '') + raw).slice(-200000);
    saveDay(date, true);
    const u = r.items.filter(i => i.kind !== '학급' && !i.sid).length;
    toast(r.items.length + '줄을 읽었습니다.' + (u ? ' 이름 확인이 필요한 줄 ' + u + '개는 학생을 골라 주세요.' : '') + (r.skipped.length ? ' 형식이 달라 건너뛴 줄 ' + r.skipped.length + '개.' : ''), 6000);
    render();
  };
  $('dAdd').onclick = () => { D0.items.push({ id: 'i' + Date.now().toString(36), kind: '칭찬', sid: '', who: '', sit: '', text: '', on: true, src: 'manual' }); saveDay(date); render(); };
  if ($('dClear')) $('dClear').onclick = async () => {
    if (!confirm(date + '의 하루 기록 ' + items.length + '줄과 문자 초안을 모두 지웁니다. 되돌릴 수 없습니다. 진행할까요?')) return;
    delete M.daily[date]; await store.del('tm/y' + M.year + '/daily/' + date).catch(e => toast('지우기 실패: ' + e.message, 5000)); render();
  };
  el.querySelectorAll('tr[data-id]').forEach(tr => {
    const it = D0.items.find(x => x.id === tr.dataset.id); if (!it) return;
    tr.querySelectorAll('[data-f]').forEach(inp => inp.onchange = async () => {
      const f = inp.dataset.f;
      if (f === 'on') it.on = inp.checked; else it[f] = inp.value.trim();
      if (f === 'sid' && it.sid && it.who && it.who !== '모름' && !findStudent(it.who)) {
        const st = stById(it.sid); st.aliases = (st.aliases || []).concat(it.who); await saveRoster(true);
        D0.items.forEach(x => { if (!x.sid && x.who === it.who) x.sid = st.id; });
        toast('"' + it.who + '"을(를) ' + st.name + ' 학생의 다른 이름으로 기억합니다.');
      }
      saveDay(date);
      if (f === 'text' || f === 'sit') dMsgs($('dMsg'), date); else render();
    });
    tr.querySelector('[data-del]').onclick = () => { D0.items = D0.items.filter(x => x !== it); saveDay(date); render(); };
  });
  dMsgs($('dMsg'), date);
}

/* ---------- 학부모 칭찬 문자 ---------- */
function dMsgs(box, date) {
  const D0 = dayDoc(date), S = M.settings, MS = Object.assign({}, DY.DEFAULT_MSG, S.msg || {});
  const todayPraise = st => D0.items.filter(i => i.sid === st.id && i.kind === '칭찬' && i.on !== false && i.text);
  const praised = M.roster.filter(s => todayPraise(s).length);
  const month = date.slice(0, 7);
  const sentThisMonth = st => DY.dailyDays().filter(d => d.slice(0, 7) === month && ((M.daily[d].msgs || {})[st.id] || {}).sent).length;
  if (!praised.length) { box.innerHTML = '<h3>④ 학부모 칭찬 문자</h3><div class="empty small">이 날 칭찬 기록이 있는 학생이 없습니다. ③에서 구분을 "칭찬"으로 하고 학생을 고르면 여기에 나타납니다.</div>'; return; }
  box.innerHTML = `<div class="row"><h3 style="margin:0">④ 학부모 칭찬 문자</h3><span class="tag">${praised.length}명</span><span class="sp"></span><button class="btn pri" id="mAll">🤖 체크한 학생 초안 만들기</button></div>
    <p class="small muted" style="margin:6px 0">초안을 다듬은 뒤 <b>복사</b>해서 학교 문자 서비스 등으로 선생님이 직접 보냅니다. 보낸 뒤 <b>보냄</b>을 체크하면 누가기록에 남습니다. AI에는 이름 대신 "[이름]"과 "친구"로 바꿔 보냅니다.</p>
    <details class="small" style="margin-bottom:10px"><summary class="muted">인사말 · 맺음말 · 지침 바꾸기</summary>
      <div class="grid g2"><div><label class="f">인사말 ({이름} = 김민준, {부르는이름} = 민준이)</label><input type="text" id="mHead" value="${esc(MS.head)}"></div>
      <div><label class="f">맺음말</label><input type="text" id="mTail" value="${esc(MS.tail)}"></div></div>
      <label class="f">AI에게 줄 지침 (선택)</label><input type="text" id="mTone" value="${esc(MS.tone || '')}" placeholder="예: 감탄사는 줄이고 담백하게">
      <div class="row" style="margin-top:6px"><span class="small muted">이미 만든 초안에는 적용되지 않습니다.</span><span class="sp"></span><button class="btn sm pri" id="mSet">저장</button></div></details>
    ${praised.map(st => { const m = D0.msgs[st.id] || {}, n = sentThisMonth(st); return `<div class="ev" style="display:block;${m.sent ? 'background:#f3f8f5' : ''}" data-m="${st.id}">
      <div class="row"><input type="checkbox" data-mf="pick" ${m.skip ? '' : 'checked'} style="width:auto" title="초안 만들 학생"><b>${st.no}. ${esc(st.name)}</b><span class="tag ${n ? 'gray' : 'gold'}">이번 달 문자 ${n}회</span>
        <span class="sp"></span><button class="btn sm" data-mf="gen">초안</button><button class="btn sm" data-mf="copy">복사</button><label class="row small" style="gap:4px"><input type="checkbox" data-mf="sent" ${m.sent ? 'checked' : ''} style="width:auto">보냄</label></div>
      <div class="small muted" style="margin:4px 0 6px">${todayPraise(st).map(i => '· ' + esc((i.sit ? '[' + i.sit + '] ' : '') + i.text)).join('<br>')}</div>
      <textarea data-mf="text" style="min-height:96px" placeholder="[초안]을 누르거나 직접 쓰세요">${esc(m.text || '')}</textarea><div class="small muted" data-mf="len">${smsInfo(m.text)}</div></div>`; }).join('')}`;

  $('mSet').onclick = async () => { S.msg = { head: $('mHead').value, tail: $('mTail').value, tone: $('mTone').value }; await saveSettings(); };
  const gen = async list => {
    const targets = list.map(st => ({ st, items: todayPraise(st) }));
    busy('학부모 문자 초안을 쓰는 중... (' + targets.length + '명)', 50);
    try {
      let bodies = {};
      if (M.demoMode && !AI.apiKey() && S.aiMode !== 'manual') targets.forEach(t => { bodies[t.st.id] = DY.demoBody(t.items); });
      else bodies = await AI.draftParentMsgs(targets, { tone: MS.tone });
      let n = 0;
      targets.forEach(t => { const b = bodies[t.st.id]; if (!b) return; const m = D0.msgs[t.st.id] = D0.msgs[t.st.id] || {}; m.text = DY.composeMsg(b, t.st); m.at = Date.now(); n++; });
      await saveDay(date, true);
      toast(n + '명의 초안을 만들었습니다. 읽어 보고 다듬어 주세요.' + (n < targets.length ? ' (' + (targets.length - n) + '명은 AI가 빠뜨림 — 다시 눌러 주세요)' : ''), 5000);
    } catch (e) { toast(e.message, 7000); }
    busy(null); dMsgs(box, date);
  };
  $('mAll').onclick = () => {
    const picked = praised.filter(st => { const m = D0.msgs[st.id] || {}; return !m.skip && !m.sent; });
    if (!picked.length) return toast('체크한 학생이 없거나 모두 보냄 처리되었습니다.');
    const has = picked.filter(st => (D0.msgs[st.id] || {}).text);
    if (has.length && !confirm('이미 초안이 있는 ' + has.length + '명도 새로 씁니다. 진행할까요?')) return;
    gen(picked);
  };
  box.querySelectorAll('[data-m]').forEach(card => {
    const st = stById(card.dataset.m), m = () => (D0.msgs[st.id] = D0.msgs[st.id] || {});
    const ta = card.querySelector('[data-mf="text"]');
    ta.oninput = () => { m().text = ta.value; card.querySelector('[data-mf="len"]').textContent = smsInfo(ta.value); saveDay(date); };
    card.querySelector('[data-mf="pick"]').onchange = e => { m().skip = !e.target.checked; saveDay(date); };
    card.querySelector('[data-mf="sent"]').onchange = e => { m().sent = e.target.checked; m().sentAt = e.target.checked ? Date.now() : 0; saveDay(date); dMsgs(box, date); };
    card.querySelector('[data-mf="gen"]').onclick = () => { if (m().text && !confirm(st.name + ' 학생 초안을 새로 씁니다. 진행할까요?')) return; gen([st]); };
    card.querySelector('[data-mf="copy"]').onclick = () => navigator.clipboard.writeText(ta.value || '').then(() => toast('복사했습니다. 문자 앱에 붙여 넣으세요.'));
  });
}

/* ---------- 학생별 누가기록 ---------- */
function dLog(el) {
  const t0 = today(), days = DY.dailyDays().filter(d => (M.daily[d].items || []).length);
  const rows = M.roster.map(st => {
    const its = DY.dailyOf(st), pr = its.filter(i => i.kind === '칭찬'), last = pr.length ? pr[pr.length - 1].date : '';
    return { st, its, pr: pr.length, ob: its.filter(i => i.kind === '관찰').length, gd: its.filter(i => i.kind === '지도').length, ms: DY.msgsOf(st).length, last, gap: last ? daysBetween(last, t0) : null };
  });
  const quiet = days.length ? rows.filter(r => r.gap === null || r.gap > 14) : [];
  const sel = M.roster.find(s => s.id === route.c);
  el.innerHTML = `
  <div class="grid g4"><div class="stat"><b>${days.length}일</b><span>기록한 날</span></div><div class="stat"><b>${rows.reduce((a, r) => a + r.pr, 0)}</b><span>칭찬 기록</span></div>
    <div class="stat"><b>${rows.reduce((a, r) => a + r.ms, 0)}</b><span>보낸 칭찬 문자</span></div><div class="stat"><b>${quiet.length}명</b><span>2주 넘게 칭찬 기록 없음</span></div></div>
  ${quiet.length ? `<div class="note" style="margin-top:14px">🌱 <b>요즘 칭찬 기록이 없는 학생</b> — ${quiet.map(r => `<a href="#daily/log/${r.st.id}">${esc(r.st.name)}</a>`).join(', ')}. 내일은 이 학생들의 좋은 모습을 이름과 함께 말로 짚어 주면 기록에 남습니다.</div>` : ''}
  <div class="card" style="margin-top:14px"><div class="row"><h3 style="margin:0">학생별 현황</h3><span class="sp"></span><button class="btn sm" id="lCsv">누가기록 CSV</button></div>
    <table class="t" style="margin-top:8px"><thead><tr><th>번호</th><th>이름</th><th>칭찬</th><th>관찰</th><th>지도</th><th>보낸 문자</th><th>마지막 칭찬</th></tr></thead><tbody>
    ${rows.map(r => `<tr style="cursor:pointer;${sel === r.st ? 'background:var(--soft)' : ''}" data-s="${r.st.id}"><td>${r.st.no}</td><td><b>${esc(r.st.name)}</b></td><td>${r.pr || ''}</td><td>${r.ob || ''}</td><td>${r.gd || ''}</td><td>${r.ms || ''}</td>
      <td>${r.last ? esc(r.last.slice(5)) + ' <span class="small muted">(' + r.gap + '일 전)</span>' : ''}${days.length && (r.gap === null || r.gap > 14) ? ' <span class="tag gold">챙겨 보기</span>' : ''}</td></tr>`).join('')}</tbody></table></div>
  <div id="lDet"></div>`;
  el.querySelectorAll('tr[data-s]').forEach(tr => tr.onclick = () => go('daily/log/' + tr.dataset.s));
  $('lCsv').onclick = () => {
    const out = [['날짜', '번호', '이름', '구분', '상황', '행동']];
    days.forEach(d => (M.daily[d].items || []).filter(i => i.on !== false).forEach(i => { const s = stById(i.sid); out.push([d, s ? s.no : '', s ? s.name : (i.kind === '학급' ? '학급' : i.who || ''), i.kind, i.sit || '', i.text]); }));
    downloadCsv(M.year + '_하루기록_누가기록.csv', out);
  };
  if (!sel) return;
  const r = rows.find(x => x.st === sel), ms = DY.msgsOf(sel), months = {};
  r.its.forEach(i => (months[i.date.slice(0, 7)] = months[i.date.slice(0, 7)] || []).push(i));
  $('lDet').innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">${esc(sel.name)} · 하루 기록</h3><span class="sp"></span><a class="btn sm" href="#year/haeng/${sel.id}">행동발달 평어로 →</a></div>
    <div class="tl" style="margin-top:8px">${Object.keys(months).map(m => `<div class="m">${esc(m)}</div>` + months[m].map(i => `<div class="it"><span class="tag ${DY.KIND_TAG[i.kind]}">${i.kind}</span> <a class="muted small" href="#daily/day/${i.date}">${esc(i.date.slice(5))}</a> ${i.sit ? '<span class="small muted">[' + esc(i.sit) + ']</span> ' : ''}${esc(i.text)}</div>`).join('')).join('') || '<div class="empty">아직 기록이 없습니다.</div>'}</div>
    ${ms.length ? '<h4>보낸 칭찬 문자 ' + ms.length + '통</h4>' + ms.map(x => `<div class="ev"><span class="d">${esc(x.date.slice(5))}</span><span class="tx" style="white-space:pre-wrap">${esc(x.text || '')}</span></div>`).join('') : ''}</div>`;
}

/* ---------- 녹음 안내 ---------- */
function dGuide(el) {
  el.innerHTML = `
  <div class="card"><h3>하루 흐름</h3><ol style="margin:0;padding-left:20px;line-height:1.9">
    <li>아침에 휴대폰(또는 교실 녹음기)으로 녹음을 시작합니다. 교실을 비울 때는 <b>녹음을 멈춥니다</b>.</li>
    <li>방과 후 녹음 파일을 학교 계정 Gemini에 올리고, <a href="#daily/day">오늘 정리</a>의 <b>지시문 복사</b>를 함께 붙여 넣습니다.</li>
    <li>Gemini의 답을 통합앱에 붙여 넣고, 학생 이름과 구분(칭찬 · 관찰 · 지도)을 훑어 고칩니다.</li>
    <li>칭찬 학생의 문자 초안을 만들어 다듬고, 선생님이 직접 보냅니다.</li>
    <li>쌓인 기록은 <a href="#daily/log">학생별 누가기록</a>과 <a href="#year/haeng">행동발달 평어</a>의 근거로 자동으로 들어갑니다.</li></ol></div>
  <div class="grid g2">
  <div class="card"><h3>🎯 정확도를 높이는 말 습관</h3><ul style="margin:0;padding-left:18px;line-height:1.8">
    <li>칭찬할 때 <b>이름 + 행동</b>을 함께 말합니다. "하람이가 친구한테 풀이를 설명해 줬구나, 고마워."</li>
    <li>교실 소음 속 목소리로는 학생을 구별하기 어렵습니다. <b>선생님의 말이 곧 기록의 표시</b>가 됩니다.</li>
    <li>기억해 둘 장면은 "관찰 메모, 도윤이 오늘 토의에서 근거를 두 개 들었음"처럼 짧게 말로 남겨도 됩니다.</li>
    <li>받아 적힌 이름이 틀리면 ③에서 한 번 학생을 골라 주세요. 다음부터는 그 이름을 알아봅니다.</li></ul></div>
  <div class="card"><h3>📁 녹음 파일이 길 때</h3><ul style="margin:0;padding-left:18px;line-height:1.8">
    <li>오전 · 오후(또는 교시별)로 나눠 녹음하면 Gemini가 더 꼼꼼하게 정리합니다.</li>
    <li>나눠서 정리한 답은 같은 날짜에 여러 번 <b>읽어 들이기</b>하면 이어서 쌓입니다.</li>
    <li>휴대폰 녹음 앱의 <b>텍스트 변환</b>(기기 안에서 처리)으로 먼저 글로 바꾼 뒤, 그 글을 Gemini에 넣는 방법도 있습니다. 녹음 파일이 밖으로 나가지 않아 더 안전합니다.</li></ul></div>
  </div>
  <div class="card"><h3>🔒 꼭 지켜 주세요</h3><ul style="margin:0;padding-left:18px;line-height:1.8">
    <li><b>통신비밀보호법</b>: 선생님이 참여한 대화의 녹음은 괜찮지만, 선생님이 없는 자리의 학생끼리 대화를 녹음하면 위법 소지가 있습니다. 자리를 비울 때는 녹음을 멈춥니다.</li>
    <li><b>개인정보</b>: 학생 목소리와 이름이 외부 AI로 갑니다. Gemini의 <b>활동 기록(학습 활용)</b>을 끄고, 학교 · 교육청의 생성형 AI 활용 지침을 확인해 주세요. 학생 · 보호자에게 미리 알리는 것을 권장합니다.</li>
    <li>정리가 끝난 녹음 파일은 지웁니다. 통합앱에는 정리된 글만 선생님 계정 공간에 저장됩니다.</li>
    <li><b>지도</b> 기록은 학부모 문자에 쓰이지 않고, 행동발달 평어 근거에서도 기본으로 빠집니다.</li></ul></div>`;
}

/* ================= 6. 연말 종합 ================= */
function vYear(el) {
  const tabs = [['record', '학생별 1년 기록'], ['subj', '교과 평어'], ['chang', '창체 평어'], ['haeng', '행동발달 평어'], ['report', '통지표 미리보기'], ['album', '학부모용 PDF'], ['neis', '나이스 올리기'], ['close', '마감 · 백업']];
  const b = route.b || 'record';
  head(el, '연말 종합', '세 앱의 1년 기록을 학생별로 모아 평어와 성장 기록을 만듭니다.');
  el.insertAdjacentHTML('beforeend', `<div class="tabs">${tabs.map(t => `<a href="#year/${t[0]}" class="${t[0] === b ? 'on' : ''}">${t[1]}</a>`).join('')}</div><div id="yv"></div>`);
  const chg = ['record', 'subj', 'chang', 'haeng', 'album'].includes(b) ? FL.changesFor(b) : [];
  if (chg.length) $('yv').insertAdjacentHTML('beforebegin', `<div class="note" style="margin-bottom:12px">📌 지난번 확인한 뒤 바뀐 자료가 있습니다: ${chg.map(x => esc(FL.APPS.find(a => a.k === x.s.app).name + ' › ' + x.s.menu) + ' ' + FL.changeCount(x.c) + '건').join(', ')}. 이미 쓴 평어에 반영할지 살펴보세요. <a href="#base/flow">무엇이 바뀌었는지 보기</a></div>`);
  if (!M.roster.length) { $('yv').innerHTML = '<div class="card empty">학생 명부가 비어 있습니다. <a href="#base/roster">기초데이터 → 학생 명부</a>를 먼저 만들어 주세요.</div>'; return; }
  ({ record: yRecord, subj: ySubj, chang: yChang, haeng: yHaeng, report: yReport, album: yAlbum, neis: yNeis, close: yClose }[b] || yRecord)($('yv'));
}
function studentSplit(el, kind, body) {
  const sel = M.roster.find(s => s.id === route.c) || M.roster[0];
  el.innerHTML = `<div class="split"><div class="slist">${M.roster.map(s => `<button class="${s === sel ? 'on' : ''}" data-s="${s.id}"><span>${s.no}. ${esc(s.name)}</span>${kind ? '<i class="dot d' + hasText(s.id, kind) + '"></i>' : ''}</button>`).join('')}</div><div id="sv"></div></div>`;
  el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => go('year/' + route.b + '/' + b.dataset.s));
  body($('sv'), sel);
}
function counterHtml(text, limit) {
  const m = AI.measure(text);
  return `<span class="counter ${limit && m.chars > limit ? 'over' : ''}">${m.chars}${limit ? '/' + limit : ''}자 · ${m.bytes}byte</span>`;
}
function issuesHtml(text, limit) {
  if (!String(text || '').trim()) return '';
  const is = AI.check(text, limit);
  return '<div class="issues">' + (is.length ? is.map(i => `<span class="tag ${i.lv === 'red' ? 'warn' : 'gold'}">${esc(i.msg)}</span>`).join('') : '<span class="tag">점검 통과</span>') + '</div>';
}
function bindEditor(ta, limit, onChange) {
  const box = ta.parentElement;
  const upd = () => { box.querySelector('.cwrap').innerHTML = counterHtml(ta.value, limit); box.querySelector('.iwrap').innerHTML = issuesHtml(ta.value, limit); };
  ta.addEventListener('input', () => { upd(); onChange(ta.value); });
}
function editorHtml(id, text, limit, locked, rows) {
  return `<div><textarea id="${id}" style="min-height:${rows || 150}px" ${locked ? 'readonly' : ''}>${esc(text || '')}</textarea>
    <div class="row" style="margin-top:4px"><span class="cwrap">${counterHtml(text, limit)}</span><span class="sp"></span></div><div class="iwrap">${issuesHtml(text, limit)}</div></div>`;
}
function copy(t) { navigator.clipboard.writeText(t || '').then(() => toast('복사했습니다. 나이스에 붙여 넣으세요.')); }
window.copyText = copy;

/* ---------- 키 없이 AI 쓰기: Gemini 채팅에 복사·붙여 넣기 ---------- */
AI.setManualHandler((prompt, wantJson) => new Promise((resolve, reject) => {
  let box = $('manual');
  if (!box) { box = document.createElement('div'); box.id = 'manual'; document.body.appendChild(box); }
  const who = $('busySub') && $('busySub').textContent ? ' · ' + esc($('busySub').textContent) : '';
  box.innerHTML = `<div class="box"><div class="row"><h3 style="margin:0">Gemini 채팅으로 쓰기${who}</h3><span class="sp"></span><span class="tag">API 키 없이</span></div>
    <ol class="small"><li><b>① 복사</b>를 누릅니다. (학생 이름은 이미 "학생/친구"로 바뀌어 있습니다)</li>
    <li><b>② Gemini 열기</b>로 학교 계정 Gemini 채팅에 붙여 넣고 보냅니다.</li>
    <li>Gemini의 답을 <b>통째로 복사</b>해 아래 칸에 붙여 넣고 <b>넣기</b>를 누릅니다.</li></ol>
    <details><summary class="small muted">보낼 내용 보기</summary><textarea id="mp" readonly>${esc(prompt)}</textarea></details>
    <div class="row" style="margin:10px 0"><button class="btn pri" id="mc">① 복사</button><a class="btn" href="https://gemini.google.com/app" target="gemini" rel="noopener">② Gemini 열기</a><span class="small muted" id="mcs"></span></div>
    <label class="f">Gemini의 답 붙여 넣기</label><textarea id="ma" placeholder="${wantJson ? '{&quot;text&quot;: ...} 처럼 생긴 답을 그대로 붙여 넣으세요' : 'Gemini가 쓴 글을 붙여 넣으세요'}"></textarea>
    <div class="row" style="margin-top:10px"><span class="small muted">한 학생씩 차례로 열립니다. 그만하려면 취소를 누르세요.</span><span class="sp"></span><button class="btn" id="mx">취소</button><button class="btn pri" id="mo">넣기</button></div></div>`;
  box.classList.remove('hidden');
  const close = () => { box.classList.add('hidden'); box.innerHTML = ''; };
  $('mc').onclick = () => navigator.clipboard.writeText(prompt).then(() => { $('mcs').textContent = '복사했습니다. Gemini 창에 붙여 넣으세요 (Ctrl+V).'; }, () => { const t = $('mp'); t.closest('details').open = true; t.select(); $('mcs').textContent = '자동 복사가 막혔습니다. 위 칸에서 Ctrl+C 하세요.'; });
  $('mx').onclick = () => { stopFlag = true; close(); reject(new Error('취소했습니다.')); };
  $('mo').onclick = () => { const v = $('ma').value.trim(); if (!v) return toast('Gemini의 답을 붙여 넣어 주세요.'); close(); resolve(v); };
  setTimeout(() => $('mc').focus(), 50);
}));

/* ---------- 학생별 1년 기록 ---------- */
function yRecord(el) {
  studentSplit(el, '', (box, st) => {
    const E = collect(st, 'record'), items = [];
    E.obs.forEach(o => items.push({ d: o.date, k: '관찰', t: o.text, c: '' }));
    if (E.p) { E.p.angel.forEach(a => items.push({ d: a.date, k: '칭찬', t: a.text, c: 'gold' })); E.p.red.forEach(a => items.push({ d: a.date, k: '지도', t: a.text, c: 'warn' })); }
    E.works.forEach(w => items.push({ d: w.date, k: '작품', t: '[' + (w.subject || '수업') + '] ' + w.title + (w.eval ? ' — 평어: ' + w.eval : '') + (w.comment ? ' — 소감: ' + w.comment.slice(0, 80) : ''), c: 'blue', w }));
    (E.counsel || []).forEach(c => items.push({ d: '', k: '상담', t: (c.date ? '[' + c.date + '] ' : '') + c.text, c: 'gold' }));
    (E.daily || []).forEach(x => items.push({ d: x.date, k: x.kind === '관찰' ? '하루 관찰' : x.kind, t: (x.sit ? '[' + x.sit + '] ' : '') + x.text, c: DY.KIND_TAG[x.kind] || 'gray' }));
    E.att.forEach(a => items.push({ d: a.date, k: '출결', t: a.status + ' ' + a.days + '일', c: 'gray' }));
    E.uni.forEach(u => items.push({ d: u.date, k: '체크', t: u.text, c: 'gray' }));
    items.sort((a, b) => String(a.d || '9').localeCompare(String(b.d || '9')));
    const months = {}; items.forEach(i => { const m = (i.d || '').slice(0, 7) || '날짜 없음'; (months[m] = months[m] || []).push(i); });
    const p = E.p, d = M.drafts[st.id] || {};
    const pye = [['행동특성 및 종합의견', (d.haeng || {}).text, (d.haeng || {}).locked], ['창체 자율·자치', (d.chang || {}).jayul], ['창체 동아리', (d.chang || {}).dong], ['창체 진로', (d.chang || {}).jinro]]
      .concat(SUBJECTS.map(x => [x === '학교자율' ? '학교자율시간' : x, ((d.subj || {})[x] || {}).text, ((d.subj || {})[x] || {}).locked])).filter(x => x[1]);
    box.innerHTML = `${pye.length ? `<details class="card"><summary><b>${M.year}학년도 평어</b> <span class="muted small">${pye.length}개</span></summary>${pye.map(x => `<div class="ev" style="display:block"><b>${esc(x[0])}</b>${x[2] ? ' <span class="tag">확정</span>' : ''}<div class="small">${esc(x[1])}</div></div>`).join('')}</details>` : ''}
      <div class="grid g4">
      <div class="stat"><b>${E.obs.length}</b><span>관찰 기록</span></div><div class="stat"><b>${p ? p.angel.length : '-'}</b><span>칭찬</span></div>
      <div class="stat"><b>${E.works.length}</b><span>작품</span></div><div class="stat"><b>${E.att.filter(a => /결석/.test(a.status)).reduce((n, a) => n + a.days, 0)}일</b><span>결석</span></div></div>
      ${p ? `<div class="card" style="margin-top:14px"><h3>칭찬밭 누적</h3><div class="row small">${p.roles.map(r => '<span class="tag">' + esc(r.text) + '</span>').join('')} ${p.missions.map(m => '<span class="tag gold">' + esc(m.text) + '</span>').join('')} <span class="tag gray">발표 ${p.speech}회</span></div></div>` : ''}
      ${redCardHtml(E.redStat)}
      ${E.aiOld && (E.aiOld.ops.length || E.aiOld.text) ? `<div class="card"><h3>원다이어리 AI평어 메뉴의 교사 의견</h3>${E.aiOld.ops.map(o => '<div class="small"><b>' + esc(o.label) + '</b> ' + esc(o.text) + '</div>').join('')}${E.aiOld.text ? '<div class="note green small" style="margin-top:8px">기존 평어: ' + esc(E.aiOld.text) + '</div>' : ''}</div>` : ''}
      <div class="card"><h3>1년 타임라인</h3><div class="tl">${Object.keys(months).map(m => `<div class="m">${esc(m)}</div>` + months[m].map(i => `<div class="it"><span class="tag ${i.c}">${i.k}</span> <span class="muted small">${esc((i.d || '').slice(5))}</span> ${esc(i.t)}${i.w && i.w.photos.length ? '<div class="photos">' + i.w.photos.slice(0, 4).map(r => '<img data-ph="' + esc(r) + '" alt="">').join('') + '</div>' : ''}</div>`).join('')).join('') || '<div class="empty">올해 기록이 없습니다.</div>'}</div></div>`;
    loadPhotos(box);
  });
}
/* 레드카드 항목별 앞뒤 비교 (상담 자료) */
const RED_TREND = { down: ['', '▼ 줄어듦'], up: ['warn', '▲ 늘어남'], same: ['gray', '비슷함'], few: ['gray', '횟수가 적음'], '': ['gray', '-'] };
const redTag = t => '<span style="white-space:nowrap" class="tag ' + RED_TREND[t][0] + '">' + RED_TREND[t][1] + '</span>';
function redCardHtml(R) {
  if (!R || !R.total) return '';
  const cell = (n, r) => n + '번' + (n ? ' <span class="muted small">한 달 ' + r.toFixed(1) + '</span>' : '');
  const up = R.rows.filter(r => r.trend === 'up'), down = R.rows.filter(r => r.trend === 'down');
  return `<div class="card" id="redCard"><div class="row"><h3 style="margin:0">🚨 레드카드 변화 <span class="muted small">상담 자료</span></h3><span class="sp"></span><span class="tag gray">모두 ${R.total}번</span></div>
    ${R.ok ? '<p class="small" style="margin:6px 0">' + (down.length ? '<b>줄어든 항목</b> ' + down.map(r => esc(r.reason)).join(', ') : '') + (down.length && up.length ? ' · ' : '') + (up.length ? '<b>늘어난 항목</b> ' + up.map(r => esc(r.reason)).join(', ') : '') + (down.length || up.length ? '' : '앞뒤 시기에 뚜렷한 차이가 없습니다.') + '</p>' : '<p class="small muted" style="margin:6px 0">' + esc(R.why) + '</p>'}
    <table class="t"><thead><tr><th>항목</th>${R.la ? '<th>앞 시기 ' + R.la + '</th><th>뒤 시기 ' + R.lb + '</th><th>변화</th>' : '<th>횟수</th>'}<th>달별</th></tr></thead><tbody>
    ${R.rows.concat(R.rows.length > 1 ? [R.all] : []).map(r => `<tr><td>${r === R.all ? '<b>모두</b>' : esc(r.reason)}</td>${R.la ? '<td>' + cell(r.a, r.ra) + '</td><td>' + cell(r.b, r.rb) + '</td><td>' + redTag(r.trend) + '</td>' : '<td>' + r.n + '번</td>'}<td class="small muted">${r.months}</td></tr>`).join('')}</tbody></table>
    <p class="small muted" style="margin:6px 0 0">두 시기의 길이가 달라, "한 달"은 칭찬밭을 쓴 날 20일에 몇 번꼴인지로 계산했습니다(결석한 날 제외). 줄어든 항목만 행동발달 평어의 근거로 가고, 늘어난 항목은 상담용으로만 보여 주고 평어에는 쓰지 않습니다.</p></div>`;
}
/* 반 전체 레드카드 변화: 칭찬밭 화면 */
function redClassHtml() {
  const L = M.roster.map(s => ({ s, R: redStats(s) })).filter(x => x.R && x.R.total); if (!L.length) return '';
  const by = {}; L.forEach(({ s, R }) => R.rows.forEach(r => { const o = by[r.reason] = by[r.reason] || { a: 0, b: 0, n: 0, down: [], up: [] }; o.a += r.a; o.b += r.b; o.n += r.n; if (o[r.trend]) o[r.trend].push(s); }));
  const who = l => l.map(s => `<a href="#year/record/${s.id}">${esc(s.name)}</a>`).join(', ') || '<span class="muted">-</span>';
  const why = L.every(x => !x.R.ok) ? L[0].R.why : '';
  return `<div class="card" id="redClass" style="margin-top:14px"><h3>🚨 레드카드 항목별 변화 <span class="muted small">상담 자료</span></h3>
    <p class="small muted" style="margin:0 0 8px">${why ? esc(why) : '앞 시기는 1학기(3~8월), 뒤 시기는 2학기(9월~)입니다. 기록이 한쪽에 몰려 있으면 날짜 가운데에서 나눕니다. 이름을 누르면 그 학생의 자세한 변화가 나옵니다.'}</p>
    <table class="t"><thead><tr><th>항목</th><th>앞 시기</th><th>뒤 시기</th><th>줄어든 학생</th><th>늘어난 학생</th></tr></thead><tbody>
    ${Object.keys(by).sort((x, y) => by[y].n - by[x].n).map(k => `<tr><td>${esc(k)}</td><td>${by[k].a + by[k].b ? by[k].a + '번' : '-'}</td><td>${by[k].a + by[k].b ? by[k].b + '번' : by[k].n + '번(모두)'}</td><td>${who(by[k].down)}</td><td>${who(by[k].up)}</td></tr>`).join('')}</tbody></table></div>`;
}
function loadPhotos(box) { box.querySelectorAll('img[data-ph]').forEach(async img => { img.src = await photoSrc(img.dataset.ph); }); }

/* ---------- 행동발달 평어 ---------- */
function yHaeng(el) {
  const limit = (M.settings.limits || AI.DEFAULT_LIMITS).haeng;
  studentSplit(el, 'haeng', (box, st) => {
    const d = D(st.id), H = d.haeng = d.haeng || {};
    H.sel = H.sel || {};
    const ev = evidenceList(collect(st, 'haeng')).map(e => Object.assign(e, { on: H.sel[e.id] === undefined ? e.on : H.sel[e.id] }));
    const groups = {}; ev.forEach(e => (groups[e.kind] = groups[e.kind] || []).push(e));
    const basis = new Set(H.basis || []);
    const byId = new Map(ev.map(e => [e.id, e])), chg = k => ((H.change || {})[k] || []).map(id => byId.get(id)).filter(Boolean);
    const chgLine = e => '<div>· ' + (e.date ? esc(e.date) + ' ' : '') + '<span class="muted">[' + esc(e.kind) + ']</span> ' + esc(e.text) + '</div>';
    const chgHtml = !H.text || !H.change ? '' : chg('before').length + chg('after').length
      ? '<div class="note green small" id="chgBox" style="margin-top:8px"><b>📈 긍정적 변화의 근거</b> <span class="muted">초안을 쓸 때 견준 기록입니다. 글과 맞는지 확인해 주세요.</span>' + (chg('before').length ? '<div style="margin-top:4px"><b>앞 시기</b></div>' + chg('before').map(chgLine).join('') : '') + (chg('after').length ? '<div style="margin-top:4px"><b>뒤 시기 · 비교</b></div>' + chg('after').map(chgLine).join('') : '') + '</div>'
      : '<div class="note small" id="chgBox" style="margin-top:8px">📈 앞뒤 기록에서 뚜렷한 변화를 찾지 못했습니다. 알고 계신 변화를 [추가 메모]에 적고 다시 만들면 들어갑니다.</div>';
    box.innerHTML = `
    <div class="card"><div class="row"><h3 style="margin:0">${esc(st.name)} · 근거 자료</h3><span class="tag">${ev.filter(e => e.on).length}/${ev.length} 포함</span><span class="sp"></span>
      <button class="btn sm" id="allOn">모두 포함</button><button class="btn sm" id="allOff">모두 빼기</button></div>
      <p class="small muted" style="margin:6px 0">체크한 자료만 AI에 보냅니다(이름은 가림). 회색 표시는 민감할 수 있어 기본으로 빠져 있습니다. ★는 지난 초안에 실제로 쓰인 근거입니다. <b>앞뒤 비교</b>는 1학기와 2학기 기록을 견주어 나아진 점과 한결같은 점만 모은 것입니다. 상담 메모는 <a href="#base/counsel">기초데이터 → 상담 기록</a>에서 넣고 고칩니다.</p>
      ${Object.keys(groups).map(k => `<h4>${esc(k)} <span class="muted small">${groups[k].length}</span></h4>` + groups[k].map(e => `<label class="ev ${e.on ? '' : 'off'}"><input type="checkbox" data-ev="${esc(e.id)}" ${e.on ? 'checked' : ''}><span class="d">${esc(e.date || '')}</span><span class="tx">${H.caseId === e.id ? '<span class="tag gold" title="AI가 실제 사례로 넣은 기록">실제 사례</span> ' : ''}${basis.has(e.id) ? '★ ' : ''}${esc(e.text)}${e.sensitive ? ' <span class="tag gray">민감</span>' : ''}</span></label>`).join('')).join('') || '<div class="empty">모인 자료가 없습니다. 키워드만으로도 초안을 만들 수 있습니다.</div>'}
    </div>
    <div class="card"><h3>선생님 입력</h3><div class="grid g2">
      <div><label class="f">강점 키워드 (가장 크게 반영)</label><input type="text" id="hk" value="${esc(H.keywords || '')}" placeholder="예: 배려심, 책임감, 끈기, 리더십"></div>
      <div><label class="f">성장이 필요한 점 (드물게만 · 발전 가능성과 함께 긍정적으로)</label><input type="text" id="hg" value="${esc(H.growth || '')}" placeholder="예: 발표 자신감, 정리정돈"></div></div>
      <label class="f">추가 메모</label><input type="text" id="hm" value="${esc(H.memo || '')}" placeholder="자료에 없지만 꼭 담고 싶은 모습">
      <div class="row" style="margin-top:10px"><select id="ht" style="width:200px">${['', '따뜻하고 격려하는 분위기', '담백하고 객관적인 분위기', '구체적인 사례 중심'].map(t => `<option ${H.tone === t ? 'selected' : ''} value="${t}">${t || '분위기: 기본'}</option>`).join('')}</select>
      <span class="sp"></span><button class="btn" id="batch">빈 학생 모두 초안 만들기</button><button class="btn pri" id="gen" ${H.locked ? 'disabled' : ''}>🤖 AI 초안 만들기</button></div></div>
    <div class="card"><div class="row"><h3 style="margin:0">행동특성 및 종합의견</h3>${H.locked ? '<span class="tag">확정</span>' : ''}<span class="sp"></span>
      <button class="btn sm" id="cp">복사</button><button class="btn sm ${H.locked ? '' : 'pri'}" id="lk">${H.locked ? '확정 풀기' : '확정'}</button></div>
      ${editorHtml('ht2', H.text, limit, H.locked, 170)}
      ${chgHtml}
      ${(H.hist || []).length > 1 ? '<details style="margin-top:8px"><summary class="small muted">이전 초안 ' + (H.hist.length - 1) + '개</summary>' + H.hist.slice(1).map((h, i) => `<div class="ev"><span class="d">${new Date(h.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><span class="tx">${esc(h.text)}</span><button class="btn sm" data-restore="${i + 1}">되돌리기</button></div>`).join('') + '</details>' : ''}
    </div>`;
    box.querySelectorAll('[data-ev]').forEach(c => c.onchange = () => { H.sel[c.dataset.ev] = c.checked; c.closest('.ev').classList.toggle('off', !c.checked); saveDraft(st.id); });
    $('allOn').onclick = () => { ev.forEach(e => H.sel[e.id] = true); saveDraft(st.id); render(); };
    $('allOff').onclick = () => { ev.forEach(e => H.sel[e.id] = false); saveDraft(st.id); render(); };
    ['hk', 'hg', 'hm', 'ht'].forEach(id => $(id).onchange = () => { H.keywords = $('hk').value; H.growth = $('hg').value; H.memo = $('hm').value; H.tone = $('ht').value; saveDraft(st.id); });
    bindEditor($('ht2'), limit, v => { H.text = v; saveDraft(st.id); });
    $('cp').onclick = () => copy(H.text);
    $('lk').onclick = () => { H.locked = !H.locked; if (H.locked) pushHist(H, H.text); saveDraft(st.id, true); render(); };
    box.querySelectorAll('[data-restore]').forEach(b => b.onclick = () => { const t = H.hist[Number(b.dataset.restore)].text; pushHist(H, H.text); H.text = t; pushHist(H, t); saveDraft(st.id); render(); });
    $('gen').onclick = async () => {
      busy('AI가 ' + st.name + ' 학생 초안을 쓰는 중...', 50);
      try { await genHaeng(st); toast('초안을 만들었습니다. 근거와 문장을 확인해 주세요.'); } catch (e) { toast(e.message, 6000); }
      busy(null); render();
    };
    $('batch').onclick = () => batch('haeng', '행동발달', s => genHaeng(s));
  });
}
async function genHaeng(st) {
  const H = D(st.id).haeng = D(st.id).haeng || {}; H.sel = H.sel || {};
  const ev = evidenceList(collect(st, 'haeng')).map(e => Object.assign(e, { on: H.sel[e.id] === undefined ? e.on : H.sel[e.id] }));
  const r = await AI.draftHaeng(st, ev, { keywords: H.keywords, growth: H.growth, memo: H.memo, tone: H.tone });
  pushHist(H, H.text); H.text = r.text; H.basis = r.basis; H.caseId = r.caseId || ''; H.change = r.change || null; pushHist(H, r.text);
  await saveDraft(st.id, true);
}
async function batch(kind, label, fn) {
  const targets = M.roster.filter(s => !hasText(s.id, kind));
  if (!targets.length) return toast('초안이 없는 학생이 없습니다.');
  if (!confirm(label + ' 초안이 없는 ' + targets.length + '명의 초안을 차례로 만듭니다. 학생당 몇 초씩 걸립니다. 진행할까요?')) return;
  stopFlag = false; let ok = 0, fail = 0;
  for (let i = 0; i < targets.length && !stopFlag; i++) {
    busy(label + ' 초안 만드는 중... (' + (i + 1) + '/' + targets.length + ')', Math.round(i / targets.length * 100), targets[i].name, true);
    try { await fn(targets[i]); ok++; } catch (e) { fail++; console.warn(e); if (/한도|키가 없/.test(e.message)) { toast(e.message, 12000); break; } }
  }
  busy(null); toast('완료: ' + ok + '명' + (fail ? ', 실패 ' + fail + '명' : ''), 4000); render();
}

/* ---------- 교과 평어 ---------- */
// 흐름: 포트폴리오 활동별 평어(교사 평가) 모으기 + 학교 평가계획(수행평가) 기준 → 과목별 3~4문장 최종 평어
const SEMS = ['1학기', '2학기', '전체'];
const curSem = () => M.settings.sem || (new Date().getMonth() >= 7 || new Date().getMonth() < 2 ? '2학기' : '1학기');
function semOf(date) { const m = Number(String(ymd(date)).slice(5, 7)); return !m ? '' : (m >= 3 && m <= 8 ? '1학기' : '2학기'); }
function subjWorks(st, subj, sem) {
  return collect(st, 'subj').works.filter(w => (w.subject || '').replace(/\s/g, '').indexOf(subj.replace('학교자율', '자율')) >= 0 && (sem === '전체' || !semOf(w.date) || semOf(w.date) === sem));
}
/** 엑셀로 불러온 이 학생·교과의 활동 평어 (학기별로 저장, '전체'면 두 학기 모두) */
function xlItems(sid, subj, sem) {
  if (!flowOn('t.xl>subj')) return [];
  const x = ((D(sid).xl || {})[subj]) || {};
  return sem === '전체' ? (x['1학기'] || []).concat(x['2학기'] || []) : (x[sem] || []);
}
/** 두 평어가 사실상 같은 글인지 (엑셀에 포트폴리오 평어를 옮겨 적은 경우를 한 번만 쓰려고) */
function sameText(a, b) {
  const n = t => String(t || '').replace(/[^가-힣A-Za-z0-9]/g, '');
  const x = n(a), y = n(b); if (!x || !y) return false;
  if (x.includes(y.slice(0, 30)) || y.includes(x.slice(0, 30))) return true;
  const bg = t => { const s = new Set(); for (let i = 0; i < t.length - 1; i++) s.add(t.slice(i, i + 2)); return s; };
  const A = bg(x), B = bg(y); let c = 0; A.forEach(g => { if (B.has(g)) c++; });
  return c / Math.min(A.size, B.size) > 0.6;
}
/** 학생끼리 거의 같은 글 찾기: 글마다 가장 닮은 다른 글의 번호(없으면 -1). 세 글자 묶음이 th 이상 겹치면 같은 글로 봄 */
function nearDups(texts, th = 0.55) {
  const g = t => { const s = String(t || '').replace(/[^가-힣0-9]/g, ''), z = new Set(); for (let i = 0; i < s.length - 2; i++) z.add(s.slice(i, i + 3)); return z; };
  const G = texts.map(g);
  return G.map((a, i) => {
    if (a.size < 20) return -1;
    let best = -1, bs = th;
    G.forEach((b, j) => { if (j === i || b.size < 20) return; let c = 0; a.forEach(x => { if (b.has(x)) c++; }); const s = c / (a.size + b.size - c); if (s >= bs) { bs = s; best = j; } });
    return best;
  });
}
/** 교과 평어 점검: 다른 학생과 거의 같음 · 엑셀 평어를 불러오기 전에 쓴 글 · 선생님 개별 평어 내용이 안 보임 */
function subjFlags(r, xmeta, dupNo) {
  const x = r.X, f = [];
  if (!x.text) return f;
  if (dupNo) f.push('다른 학생(' + dupNo + '번)과 거의 같은 글');
  if (xmeta && r.xl.some(i => i.text) && (!x.genAt || x.genAt < xmeta.at)) f.push('엑셀 평어를 불러오기 전에 쓴 글');
  if (r.picked.some(u => u.tier === 1) && !r.picked.some(u => u.tier === 1 && u.pf.concat(u.xl).some(w => xlCovered(x.text, w.text)))) f.push('개별 평어 내용이 안 보임');
  return f;
}
function xlBankFor(subj, sem) {
  if (!flowOn('t.xl>subj')) return [];
  const b = M.xlBank || {};
  return (sem === '전체' ? (b['1학기'] || []).concat(b['2학기'] || []) : (b[sem] || [])).filter(x => x.subj === subj);
}
async function readXlsx(f) {
  const X = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
  const wb = X.read(await f.arrayBuffer());
  return wb.SheetNames.map(n => ({ name: n, rows: X.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false }) }));
}
/** 교과 평어 엑셀 불러오기: 학생별 활동 평어 → 각 학생 초안 문서(xl), 수준별 기준 평어 → 학년도 문서(xlBank) */
async function importGradeXlsx(f, sem) {
  const r = parseGradeSheets(await readXlsx(f));
  if (!r.students.length && !r.bank.length) throw new Error('읽을 평어를 찾지 못했습니다. [번호 · 이름] 머리글 줄과 그 위 교과 줄이 있는지 확인해 주세요.');
  const subjs = Array.from(new Set(r.cols.map(c => c.subj).concat(r.bank.map(b => b.subj))));
  const miss = []; let n = 0;
  for (const s of r.students) {
    const st = findStudent(s.name) || guessStudent(s.name, M.roster);
    if (!st) { miss.push(s.name); continue; }
    const d = D(st.id); d.xl = d.xl || {};
    subjs.forEach(sj => { d.xl[sj] = d.xl[sj] || {}; d.xl[sj][sem] = s.items.filter(i => i.subj === sj).map(i => ({ label: i.label, score: i.score, text: i.text })); });
    await saveDraft(st.id, true); n++;
  }
  if (r.bank.length) {
    const keep = (M.xlBank[sem] || []).filter(b => !r.bank.some(x => x.subj === b.subj && x.label === b.label));
    M.xlBank[sem] = keep.concat(r.bank);
  }
  M.xlMeta[sem] = { file: f.name, at: Date.now(), n, subjs };
  await saveYear({ xlBank: M.xlBank, xlMeta: M.xlMeta });
  return { n, miss, subjs, acts: r.cols.length, bank: r.bank.length };
}
function ySubj(el) {
  const subj = route.c && SUBJECTS.includes(route.c) ? route.c : (M.lastSubj || '국어'); M.lastSubj = subj;
  const sem = curSem();
  const limit = (M.settings.limits || AI.DEFAULT_LIMITS).subj;
  const lessons = (lessonsBySubject('subj')[subj] || []).filter(l => sem === '전체' || semOf(l.date) === sem);
  const items = plansFor(subj, sem);
  const units = unitsFor(subj, sem);
  const pfClasses = M.pf && flowOn('f.classes>subj') ? M.pf.classes.filter(c => (c.subject || '').replace(/\s/g, '').indexOf(subj.replace('학교자율', '자율')) >= 0 && inYear(c.date) && (sem === '전체' || !semOf(c.date) || semOf(c.date) === sem)) : [];
  const sents = M.settings.sents || '4~5';
  const rowsInfo = M.roster.map(s => {
    const d = D(s.id); d.subj = d.subj || {}; const X = d.subj[subj] = d.subj[subj] || {};
    X.lv = X.lv || {}; X.offW = X.offW || {}; X.offX = X.offX || {}; X.xlv = X.xlv || {};
    const T = transferOf(s);
    const works = subjWorks(s, subj, sem).filter(w => !T || !w.date || w.date >= T.date), xl = xlItems(s.id, subj, sem);
    const uopt = x => ({ X: x, works, xl, xbank: xlBankFor(subj, sem), transferDate: T && T.date, beforeTransfer, same: sameText });
    const units = subjUnits(subj, sem, uopt(X));
    // 화면용: 끈 활동도 보이게 (끈 것은 회색으로)
    const shown = subjUnits(subj, sem, uopt(Object.assign({}, X, { offW: {}, offX: {} }))).map(u => Object.assign(u, { tierNow: (units.find(v => v.key === u.key) || { tier: 3 }).tier }));
    const picked = chosenUnits(units, X, sents);
    return { s, X, T, works, xl, units, shown, picked, uopt };
  });
  const withEval = rowsInfo.filter(r => r.works.some(w => w.eval)).length;
  const withXl = rowsInfo.filter(r => r.xl.length).length;
  const xbank = xlBankFor(subj, sem);
  const xmeta = M.xlMeta[sem];
  const dupIdx = nearDups(rowsInfo.map(r => r.X.text));
  rowsInfo.forEach((r, i) => { r.flags = subjFlags(r, xmeta, dupIdx[i] >= 0 ? rowsInfo[dupIdx[i]].s.no : 0); });
  const bad = rowsInfo.filter(r => r.flags.length && !r.X.locked);
  // 평가 기록 준비 점검: 수행평가 + 엑셀 활동 + 포트폴리오 활동 평어가 있는 수업 → 문장 수만큼 있는지, 기록이 없는 교육과정 단원은 어디인지
  const recs = [];
  const addRec = (label, unit) => { const k = String(label || '').replace(/\s/g, ''); if (k && !recs.some(r => r.k === k)) recs.push({ k, label: String(label), unit: unit || '' }); };
  items.forEach(p => addRec(p.content, p.unit));
  rowsInfo.forEach(r => r.xl.forEach(i => { if (rowsInfo.some(o => o.xl.some(j => j.label === i.label && j.text))) addRec(i.label); }));
  xbank.forEach(b => addRec(b.label));
  rowsInfo.forEach(r => r.works.forEach(w => { if (w.eval) addRec(w.title); }));
  const unitHit = u => {
    const n = (String(u.unit).match(/^(\d+)/) || [])[1], core = String(u.unit).replace(/^\d+[.\s]*/, '').replace(/\s/g, '').slice(0, 4);
    return recs.some(r => r.unit === u.unit || (n && (r.k.indexOf(n + '단원') >= 0 || new RegExp('^' + n + '[.\\s]').test(r.label))) || (core.length >= 2 && r.k.indexOf(core) >= 0));
  };
  const needLo = Number(String(sents).split('~')[0]) || 3, needHi = Number(String(sents).split('~')[1]) || needLo;
  const noRecUnits = units.filter(u => !/^(수학\s*잇기|학기\s*[말초]|계|합계|소계|단원\s*도입)$/.test(String(u.unit).trim()) && !unitHit(u));
  el.innerHTML = `<div class="row" style="margin-bottom:10px">${SUBJECTS.map(x => `<a class="btn sm ${x === subj ? 'pri' : ''}" href="#year/subj/${encodeURIComponent(x)}">${x === '학교자율' ? '학교자율시간' : x}</a>`).join('')}</div>
  <div class="card"><div class="row"><h3 style="margin:0">${subj === '학교자율' ? '학교자율시간' : subj} · 최종 평어</h3><span class="sp"></span>
    <select id="ssem" style="width:100px">${SEMS.map(x => `<option ${x === sem ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <select id="ssent" style="width:120px">${['3~4', '4~5', '5~6'].map(n => `<option value="${n}" ${sents === n ? 'selected' : ''}>${n}문장</option>`).join('')}</select>
    <label class="btn sm" title="학생별 활동 평어가 담긴 엑셀(번호·이름 + 교과별 열)을 이 학기 자료로 불러옵니다">엑셀 평어 불러오기<input type="file" id="xlf" accept=".xlsx,.xls" class="hidden"></label><button class="btn sm" id="paste">수준 붙여넣기</button><button class="btn sm" id="csv">CSV</button><button class="btn sm" id="sr" title="확정하지 않은 학생의 평어를 모두 새로 씁니다. 이전 글은 되돌리기로 돌아갈 수 있습니다.">모두 다시 쓰기</button><button class="btn sm pri" id="sb">빈 학생 모두 AI 초안</button></div>
    <p class="small muted" style="margin:8px 0 0">① 포트폴리오 활동 평어: ${withEval}/${rowsInfo.length}명에게 있음 &nbsp;· 엑셀 활동 평어: ${withXl}/${rowsInfo.length}명${xmeta ? ' <span title="' + esc(xmeta.file) + '">(' + esc(xmeta.file.slice(0, 24)) + ', ' + new Date(xmeta.at).toLocaleDateString() + ')</span>' : ''}${xbank.length ? ' · 엑셀 수준별 기준 ' + xbank.length + '개' : ''} &nbsp;② 평가계획(수행평가): ${items.length}개 ${items.length ? '' : '— <a href="#base/plan">기초데이터 → 교과 평가계획</a>에서 불러오세요'} &nbsp;③ 단원별 주요 활동: 교육과정 ${units.length}단원 · 포트폴리오 수업 ${pfClasses.length}개 · 원다이어리 수업 기록 ${lessons.length}건
    ${bankPacks('subj_' + subj).length ? ' · 문장 은행 ' + bankPacks('subj_' + subj).length + '묶음' : ''}</p>
    ${(() => {
      const all = []; rowsInfo.forEach(r => r.shown.forEach(u => { if (!all.some(v => v.key === u.key)) all.push(u); }));
      const t1 = all.filter(u => rowsInfo.some(r => (r.units.find(v => v.key === u.key) || {}).tier === 1)).length;
      const t2 = all.filter(u => u.tier === 2).length, noPf = rowsInfo.filter(r => !r.picked.some(u => u.tier === 1)).length;
      return `<div class="note ${noPf ? 'gold' : 'green'}" style="margin-top:8px;font-size:13px"><b>단원별 소스</b> — ${sem} ${all.length}개 단원 · 선생님 개별 평어(포트폴리오·엑셀)가 있는 단원 ${t1}개 · 출판사·예시 평어로 쓸 단원 ${t2}개 · 나머지는 교육과정 활동으로 AI가 씁니다.<br>
      학생마다 <b>수행평가 단원은 항상</b>, <b>개별 평어 단원은 최소 1개</b> 넣고, 남은 자리를 ${sentsHi(sents)}문장이 될 때까지 1순위 → 2순위 → 3순위에서 무작위로 고릅니다. 학생 칸의 체크로 바꿀 수 있습니다.
      ${noPf ? '<br><b>' + noPf + '명</b>은 이 과목 개별 평어가 없어 복붙처럼 보일 수 있습니다. 포트폴리오에 활동 평어를 남기거나 교사 메모를 적어 주세요.' : ''}
      ${t2 ? '' : ' <a href="#base/bank/subj_' + encodeURIComponent(subj) + '">문장 은행</a>에 출판사 평어를 넣으면 2순위로 씁니다.'}
      <span class="sp"></span><button class="btn sm" id="repickAll" style="margin-top:6px">🎲 확정 안 한 학생 모두 다시 고르기</button></div>`;
    })()}
    ${bad.length ? `<div class="note gold" style="margin-top:8px;font-size:13px"><b>⚠ 다시 봐야 할 평어 ${bad.length}명</b> — ${bad.map(r => r.s.no + '번').join(', ')}<br>
      다른 학생과 거의 같은 글이거나, 선생님이 쓴 개별 평어(포트폴리오·엑셀) 내용이 빠졌거나, 엑셀 평어를 불러오기 전에 쓴 글입니다. 학생 칸의 노란 표시에서 까닭을 볼 수 있습니다.
      <div class="row" style="margin-top:6px"><button class="btn sm pri" id="fixBad">이 ${bad.length}명만 다시 쓰기</button><span class="small muted">AI 사용 한도가 끝났으면 <a href="#year/close">마감 · 백업 → AI 새 창용 자료</a>로 써 주세요.</span></div></div>` : ''}
    <div class="note hidden">평가 기록 <b>${recs.length}개</b> (수행평가 ${items.length} · 엑셀 활동 · 포트폴리오 평어 수업) — ${sents}문장에는 ${needLo === needHi ? needLo : needLo + '~' + needHi}개가 필요합니다. ${recs.length >= needLo ? '충분합니다.' : '<b>' + (needLo - recs.length) + '개 이상 더 필요합니다.</b> 아래 단원 중에서 엑셀이나 포트폴리오에 평가 기록을 더해 주세요.'}
      ${noRecUnits.length ? `<details ${recs.length < needLo ? 'open' : ''} style="margin-top:6px"><summary class="small">기록이 없는 교육과정 단원 ${noRecUnits.length}개 (${sem})</summary><div class="small" style="margin-top:4px">${noRecUnits.map(u => { const star = u.acts.filter(a => /★/.test(a)); return '<div>· <b>' + esc(u.unit) + '</b>' + (u.month ? ' <span class="muted">' + esc(u.month) + '월~</span>' : '') + (star.length ? ' <span class="muted">— ★ ' + esc(star.join(', ').replace(/★/g, '')) + '</span>' : '') + '</div>'; }).join('')}</div></details>` : (units.length ? '' : ' <span class="muted">(교육과정 단원 자료가 없어 단원별 점검은 못 합니다)</span>')}</div>
    ${items.length ? `<details style="margin-top:8px"><summary class="small"><b>이번 ${sem} 수행평가 ${items.length}개</b> — 평어에 반드시 들어갑니다</summary>${items.map((p, i) => `<div class="ev"><span class="d">${esc(p.month)}</span><span class="tx"><b>${i + 1}. ${esc(p.content)}</b> <span class="muted small">[${esc(p.unit)}] ${esc(p.type)}</span>${p.lv && p.lv.상 ? '<div class="small muted">상: ' + esc(p.lv.상) + '</div>' : ''}</span></div>`).join('')}</details>` : ''}
    <div id="pasteBox" class="hidden" style="margin-top:10px"><textarea id="pasteTa" placeholder="엑셀에서 [이름 · 수행평가1 수준 · 수행평가2 수준 ...] 순서로 복사해 붙여 넣으세요 (수준: 상/중/하)"></textarea><button class="btn sm pri" id="pasteGo" style="margin-top:6px">적용</button></div></div>
  ${rowsInfo.map(({ s, X, T, works, xl, shown, picked, flags }) => {
    const pk = new Set(picked.map(u => u.key));
    const tierTag = u => u.tierNow === 1 ? '<span class="tag blue" title="선생님이 쓴 개별 평어">1 개별</span>' : u.tierNow === 2 ? '<span class="tag gold" title="출판사·예시 평어">2 예시</span>' : '<span class="tag gray" title="교육과정 활동으로 AI가 씀">3 AI</span>';
    const unitTable = shown.length ? `<div class="row small" style="margin:8px 0 2px"><b>단원 고르기</b> <span class="muted">${pk.size}개 선택</span><span class="sp"></span><button class="btn sm" data-rp="${s.id}" ${X.locked ? 'disabled' : ''}>🎲 다시 고르기</button></div>` + shown.map(u => `<div class="ev ${pk.has(u.key) ? '' : 'off'}" style="display:block">
      <label class="row" style="gap:6px"><input type="checkbox" data-pk="${s.id}" data-uk="${esc(u.key)}" ${pk.has(u.key) ? 'checked' : ''} ${u.must ? 'disabled title="수행평가 단원은 항상 들어갑니다"' : ''}>${tierTag(u)}<b>${esc(u.unit)}</b>${u.must ? ' <span class="tag warn">수행평가</span>' : ''}</label>
      ${u.plans.map(p => '<div class="small muted" style="margin-left:24px">수행평가: ' + esc(p.content) + '</div>').join('')}
      ${u.pf.map(w => `<label class="small row" style="margin-left:24px;gap:4px;${X.offW[w.id] ? 'opacity:.5' : ''}"><input type="checkbox" data-w="${s.id}" data-wid="${esc(w.id)}" ${X.offW[w.id] ? '' : 'checked'}><span>포트폴리오 <b>${esc(w.title)}</b>: ${esc(w.text)}</span></label>`).join('')}
      ${u.xl.map(x => `<label class="small row" style="margin-left:24px;gap:4px;${X.offX[x.label] ? 'opacity:.5' : ''}"><input type="checkbox" data-x="${s.id}" data-xl="${esc(x.label)}" ${X.offX[x.label] ? '' : 'checked'}><span>엑셀 <b>${esc(x.label)}</b>: ${esc(x.text)}</span></label>`).join('')}
      ${u.tierNow === 2 && u.bank.length ? '<div class="small muted" style="margin-left:24px">예시: ' + esc(u.bank[0]).slice(0, 90) + '…</div>' : ''}
      ${u.tierNow === 3 && u.acts.length ? '<div class="small muted" style="margin-left:24px">활동: ' + esc(u.acts.slice(0, 4).join(', ')).slice(0, 110) + '</div>' : ''}</div>`).join('')
      : '<div class="small muted" style="margin:6px 0">이 학기 단원 자료가 없습니다. <a href="#base/plan">교육과정 자료</a>를 불러와 주세요.</div>';
    const bankNeed = xbank.filter(b => !xl.some(i => i.label === b.label && i.text));
    const pre = p => T && beforeTransfer(p.month, T.date);
    const cov = items.map(p => pre(p) || covered(X.text, p));
    return `<div class="card"><div class="grid g2">
    <div><div class="row"><b>${s.no}. ${esc(s.name)}</b><span class="tag blue">활동 평어 ${works.filter(w => w.eval).length}</span>${T ? '<span class="tag gold" title="' + esc(T.memo || '명부에 넣은 전입일') + '">' + T.date.slice(5).replace('-', '.') + ' 전입 (' + T.src + ')</span>' : ''}${X.locked ? '<span class="tag">확정</span>' : ''}</div>
      ${T ? `<div class="small muted" style="margin:6px 0 2px">전입 전 수행평가와 수업은 빼고 씁니다. 이전 학교 기록이 있으면 넣어 주세요. AI가 그 뒤에 이어 붙일 내용만 겹치지 않게 씁니다.</div><textarea data-prev="${s.id}" style="min-height:40px" placeholder="이전 학교 기록 (나이스에 이미 있는 이 교과 글, 선택)">${esc(X.prev || '')}</textarea>` : ''}
      ${items.length ? '<div class="row small" style="margin:8px 0 4px">' + items.map((p, i) => pre(p) ? `<span class="tag gray" title="${esc(p.content)}">${i + 1} 전입 전</span>` : `<label class="row" style="gap:3px" title="${esc(p.content)}">${i + 1}<select data-lv="${s.id}" data-p="${esc(p.id)}" style="width:62px;padding:3px 4px"><option value="">-</option>${['상', '중', '하'].map(l => `<option ${X.lv[p.id] === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`).join('') + '</div>' : ''}
      ${unitTable}
      ${bankNeed.length ? '<div class="row small" style="margin:6px 0 2px;flex-wrap:wrap">' + bankNeed.map(b => `<label class="row" style="gap:3px" title="엑셀 수준별 기준 평어: ${esc(b.label)}">${esc(b.label.slice(0, 18))}<select data-xv="${s.id}" data-xb="${esc(b.label)}" style="width:62px;padding:3px 4px"><option value="">-</option>${['상', '중', '하'].filter(l => b.lv[l]).map(l => `<option ${X.xlv[b.label] === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`).join('') + '</div>' : ''}
      <textarea data-memo="${s.id}" style="min-height:44px;margin-top:6px" placeholder="교사 메모 (선택)">${esc(X.memo || '')}</textarea></div>
    <div><textarea data-tx="${s.id}" style="min-height:150px" ${X.locked ? 'readonly' : ''}>${esc(X.text || '')}</textarea>
      <div class="row"><span class="cwrap">${counterHtml(X.text, limit)}</span><span class="sp"></span><button class="btn sm" data-g="${s.id}" ${X.locked ? 'disabled' : ''}>🤖 초안</button>${(X.hist || []).some(h => h.text !== X.text) && !X.locked ? '<button class="btn sm" data-u="' + s.id + '" title="바로 전 초안으로 되돌립니다">이전 글</button>' : ''}<button class="btn sm" data-c="${s.id}">복사</button><button class="btn sm" data-l="${s.id}">${X.locked ? '확정 풀기' : '확정'}</button></div>
      <div class="iwrap">${issuesHtml(X.text, limit)}</div>
      ${X.text ? '<div class="issues">' + picked.map(u => { const src = u.pf.map(w => w.text).concat(u.xl.map(x => x.text)); const ok = src.length ? src.some(t => xlCovered(X.text, t)) : u.plans.length ? u.plans.some(p => covered(X.text, p)) : xlCovered(X.text, u.unit + ' ' + u.acts.join(' ')); return `<span class="tag ${ok ? '' : 'warn'}" title="${esc(u.unit)}">${esc(String(u.unit).slice(0, 12))} ${ok ? '포함' : '빠짐?'}</span>`; }).join('') + flags.map(f => '<span class="tag warn">' + esc(f) + '</span>').join('') + '</div>' : ''}</div>
    </div></div>`;
  }).join('')}`;
  const R = id => rowsInfo.find(r => r.s.id === id);
  $('ssem').onchange = () => { M.settings.sem = $('ssem').value; store.set('tm/settings', M.settings); render(); };
  $('ssent').onchange = () => { M.settings.sents = $('ssent').value; store.set('tm/settings', M.settings); rowsInfo.filter(r => !r.X.locked).forEach(r => { r.X.pick = null; saveDraft(r.s.id); }); render(); };
  el.querySelectorAll('[data-lv]').forEach(x => x.onchange = () => { R(x.dataset.lv).X.lv[x.dataset.p] = x.value; saveDraft(x.dataset.lv); });
  el.querySelectorAll('[data-w]').forEach(x => x.onchange = () => { R(x.dataset.w).X.offW[x.dataset.wid] = !x.checked; saveDraft(x.dataset.w); render(); });
  el.querySelectorAll('[data-x]').forEach(x => x.onchange = () => { R(x.dataset.x).X.offX[x.dataset.xl] = !x.checked; saveDraft(x.dataset.x); render(); });
  el.querySelectorAll('[data-xv]').forEach(x => x.onchange = () => { R(x.dataset.xv).X.xlv[x.dataset.xb] = x.value; saveDraft(x.dataset.xv); });
  $('xlf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (sem === '전체') return toast('먼저 오른쪽 위에서 1학기 또는 2학기를 고른 뒤 불러와 주세요.', 5000);
    busy('엑셀 평어를 읽는 중...', 30);
    try {
      const r = await importGradeXlsx(f, sem);
      busy(null);
      toast(sem + ' 엑셀 평어: ' + r.n + '명 · ' + r.subjs.map(x => x === '학교자율' ? '학교자율시간' : x).join(', ') + ' · 활동 ' + r.acts + '개' + (r.bank ? ' · 수준별 기준 ' + r.bank + '개' : '') + (r.miss.length ? ' — 명부에 없는 이름 ' + r.miss.length + '명(' + r.miss.join(', ') + ')은 건너뛰었습니다.' : ''), 9000);
      render();
    } catch (err) { busy(null); toast(err.message, 7000); }
  };
  el.querySelectorAll('[data-memo]').forEach(x => x.onchange = () => { R(x.dataset.memo).X.memo = x.value; saveDraft(x.dataset.memo); });
  el.querySelectorAll('[data-prev]').forEach(x => x.onchange = () => { R(x.dataset.prev).X.prev = x.value.trim(); saveDraft(x.dataset.prev); });
  el.querySelectorAll('[data-tx]').forEach(x => bindEditor(x, limit, v => { R(x.dataset.tx).X.text = v; saveDraft(x.dataset.tx); }));
  el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => copy(R(b.dataset.c).X.text));
  el.querySelectorAll('[data-u]').forEach(b => b.onclick = async () => { const X = R(b.dataset.u).X; const prev = (X.hist || []).find(h => h.text !== X.text); if (!prev) return; pushHist(X, X.text); X.text = prev.text; await saveDraft(b.dataset.u, true); render(); });
  el.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { const X = R(b.dataset.l).X; X.locked = !X.locked; saveDraft(b.dataset.l, true); render(); });
  const gen = async r => {
    const td = r.T && r.T.date;
    const picked = chosenUnits(subjUnits(subj, sem, r.uopt(r.X)), r.X, sents);
    const res = await AI.draftSubject(r.s, subj, { picked, memo: r.X.memo, transfer: td ? { date: td, prev: r.X.prev || '' } : null, sents });
    pushHist(r.X, r.X.text); r.X.text = res.text; r.X.genAt = Date.now(); await saveDraft(r.s.id, true);
  };
  const repick = r => { const us = subjUnits(subj, sem, r.uopt(r.X)); r.X.pick = pickUnits(us, sentsHi(sents)); markPicked(us, r.X); };
  el.querySelectorAll('[data-pk]').forEach(x => x.onchange = () => {
    const r = R(x.dataset.pk), keys = new Set(r.picked.map(u => u.key));
    if (x.checked) keys.add(x.dataset.uk); else keys.delete(x.dataset.uk);
    r.X.pick = Array.from(keys); saveDraft(r.s.id); render();
  });
  el.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => { const r = R(b.dataset.rp); repick(r); saveDraft(r.s.id); render(); });
  $('repickAll').onclick = () => { if (!confirm('확정하지 않은 학생의 단원을 모두 새로 고릅니다. 진행할까요?')) return; rowsInfo.filter(r => !r.X.locked).forEach(r => { repick(r); saveDraft(r.s.id); }); render(); };
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = async () => { busy('AI가 ' + subj + ' 평어를 쓰는 중...', 50); try { await gen(R(b.dataset.g)); } catch (e) { toast(e.message, 6000); } busy(null); render(); });
  $('sb').onclick = async () => {
    const t = rowsInfo.filter(r => !r.X.text && !r.X.locked);
    if (!t.length) return toast('빈 학생이 없습니다.');
    if (!confirm(subj + ' 평어 초안을 ' + t.length + '명 만듭니다. 진행할까요?')) return;
    stopFlag = false; let ok = 0;
    for (let i = 0; i < t.length && !stopFlag; i++) { busy(subj + ' 초안 (' + (i + 1) + '/' + t.length + ')', Math.round(i / t.length * 100), t[i].s.name, true); try { await gen(t[i]); ok++; } catch (e) { toast(e.message, 12000); if (/한도|키가 없/.test(e.message)) break; } }
    busy(null); toast(ok + '명 완료'); render();
  };
  $('sr').onclick = async () => {
    // 한도로 중간에 멈춰도 다시 누르면 아직 안 쓴 학생부터 이어서 씀 (6시간 안)
    const k = 'tm_redo_' + M.year + '_' + subj + '_' + sem;
    let since = Number(sessionStorage.getItem(k) || 0);
    const cont = since && Date.now() - since < 6 * 3600000 && rowsInfo.some(r => !r.X.locked && !(r.X.genAt > since));
    if (!cont) since = Date.now();
    const t = rowsInfo.filter(r => !r.X.locked && !(r.X.genAt > since));
    if (!t.length) { sessionStorage.removeItem(k); return toast('다시 쓸 학생이 없습니다. (확정한 학생은 건너뜁니다)'); }
    if (!confirm((cont ? '이어서 ' : '') + subj + ' 평어를 ' + t.length + '명 새로 씁니다. 확정한 학생은 건너뛰고, 이전 글은 각 학생의 [되돌리기]로 돌아갈 수 있습니다. 진행할까요?')) return;
    sessionStorage.setItem(k, String(since));
    stopFlag = false; let ok = 0;
    for (let i = 0; i < t.length && !stopFlag; i++) { busy(subj + ' 다시 쓰기 (' + (i + 1) + '/' + t.length + ')', Math.round(i / t.length * 100), t[i].s.name, true); try { await gen(t[i]); ok++; } catch (e) { toast(e.message + ' — [모두 다시 쓰기]를 다시 누르면 남은 학생부터 이어서 씁니다.', 12000); if (/한도|키가 없/.test(e.message)) break; } }
    if (ok === t.length) sessionStorage.removeItem(k);
    busy(null); toast(ok + '명 다시 썼습니다.'); render();
  };
  if ($('fixBad')) $('fixBad').onclick = async () => {
    if (!confirm(bad.length + '명(' + bad.map(r => r.s.no + '번').join(', ') + ')의 ' + subj + ' 평어를 새로 씁니다. 이전 글은 각 학생의 [이전 글]로 돌아갈 수 있습니다. 진행할까요?')) return;
    stopFlag = false; let ok = 0;
    for (let i = 0; i < bad.length && !stopFlag; i++) { busy(subj + ' 다시 쓰기 (' + (i + 1) + '/' + bad.length + ')', Math.round(i / bad.length * 100), bad[i].s.name, true); try { await gen(bad[i]); ok++; } catch (e) { toast(e.message + ' — 남은 학생은 다시 누르면 이어서 씁니다.', 12000); if (/한도|키가 없/.test(e.message)) break; } }
    busy(null); toast(ok + '명 다시 썼습니다.'); render();
  };
  $('paste').onclick = () => $('pasteBox').classList.toggle('hidden');
  $('pasteGo').onclick = () => {
    let n = 0;
    $('pasteTa').value.split(/\r?\n/).forEach(line => {
      const c = line.split('\t'); const st = findStudent(c[0]); if (!st) return;
      const X = R(st.id).X; items.forEach((p, i) => { const v = String(c[i + 1] || '').trim(); if (/^(상|중|하)$/.test(v)) X.lv[p.id] = v; }); saveDraft(st.id); n++;
    });
    toast(n + '명에게 적용했습니다.'); render();
  };
  $('csv').onclick = () => downloadCsv(subj + '_' + sem + '_평어.csv', [['번호', '이름'].concat(items.map((p, i) => '수행평가' + (i + 1))).concat(['평어', '글자수'])].concat(rowsInfo.map(r => [r.s.no, r.s.name].concat(items.map(p => r.X.lv[p.id] || '')).concat([r.X.text || '', AI.measure(r.X.text).chars]))));
}

/* ---------- 기초데이터: 교육과정 · 평가계획 ---------- */
function vPlan(el) {
  const tab = ['units', 'chang', 'guide'].includes(route.c) ? route.c : 'plans';
  const C = M.curr || { units: [], chang: [], guides: {} };
  head(el, '교육과정 · 평가계획', '해마다 학년 교육과정과 평가계획을 넣어 두면 교과·창체·행동발달 평어의 기준이 됩니다.',
    `<label class="btn pri">자료 파일 불러오기<input type="file" id="pf" accept=".json,.tsv,.txt" class="hidden"></label><button class="btn warn" id="pclr">모두 지우기</button>`);
  el.insertAdjacentHTML('beforeend', `<div class="note green" style="margin-bottom:14px">2026학년도 자료는 <b>교사마스터앱 › 기초자료 › 2026_교육과정자료.json</b> 한 파일로 만들어 두었습니다. 위 버튼으로 이 파일을 고르면 수행평가(상·중·하 기준), 단원별 주요 활동, 창체 운영계획, 창체·행동발달 평가 지침이 한 번에 들어갑니다. 내년에는 그해 교육과정 PDF를 주시면 같은 파일을 만들어 드립니다.</div>
  <div class="tabs">${[['plans', '수행평가 ' + M.plans.length], ['units', '단원별 주요 활동 ' + C.units.length], ['chang', '창체 운영계획 ' + C.chang.length], ['guide', '창체·행발 평가 지침']].map(t => `<a href="#base/plan/${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}</a>`).join('')}</div><div id="pv2"></div>`);
  const box = $('pv2');
  if (tab === 'plans') box.innerHTML = `<div class="card"><table class="t"><thead><tr><th>학기</th><th>교과</th><th>단원</th><th>평가 내용</th><th>유형</th><th>시기</th><th>기준</th></tr></thead><tbody>
    ${M.plans.map(p => `<tr><td>${esc(p.sem)}</td><td>${esc(p.subj)}</td><td class="small">${esc(p.unit)}</td><td><b>${esc(p.content)}</b><div class="small muted">${esc(p.std)}</div></td><td class="small">${esc(p.type)}</td><td>${esc(p.month)}</td><td class="small">${p.lv && p.lv.상 ? '✓' : '<span class="tag gold">없음</span>'}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">아직 없습니다.</td></tr>'}</tbody></table></div>`;
  if (tab === 'units') box.innerHTML = `<div class="card"><p class="small muted" style="margin-top:0">★는 평가 차시입니다. 수행평가만으로 부족할 때 이 활동과 포트폴리오 수업 기록으로 평어를 채웁니다.</p><table class="t"><thead><tr><th>학기</th><th>교과</th><th>단원</th><th>주요 활동</th></tr></thead><tbody>
    ${C.units.map(u => `<tr><td>${esc(u.sem)}</td><td>${esc(u.subj)}</td><td class="small"><b>${esc(u.unit)}</b><div class="muted">${esc(u.month ? u.month + '월~' : '')}</div></td><td class="small">${u.acts.map(esc).join(' · ')}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">아직 없습니다.</td></tr>'}</tbody></table></div>`;
  if (tab === 'chang') box.innerHTML = `<div class="card"><p class="small muted" style="margin-top:0">창체 평어의 [① 활동 고르기]에 원다이어리 학교행사와 함께 나옵니다.</p><table class="t"><thead><tr><th>학기</th><th>영역</th><th>지도 내용</th><th>차시</th><th>시기</th></tr></thead><tbody>
    ${C.chang.map(c => `<tr><td>${esc(c.sem)}</td><td>${esc(c.area)}<div class="small muted">${esc(c.sub)}</div></td><td>${esc(c.content)}</td><td>${esc(c.hours)}</td><td class="small">${esc(c.when)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">아직 없습니다.</td></tr>'}</tbody></table></div>`;
  if (tab === 'guide') {
    box.innerHTML = `<div class="card"><p class="small muted" style="margin-top:0">학교 교육과정의 평가 계획입니다. AI가 평어를 쓸 때 기준으로 함께 읽습니다. 고쳐도 됩니다.</p>
      <label class="f">창의적 체험활동 평가 계획</label><textarea id="gc" style="min-height:180px">${esc(C.guides.chang || '')}</textarea>
      <label class="f">행동 발달 상황 평가 계획</label><textarea id="gh" style="min-height:180px">${esc(C.guides.haeng || '')}</textarea>
      <button class="btn pri" id="gs" style="margin-top:8px">저장</button></div>`;
    $('gs').onclick = async () => { C.guides = { chang: $('gc').value, haeng: $('gh').value }; M.curr = C; await saveYear({ curr: C }); toast('저장했습니다.'); };
  }
  $('pf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const text = await f.text();
      if (/\.json$/i.test(f.name)) { const r = parseCurriculum(text); M.plans = r.plans; M.curr = r.curr; await saveYear({ plans: r.plans, curr: r.curr }); toast('수행평가 ' + r.plans.length + ' · 단원 ' + r.curr.units.length + ' · 창체 ' + r.curr.chang.length + '개를 저장했습니다.', 4000); }
      else { const ps = parsePlanTsv(text); if (!ps.length) return toast('읽은 항목이 없습니다.', 4000); M.plans = ps; await saveYear({ plans: ps }); toast(ps.length + '개 평가계획을 저장했습니다.'); }
      render();
    } catch (err) { toast(err.message, 5000); }
  };
  $('pclr').onclick = async () => { if (!confirm('교육과정·평가계획 자료를 모두 지울까요?')) return; M.plans = []; M.curr = { units: [], chang: [], guides: {} }; await saveYear({ plans: [], curr: M.curr }); render(); };
}

/* ---------- 창체 평어 ---------- */
const AREAS = ['자율·자치', '동아리', '진로'];
function guessArea(e) { const t = e.title + ' ' + e.category; return /진로|직업|꿈/.test(t) ? '진로' : /동아리|클럽/.test(t) ? '동아리' : '자율·자치'; }
function guessOn(e) {
  const t = e.title + ' ' + e.category;
  if (/대회|방학|개학|휴업|재량|공휴|회의|연수|상담|학부모|설명회|납부|평가|시험|졸업식|입학식/.test(t)) return false;
  return /교육|행사|체험|캠페인|훈련|날|발표|축제|운동회|선거|학습|봉사|활동|탐구|견학|공연|캠프|주간|동아리|진로/.test(t);
}
function changEvents() {
  const conf = M.chang.events || {};
  const diaryEv = flowOn('d.events>chang') ? schoolEvents() : [];
  const norm = s => String(s || '').replace(/[\s·\-–()]/g, '');
  const dup = (c, date) => diaryEv.some(e => (!date || e.date === date) && (norm(e.title).includes(norm(c.content).slice(0, 6)) || norm(c.content).includes(norm(e.title))));
  const areaOf = a => /진로/.test(a) ? '진로' : /동아리/.test(a) ? '동아리' : '자율·자치';
  const plan = (flowOn('t.plan>chang') && M.curr && M.curr.chang || []).map((c, i) => ({ c, i, date: currDate(c.when) }))
    .filter(x => x.c.content && !dup(x.c, x.date))
    .map(({ c, i, date }) => { const id = 'cp' + i; return { id, plan: true, date, when: c.when || '', title: c.content, category: (c.sub || c.area || '') + (c.hours ? ' ' + c.hours + '시간' : ''),
      on: conf[id] ? conf[id].on : !/시업식|종업식|방학식|대회/.test(c.content), area: conf[id] ? conf[id].area : areaOf(c.area), flag: /대회/.test(c.content) }; });
  return diaryEv.map(e => Object.assign({}, e, { on: conf[e.id] ? conf[e.id].on : guessOn(e), area: conf[e.id] ? conf[e.id].area : guessArea(e), flag: /대회/.test(e.title) }))
    .concat(plan)
    .concat((M.chang.extra || []).map(x => Object.assign({ extra: true }, x)))
    .map(e => Object.assign(e, { note: e.extra ? (e.note || '') : ((conf[e.id] || {}).note || ''), notice: noticeFor(e) }));
}
function yChang(el) {
  const sub = ['events', 'club'].includes(route.c) ? route.c : 'students';
  el.innerHTML = `<div class="row" style="margin-bottom:10px"><a class="btn sm ${sub === 'events' ? 'pri' : ''}" href="#year/chang/events">① 활동 고르기</a><a class="btn sm ${sub === 'club' ? 'pri' : ''}" href="#year/chang/club">② 동아리 기록</a><a class="btn sm ${sub === 'students' ? 'pri' : ''}" href="#year/chang">③ 학생별 평어</a></div><div id="cv"></div>`;
  if (sub === 'events') return changEventsView($('cv'));
  if (sub === 'club') return clubView($('cv'));
  const L = Object.assign({}, AI.DEFAULT_LIMITS, M.settings.limits || {});
  const evs = changEvents().filter(e => e.on);
  route.b = 'chang';
  studentSplit($('cv'), 'chang', (box, st) => {
    const C = D(st.id).chang = D(st.id).chang || {}; C.skip = C.skip || {};
    const T = transferOf(st);
    const part = evs.map(e => Object.assign({}, e, { absent: absentOn(st, e.date), pre: !!(T && e.date && e.date < T.date) })).map(e => Object.assign(e, { in: C.skip[e.id] === undefined ? !(e.absent || e.pre) : !C.skip[e.id] }));
    const p = flowOn('p.roles>chang') ? praiseOf(st) : null, E = collect(st, 'chang');
    const personal = [p && p.assignedRole1 ? '1인1역: ' + [p.assignedRole1, p.assignedRole2].filter(Boolean).join(', ') : '', E.p && E.p.missions.length ? '미션: ' + E.p.missions.map(m => m.text).join(', ') : '', E.works.filter(w => !w.subject || /창체|자율|동아리|진로/.test(w.subject)).map(w => '작품: ' + w.title).join(', ')].filter(Boolean).join('\n');
    box.innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">${esc(st.name)} · 참여 활동</h3><span class="tag">${part.filter(e => e.in).length}/${part.length}</span><span class="sp"></span><button class="btn" id="cb">빈 학생 모두 초안</button><button class="btn pri" id="cg" ${C.locked ? 'disabled' : ''}>🤖 AI 초안 만들기</button></div>
      <p class="small muted" style="margin:6px 0">결석한 날의 행사는 원다이어리 출결을 보고 자동으로 뺐습니다. 체크를 바꾸면 이 학생에게만 적용됩니다.</p>
      ${AREAS.map(a => { const list = part.filter(e => e.area === a); return list.length ? `<h4>${a}</h4>` + list.map(e => `<label class="ev ${e.in ? '' : 'off'}"><input type="checkbox" data-pe="${esc(e.id)}" ${e.in ? 'checked' : ''}><span class="d">${esc(e.date || (e.when || '').slice(0, 12))}</span><span class="tx">${esc(e.title)} ${e.absent ? '<span class="tag warn">결석</span>' : ''}${e.pre ? '<span class="tag gray">전입 전</span>' : ''}</span></label>`).join('') : ''; }).join('') || '<div class="empty">고른 활동이 없습니다. <a href="#year/chang/events">① 활동 고르기</a>에서 활동을 골라 주세요.</div>'}
      <label class="f">동아리 메모</label>${(M.chang.clubNote || '').trim() ? '<div class="small muted" style="margin:0 0 4px">선생님 동아리 기록을 바탕으로 이 학생에 맞게 바꿔 씁니다. <a href="#year/chang/club">기록 보기·고치기</a></div>' : '<div class="small muted" style="margin:0 0 4px">아직 동아리 기록이 없습니다. <a href="#year/chang/club">② 동아리 기록</a>에 먼저 적어 주세요.</div>'}
      <input type="text" id="cdm" value="${esc(C.clubMemo || '')}" placeholder="이 학생 동아리 메모 (선택) 예: 소품 제작을 맡아 완성함">
      <label class="f">교사 메모 (선택)</label><input type="text" id="cm" value="${esc(C.memo || '')}" placeholder="예: 학급 회의에서 규칙 정하기 의견을 냄">
      ${personal ? '<p class="small muted" style="margin-top:6px">함께 참고할 개인 기록: ' + esc(personal.replace(/\n/g, ' / ')) + '</p>' : ''}</div>
      <div class="card"><div class="row"><h3 style="margin:0">자율·자치</h3>${C.locked ? '<span class="tag">확정</span>' : ''}<span class="sp"></span><button class="btn sm" id="c1">복사</button><button class="btn sm" id="clk">${C.locked ? '확정 풀기' : '확정'}</button></div>${editorHtml('cj', C.jayul, L.chang, C.locked, 120)}
      <div class="row" style="margin-top:12px"><h3 style="margin:0">동아리</h3><span class="sp"></span><button class="btn sm" id="cd1" ${C.locked ? 'disabled' : ''} title="동아리 글만 다시 씁니다">🤖 동아리만 다시</button><button class="btn sm" id="c3">복사</button></div>${editorHtml('cdg', C.dong, L.dong, C.locked, 100)}
      <div class="row" style="margin-top:12px"><h3 style="margin:0">진로</h3><span class="sp"></span><button class="btn sm" id="c2">복사</button></div>${editorHtml('cr', C.jinro, L.jinro, C.locked, 100)}</div>`;
    box.querySelectorAll('[data-pe]').forEach(c => c.onchange = () => { const e = part.find(x => x.id === c.dataset.pe); C.skip[e.id] = !c.checked; c.closest('.ev').classList.toggle('off', !c.checked); saveDraft(st.id); });
    $('cm').onchange = () => { C.memo = $('cm').value; saveDraft(st.id); };
    bindEditor($('cj'), L.chang, v => { C.jayul = v; C.text = v; saveDraft(st.id); });
    bindEditor($('cr'), L.jinro, v => { C.jinro = v; saveDraft(st.id); });
    bindEditor($('cdg'), L.dong, v => { C.dong = v; saveDraft(st.id); });
    $('cdm').onchange = () => { C.clubMemo = $('cdm').value; saveDraft(st.id); };
    $('c1').onclick = () => copy(C.jayul); $('c2').onclick = () => copy(C.jinro); $('c3').onclick = () => copy(C.dong);
    $('cd1').onclick = async () => { busy('AI가 동아리 글을 쓰는 중...', 50); try { await genChang(st, evs, true, true); } catch (e) { toast(e.message, 6000); } busy(null); render(); };
    $('clk').onclick = () => { C.locked = !C.locked; saveDraft(st.id, true); render(); };
    $('cg').onclick = async () => { busy('AI가 창체 초안을 쓰는 중...', 50); try { await genChang(st, evs); } catch (e) { toast(e.message, 6000); } busy(null); render(); };
    $('cb').onclick = () => batch('chang', '창체', s => genChang(s, evs));
  });
}
/** onlyClub: 동아리 글만 바꿈 (자율·자치·진로는 그대로) */
async function genChang(st, evs, onlyClub, shuffle) {
  const C = D(st.id).chang = D(st.id).chang || {}; C.skip = C.skip || {};
  const T = transferOf(st);
  const part = evs.filter(e => C.skip[e.id] === undefined ? !(absentOn(st, e.date) || (T && e.date && e.date < T.date)) : !C.skip[e.id]);
  const p = flowOn('p.roles>chang') ? praiseOf(st) : null, E = collect(st, 'chang');
  const personal = [p && p.assignedRole1 ? '1인1역: ' + [p.assignedRole1, p.assignedRole2].filter(Boolean).join(', ') : '', E.works.filter(w => !w.subject || /창체|자율|동아리|진로/.test(w.subject)).map(w => '작품: ' + w.title + (w.comment ? ' (소감: ' + w.comment.slice(0, 80) + ')' : '')).join('\n'),
    // 관찰일지·하루 기록 가운데 동아리·행사 이야기 (지도 기록은 뺌) → 개별화 근거
    E.obs.filter(o => /동아리|캠페인|행사|발표회|체험/.test(o.text)).map(o => '관찰: ' + o.text).join('\n'),
    (E.daily || []).filter(d => d.kind !== '지도' && /동아리|캠페인|행사|발표회|체험/.test((d.sit || '') + d.text)).map(d => '하루 기록: ' + (d.sit ? d.sit + ' — ' : '') + d.text).join('\n')].filter(Boolean).join('\n');
  // 다른 학생 동아리 글(이름 없음)과 겹치지 않게: 최근 글 몇 개를 넘기고, 학생마다 초점을 돌려 가며 줌
  const others = M.roster.filter(s => s.id !== st.id).map(s => ((M.drafts[s.id] || {}).chang || {})).filter(c => c.dong).sort((a, b) => (b.dongAt || 0) - (a.dongAt || 0)).map(c => c.dong);
  const idx = Math.max(0, M.roster.findIndex(s => s.id === st.id));
  // 행사 세부 내용(선생님 메모 + 알림장)은 조각으로 나눠 학생마다 다른 조각을 줌 → 같은 행사라도 글이 달라짐
  const detail = (e, k) => {
    const src = [e.note].concat(e.notice || []).filter(Boolean);
    const frags = src.join(' / ').split(/\s*\/\s*|(?<=[.!?])\s+|(?<=(?:함|음|임|됨))\s*[,.]?\s+/).map(s => s.replace(/[.]$/, '').trim()).filter(s => s.length >= 5);
    if (frags.length <= 2) return frags.join(' / ');
    const n = Math.min(3, frags.length - 1), at = (idx + k) % frags.length;
    return Array.from({ length: n }, (_, j) => frags[(at + j) % frags.length]).join(' / ');
  };
  const withDetail = arr => arr.map((e, k) => Object.assign({}, e, { detail: detail(e, k) }));
  const othersJ = M.roster.filter(s => s.id !== st.id).map(s => ((M.drafts[s.id] || {}).chang || {})).filter(c => c.jayul).sort((a, b) => (b.genAt || 0) - (a.genAt || 0)).map(c => c.jayul);
  const r = await AI.draftChang(st, { jayul: withDetail(part.filter(e => e.area === '자율·자치')), dong: withDetail(part.filter(e => e.area === '동아리')), jinro: withDetail(part.filter(e => e.area === '진로')),
    avoidJ: othersJ, actAngle: ['활동에서 맡아 한 일', '활동으로 새로 알게 된 점', '친구들과 함께 해낸 일', '활동 뒤 생활에서 실천한 것'][idx % 4],
    clubNote: M.chang.clubNote || '', clubMemo: C.clubMemo || '', avoid: others, angle: AI.CLUB_ANGLES[(idx + (shuffle ? Math.floor(Math.random() * 5) + 1 : 0)) % AI.CLUB_ANGLES.length], personal, memo: C.memo });
  if (onlyClub) { C.dong = r.dong; }
  else { pushHist(C, C.jayul); C.jayul = r.jayul; C.text = r.jayul; C.dong = r.dong; C.jinro = r.jinro; C.genAt = Date.now(); }
  C.dongAt = Date.now();
  await saveDraft(st.id, true);
}
/** 원다이어리 알림장 "# 오늘은 - 동아리: …"·수업 기록 과목 "동아리"(창체 줄 중 동아리 이야기 포함)를 날짜순으로 */
function clubFromDiary() {
  const L = lessonsBySubject('chang'), out = [], seen = new Set();
  (L['동아리'] || []).concat((L['창체'] || []).filter(l => /동아리/.test(l.text))).sort((a, b) => a.date.localeCompare(b.date)).forEach(l => {
    const k = l.text.replace(/\s/g, ''); if (seen.has(k)) return; seen.add(k);
    out.push({ md: l.date.slice(5).replace('-', '.'), text: l.text.trim() });
  });
  return out;
}
function clubView(el) {
  const evs = changEvents().filter(e => e.on && e.area === '동아리');
  el.innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">동아리 활동 기록 (반 공통)</h3><span class="sp"></span><button class="btn" id="clubPull" title="원다이어리 알림장 '# 오늘은 - 동아리: …'와 수업 기록의 동아리 시간 내용을 날짜순으로 모아 아래에 더합니다">📢 알림장·수업 기록에서 가져오기</button><button class="btn pri" id="clubSave">저장</button></div>
    <p class="small muted" style="margin:6px 0">한 해 동아리에서 한 활동을 날짜나 차시별로 적어 주세요. 학생마다 이 기록에서 몇 가지를 골라 순서·문장·낱말을 바꾸고, 초점(역할, 결과물, 협력, 익힌 기능, 느낀 점, 나아진 점)을 돌려 가며 서로 다른 글로 씁니다. 학생 이름은 적지 마세요. 학생별 특별한 모습은 ③ 학생별 평어의 "동아리 메모"에 적습니다.</p>
    <textarea id="clubNote" style="min-height:220px" placeholder="예)\n동아리명: 그림책 만들기부\n4월: 좋아하는 그림책을 소개하고 줄거리 바꾸어 쓰기\n5월: 모둠별로 이야기 구성하고 장면 나누기\n7월: 수채 물감으로 장면 그림 그리기\n10월: 완성한 그림책을 1학년 동생들에게 읽어 주기">${esc(M.chang.clubNote || '')}</textarea>
    ${evs.length ? '<p class="small muted" style="margin:8px 0 0">① 활동 고르기에서 "동아리"로 고른 행사 ' + evs.length + '개도 함께 씁니다: ' + evs.map(e => esc(e.title)).join(', ') + '</p>' : ''}</div>
    <div class="card"><div class="row"><h3 style="margin:0">학생별로 한꺼번에 넣기</h3></div>
    <p class="small muted" style="margin:6px 0">한글·구글 문서에 학생별로 써 둔 동아리 내용을 통째로 복사해 붙여 넣으세요. 원문은 저장하지 않고 학생별로 나눈 것만 저장합니다.</p>
    <div class="row"><select id="cbMode" style="width:auto"><option value="name">학생 이름(번호+이름)으로 시작하는 줄로 나누기</option><option value="order">한 줄(문단) = 한 학생, 번호 순서대로</option></select>
      <select id="cbTo" style="width:auto"><option value="memo">동아리 메모로 (AI가 반영해 새로 씀)</option><option value="text">동아리 평어 칸에 그대로 (확정한 학생은 건너뜀)</option></select></div>
    <textarea id="cbTxt" style="min-height:120px;margin-top:6px" placeholder="여기에 붙여 넣기"></textarea>
    <div class="row" style="margin-top:6px"><span class="sp"></span><button class="btn" id="cbSplit">학생별로 나누기</button></div><div id="cbPrev"></div></div>
    <div class="card"><div class="row"><h3 style="margin:0">동아리 글만 모두 다시 쓰기</h3><span class="sp"></span><button class="btn" id="clubAll">확정 안 한 학생 모두</button></div>
    <p class="small muted" style="margin:6px 0 0">자율·자치와 진로 글은 그대로 두고 동아리 글만 새로 씁니다. 앞 학생 글과 겹치지 않게 차례로 씁니다.</p></div>`;
  $('clubSave').onclick = async () => { M.chang.clubNote = $('clubNote').value; await saveYear({ chang: M.chang }); toast('동아리 기록을 저장했습니다.'); };
  // 알림장·수업 기록에서 동아리 시간에 한 일 모으기 (실제 수업 내용)
  $('clubPull').onclick = () => {
    const got = clubFromDiary();
    if (!got.length) return toast('원다이어리 알림장·수업 기록에서 동아리 내용을 찾지 못했습니다. 알림장 "# 오늘은" 아래에 "- 동아리: 내용"처럼 적으면 다음부터 모입니다.', 7000);
    const cur = $('clubNote').value, add = got.filter(g => cur.indexOf(g.text) < 0);
    $('clubNote').value = (cur.trim() ? cur.trim() + '\n' : '') + add.map(g => '- ' + g.md + ' ' + g.text).join('\n');
    toast(add.length + '줄을 더했습니다. 확인하고 [저장]을 눌러 주세요.', 5000);
  };
  let cbParts = null;
  $('cbSplit').onclick = () => {
    const t = $('cbTxt').value; if (!t.trim()) return toast('붙여 넣어 주세요.');
    const ros = M.roster.slice().sort((a, b) => a.no - b.no);
    if ($('cbMode').value === 'order') { const ls = t.replace(/\r/g, '').split(/\n+/).map(l => l.trim()).filter(l => l.length >= 10); cbParts = {}; ros.forEach((s, i) => { if (ls[i]) cbParts[s.id] = ls[i]; }); if (ls.length !== ros.length) toast('줄 ' + ls.length + '개, 학생 ' + ros.length + '명입니다. 순서가 맞는지 꼭 확인해 주세요.', 7000); }
    else { const r = splitCounsel(t); cbParts = {}; Object.keys(r.by).forEach(k => { cbParts[k] = r.by[k].join(' '); }); }
    $('cbTxt').value = '';
    $('cbPrev').innerHTML = `<div class="small muted" style="margin:8px 0">${Object.keys(cbParts).length}/${ros.length}명 · 칸에서 고칠 수 있습니다</div>` + ros.map(s => `<div class="row" style="align-items:flex-start;margin:4px 0"><b style="width:90px">${s.no}. ${esc(s.name)}</b><textarea data-cb="${s.id}" style="min-height:50px;flex:1">${esc(cbParts[s.id] || '')}</textarea></div>`).join('') + '<div class="row"><span class="sp"></span><button class="btn pri" id="cbSave">저장</button></div>';
    $('cbSave').onclick = async () => {
      const to = $('cbTo').value; let n = 0, skip = 0;
      busy('저장 중...', 50);
      for (const s of ros) {
        const v = el.querySelector(`[data-cb="${s.id}"]`).value.trim(); if (!v) continue;
        const C = D(s.id).chang = D(s.id).chang || {};
        if (to === 'text') { if (C.locked) { skip++; continue; } pushHist(C, C.dong); C.dong = v; C.dongAt = Date.now(); } else C.clubMemo = v;
        await saveDraft(s.id, true); n++;
      }
      busy(null); toast(n + '명에게 ' + (to === 'text' ? '동아리 평어로' : '동아리 메모로') + ' 넣었습니다.' + (skip ? ' 확정한 ' + skip + '명은 건너뛰었습니다.' : ''), 5000); render();
    };
  };
  $('clubAll').onclick = async () => {
    M.chang.clubNote = $('clubNote').value; await saveYear({ chang: M.chang });
    if (!M.chang.clubNote.trim() && !evs.length) return toast('동아리 기록을 먼저 적어 주세요.');
    const t = M.roster.filter(s => !((M.drafts[s.id] || {}).chang || {}).locked);
    if (!confirm('동아리 글을 ' + t.length + '명 새로 씁니다. 진행할까요?')) return;
    const all = changEvents().filter(e => e.on);
    stopFlag = false; let ok = 0;
    for (let i = 0; i < t.length && !stopFlag; i++) { busy('동아리 글 (' + (i + 1) + '/' + t.length + ')', Math.round(i / t.length * 100), t[i].name, true); try { await genChang(t[i], all, true); ok++; } catch (e) { toast(e.message, 12000); if (/한도|키가 없/.test(e.message)) break; } }
    busy(null); toast(ok + '명 동아리 글을 썼습니다.'); render();
  };
}
function changEventsView(el) {
  const evs = changEvents();
  el.innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">창체로 기록할 활동 <span class="tag">${evs.filter(e => e.on).length}개 선택</span></h3><span class="sp"></span><button class="btn pri" id="evSave">저장</button></div>
    <p class="small muted" style="margin:6px 0">원다이어리 학교행사(${yearRange().start}~${yearRange().end})와 <b>교육과정 운영계획의 창체 계획</b>(<span class="tag blue">운영계획</span>, 원다이어리와 겹치는 것은 뺌)에서 가져왔습니다. 활동성 행사는 자동으로 골라 두었으니 확인해 주세요. <b>대회 참여 사실은 기재 금지</b>라 기본으로 빠져 있습니다.</p>
    <table class="t"><thead><tr><th style="width:40px"></th><th style="width:100px">날짜</th><th>활동</th><th style="width:130px">영역</th></tr></thead><tbody>
    ${evs.map((e, i) => `<tr><td><input type="checkbox" data-on="${i}" ${e.on ? 'checked' : ''}></td><td>${esc(e.date || (e.when || '').slice(0, 12))}</td><td>${esc(e.title)} ${e.plan ? '<span class="tag blue">운영계획</span>' : ''} ${e.category ? '<span class="tag gray">' + esc(e.category) + '</span>' : ''} ${e.flag ? '<span class="tag warn">대회</span>' : ''} ${e.extra ? '<span class="tag blue">직접 추가</span> <button class="btn sm warn" data-rm="' + i + '">삭제</button>' : ''}
      ${e.notice.length ? '<div class="small muted" style="margin-top:3px">📢 알림장: ' + e.notice.map(esc).join(' / ') + '</div>' : ''}
      ${e.on ? `<input type="text" data-note="${i}" value="${esc(e.note)}" placeholder="세부 내용 (선택) — 예: 모둠별로 캠페인 문구를 만들고 복도에서 홍보함" style="margin-top:4px;font-size:13px;padding:4px 8px">` : ''}</td>
      <td><select data-ar="${i}">${AREAS.map(a => `<option ${e.area === a ? 'selected' : ''}>${a}</option>`).join('')}</select></td></tr>`).join('') || '<tr><td colspan="4" class="empty">원다이어리 학교행사도, 불러온 교육과정 창체 계획도 없습니다.</td></tr>'}</tbody></table></div>
    <div class="card"><h3>활동 직접 추가</h3><div class="row"><input type="date" id="nd" style="width:160px"><input type="text" id="nt" placeholder="예: 학급 다모임 - 우리 반 약속 정하기" style="flex:1;width:auto"><select id="na" style="width:120px">${AREAS.map(a => '<option>' + a + '</option>').join('')}</select><button class="btn" id="nadd">추가</button></div></div>`;
  const collectConf = () => {
    const conf = {}; const extra = [];
    evs.forEach((e, i) => { const on = el.querySelector('[data-on="' + i + '"]').checked, area = el.querySelector('[data-ar="' + i + '"]').value, nt = el.querySelector('[data-note="' + i + '"]'), note = nt ? nt.value.trim() : (e.note || ''); if (e.extra) extra.push({ id: e.id, date: e.date, title: e.title, area, on, note }); else conf[e.id] = note ? { on, area, note } : { on, area }; });
    M.chang = Object.assign(M.chang || {}, { events: conf, extra });
  };
  $('evSave').onclick = async () => { collectConf(); await saveYear({ chang: M.chang }); toast('저장했습니다.'); render(); };
  $('nadd').onclick = async () => {
    if (!$('nt').value.trim()) return;
    collectConf(); M.chang.extra.push({ id: 'x' + Date.now().toString(36), date: $('nd').value || today(), title: $('nt').value.trim(), area: $('na').value, on: true });
    await saveYear({ chang: M.chang }); render();
  };
  el.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { collectConf(); const e = evs[b.dataset.rm]; M.chang.extra = M.chang.extra.filter(x => x.id !== e.id); await saveYear({ chang: M.chang }); render(); });
}

/* ---------- 학부모용 PDF ---------- */
function yAlbum(el) {
  const O = M.album.opts;
  const optList = [['works', '작품 사진과 소감'], ['praise', '칭찬 기록 요약'], ['roles', '맡은 역할·미션'], ['letter', '담임 선생님 편지'], ['subj', '교과 평어'], ['chang', '창체 평어'], ['haeng', '행동발달 평어']];
  studentSplit(el, '', (box, st) => {
    const A = D(st.id).album = D(st.id).album || {};
    box.innerHTML = `<div class="card"><h3>PDF에 넣을 내용</h3><div class="row">${optList.map(o => `<label class="row small" style="gap:4px;margin-right:10px"><input type="checkbox" data-op="${o[0]}" ${O[o[0]] ? 'checked' : ''}>${o[1]}</label>`).join('')}</div>
      <p class="small muted" style="margin:6px 0 0">관찰일지·지도 기록·출결 사유 같은 내부 기록은 넣지 않습니다. 평어는 선생님이 원할 때만 체크하세요.</p></div>
      ${O.letter ? `<div class="card"><div class="row"><h3 style="margin:0">담임 선생님 편지</h3><span class="sp"></span><button class="btn sm" id="lg">🤖 초안</button><button class="btn sm" id="lb">빈 학생 모두 초안</button></div>${editorHtml('lt', A.letter, 0, false, 120)}</div>` : ''}
      <div class="card"><div class="row"><h3 style="margin:0">미리 보기</h3><span class="sp"></span><button class="btn" id="p1">이 학생 PDF 저장</button><button class="btn pri" id="pa">전체 학생 PDF 저장</button></div>
      <p class="small muted">인쇄 창에서 대상을 <b>PDF로 저장</b>으로 고르세요. 전체 저장은 한 파일에 학생별로 쪽이 나뉩니다.</p><div id="pv"></div></div>`;
    box.querySelectorAll('[data-op]').forEach(c => c.onchange = async () => { O[c.dataset.op] = c.checked; await saveYear({ album: M.album }); render(); });
    if ($('lt')) {
      bindEditor($('lt'), 0, v => { A.letter = v; saveDraft(st.id); });
      $('lg').onclick = async () => { busy('편지 초안을 쓰는 중...', 50); try { A.letter = await AI.draftLetter(st, albumSummary(st)); await saveDraft(st.id, true); } catch (e) { toast(e.message, 6000); } busy(null); render(); };
      $('lb').onclick = async () => {
        const t = M.roster.filter(s => !(D(s.id).album || {}).letter); if (!t.length) return toast('모든 학생에게 편지가 있습니다.');
        if (!confirm(t.length + '명의 편지 초안을 만들까요?')) return;
        stopFlag = false;
        for (let i = 0; i < t.length && !stopFlag; i++) { busy('편지 초안 (' + (i + 1) + '/' + t.length + ')', Math.round(i / t.length * 100), t[i].name, true); try { const A2 = D(t[i].id).album = D(t[i].id).album || {}; A2.letter = await AI.draftLetter(t[i], albumSummary(t[i])); await saveDraft(t[i].id, true); } catch (e) { toast(e.message, 6000); break; } }
        busy(null); render();
      };
    }
    $('pv').innerHTML = albumHtml(st); loadPhotos($('pv'));
    $('p1').onclick = () => printAlbums([st]);
    $('pa').onclick = () => printAlbums(M.roster);
  });
}
function albumSummary(st) {
  const E = collect(st, 'album'), parts = [];
  if (E.p) { if (E.p.angel.length) parts.push('칭찬: ' + E.p.angel.map(a => a.text).slice(0, 6).join(', ')); if (E.p.roles.length) parts.push('역할: ' + E.p.roles.map(r => r.text.split(' (')[0]).join(', ')); }
  if (E.works.length) parts.push('작품: ' + E.works.map(w => w.title).join(', '));
  E.obs.slice(0, 6).forEach(o => parts.push('관찰: ' + o.text));
  const h = (D(st.id).haeng || {}).text; if (h) parts.push('담임 종합 의견: ' + h);
  return parts.join('\n');
}
function albumHtml(st) {
  const O = M.album.opts, E = collect(st, 'album'), d = D(st.id), out = [];
  out.push(`<div class="cover"><div class="small muted">${M.year}학년도 한 해 성장 기록</div><h1>${esc(st.name)}의 1년 이야기</h1></div>`);
  if (O.letter && (d.album || {}).letter) out.push(`<h2>담임 선생님이 전하는 말</h2><div class="letter">${esc(d.album.letter)}</div>`);
  if (O.works && E.works.length) out.push('<h2>한 해 동안의 작품</h2>' + E.works.map(w => `<div class="work"><b>${esc(w.title)}</b> <span class="muted small">${esc(w.subject || '')} · ${esc(w.date || '')}</span>
    <div>${w.photos.slice(0, 3).map(r => '<img data-ph="' + esc(r) + '" alt="">').join('')}</div>${w.comment ? '<div class="small" style="margin-top:4px">✏️ ' + esc(w.comment) + '</div>' : ''}${w.compliments.length ? '<div class="small muted">친구들의 칭찬 ' + w.compliments.length + '개</div>' : ''}</div>`).join(''));
  if (O.praise && E.p && E.p.angel.length) {
    const cnt = {}; E.p.angel.forEach(a => { const k = a.text.split(' (')[0]; cnt[k] = (cnt[k] || 0) + 1; });
    out.push(`<h2>받은 칭찬 (${E.p.angel.length}번)</h2><div class="chips">${Object.keys(cnt).map(k => '<span>' + esc(k) + (cnt[k] > 1 ? ' ×' + cnt[k] : '') + '</span>').join('')}</div>`);
  }
  if (O.roles && E.p && (E.p.roles.length || E.p.missions.length)) out.push(`<h2>맡은 역할과 도전</h2><div class="chips">${E.p.roles.map(r => '<span>🧹 ' + esc(r.text.split(' (')[0]) + '</span>').join('')}${E.p.missions.map(m => '<span>🎯 ' + esc(m.text.split(' (')[0]) + '</span>').join('')}${E.p.speech ? '<span>🙋 발표 ' + E.p.speech + '회</span>' : ''}</div>`);
  if (O.subj) { const s = d.subj || {}; const rows = Object.keys(s).filter(k => s[k] && s[k].text); if (rows.length) out.push('<h2>교과 학습</h2>' + rows.map(k => '<p><b>' + esc(k) + '</b> ' + esc(s[k].text) + '</p>').join('')); }
  if (O.chang && d.chang && (d.chang.jayul || d.chang.dong || d.chang.jinro)) out.push('<h2>창의적 체험활동</h2><p>' + esc(d.chang.jayul || '') + '</p>' + (d.chang.dong ? '<p>' + esc(d.chang.dong) + '</p>' : '') + (d.chang.jinro ? '<p>' + esc(d.chang.jinro) + '</p>' : ''));
  if (O.haeng && d.haeng && d.haeng.text) out.push('<h2>행동 특성 및 종합 의견</h2><p>' + esc(d.haeng.text) + '</p>');
  return '<div class="album">' + out.join('') + '</div>';
}
async function printAlbums(list) {
  busy('PDF로 저장할 쪽을 준비하는 중...', 30);
  const pa = $('printArea'); pa.innerHTML = list.map(albumHtml).join('');
  const imgs = Array.from(pa.querySelectorAll('img[data-ph]'));
  for (let i = 0; i < imgs.length; i++) { busy('사진 불러오는 중... (' + (i + 1) + '/' + imgs.length + ')', Math.round(i / Math.max(1, imgs.length) * 100)); imgs[i].src = await photoSrc(imgs[i].dataset.ph); }
  await Promise.all(imgs.map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
  busy(null);
  const t = document.title; document.title = list.length === 1 ? list[0].name + '_' + M.year + '_성장기록' : M.year + '_학급_성장기록';
  setTimeout(() => { window.print(); document.title = t; }, 200);
}

/* ---------- 통지표 미리보기 (나이스 생활통지표 양식 · 줄 수 · 쪽수) ---------- */
function reportOpts() { const K = neisClass(); return Object.assign({ school: '', teacher: '', days: '', sem: curSem()[0], club: '', extra: '', own: '', order: 'last' }, M.settings.report || {}, { year: M.year, grade: K.grade, cls: K.cls }); }
/** 학급 전체를 양식에 채워 봄. 빈 칸은 그 칸의 학급 가운데 줄 수로 어림 */
function reportAll() {
  const o = reportOpts(), ros = M.roster.slice().sort((a, b) => a.no - b.no);
  const rows = ros.map(st => { const d = M.drafts[st.id] || {}, S = {}; RP.RP_SUBJ.forEach(x => { S[x] = String(((d.subj || {})[x] || {}).text || '').trim(); }); const c = d.chang || {}, has = [c.jayul, c.text, c.dong, c.jinro].some(t => String(t || '').trim()); return { st, no: st.no, name: st.name, subj: S, chang: has ? RP.changText(c, o) : '', haeng: String((d.haeng || {}).text || '').trim() }; });
  const mid = a => { a = a.filter(Boolean).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
  const nOf = (t, k) => t ? RP.breakLines(t, k).length : 0;
  const med = { subj: {}, chang: mid(rows.map(r => nOf(r.chang, 'chang'))), haeng: mid(rows.map(r => nOf(r.haeng, 'haeng'))) };
  RP.RP_SUBJ.forEach(x => { med.subj[x] = mid(rows.map(r => nOf(r.subj[x], 'subj'))); });
  rows.forEach(r => { r.L = RP.layout(r, o, med); r.blank = RP.RP_SUBJ.filter(x => !r.subj[x]).map(subjLabel).concat(r.chang ? [] : ['창체'], r.haeng ? [] : ['행동발달']); });
  return { o, rows, med };
}
/** 줄 수 옆에 학급 보통보다 많이 길거나 짧은지 표시 */
const reportGap = (n, m) => !n ? '<span class="tag warn">비어 있음</span>' : !m || Math.abs(n - m) < 2 || (n < m * 1.5 && n > m * .6) ? '' : n > m ? '<span class="tag gold">길어요</span>' : '<span class="tag blue">짧아요</span>';
function yReport(el) {
  const A = reportAll(), { o, rows, med } = A, pagesMax = Math.max(...rows.map(r => r.L.pages.length));
  const set = `<details class="card" id="rpSet" ${o.school || o.teacher ? '' : 'open'}><summary style="cursor:pointer;font-weight:700">통지표에 들어갈 학교 · 학급 정보</summary><div class="grid g4" style="margin-top:8px">
      ${[['school', '학교 이름'], ['teacher', '담임 이름'], ['days', '수업일수'], ['club', '동아리 부서 이름'], ['own', '학교자율시간 과목 이름']].map(([k, t]) => `<div><label class="f" for="rp_${k}">${t}</label><input type="text" id="rp_${k}" value="${esc(o[k])}"></div>`).join('')}
      <div><label class="f" for="rp_sem">학기</label><select id="rp_sem">${['1', '2'].map(x => `<option ${String(o.sem) === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div><label class="f" for="rp_order">차례</label><select id="rp_order"><option value="last" ${o.order !== 'first' ? 'selected' : ''}>교과 → 출결 · 창체 · 행발</option><option value="first" ${o.order === 'first' ? 'selected' : ''}>출결 · 창체 · 행발 → 교과</option></select></div></div>
      <label class="f" for="rp_extra">동아리 글 뒤에 모두에게 붙는 줄 (스포츠클럽 · 자율동아리 등, 한 줄에 하나씩)</label><textarea id="rp_extra" style="min-height:56px" placeholder="예: (줄넘기부 : 방과후학교스포츠클럽)">${esc(o.extra)}</textarea>
      <div class="row" style="margin-top:8px"><span class="small muted">학년 · 반은 <a href="#year/neis">나이스 올리기</a>에서 정한 값입니다. 출결은 나이스가 채우는 칸이라 비워 둡니다.</span><span class="sp"></span><button class="btn sm pri" id="rpSave">저장</button></div></details>`;
  const save = () => { $('rpSave').onclick = async () => { const R = M.settings.report = Object.assign({}, M.settings.report || {}); ['school', 'teacher', 'days', 'club', 'own', 'sem', 'order', 'extra'].forEach(k => { R[k] = $('rp_' + k).value.trim(); }); try { await saveSettings(); } catch (e) { return toast('저장하지 못했습니다: ' + e.message, 6000); } yReport(el); }; };
  if (!route.c) {
    const full = rows.filter(r => !r.blank.length).length, by = {}; rows.forEach(r => { by[r.L.pages.length] = (by[r.L.pages.length] || 0) + 1; });
    const num = (n, m) => `<td class="num2 ${!n ? 'no' : reportGap(n, m) ? n > m ? 'hi' : 'lo' : ''}">${n || '–'}</td>`;
    el.innerHTML = set + `<div class="card"><div class="row"><h3 style="margin:0">학급 한눈에</h3><span class="sp"></span><button class="btn pri" id="rpAll">전체 학생 PDF 저장</button></div>
      <div class="grid g3" style="margin:10px 0"><div class="stat"><b>${Object.keys(by).map(k => k + '쪽 ' + by[k] + '명').join(' · ')}</b><span>한 학생의 통지표 쪽수</span></div><div class="stat"><b>${full}/${rows.length}</b><span>모든 칸에 글이 있는 학생</span></div><div class="stat"><b>${med.haeng || '–'}줄 · ${med.chang || '–'}줄</b><span>행동발달 · 창체의 보통 줄 수</span></div></div>
      <p class="small muted">숫자는 통지표에 인쇄되는 줄 수입니다. <span class="num2 hi">노란 칸</span>은 학급 보통보다 많이 길고, <span class="num2 lo">파란 칸</span>은 많이 짧습니다. 빈 칸은 학급 보통 줄 수(없으면 교과 3 · 창체 25 · 행동발달 6줄)로 어림해 쪽수를 냈습니다. 학생을 누르면 통지표가 나옵니다.</p>
      <div style="overflow:auto"><table class="t rpt"><thead><tr><th>학생</th><th>쪽수</th>${RP.RP_SUBJ.map(x => `<th>${x === '학교자율' ? '자율시간' : x}</th>`).join('')}<th>창체</th><th>행발</th><th>마지막 쪽 남은 줄</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td style="white-space:nowrap"><a href="#year/report/${encodeURIComponent(r.st.id)}">${r.no}. ${esc(r.name)}</a></td><td class="${r.L.pages.length > 2 ? 'num2 hi' : ''}"><b>${r.L.pages.length}</b></td>${RP.RP_SUBJ.map(x => num(r.L.lines.subj[x], med.subj[x])).join('')}${num(r.L.lines.chang, med.chang)}${num(r.L.lines.haeng, med.haeng)}<td>${r.L.left}</td></tr>`).join('')}</tbody></table></div></div>`;
    save(); $('rpAll').onclick = () => printReports(rows, o); return;
  }
  studentSplit(el, '', (box, st) => {
    const r = rows.find(x => x.st.id === st.id), ln = r.L.lines;
    const info = RP.RP_SUBJ.map(x => [subjLabel(x), r.subj[x], ln.subj[x], med.subj[x], '#year/subj/' + encodeURIComponent(x)]).concat([['창체', r.chang, ln.chang, med.chang, '#year/chang/' + st.id], ['행동발달', r.haeng, ln.haeng, med.haeng, '#year/haeng/' + st.id]]);
    box.innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">${esc(st.name)} · ${r.L.pages.length}쪽</h3><span class="tag gray">마지막 쪽에 ${r.L.left}줄 남음</span><span class="sp"></span><a class="btn sm" href="#year/report">← 학급 한눈에</a><button class="btn sm pri" id="rpOne">이 학생 PDF 저장</button></div>
      <details style="margin-top:8px"><summary style="cursor:pointer" class="small">칸마다 글자 수와 줄 수 보기</summary><table class="t"><thead><tr><th>칸</th><th>글자</th><th>줄</th><th>학급 보통</th><th></th></tr></thead><tbody>${info.map(([t, x, n, m, h]) => `<tr><td><a href="${h}">${esc(t)}</a></td><td>${x.length || '–'}</td><td>${n || '–'}</td><td>${m ? m + '줄' : '–'}</td><td>${reportGap(n, m)}</td></tr>`).join('')}</tbody></table></details></div>
      <div id="rpv">${RP.pagesHtml(r, r.L, o)}</div>`;
    const v = $('rpv'), fit = () => { if (v.isConnected) v.style.setProperty('--z', Math.min(1, v.clientWidth / 794)); else ro.disconnect(); }, ro = new ResizeObserver(fit); ro.observe(v); fit();
    $('rpOne').onclick = () => printReports([r], o);
  });
}
function printReports(rows, o) {
  $('printArea').innerHTML = '<div class="rpprint">' + rows.map(r => RP.pagesHtml(r, r.L, o)).join('') + '</div>';
  const t = document.title; document.title = (rows.length === 1 ? rows[0].name : M.year + '_학급') + '_통지표_미리보기';
  toast('인쇄 창에서 대상을 "PDF로 저장"으로 고르세요.', 4000);
  setTimeout(() => { window.print(); document.title = t; }, 200);
}

/* ---------- 마감 · 백업 ---------- */
function yClose(el) {
  const n = M.roster.length, c = k => M.roster.filter(s => hasText(s.id, k) === 2).length;
  el.innerHTML = `<div class="card"><h3>확정 현황</h3><div class="grid g3">
    <div class="stat"><b>${c('haeng')}/${n}</b><span>행동발달 확정</span></div><div class="stat"><b>${c('chang')}/${n}</b><span>창체 확정</span></div>
    <div class="stat"><b>${M.roster.reduce((a, s) => a + Object.values((M.drafts[s.id] || {}).subj || {}).filter(x => x && x.locked).length, 0)}</b><span>교과 확정 칸</span></div></div></div>
  <div class="card"><h3>🤖 AI 새 창용 자료 (엑셀 + 프롬프트)</h3>
    <p class="small muted">평어 기초자료를 엑셀 하나로 받습니다. Gemini API 한도가 끝났을 때, 이 파일과 아래 프롬프트를 Claude·Gemini 채팅 새 창에 함께 올려 평어를 쓰게 하세요. 학생 이름은 지우고 번호로만 넣습니다. 체크를 해제한 근거·창체 활동은 빠집니다.</p>
    <div class="row"><label><input type="checkbox" id="akSubj" checked> 교과</label><select id="akSem" style="width:110px">${['1학기', '2학기', '전체'].map(s => `<option ${s === curSem() ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <label><input type="checkbox" id="akChang" checked> 창체</label><label><input type="checkbox" id="akHaeng" checked> 행동발달</label><span class="sp"></span><button class="btn pri" id="akGo">AI용 엑셀 받기</button></div>
    <div class="row" style="margin-top:8px"><span class="small muted">프롬프트 복사:</span><button class="btn sm" data-pr="교과">교과</button><button class="btn sm" data-pr="창체">창체</button><button class="btn sm" data-pr="행발">행동발달</button></div></div>
  <div class="card"><h3>내려받기</h3><div class="row">
    <button class="btn pri" id="finXl" title="행발·창체·교과 최종 평어를 엑셀 하나로. 영역별 시트에 번호 순으로 있어 나이스에 차례로 복사해 붙이기 좋습니다">📗 최종 평어 엑셀 (나이스 입력용)</button><button class="btn" id="allCsv">모든 평어 CSV</button><button class="btn" id="bk">전체 백업 (JSON)</button><button class="btn" id="bkYear" title="확정한 평어를 문장 은행에 쌓아 내년 평어의 예시로 씁니다">올해 확정 평어를 문장 은행에 쌓기</button></div>
    <p class="small muted">백업 파일에는 학생 기록이 들어 있습니다. 선생님 컴퓨터나 개인 드라이브에만 보관하고 GitHub·공유 폴더에는 올리지 마세요.</p></div>
  <div class="note green" style="margin-bottom:10px">🧪 <b>2월 전환 연습</b> — 학년도 마감부터 새 명부 보내기까지 가짜 자료로 눌러 볼 수 있습니다. 실제 자료는 바뀌지 않습니다. <a href="?demo=1&practice=1#practice" target="_blank">연습 시작하기</a></div>
  <div class="note">📌 <b>연말 마감 계획</b> — 학부모용 PDF를 보내고 백업을 받은 뒤, 포트폴리오 사진을 비우면 다음 해에도 Firebase 무료 범위 안에서 쓸 수 있습니다. 사진 비우기는 되돌릴 수 없어 선생님 확인을 받은 뒤 따로 만들 예정입니다.</div>`;
  $('akGo').onclick = async () => {
    const kinds = { subj: $('akSubj').checked, chang: $('akChang').checked, haeng: $('akHaeng').checked };
    if (!kinds.subj && !kinds.chang && !kinds.haeng) return toast('하나 이상 골라 주세요.');
    busy('AI용 엑셀 만드는 중...', 50);
    try { await exportAiXlsx($('akSem').value, kinds); toast('엑셀을 받았습니다. 프롬프트 시트의 글과 함께 AI 새 창에 올려 주세요.', 5000); } catch (e) { toast('만들지 못했습니다: ' + e.message, 6000); }
    busy(null);
  };
  el.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => navigator.clipboard.writeText(aiPromptSet()[b.dataset.pr]).then(() => toast(b.dataset.pr + ' 프롬프트를 복사했습니다. AI 새 창에 엑셀과 함께 붙여 넣으세요.', 4000)));
  $('finXl').onclick = async () => { busy('최종 평어 엑셀 만드는 중...', 50); try { await exportFinalXlsx(); toast('엑셀을 받았습니다. 영역별 시트에서 학생 순서대로 복사해 나이스에 붙여 넣으세요.', 5000); } catch (e) { toast('만들지 못했습니다: ' + e.message, 6000); } busy(null); };
  $('allCsv').onclick = () => {
    const rows = [['번호', '이름', '행동특성 및 종합의견', '창체(자율·자치)', '창체(동아리)', '창체(진로)'].concat(SUBJECTS)];
    M.roster.forEach(s => { const d = M.drafts[s.id] || {}; rows.push([s.no, s.name, (d.haeng || {}).text || '', (d.chang || {}).jayul || '', (d.chang || {}).dong || '', (d.chang || {}).jinro || ''].concat(SUBJECTS.map(x => ((d.subj || {})[x] || {}).text || ''))); });
    downloadCsv(M.year + '_평어모음.csv', rows);
  };
  $('bkYear').onclick = async () => { busy('문장 은행에 쌓는 중...', 50); try { await bankThisYear(); } catch (e) { toast(e.message, 6000); } busy(null); };
  $('bk').onclick = () => {
    const data = { app: 'teacher-master', year: M.year, exportedAt: new Date().toISOString(), settings: Object.assign({}, M.settings, { apiKey: '' }), roster: M.roster, chang: M.chang, album: M.album, drafts: M.drafts, banks: M.banks, daily: M.daily };
    download(M.year + '_교사마스터_백업.json', JSON.stringify(data, null, 1), 'application/json');
  };
}

/* ---------------- AI 새 창용 엑셀 (이름 없이 번호로) ---------------- */
function aiPromptSet() { return buildPrompts(Object.assign({}, AI.DEFAULT_LIMITS, M.settings.limits || {}), M.settings.sents || '4~5'); }
const cut = t => { t = String(t || ''); return t.length > 32000 ? t.slice(0, 32000) + '…' : t; };
function aiRowsHaeng() {
  const rows = [['번호', '강점 키워드', '성장이 필요한 점', '추가 메모', '1년 기록 (선생님이 고른 것)']];
  M.roster.forEach(st => {
    const H = (M.drafts[st.id] || {}).haeng || {}, sel = H.sel || {};
    const ev = evidenceList(collect(st, 'haeng')).filter(e => sel[e.id] === undefined ? e.on : sel[e.id]);
    rows.push([st.no, AI.mask(H.keywords, st), AI.mask(H.growth, st) || '없음', AI.mask(H.memo, st),
      cut(ev.map(e => '[' + e.kind + (e.date ? ' ' + e.date : '') + '] ' + AI.mask(e.text, st)).join('\n'))]);
  });
  return rows;
}
function aiRowsChang() {
  const evs = changEvents().filter(e => e.on);
  const fmt = arr => arr.map(e => { const dt = [e.note].concat(e.notice || []).filter(Boolean); return '- ' + (e.date || e.when || '') + ' ' + e.title + (dt.length ? ' — 세부: ' + dt.join(' / ') : ''); }).join('\n');
  const rows = [['번호', '자율·자치 활동', '동아리 활동', '동아리 메모', '진로 활동', '개인 기록', '교사 메모']];
  M.roster.forEach(st => {
    const C = (M.drafts[st.id] || {}).chang || {}, skip = C.skip || {}, T = transferOf(st);
    const part = evs.filter(e => skip[e.id] === undefined ? !(absentOn(st, e.date) || (T && e.date && e.date < T.date)) : !skip[e.id]);
    const p = flowOn('p.roles>chang') ? praiseOf(st) : null, E = collect(st, 'chang');
    const personal = [p && p.assignedRole1 ? '1인1역: ' + [p.assignedRole1, p.assignedRole2].filter(Boolean).join(', ') : ''].concat(E.works.filter(w => !w.subject || /창체|자율|동아리|진로/.test(w.subject)).map(w => '작품: ' + w.title + (w.comment ? ' (소감: ' + w.comment.slice(0, 80) + ')' : ''))).filter(Boolean).join('\n');
    rows.push([st.no, fmt(part.filter(e => e.area === '자율·자치')), fmt(part.filter(e => e.area === '동아리')), AI.mask(C.clubMemo, st), fmt(part.filter(e => e.area === '진로')), AI.mask(personal, st), AI.mask(C.memo, st)]);
  });
  return rows;
}
function aiRowsSubj(subj, sem) {
  const sents = M.settings.sents || '4~5';
  const rows = [['번호', '고른 단원 (순서대로 한 문장씩)', '교사 메모', '전입일']];
  let any = false;
  M.roster.forEach(st => {
    const X = (D(st.id).subj = D(st.id).subj || {})[subj] = D(st.id).subj[subj] || {};
    X.lv = X.lv || {}; X.offW = X.offW || {}; X.offX = X.offX || {}; X.xlv = X.xlv || {};
    const T = transferOf(st), td = T && T.date;
    const works = subjWorks(st, subj, sem).filter(w => !td || !w.date || w.date >= td);
    const units = subjUnits(subj, sem, { X, works, xl: xlItems(st.id, subj, sem), xbank: xlBankFor(subj, sem), transferDate: td, beforeTransfer, same: sameText });
    if (!units.length) return;
    any = true;
    const picked = chosenUnits(units, X, sents);
    const txt = picked.map((u, i) => {
      const L = [(i + 1) + ') [' + u.unit + '] ' + (u.tier === 1 ? '1순위 개별 평어' : u.tier === 2 ? '2순위 예시 평어' : '3순위 교육과정 활동')];
      u.plans.forEach(p => L.push('  수행평가: ' + p.content + ' / 수준: ' + (p.level || '미입력') + (p.crit ? ' → ' + p.crit : '')));
      u.pf.forEach(w => L.push('  선생님 평어(포트폴리오 ' + w.title + '): ' + AI.mask(w.text, st)));
      u.xl.forEach(x => L.push('  선생님 평어(' + x.label + '): ' + AI.mask(x.text, st)));
      if (u.tier > 1 && u.bank.length) L.push('  예시 평어: ' + u.bank.slice(0, 2).join(' / '));
      if (u.tier > 1 || !u.plans.length) L.push('  단원 활동: ' + u.acts.slice(0, 6).join(', '));
      return L.join('\n');
    }).join('\n');
    rows.push([st.no, cut(txt), AI.mask(X.memo, st), td || '']);
  });
  return any ? rows : null;
}
function aiRowsSubjCommon(sem) {
  const rows = [['과목', '구분', '단원', '내용', '기준 (상 / 중 / 하)']];
  SUBJECTS.forEach(subj => {
    plansFor(subj, sem).forEach(p => rows.push([subj, '수행평가', p.unit, p.content + (p.type ? ' (' + p.type + ')' : '') + (p.std ? '\n성취기준: ' + p.std : ''), p.lv ? ['상', '중', '하'].map(k => k + ': ' + (p.lv[k] || '')).join('\n') : '']));
    xlBankFor(subj, sem).forEach(b => rows.push([subj, '엑셀 수준별 기준', '', b.label, ['상', '중', '하'].map(k => k + ': ' + (b.lv[k] || '')).join('\n')]));
    unitsFor(subj, sem).forEach(u => rows.push([subj, '단원 주요 활동', u.unit, u.acts.filter(a => !/배울 내용|마무리|단원 도입|살펴보기$/.test(a)).join(', '), '']));
  });
  return rows;
}
async function exportAiXlsx(sem, kinds) {
  const X = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
  const wb = X.utils.book_new(), P = aiPromptSet();
  const add = (name, rows, widths) => { const ws = X.utils.aoa_to_sheet(rows); ws['!cols'] = (widths || []).map(w => ({ wch: w })); X.utils.book_append_sheet(wb, ws, name.slice(0, 31)); };
  add('안내', [['AI 새 창용 평어 자료 — ' + M.year + '학년도' + (kinds.subj ? ' · 교과 ' + sem : '')], ['학생 이름은 지우고 번호로만 구분했습니다. 기록 속 "학생"은 그 학생, "친구"는 다른 학생입니다.'], ['"프롬프트" 시트의 글을 AI 새 창에 이 파일과 함께 붙여 넣으세요. 교과·창체·행발은 따로따로 요청하는 것이 좋습니다.'], ['이 파일에는 학생 기록이 들어 있습니다. 쓰고 나면 지우고, 공유 폴더·GitHub에 올리지 마세요.']], [110]);
  add('프롬프트', [['구분', '프롬프트']].concat(Object.keys(P).filter(k => kinds[{ 교과: 'subj', 창체: 'chang', 행발: 'haeng' }[k]]).map(k => [k, P[k]])), [8, 140]);
  if (kinds.haeng) add('행발', aiRowsHaeng(), [6, 22, 22, 22, 110]);
  if (kinds.chang) {
    add('창체', aiRowsChang(), [6, 45, 35, 25, 35, 35, 25]);
    add('창체_공통', [['선생님이 기록한 동아리 활동'], [M.chang.clubNote || '(기록 없음 — 동아리 활동 목록만으로 씁니다)']], [120]);
  }
  if (kinds.subj) {
    let n = 0;
    SUBJECTS.forEach(subj => { const r = aiRowsSubj(subj, sem); if (r) { add('교과_' + (subj === '학교자율' ? '학교자율시간' : subj), r, [6, 140, 25, 12]); n++; } });
    add('교과_공통', aiRowsSubjCommon(sem), [10, 16, 22, 80, 60]);
    if (!n) toast(sem + ' 교과 자료(수행평가·엑셀·포트폴리오 평어)가 없습니다.', 5000);
  }
  X.writeFile(wb, M.year + '_AI평어자료' + (kinds.subj ? '_' + sem : '') + '.xlsx');
}

/* ---------------- 나이스 입력용: 최종 평어 엑셀 하나 ---------------- */
async function exportFinalXlsx() {
  const X = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
  const wb = X.utils.book_new(), L = Object.assign({}, AI.DEFAULT_LIMITS, M.settings.limits || {});
  const ros = M.roster.slice().sort((a, b) => a.no - b.no);
  const info = (t, lim) => { const m = AI.measure(t); return [m.chars, m.bytes, t ? (lim && m.chars > lim ? '글자 수 넘침' : '') : '비어 있음']; };
  const sheet = (name, head, rows, widths) => {
    const ws = X.utils.aoa_to_sheet([head].concat(rows));
    ws['!cols'] = widths.map(w => ({ wch: w }));
    ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: head.length - 1 } }) };
    X.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  };
  const D2 = s => M.drafts[s.id] || {};
  // 1) 한눈에: 학생 한 줄
  const subjs = SUBJECTS.filter(x => ros.some(s => ((D2(s).subj || {})[x] || {}).text));
  sheet('한눈에', ['번호', '이름', '행동특성 및 종합의견', '자율·자치', '동아리', '진로'].concat(subjs.map(x => x === '학교자율' ? '학교자율시간' : x)),
    ros.map(s => { const d = D2(s), c = d.chang || {}; return [s.no, s.name, (d.haeng || {}).text || '', c.jayul || c.text || '', c.dong || '', c.jinro || ''].concat(subjs.map(x => ((d.subj || {})[x] || {}).text || '')); }),
    [5, 8, 60, 45, 40, 45].concat(subjs.map(() => 45)));
  // 2) 영역별: 나이스 화면 순서대로 위에서부터 복사
  const one = (name, get, lim) => {
    const got = ros.map(s => get(D2(s))), dup = nearDups(got.map(g => g[0]));
    sheet(name, ['번호', '이름', name.replace(/^\d\.\s*/, ''), '글자 수', '바이트', '확정', '확인'],
      ros.map((s, i) => { const [t, lk] = got[i], m = info(t, lim); return [s.no, s.name, t || ''].concat(m.slice(0, 2), [lk ? 'O' : '', [m[2], dup[i] >= 0 ? ros[dup[i]].no + '번과 거의 같음' : ''].filter(Boolean).join(' · ')]); }), [5, 8, 90, 7, 7, 5, 18]);
  };
  one('행동특성 및 종합의견', d => [(d.haeng || {}).text, (d.haeng || {}).locked], L.haeng);
  one('창체 자율·자치', d => [(d.chang || {}).jayul || (d.chang || {}).text, (d.chang || {}).locked], L.chang);
  one('창체 동아리', d => [(d.chang || {}).dong, (d.chang || {}).locked], L.dong);
  one('창체 진로', d => [(d.chang || {}).jinro, (d.chang || {}).locked], L.jinro);
  SUBJECTS.forEach(x => one('교과 ' + (x === '학교자율' ? '학교자율시간' : x), d => [((d.subj || {})[x] || {}).text, ((d.subj || {})[x] || {}).locked], L.subj));
  X.writeFile(wb, M.year + '_최종평어_나이스입력용.xlsx');
}

/* ---------------- 나이스 올리기 (1단계: 영역 고르기 · 미리보기 · 바이트 검사 · 나이스용 엑셀) ----------------
 * 한 줄 형식: 학년 | 반 | 번호 | 이름 | 영역 | 과목(교과일 때) | 내용
 * 학생 글은 이 컴퓨터 안에서만 다룹니다(외부 서버로 보내지 않음). */
const NEIS_AREAS = [['haeng', '행동특성 및 종합의견'], ['jayul', '창체 자율·자치활동'], ['dong', '창체 동아리활동'], ['jinro', '창체 진로활동'], ['subj', '교과 세부능력 및 특기사항']];
const NEIS_LABEL = Object.fromEntries(NEIS_AREAS);
const subjLabel = x => x === '학교자율' ? '학교자율시간' : x;
const neisUI = { area: 'haeng', subj: '', onlyBad: false, imported: null };
/** 영역별 제한: 글자 수는 [연결·설정]의 글자 수 제한, 바이트는 이 화면에서 정한 값 (기본: 글자 수 × 3) */
function neisLimits() {
  const L = Object.assign({}, AI.DEFAULT_LIMITS, M.settings.limits || {}), B = (M.settings.neis || {}).bytes || {};
  const ch = { haeng: L.haeng, jayul: L.chang, dong: L.dong, jinro: L.jinro, subj: L.subj }, out = {};
  Object.keys(ch).forEach(k => { out[k] = { chars: Number(ch[k]) || 0, bytes: Number(B[k]) || (Number(ch[k]) || 0) * 3 }; });
  return out;
}
/** 학년·반: 이 화면에서 정한 값 → 없으면 칭찬밭 명부의 학년·반 */
function neisClass() {
  const N = M.settings.neis || {};
  if (N.grade || N.cls) return { grade: String(N.grade || ''), cls: String(N.cls || '') };
  const p = M.roster.map(praiseOf).find(x => x && (x.grade || x.cls));
  return { grade: p ? String(p.grade || '') : '', cls: p ? String(p.cls || '') : '' };
}
/** 앱에서 쓴 글 → 나이스 한 줄 목록 (교과는 과목별로 묶고 그 안에서 번호 순) */
function neisRowsFromApp(area, subj) {
  const { grade, cls } = neisClass(), ros = M.roster.slice().sort((a, b) => a.no - b.no), out = [];
  const D2 = s => M.drafts[s.id] || {};
  const push = (s, ak, sj, t, lk) => out.push({ grade, cls, no: s.no, name: s.name, area: ak, subj: sj || '', text: String(t || '').trim(), locked: !!lk });
  const one = ak => ros.forEach(s => {
    const d = D2(s), c = d.chang || {};
    if (ak === 'haeng') push(s, ak, '', (d.haeng || {}).text, (d.haeng || {}).locked);
    else if (ak === 'jayul') push(s, ak, '', c.jayul || c.text, c.locked);
    else if (ak === 'dong') push(s, ak, '', c.dong, c.locked);
    else if (ak === 'jinro') push(s, ak, '', c.jinro, c.locked);
  });
  const subjAll = sj => (sj ? [sj] : SUBJECTS.filter(x => ros.some(s => ((D2(s).subj || {})[x] || {}).text)))
    .forEach(x => ros.forEach(s => { const X = (D2(s).subj || {})[x] || {}; push(s, 'subj', x, X.text, X.locked); }));
  if (area === 'all') { ['haeng', 'jayul', 'dong', 'jinro'].forEach(one); subjAll(''); }
  else if (area === 'subj') subjAll(subj);
  else one(area);
  return out;
}
/** 줄마다 글자 수 · 바이트 · 문제 표시를 붙임. ok=false면 나이스에 올리기 전에 고쳐야 함 */
function neisCheck(rows) {
  const lim = neisLimits(), dupNo = {}, groups = {};
  rows.forEach((r, i) => (groups[r.area + '|' + r.subj] = groups[r.area + '|' + r.subj] || []).push(i));
  Object.values(groups).forEach(ix => { const d = nearDups(ix.map(i => rows[i].text)); ix.forEach((i, j) => { if (d[j] >= 0) dupNo[i] = rows[ix[d[j]]].no; }); });
  const seen = {};
  return rows.map((r, i) => {
    const m = AI.measure(r.text), L = lim[r.area] || { chars: 0, bytes: 0 }, st = [];
    const key = r.area + '|' + r.subj + '|' + r.no;
    if (!lim[r.area]) st.push(['warn', '영역을 알 수 없음']);
    if (!r.name) st.push(['warn', '이름 없음']);
    if (seen[key]) st.push(['warn', '같은 번호가 두 번']); seen[key] = 1;
    if (!r.text) st.push(['warn', '비어 있음']);
    else {
      if (L.chars && m.chars > L.chars) st.push(['warn', '글자 수 초과 (' + m.chars + '/' + L.chars + ')']);
      if (L.bytes && m.bytes > L.bytes) st.push(['warn', '바이트 초과 (' + m.bytes + '/' + L.bytes + ')']);
      AI.check(r.text).filter(x => x.lv === 'red').forEach(x => st.push(['warn', x.msg]));
      if (/\n/.test(r.text)) st.push(['gold', '줄바꿈 있음']);
      if (r.locked === false) st.push(['gold', '확정 안 됨']);
      if (dupNo[i]) st.push(['gold', dupNo[i] + '번과 거의 같음']);
    }
    return Object.assign({}, r, { chars: m.chars, bytes: m.bytes, lim: L, st, ok: !st.some(x => x[0] === 'warn') });
  });
}
/** 영역 이름(엑셀) → 영역 key */
function neisAreaKey(label, subj) {
  const t = String(label || '').replace(/\s/g, '');
  if (/행동|종합의견|행발/.test(t)) return 'haeng';
  if (/동아리/.test(t)) return 'dong';
  if (/진로/.test(t)) return 'jinro';
  if (/자율|자치/.test(t)) return 'jayul';
  if (/교과|세부|세특/.test(t) || String(subj || '').trim()) return 'subj';
  return t;
}
/** 나이스용 엑셀(.xlsx/.csv) 읽기: 머리줄에서 학년·반·번호·이름·영역·과목·내용 칸을 찾음 */
/** 칸 이름 → 영역: "행동특성 및 종합의견", "창체(자율·자치)", "동아리", "국어", "교과 국어" 등 */
function neisColArea(h) {
  const t = String(h || '').replace(/\(.*$/, '').replace(/\s/g, '').replace(/^창체/, ''), sj = t.replace(/^교과/, '').replace(/^학교자율시간$/, '학교자율');
  if (SUBJECTS.includes(sj)) return { area: 'subj', subj: sj };
  const k = neisAreaKey(t, '');
  return NEIS_LABEL[k] && k !== 'subj' ? { area: k, subj: '' } : null;
}
/** 엑셀(.xlsx/.csv) 읽기. 두 가지 모양을 모두 읽음
 *  ① 나이스용: 학년·반·번호·이름·영역·과목·내용 칸
 *  ② 평어 모음: 번호·이름 + 영역(또는 과목) 이름이 붙은 칸들 (최종 평어 엑셀, 평어모음 CSV, 선생님이 만든 표) */
async function neisReadFile(f) {
  const X = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
  const wb = /\.csv$/i.test(f.name) ? X.read(await f.text(), { type: 'string' }) : X.read(await f.arrayBuffer());
  const K = neisClass(), out = [], at = {}, pri = [];
  let differ = 0;
  // 영역 하나만 있는 시트(예: "행동특성 및 종합의견" 시트)가 여러 영역을 모은 시트(예: "한눈에")보다 앞섬
  const add = (r, p) => {
    r.grade = r.grade || K.grade; r.cls = r.cls || K.cls;
    const k = r.area + '|' + r.subj + '|' + r.no, j = at[k];
    if (j === undefined) { at[k] = out.length; out.push(r); pri.push(p); return; }
    if (out[j].text && r.text && out[j].text !== r.text) differ++;
    if ((p > pri[j] && r.text) || (!out[j].text && r.text)) { out[j] = r; pri[j] = Math.max(p, pri[j]); }
  };
  wb.SheetNames.forEach(sn => {
    const aoa = X.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' });
    const hi = aoa.findIndex(r => r.some(c => String(c).trim() === '번호') && r.some(c => /^(이름|성명|내용)$/.test(String(c).trim())));
    if (hi < 0) return;
    const H = aoa[hi].map(c => String(c).trim()), col = n => H.indexOf(n);
    const c = { grade: col('학년'), cls: col('반'), no: col('번호'), name: col('이름') >= 0 ? col('이름') : col('성명'), area: col('영역'), subj: col('과목'), text: col('내용') };
    let areaCols = c.text >= 0 ? [] : H.map((h, i) => [i, neisColArea(h)]).filter(x => x[1]);
    const sheetA = neisColArea(sn), gen = H.findIndex(h => /^평어|^글$|^최종/.test(h));
    if (c.text < 0 && !areaCols.length && sheetA && gen >= 0) areaCols = [[gen, sheetA]];
    const p = areaCols.length === 1 || c.text >= 0 ? 2 : 1;
    aoa.slice(hi + 1).forEach(r => {
      const g = (i) => i >= 0 ? String(r[i] === undefined ? '' : r[i]).trim() : '';
      if (!g(c.no) && !g(c.name)) return;
      const base = { grade: g(c.grade), cls: g(c.cls), no: Number(g(c.no)) || g(c.no), name: g(c.name) };
      if (c.text >= 0) { const subj = g(c.subj).replace(/^학교자율시간$/, '학교자율'); add(Object.assign(base, { area: neisAreaKey(g(c.area), subj), subj, text: g(c.text) }), p); }
      else areaCols.forEach(([i, A]) => add(Object.assign({}, base, A, { text: g(i) }), p));
    });
  });
  if (!out.length) throw new Error('"번호"·"이름" 칸과 영역(예: 행동특성 및 종합의견) 칸이 있는 시트를 찾지 못했습니다.');
  out.differ = differ;
  return out;
}
/** 가져온 엑셀 글 → 앱 평어(초안). 번호와 이름이 모두 맞는 학생만. 빈 글은 앱 글을 지우지 않음. 바꾸기 전 글은 되돌리기 목록에 남김 */
function neisApplyPlan(rows, withLocked) {
  const plan = [], skip = [];
  rows.forEach(r => {
    if (!r.text) return;
    const st = M.roster.find(s => String(s.no) === String(r.no) && nameKey(s.name) === nameKey(r.name));
    if (!st) return skip.push(r.no + '번 ' + r.name + ' — 명부에 번호·이름이 맞는 학생 없음');
    const d = D(st.id), C = d.chang = d.chang || {};
    const obj = r.area === 'haeng' ? (d.haeng = d.haeng || {}) : r.area === 'subj' ? ((d.subj = d.subj || {})[r.subj] = d.subj[r.subj] || {}) : C;
    const key = { haeng: 'text', subj: 'text', jayul: 'jayul', dong: 'dong', jinro: 'jinro' }[r.area];
    if (!key) return;
    const cur = String(obj[key] || '').trim();
    if (cur === r.text) return;
    if (obj.locked && !withLocked) return skip.push(r.no + '번 ' + r.name + ' · ' + (r.area === 'subj' ? subjLabel(r.subj) : NEIS_LABEL[r.area]) + ' — 앱에서 확정한 글이라 건너뜀');
    plan.push({ st, obj, key, r, cur });
  });
  return { plan, skip };
}
async function neisApply(plan) {
  const ids = new Set();
  plan.forEach(({ st, obj, key, r, cur }) => {
    pushHist(obj, cur);
    obj[key] = r.text;
    if (key === 'jayul') obj.text = r.text;
    obj.genAt = Date.now(); obj.fromXl = true;
    ids.add(st.id);
  });
  for (const id of ids) await saveDraft(id, true);
  return ids.size;
}
function neisFileName(area, subj, ext) {
  return M.year + '_나이스올리기_' + (area === 'all' ? '전체영역' : (NEIS_LABEL[area] || area).replace(/[·\s]/g, '') + (area === 'subj' && subj ? '_' + subjLabel(subj) : '')) + '.' + ext;
}
const NEIS_HEAD = ['학년', '반', '번호', '이름', '영역', '과목', '내용', '글자 수', '바이트', '바이트 한도', '확인'];
const neisLine = r => [r.grade, r.cls, r.no, r.name, NEIS_LABEL[r.area] || r.area, r.area === 'subj' ? subjLabel(r.subj) : '', r.text, r.chars, r.bytes, r.lim.bytes || '', r.st.map(x => x[1]).join(' · ') || '이상 없음'];
async function neisExportXlsx(rows, area, subj) {
  const X = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
  const wb = X.utils.book_new();
  const ws = X.utils.aoa_to_sheet([NEIS_HEAD].concat(rows.map(neisLine)));
  ws['!cols'] = [5, 4, 5, 8, 18, 10, 90, 7, 7, 9, 30].map(w => ({ wch: w }));
  ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: NEIS_HEAD.length - 1 } }) };
  X.utils.book_append_sheet(wb, ws, '나이스올리기');
  const bad = rows.filter(r => !r.ok).length;
  const guide = X.utils.aoa_to_sheet([['나이스 올리기 자료 — ' + M.year + '학년도'], ['한 줄에 학생 한 명 · 한 영역(교과는 과목)입니다. 학년·반·번호·이름·영역·과목·내용 칸 이름은 바꾸지 마세요(다시 가져올 때 씁니다).'],
    ['바이트: 한글 3바이트, 영문·숫자·띄어쓰기 1바이트, 줄바꿈 2바이트로 셉니다.'], ['"확인" 칸이 "이상 없음"이 아닌 학생 ' + bad + '명은 나이스에 넣기 전에 살펴보세요.'],
    ['나이스에 넣은 뒤 [저장]은 선생님이 직접 누릅니다.'], ['🔒 이 파일에는 학생 기록이 들어 있습니다. 선생님 컴퓨터에만 두고, 공유 폴더·메신저·GitHub에 올리지 마세요.']]);
  guide['!cols'] = [{ wch: 110 }];
  X.utils.book_append_sheet(wb, guide, '안내');
  X.writeFile(wb, neisFileName(area, subj, 'xlsx'));
}
/** 확장 프로그램(2단계)에 넘길 자료: 문제 없는 줄만 */
function neisPayload(rows) {
  return JSON.stringify({ app: 'teacher-master', kind: 'neis-upload', v: 1, year: M.year, at: new Date().toISOString(),
    rows: rows.filter(r => r.ok).map(r => ({ grade: r.grade, cls: r.cls, no: r.no, name: r.name, area: r.area, areaLabel: NEIS_LABEL[r.area], subj: r.subj, text: r.text, bytes: r.bytes, byteLimit: r.lim.bytes })) });
}

function yNeis(el) {
  const U = neisUI, lim = neisLimits(), K = neisClass();
  const src = U.imported ? U.imported.rows : neisRowsFromApp(U.area, U.subj);
  const rows = neisCheck(U.imported ? src.filter(r => U.area === 'all' || (r.area === U.area && (U.area !== 'subj' || !U.subj || r.subj === U.subj))) : src);
  const bad = rows.filter(r => !r.ok), empty = rows.filter(r => !r.text).length, over = rows.filter(r => r.st.some(x => /초과/.test(x[1]))).length;
  const gold = rows.filter(r => r.ok && r.st.length).length, shown = U.onlyBad ? rows.filter(r => r.st.length) : rows;
  const subjOpts = SUBJECTS.map(x => `<option value="${x}" ${U.subj === x ? 'selected' : ''}>${subjLabel(x)}</option>`).join('');
  if (U.guide) {
    el.innerHTML = `<div class="row" style="margin-bottom:12px"><button class="btn pri" id="nGuideClose">← 나이스 올리기 화면으로 돌아가기</button></div>` + neisGuideHTML()
      + `<div class="row"><button class="btn pri" id="nGuideClose2">← 나이스 올리기 화면으로 돌아가기</button></div>`;
    bindNeisGuide(el);
    const back = () => { U.guide = false; yNeis(el); window.scrollTo(0, 0); };
    $('nGuideClose').onclick = back; $('nGuideClose2').onclick = back;
    return;
  }
  el.innerHTML = `
  <div class="row" style="margin-bottom:10px"><button class="btn pri" id="nGuide">📘 처음이라면: 그림 설명서 보기</button><span class="small muted">통합앱 → 확장 프로그램 → 나이스 [저장]까지 그림으로 차근차근 보여 줍니다.</span></div>
  <div class="note" style="margin-bottom:12px">🏫 <b>나이스 올리기</b>는 앱에서 쓴 학생별 글을 나이스 입력 화면에 넣기 위한 준비 화면입니다. ① 영역을 고르고 ② 글자 수·바이트를 확인한 뒤 ③ 나이스용 엑셀을 받습니다. 학생 글은 이 컴퓨터 안에서만 다루고 외부로 보내지 않습니다. 나이스의 <b>[저장]</b>은 언제나 선생님이 직접 누릅니다.</div>
  <div class="card"><h3>학급 · 제한</h3>
    <div class="grid g4"><div><label class="f">학년</label><input type="text" id="nGrade" value="${esc(K.grade)}" placeholder="예: 3"></div><div><label class="f">반</label><input type="text" id="nCls" value="${esc(K.cls)}" placeholder="예: 2"></div></div>
    <div class="grid g4" style="margin-top:8px">${NEIS_AREAS.map(([k, n]) => `<div><label class="f">${n} 바이트 한도 <span class="small muted">(글자 ${lim[k].chars}자)</span></label><input type="number" data-nb="${k}" value="${lim[k].bytes}"></div>`).join('')}</div>
    <div class="row" style="margin-top:8px"><span class="small muted">글자 수 제한은 <a href="#base/settings">연결 · 설정</a>에서 바꿉니다. 바이트 한도는 학교 기재요령·나이스 화면에 맞게 고쳐 주세요. (행동특성 및 종합의견은 보통 1,500바이트)</span><span class="sp"></span><button class="btn sm pri" id="nSave">학급 · 한도 저장</button></div></div>
  <div class="card"><h3>① 영역 고르기</h3><div class="row">
    <select id="nArea" style="width:auto">${NEIS_AREAS.map(([k, n]) => `<option value="${k}" ${U.area === k ? 'selected' : ''}>${n}</option>`).join('')}<option value="all" ${U.area === 'all' ? 'selected' : ''}>모든 영역 한꺼번에</option></select>
    ${U.area === 'subj' ? `<select id="nSubj" style="width:auto"><option value="">글이 있는 모든 과목</option>${subjOpts}</select>` : ''}
    <label><input type="checkbox" id="nBad" ${U.onlyBad ? 'checked' : ''}> 살펴볼 학생만 보기</label><span class="sp"></span>
    ${U.imported ? `<span class="tag blue">가져온 파일: ${esc(U.imported.name)}</span><button class="btn sm" id="nBack">앱의 글로 돌아가기</button>` : '<span class="tag">앱에서 쓴 글</span>'}</div>
    ${U.imported ? `<div class="row" style="margin-top:8px"><button class="btn sm pri" id="nApply" title="지금 보이는 영역의 글을 앱의 평어 칸에 넣습니다. 바꾸기 전 글은 각 평어 메뉴의 되돌리기로 돌아갈 수 있습니다">이 글을 앱 평어로 넣기</button><label class="small"><input type="checkbox" id="nLocked"> 앱에서 확정한 글도 바꾸기</label><span class="small muted">번호와 이름이 모두 맞는 학생만 넣고, 엑셀에서 빈 칸은 앱의 글을 지우지 않습니다.</span></div>` : ''}</div>
  <div class="card"><h3>② 미리보기 · 바이트 검사</h3>
    <div class="grid g4"><div class="stat"><b>${rows.length - bad.length}/${rows.length}</b><span>바로 넣을 수 있음</span></div><div class="stat"><b>${empty}</b><span>비어 있음</span></div><div class="stat"><b>${over}</b><span>글자 수 · 바이트 초과</span></div><div class="stat"><b>${bad.length - empty - over > 0 ? bad.length - empty - over : 0} · ${gold}</b><span>고칠 것 · 살펴볼 것</span></div></div>
    ${bad.length ? `<p class="small" style="margin:8px 0;color:var(--warn)">빨간 표시가 있는 ${bad.length}줄은 나이스에 넣지 않습니다. 고친 뒤 다시 확인해 주세요.</p>` : rows.length ? '<p class="small muted" style="margin:8px 0">모든 줄이 제한 안에 있습니다. 노란 표시는 넣을 수는 있지만 한 번 더 살펴보면 좋은 것입니다.</p>' : ''}
    <div style="max-height:560px;overflow:auto"><table class="t"><thead><tr><th>번호</th><th>이름</th>${U.area === 'all' || U.area === 'subj' ? '<th>영역 · 과목</th>' : ''}<th>내용</th><th style="white-space:nowrap">글자 수</th><th>바이트</th><th>확인</th></tr></thead><tbody>
    ${shown.map(r => `<tr><td>${esc(r.no)}</td><td style="white-space:nowrap">${esc(r.name)}</td>${U.area === 'all' || U.area === 'subj' ? `<td class="small" style="white-space:nowrap">${esc(r.area === 'subj' ? subjLabel(r.subj) : NEIS_LABEL[r.area] || r.area)}</td>` : ''}
      <td class="small" style="min-width:320px">${r.text ? `<div style="max-height:84px;overflow:auto;white-space:pre-wrap">${esc(r.text)}</div>` : '<span class="muted">(비어 있음)</span>'}</td>
      <td class="counter ${r.lim.chars && r.chars > r.lim.chars ? 'over' : ''}" style="white-space:nowrap">${r.chars}/${r.lim.chars || '-'}</td><td class="counter ${r.lim.bytes && r.bytes > r.lim.bytes ? 'over' : ''}" style="white-space:nowrap">${r.bytes}/${r.lim.bytes || '-'}</td>
      <td>${r.st.length ? r.st.map(x => `<span class="tag ${x[0]}">${esc(x[1])}</span>`).join(' ') : '<span class="tag">이상 없음</span>'}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">${rows.length ? '살펴볼 학생이 없습니다.' : '이 영역에 학생이 없습니다.'}</td></tr>`}
    </tbody></table></div></div>
  <div class="card"><h3>③ 나이스용 엑셀</h3><div class="row">
    <button class="btn pri" id="nXl">📗 나이스용 엑셀 받기 (.xlsx)</button><button class="btn" id="nCsv">CSV로 받기</button>
    <label class="btn" title="이 화면에서 받은 엑셀을 고쳐서 다시 넣으면 미리보기·바이트 검사를 다시 합니다 (앱의 글은 바뀌지 않음)">엑셀 · CSV 가져와서 검사<input type="file" id="nFile" accept=".xlsx,.csv" class="hidden"></label>
    <span class="sp"></span><button class="btn" id="nCopy" title="2단계 확장 프로그램이 읽는 자료입니다. 빨간 표시가 없는 줄만 담습니다">확장 프로그램용 자료 복사</button></div>
    <p class="small muted">한 줄 형식: 학년 | 반 | 번호 | 이름 | 영역 | 과목(교과일 때) | 내용. 영역마다 따로 받거나 "모든 영역 한꺼번에"로 받을 수 있습니다. 🔒 받은 파일에는 학생 기록이 들어 있으니 선생님 컴퓨터에만 두세요.</p></div>
  <div class="card"><h3>④ 나이스에 넣기 (확장 프로그램)</h3>
    <p class="small">웨일 · 크롬 · 엣지 확장 프로그램 <b>나이스 올리기</b>가 나이스 입력 화면의 학생 목록(번호 · 이름)을 읽어, 번호와 이름이 모두 맞는 학생 칸에만 글을 넣습니다. 안 맞는 학생은 건너뛰고 목록으로 보여 줍니다. 이미 글이 있는 칸은 건너뛰기 · 뒤에 붙이기 · 덮어쓰기 중에서 고르고, <b>[저장]은 절대 자동으로 누르지 않습니다.</b></p>
    <div class="row"><button class="btn" id="nGuide2">📘 그림 설명서 보기</button></div>
    <p class="small muted">학교 · 교육청에 나이스 화면 자동 입력 도구 사용 지침이 있는지 먼저 확인해 주세요.</p></div>`;
  $('nGuide').onclick = $('nGuide2').onclick = () => { U.guide = true; yNeis(el); window.scrollTo(0, 0); };
  $('nArea').onchange = () => { U.area = $('nArea').value; U.subj = ''; yNeis(el); };
  if ($('nSubj')) $('nSubj').onchange = () => { U.subj = $('nSubj').value; yNeis(el); };
  $('nBad').onchange = () => { U.onlyBad = $('nBad').checked; yNeis(el); };
  if ($('nBack')) $('nBack').onclick = () => { U.imported = null; yNeis(el); };
  $('nSave').onclick = async () => {
    const N = M.settings.neis = Object.assign({}, M.settings.neis || {}, { grade: $('nGrade').value.trim(), cls: $('nCls').value.trim(), bytes: {} });
    el.querySelectorAll('[data-nb]').forEach(i => { const v = Number(i.value); if (v > 0 && v !== lim[i.dataset.nb].chars * 3) N.bytes[i.dataset.nb] = v; });
    await saveSettings(); yNeis(el);
  };
  $('nXl').onclick = async () => {
    if (!rows.length) return toast('받을 학생이 없습니다.');
    busy('나이스용 엑셀 만드는 중...', 50);
    try { await neisExportXlsx(rows, U.area, U.subj); toast('나이스용 엑셀을 받았습니다.' + (bad.length ? ' 빨간 표시 ' + bad.length + '줄은 고친 뒤 넣어 주세요.' : ''), 5000); } catch (e) { toast('만들지 못했습니다: ' + e.message, 6000); }
    busy(null);
  };
  $('nCsv').onclick = () => { if (!rows.length) return toast('받을 학생이 없습니다.'); downloadCsv(neisFileName(U.area, U.subj, 'csv'), [NEIS_HEAD].concat(rows.map(neisLine))); };
  $('nFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    busy('파일 읽는 중...', 50);
    try { const r = await neisReadFile(f); U.imported = { name: f.name, rows: r }; const ks = Array.from(new Set(r.map(x => x.area))); U.area = ks.length === 1 && NEIS_LABEL[ks[0]] ? ks[0] : 'all'; U.subj = ''; toast(r.length + '줄을 읽었습니다. 앱의 글은 아직 바뀌지 않습니다.' + (r.differ ? ' (영역 시트와 한눈에 시트의 글이 다른 곳 ' + r.differ + '곳은 영역 시트 글을 씁니다)' : ''), 6000); } catch (er) { toast(er.message, 6000); }
    busy(null); yNeis(el);
  };
  if ($('nApply')) $('nApply').onclick = async () => {
    const { plan, skip } = neisApplyPlan(rows, $('nLocked').checked);
    if (!plan.length) return toast(skip.length ? '넣을 글이 없습니다. ' + skip.slice(0, 3).join(' / ') : '앱의 글과 모두 같습니다. 바꿀 것이 없습니다.', 6000);
    const by = {}; plan.forEach(x => { const k = x.r.area === 'subj' ? subjLabel(x.r.subj) : NEIS_LABEL[x.r.area]; by[k] = (by[k] || 0) + 1; });
    if (!confirm('엑셀 글로 앱 평어 ' + plan.length + '칸을 바꿉니다.\n' + Object.keys(by).map(k => '· ' + k + ' ' + by[k] + '명').join('\n')
      + (skip.length ? '\n\n건너뜀 ' + skip.length + '건:\n' + skip.slice(0, 8).join('\n') + (skip.length > 8 ? '\n…' : '') : '')
      + '\n\n바꾸기 전 글은 각 평어 메뉴의 되돌리기로 돌아갈 수 있습니다. 계속할까요?')) return;
    busy('앱 평어에 넣는 중...', 50);
    try { const n = await neisApply(plan); toast(n + '명 · ' + plan.length + '칸을 엑셀 글로 바꿨습니다.', 5000); } catch (e) { toast('넣지 못했습니다: ' + e.message, 6000); }
    busy(null);
  };
  $('nCopy').onclick = () => {
    const ok = rows.filter(r => r.ok).length; if (!ok) return toast('넣을 수 있는 줄이 없습니다.');
    if (!confirm('빨간 표시가 없는 ' + ok + '줄을 복사합니다. 학생 글이 들어 있으니 나이스 올리기 확장 프로그램에만 붙여 넣어 주세요.')) return;
    navigator.clipboard.writeText(neisPayload(rows)).then(() => toast(ok + '줄을 복사했습니다. 확장 프로그램 창에 붙여 넣으세요.', 5000), () => toast('복사하지 못했습니다. 다시 눌러 주세요.'));
  };
}

/* ---------------- 파일 내려받기 ---------------- */
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function downloadCsv(name, rows) {
  const q = v => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
  download(name, '﻿' + rows.map(r => r.map(q).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}

/* ================= 🧪 2월 전환 연습 (가짜 자료) =================
 * 실제와 같은 함수(moveYear · sendNewRoster · rosterFlow)를 체험 자료로 돌림. 다른 앱에서 누를 버튼만 흉내 냄 */
const PRAC = { step: 0, y0: 0, names: ['나은별', '도하준', '문지안', '배수호', '신유나', '오로운'] };
const PRAC_STEPS = () => [
  ['칭찬밭에서 [학년도 마감]', '칭찬밭 → 설정 → [학년도 마감]을 누릅니다. 기록이 보관함과 컴퓨터 파일로 백업되고, 새 명부를 기다리는 상태가 됩니다.', '칭찬밭 마감하기', () => { M.praise.link = { state: 'waiting', closedLabel: PRAC.y0 + '학년도' }; }],
  ['포트폴리오에서 [학년도 마감]', '포트폴리오 → 설정 → 백업에서 [학년도 마감]을 누릅니다. 백업 파일을 받은 뒤 새 명부를 기다립니다.', '포트폴리오 마감하기', () => { M.pf.rosterMeta = { state: 'waiting', closedLabel: PRAC.y0 + '학년도' }; }],
  ['통합앱에서 [원다이어리 마감]', '통합앱 → 기초데이터 → 학생 명부의 명부 흐름에서 [원다이어리 마감 (받기 닫기)]를 누릅니다. 이제 원다이어리 명부를 새로 써도 올해 명부가 바뀌지 않습니다.', '원다이어리 마감하기', async () => { M.settings.diaryGate = { year: M.year, state: 'closed' }; await store.set('tm/settings', M.settings); }],
  ['원다이어리에 새 반 명부 쓰기', '2월에 새 반이 정해지면 원다이어리 학생명부를 새 학생으로 바꿉니다. 통합앱의 올해 명부는 그대로인 것을 아래 표에서 확인하세요.', '새 반 명부 쓰기', async () => { M.diary.sheets['학생명부'] = [['학년', '반', '번호', '이름', '성별']].concat(PRAC.names.map((n, i) => [4, 1, i + 1, n, i % 2 ? '남' : '여'])); await rosterFlow(); }],
  ['통합앱 학년도를 새 해로 바꾸기', '통합앱 → 기초데이터 → 연결 · 설정에서 학년도를 ' + (PRAC.y0 + 1) + '로 바꾸고 [설정 저장]을 누릅니다. 원다이어리의 새 명부를 저절로 받습니다.', (PRAC.y0 + 1) + '학년도로 바꾸기', () => moveYear(PRAC.y0 + 1)],
  ['칭찬밭에 [새 명부 보내기]', '통합앱 명부 흐름에서 칭찬밭 줄의 [새 명부 보내기]를 누릅니다. 실제로는 그다음 칭찬밭을 한 번 열어야(새로고침) 새 학생이 들어갑니다.', '칭찬밭에 보내기', () => sendNewRoster('praise')],
  ['포트폴리오에 [새 명부 보내기]', '같은 곳에서 포트폴리오 줄의 [새 명부 보내기]를 누릅니다. 지난 수업에 들어 있던 명부는 그대로 남습니다.', '포트폴리오에 보내기', () => sendNewRoster('pf')]
];
const pracDone = () => [appLinkState('praise') !== 'open' || PRAC.step > 5, appLinkState('pf') !== 'open' || PRAC.step > 6, PRAC.step > 2, PRAC.step > 3, M.year > PRAC.y0, PRAC.step > 5 && appLinkState('praise') === 'open', PRAC.step > 6 && appLinkState('pf') === 'open'];
function vPractice(el) {
  if (!params.has('practice')) { head(el, '2월 전환 연습'); el.insertAdjacentHTML('beforeend', '<div class="card"><p style="margin-top:0">학년도 마감과 새 명부 보내기를 가짜 자료로 연습합니다. 실제 자료는 바뀌지 않습니다.</p><a class="btn pri" style="text-decoration:none" href="?demo=1&practice=1#practice">연습 시작하기</a></div>'); return; }
  if (!PRAC.y0) PRAC.y0 = M.year;
  const S = PRAC_STEPS(), k = PRAC.step, col = app => { const l = app ? FL.appRoster(app) : M.roster; return l.map(x => x.no + '. ' + x.name); };
  const same = l => l.length === PRAC.names.length && PRAC.names.every((n, i) => l[i] === (i + 1) + '. ' + n);
  const stat = { diary: gateState() === 'closed' ? '받기 닫힘' : '', '': M.year + '학년도', praise: { waiting: '마감됨', open: '사용 중', incoming: '보냄' }[appLinkState('praise')], pf: { waiting: '마감됨', open: '사용 중' }[appLinkState('pf')] };
  head(el, '2월 전환 연습', '가짜 학생으로 하는 연습입니다. 실제 자료는 바뀌지 않습니다.', '<button class="btn" id="prReset">처음부터 다시</button>');
  el.insertAdjacentHTML('beforeend', `<div class="grid g2" style="align-items:start"><div class="card"><h3>순서 <span class="tag">${Math.min(k, S.length)}/${S.length}</span></h3><ol id="prSteps" style="margin:0;padding-left:22px">${S.map((s, i) => `<li style="margin:10px 0;${i > k ? 'opacity:.45' : ''}"><b>${i < k ? '✅ ' : ''}${esc(s[0])}</b>${i <= k ? '<div class="small muted">' + esc(s[1]) + '</div>' : ''}${i === k ? '<button class="btn pri sm" id="prGo" style="margin-top:6px">연습: ' + esc(s[2]) + '</button>' : ''}</li>`).join('')}</ol>
    ${k >= S.length ? `<div class="note ${['diary', '', 'praise', 'pf'].every(x => same(col(x))) ? 'green' : 'red'}" id="prEnd">${['diary', '', 'praise', 'pf'].every(x => same(col(x))) ? '🎉 <b>전환이 끝났습니다.</b> 네 곳의 명부가 모두 새 반으로 같습니다. 이제 통합앱 명부를 고치면 칭찬밭·포트폴리오에 저절로 들어갑니다.' : '네 곳의 명부가 서로 다릅니다. [처음부터 다시]를 눌러 주세요.'}</div>` : ''}</div>
    <div class="card"><h3>지금 네 앱의 명부</h3><div style="overflow:auto"><table class="t"><thead><tr>${[['diary', '원다이어리'], ['', '통합앱'], ['praise', '칭찬밭'], ['pf', '포트폴리오']].map(x => '<th>' + x[1] + (stat[x[0]] ? '<br><span class="tag ' + (/마감|닫힘/.test(stat[x[0]]) ? 'warn' : '') + '">' + stat[x[0]] + '</span>' : '') + '</th>').join('')}</tr></thead><tbody><tr>${['diary', '', 'praise', 'pf'].map(x => '<td style="white-space:nowrap' + (same(col(x)) ? ';color:var(--brand);font-weight:600' : '') + '">' + col(x).map(esc).join('<br>') + '</td>').join('')}</tr></tbody></table></div><p class="small muted" style="margin:8px 0 0">초록색 굵은 글씨가 새 반 명부입니다.</p></div></div>`);
  $('prReset').onclick = () => location.reload();
  if ($('prGo')) $('prGo').onclick = async () => {
    $('prGo').disabled = true;
    try { PRAC.step = k + 1; await S[k][3](); if (!pracDone()[k]) PRAC.step = k; } catch (e) { PRAC.step = k; toast('연습 중 오류: ' + e.message, 6000); }
    render();
  };
}

/* ================= 자료 연결 지도 ================= */
function vFlow(el) {
  head(el, '자료 연결 지도', '다른 앱의 어느 메뉴 자료가 통합앱의 어느 메뉴에 쓰이는지 보여 줍니다. 체크를 풀면 그 연결로는 자료를 가져오지 않습니다.',
    '<button class="btn" id="fAll" title="지금 자료를 기준으로 삼고, 다음부터 바뀐 것만 알립니다">모두 확인함</button>');
  const ch = FL.changes(), off = M.settings.flowsOff || {};
  const total = Object.values(ch).reduce((a, c) => a + FL.changeCount(c), 0);
  const appOk = k => k === 'tm' ? true : k === 'pf' ? !!M.pf : !!M[k];
  const chip = (s, d, color) => {
    const id = FL.flowId(s.id, d), on = !off[id], two = s.sync && FL.syncMode(s.sync) === 'two';
    return `<label class="fchip ${on ? '' : 'off'}" data-edge="${id}" data-dest="${d}" style="--c:${color}" title="${on ? '연결됨' : '끊김'} · ${two ? '양방향: 통합앱 명부를 이 앱에도 보낼 수 있음' : '일방향: 이 앱 → 통합앱 (통합앱에서 고쳐도 이 앱은 그대로)'}"><input type="checkbox" data-flow="${id}" ${on ? 'checked' : ''}><span class="dir">${two ? '⇄' : '→'}</span>${FL.DESTS[d].icon} ${esc(FL.DESTS[d].name)}</label>`;
  };
  const chgList = (s, c) => {
    const rows = [].concat(c.add.map(i => ['새로', 'blue', i]), c.chg.map(i => ['바뀜', 'gold', i]), c.del.map(i => ['없어짐', 'gray', i]));
    return `<details class="fchg"><summary><span class="tag gold">바뀜 ${FL.changeCount(c)}</span> <span class="small muted">${c.add.length ? '새로 ' + c.add.length + ' ' : ''}${c.chg.length ? '바뀜 ' + c.chg.length + ' ' : ''}${c.del.length ? '없어짐 ' + c.del.length : ''}</span></summary>
      ${rows.slice(0, 40).map(([k, t, i]) => `<div class="small" style="margin:3px 0"><span class="tag ${t}">${k}</span> ${esc(i.label)}${i.text ? '<div class="muted" style="margin:2px 0 0 4px">' + esc(i.text.slice(0, 160)) + (i.text.length > 160 ? '…' : '') + '</div>' : ''}</div>`).join('')}${rows.length > 40 ? '<div class="small muted">… 외 ' + (rows.length - 40) + '건</div>' : ''}
      <div class="small muted" style="margin:6px 0">이 자료를 쓰는 곳: ${s.to.filter(d => !off[FL.flowId(s.id, d)]).map(d => `<a href="${FL.DESTS[d].href}">${esc(FL.DESTS[d].name)}</a>`).join(', ') || '(모두 끊김)'} — 이미 쓴 평어에 반영할지 살펴보세요.</div>
      <button class="btn sm" data-seen="${s.id}">확인함</button></details>`;
  };
  el.insertAdjacentHTML('beforeend', `
  <div class="card"><div class="row small" style="gap:14px"><span><b class="dirl">→</b> 일방향: 그 앱 → 통합앱. 통합앱에서 고쳐도 원래 앱은 바뀌지 않습니다.</span><span><b class="dirl">⇄</b> 양방향: 학생 명부만. 통합앱에서 고친 명부를 그 앱에도 보낼 수 있습니다.</span>
    <span><span class="tag gold">바뀜</span> 지난번 <b>확인함</b> 뒤 새로 생기거나 바뀐 자료 (지금 ${total}건)</span></div>
    <p class="small muted" style="margin:6px 0 0">연결을 끊으면 그 메뉴는 그 자료를 쓰지 않습니다(원래 앱의 자료는 그대로). 다시 체크하면 바로 다시 씁니다. 선 위에 마우스를 올리거나 오른쪽 메뉴에 올리면 그 연결만 진하게 보입니다.</p></div>
  <div class="flowmap" id="fmap"><svg id="fsvg"></svg>
    <div class="fsrc">${FL.APPS.map(a => `<div class="fapp" style="--c:${a.color}"><div class="fapph">${a.icon} ${esc(a.name)} ${a.k === 'tm' ? '' : appOk(a.k) ? '<span class="tag">연결됨</span>' : '<span class="tag warn">연결 안 됨</span>'}</div>
      ${FL.SRC.filter(s => s.app === a.k).map(s => `<div class="fsrcrow" data-src="${s.id}"><div class="fsn"><b>${esc(s.menu)}</b><span class="small muted">${esc(s.data)}</span></div>
        <div class="fchips">${s.to.map(d => chip(s, d, a.color)).join('')}</div>
        ${s.sync ? `<label class="small fsync"><input type="checkbox" data-sync="${s.sync}" ${FL.syncMode(s.sync) === 'two' ? 'checked' : ''}> 양방향: 통합앱 명부를 ${esc(a.name)}에도 보낼 수 있게 (<a href="#base/roster">학생 명부 → 다른 앱 명부와 맞추기</a>)</label>` : ''}
        ${ch[s.id] ? chgList(s, ch[s.id]) : ''}</div>`).join('')}</div>`).join('')}</div>
    <div class="fdst">${Object.keys(FL.DESTS).map(d => { const ins = FL.SRC.filter(s => s.to.includes(d)), onN = ins.filter(s => !off[FL.flowId(s.id, d)]).length, cN = ins.filter(s => !off[FL.flowId(s.id, d)] && ch[s.id]).length;
      return `<div class="fdest" data-dest="${d}"><a href="${FL.DESTS[d].href}"><b>${FL.DESTS[d].icon} ${esc(FL.DESTS[d].name)}</b></a><div class="small muted">자료 ${onN}/${ins.length}개 연결${cN ? ' · <span style="color:var(--gold);font-weight:700">바뀐 자료 ' + cN + '</span>' : ''}</div></div>`; }).join('')}</div>
  </div>`);
  const draw = () => {
    const map = $('fmap'), svg = $('fsvg'); if (!map || !svg) return;
    const R = map.getBoundingClientRect(); svg.setAttribute('viewBox', `0 0 ${R.width} ${R.height}`);
    const dst = {}; map.querySelectorAll('.fdest').forEach(b => { const r = b.getBoundingClientRect(); dst[b.dataset.dest] = { x: r.left - R.left, y: r.top - R.top + r.height / 2 }; });
    svg.innerHTML = Array.from(map.querySelectorAll('.fchip')).map(c => {
      const r = c.getBoundingClientRect(), d = dst[c.dataset.dest]; if (!d || !r.width) return '';
      const x1 = r.right - R.left, y1 = r.top - R.top + r.height / 2, mx = (x1 + d.x) / 2;
      return `<path d="M${x1},${y1} C${mx},${y1} ${mx},${d.y} ${d.x},${d.y}" data-edge="${c.dataset.edge}" data-dest="${c.dataset.dest}" class="${c.classList.contains('off') ? 'off' : ''}" style="stroke:${getComputedStyle(c).getPropertyValue('--c')}"/>`;
    }).join('');
  };
  const hi = (attr, v, on) => { document.querySelectorAll(`#fmap path[${attr}="${v}"], #fmap .fchip[${attr}="${v}"]`).forEach(x => x.classList.toggle('hi', on)); const db = document.querySelector(`#fmap .fdest[data-dest="${attr === 'data-dest' ? v : v.split('>')[1]}"]`); if (db) db.classList.toggle('hi', on); };
  el.querySelectorAll('.fdest').forEach(b => { b.onmouseenter = () => hi('data-dest', b.dataset.dest, true); b.onmouseleave = () => hi('data-dest', b.dataset.dest, false); });
  el.querySelectorAll('.fchip').forEach(c => { c.onmouseenter = () => hi('data-edge', c.dataset.edge, true); c.onmouseleave = () => hi('data-edge', c.dataset.edge, false); });
  requestAnimationFrame(draw);
  window.onresize = () => { if ($('fmap')) draw(); };
  el.querySelectorAll('details.fchg').forEach(d => d.ontoggle = draw);
  el.querySelectorAll('[data-flow]').forEach(c => c.onchange = async () => {
    const id = c.dataset.flow; M.settings.flowsOff = M.settings.flowsOff || {};
    if (c.checked) delete M.settings.flowsOff[id]; else M.settings.flowsOff[id] = true;
    c.closest('.fchip').classList.toggle('off', !c.checked); draw();
    const s = FL.srcById(id.split('>')[0]), d = FL.DESTS[id.split('>')[1]];
    await store.set('tm/settings', M.settings).catch(e => toast('저장 실패: ' + e.message, 5000));
    if (id.endsWith('>roster') && c.checked) { await syncRoster(); }
    toast((c.checked ? '이었습니다: ' : '끊었습니다: ') + FL.APPS.find(a => a.k === s.app).name + ' › ' + s.menu + ' → ' + d.name);
  });
  el.querySelectorAll('[data-sync]').forEach(c => c.onchange = async () => {
    M.settings.rosterSync = Object.assign({}, M.settings.rosterSync, { [c.dataset.sync]: c.checked ? 'two' : 'one' });
    await store.set('tm/settings', M.settings).catch(e => toast('저장 실패: ' + e.message, 5000));
    toast(FL.APP_NAME[c.dataset.sync] + ' 명부: ' + (c.checked ? '주고받기(양방향)로 바꿨습니다. 학생 명부 화면에서 보낼 것을 고를 수 있습니다.' : '받기만(일방향)으로 바꿨습니다.'), 5000); render();
  });
  el.querySelectorAll('[data-seen]').forEach(b => b.onclick = async e => { e.preventDefault(); await markSeen([b.dataset.seen]); render(); });
  $('fAll').onclick = async () => { await markSeen(); render(); };
}

/* ---------- 학생 명부: 다른 앱 명부와 맞추기 ---------- */
const RS_APPS = [['diary', '📔'], ['praise', '🌱'], ['pf', '📁']];
function rosterFlowHtml() {
  const g = gateState(), diaryOk = !!M.diary;
  const gTag = g === 'closed' ? '<span class="tag warn">🔒 마감 — 받지 않음</span>' : g === 'open' ? '<span class="tag blue">🟢 열림 — 바뀌면 바로 받음</span>' : '<span class="tag gray">직접 골라 가져오기</span>';
  const diaryRow = `<div class="row" style="margin:6px 0"><b>📔 원다이어리 → 통합앱</b>${gTag}<span class="sp"></span>
    ${g !== 'closed' ? '<button class="btn sm" data-gate="closed" title="학년도 마감: 원다이어리 명부를 고쳐도 통합앱이 받지 않습니다">원다이어리 마감 (받기 닫기)</button>' : ''}${g !== 'open' ? '<button class="btn sm pri" data-gate="open" ' + (diaryOk ? '' : 'disabled') + ' title="원다이어리 명부가 바뀌면 통합앱이 바로 받습니다 (추가 · 번호·이름 고침. 빠진 학생은 아래에서 직접)">받기 열기 (실시간)</button>' : ''}</div>`;
  const appRow = (app, icon) => {
    const nm = FL.APP_NAME[app], st = appLinkState(app), on = !!(M.settings.rosterAuto || {})[app], ok = app === 'praise' ? !!M.praise : !!M.pf;
    if (!ok) return `<div class="row" style="margin:6px 0"><b>통합앱 → ${icon} ${nm}</b><span class="tag gray">연결 안 됨</span></div>`;
    const lab = app === 'praise' ? (M.praise.link || {}).closedLabel : (M.pf.rosterMeta || {}).closedLabel;
    let tag, btn = '';
    if (st === 'waiting') { tag = `<span class="tag warn">🔒 「${esc(lab || '')}」 마감됨 — 새 명부 기다림</span>`; btn = `<button class="btn sm pri" data-newroster="${app}" ${isHomeYear() && M.roster.length ? '' : 'disabled'}>새 명부 보내기 (${M.roster.length}명)</button>`; }
    else if (st === 'incoming') tag = '<span class="tag gold">📨 새 명부 보냄 — 칭찬밭을 열면 들어갑니다</span>';
    else tag = on ? '<span class="tag blue">🟢 자동 — 통합앱 명부를 고치면 바로 보냄</span>' : '<span class="tag gray">직접 보내기</span>';
    const auto = st === 'open' ? `<label class="small"><input type="checkbox" data-rsauto="${app}" ${on ? 'checked' : ''} style="width:auto"> 자동으로 보내기</label>` : '';
    return `<div class="row" style="margin:6px 0"><b>통합앱 → ${icon} ${nm}</b>${tag}<span class="sp"></span>${auto}${btn}</div>`;
  };
  return `<div class="card" id="rflow"><h3>명부 흐름 (원다이어리 → 통합앱 → 칭찬밭 · 포트폴리오)</h3>
    <p class="small muted" style="margin:0 0 6px">명부는 <b>원다이어리</b>에서 쓰고, 통합앱이 받아서 칭찬밭 · 포트폴리오에 나눠 줍니다. 학년도 끝: 칭찬밭 · 포트폴리오에서 <b>[학년도 마감]</b>(자동 백업) · 여기서 <b>원다이어리 마감</b> → 2월: 원다이어리 새 명부 작성 → <a href="#base/settings">연결 · 설정</a>에서 학년도를 새 해로 바꾸기(받기가 저절로 열림) → 여기서 <b>[새 명부 보내기]</b>. 자동으로 보낼 때 학생 <b>지우기</b>는 하지 않습니다(아래에서 직접).</p>
    ${diaryRow}${appRow('praise', '🌱')}${appRow('pf', '📁')}
    ${params.has('practice') ? '' : '<p class="small" style="margin:8px 0 0">🧪 처음이면 <a href="?demo=1&practice=1#practice" target="_blank">가짜 자료로 2월 전환 연습하기</a></p>'}</div>`;
}
function bindRosterFlow(el) {
  el.querySelectorAll('[data-gate]').forEach(b => b.onclick = async () => {
    const v = b.dataset.gate;
    if (v === 'closed' && !confirm('원다이어리 명부 받기를 닫습니다. (' + M.year + '학년도)\n원다이어리에서 명부를 고쳐도 통합앱 명부는 바뀌지 않습니다. 새 학년도로 바꾸면 저절로 열립니다.')) return;
    M.settings.diaryGate = { year: M.year, state: v }; await store.set('tm/settings', M.settings);
    if (v === 'open') await rosterFlow();
    toast(v === 'closed' ? '원다이어리 명부 받기를 닫았습니다.' : '원다이어리 명부 받기를 열었습니다. 바뀌면 바로 받습니다.'); render(); setTimeout(() => { const r = $('rflow'); if (r) r.scrollIntoView(); }, 50);
  });
  el.querySelectorAll('[data-newroster]').forEach(b => b.onclick = () => sendNewRoster(b.dataset.newroster));
  el.querySelectorAll('[data-rsauto]').forEach(c => c.onchange = async () => {
    M.settings.rosterAuto = Object.assign({}, M.settings.rosterAuto, { [c.dataset.rsauto]: c.checked }); await store.set('tm/settings', M.settings);
    if (c.checked) await pushAuto();
    render(); setTimeout(() => { const r = $('rflow'); if (r) r.scrollIntoView(); }, 50);
  });
}
function rosterSyncHtml() {
  const body = RS_APPS.map(([app, icon]) => {
    const rows = FL.rosterDiff(app), nm = FL.APP_NAME[app], two = FL.syncMode(app) === 'two';
    const srcId = { diary: 'd.roster', praise: 'p.roster', pf: 'f.roster' }[app];
    const head = `<div class="row" style="margin:12px 0 4px"><b>${icon} ${nm}</b>${rows ? '<span class="tag ' + (rows.length ? 'gold' : '') + '">다른 곳 ' + rows.length + '</span>' : ''}<span class="tag ${two ? 'blue' : 'gray'}">${two ? '⇄ 주고받기' : '→ 받기만'}</span>${flowOn(srcId + '>roster') ? '' : '<span class="tag warn" title="자료 연결 지도에서 끊음">명부 연결 끊김</span>'}<span class="sp"></span>
      <label class="small"><input type="checkbox" data-rsmode="${app}" ${two ? 'checked' : ''}> 통합앱 명부를 ${nm}에도 보내기</label></div>`;
    if (!rows) return head + `<div class="small muted">${nm}에 연결되어 있지 않습니다.</div>`;
    if (app === 'diary' && gateState() === 'closed') return head + `<div class="small muted">🔒 원다이어리 명부 받기를 닫아 두었습니다(학년도 마감). 위 [명부 흐름]에서 열 수 있습니다.</div>`;
    if (app !== 'diary' && appLinkState(app) !== 'open') return head + `<div class="small muted">🔒 ${nm}이(가) 학년도 마감 중이라 비교하지 않습니다. 위 [명부 흐름]에서 새 명부를 보내세요.</div>`;
    if (!rows.length) return head + `<div class="small muted">통합앱 명부와 같습니다. 👍</div>`;
    const line = r => {
      if (r.type === 'missing') return [`<b>${r.s.no}. ${esc(r.s.name)}</b> — ${nm}에 없음`, '통합앱 명부에서 빼기', nm + '에 추가'];
      if (r.type === 'extra') return [`<b>${r.a.no ? r.a.no + '. ' : ''}${esc(r.a.name)}</b> — 통합앱 명부에 없음`, '통합앱 명부에 넣기', nm + '에서 지우기'];
      return [`<b>${r.s.no}. ${esc(r.s.name)}</b> — ${nm}에는 <b>${r.a.no ? r.a.no + '. ' : ''}${esc(r.a.name)}</b> (${[r.noDiff ? '번호' : '', r.nameDiff ? '이름' : ''].filter(Boolean).join('·')} 다름)`, '통합앱을 ' + nm + '처럼', nm + '을(를) 통합앱처럼'];
    };
    return head + rows.map(r => { const [t, get, send] = line(r); return `<label class="ev"><input type="checkbox" data-rs="${app}" data-row="${esc(r.id)}"><span class="tx">${t}<div class="small muted">가져오기: ${get} · 보내기: ${send}</div></span></label>`; }).join('') +
      `<div class="row" style="margin-top:6px"><button class="btn sm" data-rsall="${app}">모두 선택</button><span class="sp"></span><button class="btn sm" data-rsget="${app}">선택한 줄 통합앱으로 가져오기</button><button class="btn sm pri" data-rssend="${app}" ${two ? '' : 'disabled title="받기만으로 되어 있습니다. 오른쪽 위 체크를 켜면 보낼 수 있습니다."'}>선택한 줄 ${nm}(으)로 보내기</button></div>`;
  }).join('');
  return rosterFlowHtml() + `<div class="card" id="rsync"><h3>다른 앱 명부와 맞추기</h3>
    <p class="small muted" style="margin:0">통합앱 명부와 각 앱의 명부를 비교합니다. 줄을 고른 뒤 <b>가져오기</b>(그 앱 내용을 통합앱 명부에 반영)나 <b>보내기</b>(통합앱 명부 내용을 그 앱에 반영)를 누르세요. 보내기는 <b>번호·이름·성별</b>만 고치고, 그 앱의 다른 기록은 건드리지 않습니다(지우기는 예외 — 그 학생 기록이 지워집니다).</p>${body}</div>`;
}
function bindRosterSync(el) {
  bindRosterFlow(el);
  const sel = app => { const ids = Array.from(el.querySelectorAll(`[data-rs="${app}"]:checked`)).map(c => c.dataset.row); return (FL.rosterDiff(app) || []).filter(r => ids.includes(r.id)); };
  el.querySelectorAll('[data-rsmode]').forEach(c => c.onchange = async () => {
    M.settings.rosterSync = Object.assign({}, M.settings.rosterSync, { [c.dataset.rsmode]: c.checked ? 'two' : 'one' });
    await store.set('tm/settings', M.settings).catch(e => toast('저장 실패: ' + e.message, 5000)); render(); setTimeout(() => { const r = $('rsync'); if (r) r.scrollIntoView(); }, 50);
  });
  el.querySelectorAll('[data-rsall]').forEach(b => b.onclick = () => { const cs = el.querySelectorAll(`[data-rs="${b.dataset.rsall}"]`); const all = Array.from(cs).every(c => c.checked); cs.forEach(c => { c.checked = !all; }); });
  el.querySelectorAll('[data-rsget]').forEach(b => b.onclick = async () => {
    const app = b.dataset.rsget, rows = sel(app), nm = FL.APP_NAME[app]; if (!rows.length) return toast('줄을 먼저 골라 주세요.');
    const drop = rows.filter(r => r.type === 'missing');
    if (drop.length && !confirm(drop.map(r => r.s.name).join(', ') + ' 학생을 통합앱 명부에서 뺍니다. (만든 평어 초안은 남아 있습니다) 진행할까요?')) return;
    rows.forEach(r => {
      if (r.type === 'missing') M.roster = M.roster.filter(s => s !== r.s);
      else if (r.type === 'extra') M.roster.push({ id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), no: r.a.no || 0, name: r.a.name, gender: r.a.gender || '', aliases: [] });
      else { if (r.nameDiff) { r.s.aliases = Array.from(new Set((r.s.aliases || []).concat(r.s.name))).filter(n => nameKey(n) !== nameKey(r.a.name)); r.s.name = r.a.name; } if (r.noDiff && r.a.no) r.s.no = r.a.no; }
    });
    M.roster.sort((a, c) => a.no - c.no); await saveRoster(true); toast(nm + ' 명부 내용 ' + rows.length + '줄을 통합앱 명부에 반영했습니다.'); render(); setTimeout(() => { const r = $('rsync'); if (r) r.scrollIntoView(); }, 50);
  });
  el.querySelectorAll('[data-rssend]').forEach(b => b.onclick = async () => {
    const app = b.dataset.rssend, rows = sel(app), nm = FL.APP_NAME[app]; if (!rows.length) return toast('줄을 먼저 골라 주세요.');
    if (appLinkState(app) !== 'open') return toast(nm + '은(는) 학년도 마감 중입니다. 위 [명부 흐름]의 [새 명부 보내기]를 써 주세요.', 6000);
    const adds = rows.filter(r => r.type === 'missing'), ups = rows.filter(r => r.type === 'diff'), dels = rows.filter(r => r.type === 'extra');
    const warn = dels.length ? '\n\n⚠️ 지우기 ' + dels.length + '명: ' + dels.map(r => r.a.name).join(', ') + '\n' + (app === 'praise' ? '칭찬밭에서 그 학생의 칭찬·미션·역할 기록이 모두 지워집니다. (지우기 전에 통합앱에 백업해 둡니다)' : app === 'diary' ? '원다이어리 학생명부에서 그 학생 줄(주소·연락처 등 다른 칸 포함)이 지워집니다. 관찰일지 등 다른 기록은 남습니다.' : '포트폴리오 제출 화면의 이름 목록에서 빠집니다. 작품은 남습니다.') : '';
    if (!confirm(nm + '에 보냅니다.\n' + [adds.length ? '추가 ' + adds.length + '명: ' + adds.map(r => r.s.no + '. ' + r.s.name).join(', ') : '', ups.length ? '고치기 ' + ups.length + '명: ' + ups.map(r => (r.a.no || '') + '. ' + r.a.name + ' → ' + r.s.no + '. ' + r.s.name).join(', ') : ''].filter(Boolean).join('\n') + warn + '\n\n진행할까요?')) return;
    busy(nm + ' 명부에 보내는 중...', 50);
    try {
      await sendRosterRows(app, rows);
      toast(nm + ' 명부에 ' + rows.length + '줄을 보냈습니다.' + (M.demoMode ? ' (체험 모드: 이 화면에서만 바뀜)' : ''), 5000);
    } catch (e) { console.error(e); toast(nm + ' 명부 보내기 실패: ' + (/permission|insufficient/i.test((e.code || '') + e.message) ? '권한이 없습니다(그 앱의 보안 규칙·계정 확인)' : e.message), 8000); }
    busy(null); render(); setTimeout(() => { const r = $('rsync'); if (r) r.scrollIntoView(); }, 50);
  });
}
/** 체험 모드: 다른 앱에 보내는 대신 이 화면의 가상 자료만 바꿈 */
function demoRosterWrite(app, ops) {
  if (app === 'diary') { M.diary.sheets['학생명부'] = applyRosterOps(M.diary.sheets['학생명부'] || [['번호', '이름', '성별']], ops); return; }
  ops.forEach(o => {
    if (o.op === 'add') M.praise.students.push({ id: Date.now() + Math.random(), name: o.name, num: String(o.no), gender: o.gender, angelReasons: [], redCardReasons: [], missionHistory: [], roleLog: [] });
    else { const i = M.praise.students.findIndex(s => String(s.id) === String(o.key)); if (i < 0) return; if (o.op === 'remove') M.praise.students.splice(i, 1); else Object.assign(M.praise.students[i], { name: o.name, num: String(o.no) }); }
  });
}
