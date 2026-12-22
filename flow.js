/* =====================================================================
 * flow.js : 자료 연결 지도
 *  - 세 앱(원다이어리·칭찬밭·포트폴리오)과 통합앱 직접 입력 자료가
 *    통합앱의 어느 메뉴에서 쓰이는지 한눈에 보여 주고, 연결마다 켜고 끔
 *  - 지난번 확인한 뒤 바뀐 자료(새로 생김·바뀜·없어짐)를 찾아 보여 줌
 *  - 학생 명부: 다른 앱 명부와 비교해 가져오기 / 보내기
 * ===================================================================== */
import { M, flowOn, nameKey, splitNo, inYear, ymd } from './model.js';

const str = v => (v === null || v === undefined) ? '' : String(v);

/* ---------------- 1. 지도에 나오는 것들 ---------------- */
export const APPS = [
  { k: 'diary', name: '원다이어리', icon: '📔', color: '#2f5677' },
  { k: 'praise', name: '칭찬밭', icon: '🌱', color: '#b7892d' },
  { k: 'pf', name: '포트폴리오', icon: '📁', color: '#3f7a68' },
  { k: 'tm', name: '통합앱에서 직접 입력', icon: '✍️', color: '#7a5a8c' }
];
/** 통합앱에서 자료를 쓰는 곳 */
export const DESTS = {
  roster: { name: '학생 명부', href: '#base/roster', icon: '👥' },
  record: { name: '학생별 1년 기록', href: '#year/record', icon: '📒' },
  subj: { name: '교과 평어', href: '#year/subj', icon: '📘' },
  chang: { name: '창체 평어', href: '#year/chang', icon: '🎪' },
  haeng: { name: '행동발달 평어', href: '#year/haeng', icon: '💬' },
  album: { name: '학부모용 PDF', href: '#year/album', icon: '📄' },
  ai: { name: 'AI 연결 (Gemini 키)', href: '#base/settings', icon: '🤖' }
};
/** 자료 하나 = 앱의 한 메뉴에서 만들어지는 것. to = 그 자료를 쓰는 통합앱 메뉴. sync = 명부를 주고받을 수 있는 앱 */
export const SRC = [
  { id: 'd.roster', app: 'diary', menu: '데이터 관리 › 학생명부', data: '번호·이름·성별', to: ['roster'], sync: 'diary' },
  { id: 'd.memo', app: 'diary', menu: '교무메모', data: '"전입" 메모 → 전입일', to: ['roster'] },
  { id: 'd.obs', app: 'diary', menu: '관찰일지', data: '학생별 관찰 기록', to: ['record', 'haeng', 'chang', 'album'] },
  { id: 'd.uni', app: 'diary', menu: '체크리스트(범용 기록)', data: '완료 여부·기록 칸', to: ['record', 'haeng'] },
  { id: 'd.ai', app: 'diary', menu: 'AI평어', data: '교사 의견·평어 초안', to: ['record', 'haeng'] },
  { id: 'd.att', app: 'diary', menu: '출결', data: '결석·지각·조퇴', to: ['record', 'haeng', 'chang'] },
  { id: 'd.events', app: 'diary', menu: '학교행사 (캘린더)', data: '행사 날짜·이름', to: ['chang'] },
  { id: 'd.notice', app: 'diary', menu: '스마트 알림장', data: '행사 안내 줄 · "#오늘은" 수업 기록', to: ['chang', 'subj'] },
  { id: 'd.lessons', app: 'diary', menu: '주간/일일 수업 기록', data: '날짜·과목별 수업 내용', to: ['subj', 'chang'] },
  { id: 'd.key', app: 'diary', menu: '설정', data: 'Gemini API 키', to: ['ai'] },
  { id: 'p.roster', app: 'praise', menu: '학생 관리', data: '번호·이름·성별', to: ['roster'], sync: 'praise' },
  { id: 'p.angel', app: 'praise', menu: '칭찬 (천사 카드)', data: '칭찬 날짜·까닭', to: ['record', 'haeng', 'album'] },
  { id: 'p.roles', app: 'praise', menu: '1인 1역', data: '맡은 역할·수행 확인', to: ['record', 'haeng', 'chang', 'album'] },
  { id: 'p.missions', app: 'praise', menu: '미션 · 발표 · 아침 미션', data: '횟수·누적 기록', to: ['record', 'haeng', 'chang', 'album'] },
  { id: 'p.red', app: 'praise', menu: '레드 카드', data: '지도 기록 (평어에는 줄어든 항목만 · 늘어난 항목은 상담용)', to: ['record', 'haeng'] },
  { id: 'f.roster', app: 'pf', menu: '설정 › 학생 명부', data: '학생 제출 화면의 이름 목록', to: ['roster'], sync: 'pf' },
  { id: 'f.names', app: 'pf', menu: '학생 제출', data: '학생이 직접 쓴 이름', to: ['roster'] },
  { id: 'f.classes', app: 'pf', menu: '수업 만들기', data: '수업 제목·과목·날짜', to: ['subj'] },
  { id: 'f.works', app: 'pf', menu: '수업별 학생 제출', data: '작품 사진·소감·친구 칭찬', to: ['record', 'subj', 'haeng', 'chang', 'album'] },
  { id: 'f.evals', app: 'pf', menu: '수업별 평어 (AI·교사)', data: '학생별 수업 평어', to: ['subj', 'record', 'haeng'] },
  { id: 'f.key', app: 'pf', menu: '설정', data: 'Gemini API 키', to: ['ai'] },
  { id: 't.plan', app: 'tm', menu: '기초데이터 › 교육과정 · 평가계획', data: '평가계획·단원 활동·창체 계획', to: ['subj', 'chang'] },
  { id: 't.xl', app: 'tm', menu: '교과 평어 › 엑셀 평어 불러오기', data: '선생님이 쓴 활동 평어', to: ['subj'] },
  { id: 't.daily', app: 'tm', menu: '하루 기록', data: '칭찬·관찰·지도 기록', to: ['record', 'haeng', 'chang'] },
  { id: 't.counsel', app: 'tm', menu: '기초데이터 › 상담 기록', data: '학생별 상담 메모', to: ['record', 'haeng'] }
];
export const srcById = id => SRC.find(s => s.id === id);
export const flowId = (src, dest) => src + '>' + dest;
/** 명부를 주고받는 방식: 'one' = 받기만, 'two' = 주고받기 */
export const syncMode = app => ((M.settings.rosterSync || {})[app] === 'two' ? 'two' : 'one');

/* ---------------- 2. 바뀐 자료 찾기 ---------------- */
function hash(s) { // 짧은 내용 지문
  s = str(s); let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).slice(0, 11);
}
const sheet = n => (M.diary && M.diary.sheets && M.diary.sheets[n]) || [];
const short = (t, n) => { t = str(t).replace(/\s+/g, ' ').trim(); return t.length > (n || 40) ? t.slice(0, n || 40) + '…' : t; };
/** 자료별 항목 목록 [{id, sig, label}] — 지문(sig)이 바뀌면 "바뀜" */
const ITEMS = {
  'd.roster': () => sheet('학생명부').slice(1).map(r => r.map(str)).filter(r => r.some(Boolean)).map(r => { const h = sheet('학생명부')[0].map(str), ni = h.findIndex(x => /이름|성명/.test(x)), no = h.findIndex(x => /번호/.test(x)); const nm = str(r[ni]).trim(); return nm ? { id: nameKey(nm), sig: hash((r[no] || '') + nm), label: (r[no] ? r[no] + '. ' : '') + nm } : null; }).filter(Boolean),
  'd.memo': () => sheet('교무메모_DB').slice(1).filter(r => /전입|전학/.test(str(r[1]))).map(r => ({ id: ymd(r[0]) + '|' + hash(r[1]), sig: hash(r[1]), label: ymd(r[0]) + ' ' + short(r[1]) })),
  'd.obs': () => sheet('관찰일지_DB').slice(1).filter(r => inYear(r[0])).map((r, i) => ({ id: str(r[3]) || ymd(r[0]) + '|' + i, sig: hash(JSON.stringify(r.slice(0, 3))), label: ymd(r[0]) + ' ' + short(r[1], 14) + ' — ' + short(r[2]) })),
  'd.uni': () => sheet('범용기록_DB').slice(1).map((r, i) => ({ id: str(r[2]) + '|' + str(r[4]) + '|' + (ymd(r[0]) || i), sig: hash(JSON.stringify(r)), label: '[' + short(r[2], 16) + '] ' + str(r[4]) })),
  'd.ai': () => sheet('AI평가_DB').slice(1).filter(r => str(r[0]).trim()).map(r => ({ id: nameKey(r[0]), sig: hash(JSON.stringify(r.slice(1, 12))), label: str(r[0]) + ' 교사 의견' })),
  'd.att': () => sheet('출결_DB').slice(1).filter(r => inYear(r[0])).map(r => ({ id: ymd(r[0]) + '|' + nameKey(r[1]) + '|' + str(r[2]), sig: hash(JSON.stringify(r.slice(0, 8))), label: ymd(r[0]) + ' ' + str(r[1]) + ' ' + str(r[2]) })),
  'd.events': () => sheet('학교행사').filter(r => /^\d{4}-\d{2}-\d{2}/.test(ymd(r[0])) && inYear(r[0])).map(r => ({ id: str(r[6]) || ymd(r[0]) + '|' + str(r[1]), sig: hash(ymd(r[0]) + str(r[1]) + str(r[4])), label: ymd(r[0]) + ' ' + short(r[1]) })),
  'd.notice': () => sheet('알림장_DB').slice(1).filter(r => inYear(r[0])).map(r => ({ id: ymd(r[0]), sig: hash(JSON.stringify(r.slice(1, 10))), label: ymd(r[0]) + ' 알림장' })),
  'd.lessons': () => sheet('주간/일일기록_DB').slice(1).filter(r => inYear(r[0]) && str(r[3]).trim()).map(r => ({ id: ymd(r[0]) + '|' + str(r[1]) + '|' + str(r[2]), sig: hash(str(r[3])), label: ymd(r[0]) + ' ' + str(r[2]) + ' — ' + short(r[3]) })),
  'd.key': () => (M.diary && M.diary.settings && M.diary.settings.hk_api_key ? [{ id: 'key', sig: 'set', label: 'Gemini 키 있음' }] : []),
  'p.roster': () => (M.praise ? M.praise.students.map(s => ({ id: String(s.id), sig: hash(str(s.num) + '|' + s.name + '|' + str(s.gender)), label: (s.num ? s.num + '. ' : '') + s.name })) : []),
  'p.angel': () => (M.praise ? [].concat(...M.praise.students.map(s => (s.angelReasons || []).filter(a => inYear(a.date)).map((a, i) => ({ id: s.id + '|' + (a.id || ymd(a.date) + i), sig: hash(str(a.reason) + str(a.note)), label: s.name + ' · ' + ymd(a.date) + ' ' + short(a.reason, 30) })))) : []),
  'p.roles': () => (M.praise ? M.praise.students.map(s => ({ id: String(s.id), sig: hash(JSON.stringify([s.assignedRole1, s.assignedRole2, s.roleLog || []])), label: s.name + ' · ' + [s.assignedRole1, s.assignedRole2].filter(Boolean).join(', ') })) : []),
  'p.missions': () => (M.praise ? M.praise.students.map(s => ({ id: String(s.id), sig: hash(JSON.stringify([(s.missionHistory || []).length, s.speechCount, s.accumulatedPoints])), label: s.name + ' · 미션 ' + (s.missionHistory || []).length + '회, 발표 ' + (s.speechCount || 0) + '회' })) : []),
  'p.red': () => (M.praise ? M.praise.students.map(s => ({ id: String(s.id), sig: hash(JSON.stringify(s.redCardReasons || [])), label: s.name + ' · 레드 카드 ' + (s.redCardReasons || []).length + '건' })).filter(x => x.label.slice(-3) !== ' 0건') : []),
  'f.roster': () => (M.pf && M.pf.roster ? M.pf.roster.map(s => ({ id: nameKey(s.name), sig: hash(s.no + '|' + s.name), label: s.no + '. ' + s.name })) : []),
  'f.names': () => [],
  'f.classes': () => (M.pf ? M.pf.classes.filter(c => inYear(c.date)).map(c => ({ id: c.id, sig: hash(str(c.title) + '|' + str(c.subject) + '|' + str(c.date)), label: str(c.date) + ' ' + short(c.title) })) : []),
  'f.works': () => (M.pf ? M.pf.works.filter(w => inYear(w.date)).map(w => ({ id: w.id, sig: hash(w.name + '|' + w.comment + '|' + (w.photos || []).length + '|' + (w.compliments || []).length), label: w.name + ' · ' + short(w.title, 24) })) : []),
  'f.evals': () => (M.pf ? M.pf.works.filter(w => inYear(w.date) && str(w.eval).trim()).map(w => ({ id: w.id, sig: hash(w.eval), label: w.name + ' · ' + short(w.title, 24), stu: w.name, text: w.eval })) : []),
  'f.key': () => (M.pf && M.pf.geminiKey ? [{ id: 'key', sig: 'set', label: 'Gemini 키 있음' }] : [])
};
const loaded = app => app === 'diary' ? !!M.diary : app === 'praise' ? !!M.praise : app === 'pf' ? !!M.pf : true;
/** 지금 자료의 지문 모음 { 자료id: { 항목id: sig } } */
export function snapshot(ids) {
  const out = {};
  SRC.forEach(s => { if ((!ids || ids.includes(s.id)) && ITEMS[s.id] && loaded(s.app)) { const o = {}; ITEMS[s.id]().forEach(it => { o[it.id] = it.sig + '\u0001' + short(it.label, 40); }); out[s.id] = o; } });
  return out;
}
/** 지난번 확인(M.seen) 뒤 바뀐 것 { 자료id: { add:[], chg:[], del:[] } } — 처음 보는 자료는 비교하지 않음 */
export function changes() {
  const seen = M.seen || {}, out = {};
  SRC.forEach(s => {
    if (!ITEMS[s.id] || !loaded(s.app) || !seen[s.id]) return;
    const old = seen[s.id], now = ITEMS[s.id](), ids = new Set();
    const c = { add: [], chg: [], del: [] };
    const sigOf = v => str(v).split('\u0001')[0];
    now.forEach(it => { ids.add(it.id); if (!(it.id in old)) c.add.push(it); else if (sigOf(old[it.id]) !== it.sig) c.chg.push(it); });
    Object.keys(old).forEach(id => { if (!ids.has(id)) c.del.push({ id, label: str(old[id]).split('\u0001')[1] || id.split('|').slice(0, 2).join(' ') }); });
    if (c.add.length + c.chg.length + c.del.length) out[s.id] = c;
  });
  return out;
}
export const changeCount = c => c ? c.add.length + c.chg.length + c.del.length : 0;
/** 한 메뉴(dest)로 들어오는 켜진 자료 가운데 바뀐 것 */
export function changesFor(dest) {
  const all = changes(); return SRC.filter(s => s.to.includes(dest) && flowOn(flowId(s.id, dest)) && all[s.id]).map(s => ({ s, c: all[s.id] }));
}

/* ---------------- 3. 학생 명부: 다른 앱 명부와 비교 ---------------- */
function diaryRosterList() {
  const rows = sheet('학생명부'); if (rows.length < 2) return [];
  const h = rows[0].map(str), ni = h.findIndex(x => /이름|성명/.test(x)), no = h.findIndex(x => /번호/.test(x)), gi = h.findIndex(x => /성별/.test(x));
  if (ni < 0) return [];
  return rows.slice(1).map(r => ({ raw: str(r[ni]).trim(), no: Number(r[no]) || 0, gender: gi >= 0 ? str(r[gi]) : '' })).filter(x => x.raw && !/^(name|이름|성명)$/i.test(x.raw))
    .map(x => ({ key: x.raw, no: x.no || splitNo(x.raw).no, name: splitNo(x.raw).name, gender: x.gender }));
}
export function appRoster(app) {
  if (app === 'diary') return M.diary ? diaryRosterList() : null;
  if (app === 'praise') return M.praise ? M.praise.students.map(s => { const sp = splitNo(s.name); return { key: String(s.id), no: Number(s.num) || sp.no || 0, name: sp.name, gender: str(s.gender) }; }) : null;
  if (app === 'pf') return M.pf ? (M.pf.roster || []).map(s => ({ key: nameKey(s.name), no: Number(s.no) || 0, name: s.name, gender: '' })) : null;
  return null;
}
export const APP_NAME = { diary: '원다이어리', praise: '칭찬밭', pf: '포트폴리오' };
/**
 * 통합앱 명부와 한 앱의 명부 비교 → 줄 목록
 *  type: 'missing' (통합앱에만 있음) / 'diff' (번호·이름이 다름) / 'extra' (그 앱에만 있음)
 */
export function rosterDiff(app) {
  const A = appRoster(app); if (!A) return null;
  const used = new Set(), out = [];
  const keysOf = s => [s.name].concat(s.aliases || []).map(nameKey).filter(Boolean);
  M.roster.forEach(s => {
    const ks = keysOf(s);
    let a = A.find(x => !used.has(x) && nameKey(x.name) === nameKey(s.name)) || A.find(x => !used.has(x) && ks.includes(nameKey(x.name)));
    if (!a) { out.push({ id: 'm:' + s.id, type: 'missing', s }); return; }
    used.add(a);
    const nameDiff = nameKey(a.name) !== nameKey(s.name), noDiff = (Number(a.no) || 0) !== (Number(s.no) || 0);
    if (nameDiff || noDiff) out.push({ id: 'd:' + s.id, type: 'diff', s, a, nameDiff, noDiff });
  });
  // 이름으로 못 찾은 학생은 같은 번호의 남은 줄과 짝지음 (이름을 고친 경우 — 지우고 새로 넣지 않도록)
  out.forEach((r, i) => {
    if (r.type !== 'missing' || !Number(r.s.no)) return;
    const a = A.find(x => !used.has(x) && Number(x.no) === Number(r.s.no)); if (!a) return;
    used.add(a); out[i] = { id: 'd:' + r.s.id, type: 'diff', s: r.s, a, nameDiff: nameKey(a.name) !== nameKey(r.s.name), noDiff: false };
  });
  A.filter(a => !used.has(a)).forEach(a => out.push({ id: 'x:' + a.key, type: 'extra', a }));
  return out;
}
