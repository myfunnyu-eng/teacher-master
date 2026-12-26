/* =====================================================================
 * model.js : 학생 명부 맞추기, 학생 1명의 1년 자료 모으기, 체험용 예시 자료
 * ===================================================================== */
export const M = {
  year: 2026, settings: {}, diary: null, praise: null, pf: null,
  roster: [], drafts: {}, banks: {}, daily: {}, plans: [], curr: { units: [], chang: [], guides: {} }, loadedAt: null, errors: {}
};

export const SUBJECTS = ['국어', '도덕', '수학', '사회', '과학', '음악', '미술', '체육', '영어', '학교자율'];

/** 자료 연결 스위치 (기초데이터 → 자료 연결 지도). 끈 연결이면 false. id = '자료>쓰는 곳' */
export function flowOn(id) { const off = (M.settings && M.settings.flowsOff) || {}; return !off[id]; }
const fo = (src, ctx) => !ctx || flowOn(src + '>' + ctx);

/* 교과 평가계획 (학기·교과·단원·평가내용·성취기준·상중하 기준) — 탭으로 구분된 표를 읽음 */
export function parsePlanTsv(text) {
  const rows = String(text || '').split(/\r?\n/).map(l => l.split('\t'));
  if (!rows.length) return [];
  const h = rows[0].map(s => s.trim());
  const ix = n => h.findIndex(x => x.replace(/\s/g, '') === n);
  const c = { sem: ix('학기'), subj: ix('교과'), unit: ix('단원'), area: ix('영역'), std: ix('성취기준'), content: ix('평가내용'), type: ix('유형'), month: ix('시기'), elem: ix('평가요소'), how: ix('수업평가방법'), a: ix('상'), b: ix('중'), d: ix('하') };
  if (c.subj < 0 || c.content < 0) throw new Error('첫 줄에 "교과"와 "평가내용" 열이 있어야 합니다.');
  const g = (r, k) => c[k] >= 0 ? String(r[c[k]] || '').trim() : '';
  return rows.slice(1).filter(r => g(r, 'subj') && g(r, 'content')).map((r, i) => ({
    id: 'p' + i + '_' + (g(r, 'std').match(/\[([^\]]+)\]/) || [0, ''])[1].replace(/[^0-9A-Za-z가-힣-]/g, ''),
    sem: g(r, 'sem') || '2학기', subj: g(r, 'subj'), unit: g(r, 'unit'), area: g(r, 'area'), std: g(r, 'std'), content: g(r, 'content'),
    type: g(r, 'type'), month: g(r, 'month'), elem: g(r, 'elem'), how: g(r, 'how'), lv: { 상: g(r, 'a'), 중: g(r, 'b'), 하: g(r, 'd') }
  }));
}
export function plansFor(subj, sem) {
  if (!flowOn('t.plan>subj')) return [];
  return (M.plans || []).filter(p => p.subj === subj && (!sem || sem === '전체' || p.sem === sem));
}
/** 평어에 평가 활동이 들어갔는지 대략 확인 (평가내용의 핵심 낱말이 문장에 있는지) */
export function covered(text, item) {
  const t = String(text || '').replace(/\s/g, '');
  const words = String(item.content || '').replace(/[()×,·‘’'"]/g, ' ').split(/\s+/)
    .map(w => w.replace(/(하기|하며|하고|에서|으로|에게|을|를|이|가|의|에|와|과|은|는|로|기)$/, ''))
    .filter(w => w.length >= 2 && !/^(알고|알기|이해|자신|여러|가지|다양한|통해|활동)$/.test(w));
  if (!words.length) return true;
  const hit = words.filter(w => t.indexOf(w) >= 0).length;
  return hit >= Math.min(2, words.length);
}

/** 엑셀 활동 평어가 최종 평어에 들어갔는지 대략 확인 (활동 평어의 핵심 낱말이 2개 이상 들어 있는지) */
export function xlCovered(text, src) {
  const t = String(text || '').replace(/\s/g, '');
  const words = Array.from(new Set(String(src || '').replace(/[^가-힣A-Za-z0-9]/g, ' ').split(/\s+/)
    .map(w => w.replace(/(하기|하며|하고|하여|해서|에서|으로|에게|을|를|이|가|의|에|와|과|은|는|로|도|함|했음|하였음|있음)$/, ''))
    .filter(w => w.length >= 2 && !/^(알고|이해|자신|여러|가지|다양한|통해|활동|바르게|정확하게|정확히|생각|내용|방법|모습)$/.test(w))));
  if (!words.length) return true;
  const hit = words.filter(w => t.indexOf(w) >= 0).length;
  return hit >= Math.min(2, words.length) && hit / words.length >= 0.08;
}

/** 이름 비교용 열쇠: 번호·공백·기호를 뺌 ("3번 김철수", "03 김철수", "김철수(3)" → "김철수") */
export const nameKey = n => String(n || '').replace(/\d+\s*번/g, '').replace(/[^가-힣A-Za-z]/g, '');
/** "3번 김철수", "03.김철수" → { no: 3, name: '김철수' } */
export function splitNo(raw) {
  const v = String(raw || '').trim();
  const m = v.match(/^(\d{1,2})\s*번?\s*[.)\-:]?\s*(.+)$/) || v.match(/^(.+?)\s*\(?(\d{1,2})번?\)?$/);
  if (!m) return { no: 0, name: v };
  return /^\d/.test(v) ? { no: Number(m[1]), name: m[2].trim() } : { no: Number(m[2]), name: m[1].trim() };
}
const str = v => (v === null || v === undefined) ? '' : String(v);
const isDate = v => /^\d{4}-\d{2}-\d{2}/.test(str(v));
export function ymd(v) {
  const s = str(v).trim();
  let m = s.match(/(\d{4})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  return '';
}
export function yearRange() {
  const y = M.year;
  const own = !M.homeYear || M.homeYear === y; // 지난 학년도를 볼 때는 설정의 시작·끝 날짜를 쓰지 않음
  return { start: (own && M.settings.start) || (y + '-03-01'), end: (own && M.settings.end) || ((y + 1) + '-02-28') };
}
export function inYear(d) {
  const v = ymd(d); if (!v) return true;
  const r = yearRange(); return v >= r.start && v <= r.end;
}

/* ---------------- 명부 ---------------- */
function rosterFromDiary() {
  if (!flowOn('d.roster>roster')) return [];
  const rows = (M.diary && M.diary.sheets['학생명부']) || [];
  if (rows.length < 2) return [];
  const h = rows[0].map(str);
  const ni = h.findIndex(x => /이름|성명/.test(x)), no = h.findIndex(x => /번호/.test(x)), gi = h.findIndex(x => /성별/.test(x));
  if (ni < 0) return [];
  return rows.slice(1).filter(r => {
    const n = str(r[ni]).trim(); return n && !/^(name|names|이름|성명)$/i.test(n);
  }).map((r, i) => ({ no: Number(r[no]) || i + 1, name: str(r[ni]).trim(), gender: gi >= 0 ? str(r[gi]) : '' }));
}
function rosterFromPraise() {
  if (!M.praise || !flowOn('p.roster>roster')) return [];
  return M.praise.students.map((s, i) => { const sp = splitNo(s.name); return { no: Number(s.num) || sp.no || i + 1, name: sp.name, gender: s.gender || '' }; }).filter(s => nameKey(s.name));
}
/** 진짜 명부: 원다이어리 학생명부 + 칭찬밭 학생 (이름이 같으면 한 명). 포트폴리오 이름으로는 만들지 않음(학생이 직접 써서 제각각이라) */
export function sourceRoster() {
  // 칭찬밭이 학년도 마감(새 명부 기다림) 중이면 지난 학년도 학생이 남아 있으므로 명부 재료로 쓰지 않음
  const praiseClosed = M.praise && M.praise.link && ['waiting', 'incoming'].includes(M.praise.link.state);
  const d = rosterFromDiary().map(s => Object.assign(s, { name: splitNo(s.name).name })), p = praiseClosed ? [] : rosterFromPraise();
  let list = d.length > 45 && p.length ? p : d.slice();
  p.forEach(x => { if (!list.some(y => nameKey(y.name) === nameKey(x.name))) list.push(x); });
  const seen = new Set();
  return list.filter(s => { const k = nameKey(s.name); if (!k || seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.no - b.no);
}
export function autoRoster() {
  return sourceRoster().map((s, i) => ({ id: 's' + Date.now().toString(36) + i, no: s.no, name: s.name, gender: s.gender, aliases: [] }));
}
/** 명부에 없는 이름을 가장 그럴듯한 학생 1명에게 이어 줌. 애매하면(후보 2명 이상) 잇지 않음 */
function dist1(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false;
  return d === 1;
}
export function guessStudent(raw, roster) {
  roster = roster || M.roster;
  const k = nameKey(raw); if (k.length < 2) return null;
  const keysOf = s => [s.name].concat(s.aliases || []).map(nameKey).filter(Boolean);
  const exact = roster.filter(s => keysOf(s).includes(k)); if (exact.length) return exact.length === 1 ? exact[0] : null;
  const one = arr => arr.length === 1 ? arr[0] : null;
  const fulls = roster.map(s => ({ s, k: nameKey(s.name) }));
  const given = k.length === 3 && /[이아야]$/.test(k) ? k.slice(0, 2) : k; // "서연이" → 서연
  if (given.length === 2) { const r = one(fulls.filter(x => x.k.length === 3 && x.k.slice(1) === given)); if (r) return r.s; }
  const r1 = one(fulls.filter(x => x.k.length >= 2 && (k.includes(x.k) || (k.length >= 3 && x.k.includes(k))))); if (r1) return r1.s;
  if (k.length >= 3) { const r2 = one(fulls.filter(x => dist1(x.k, k))); if (r2) return r2.s; }
  return null;
}
/** 세 앱에 나온 이름 중 명부와 안 이어진 것을 자동으로 "다른 이름"에 붙임. 붙인 개수를 돌려줌 */
export function autoLink() {
  let n = 0; const ign = new Set((M.ignoreNames || []).map(nameKey));
  rawNames().forEach(({ name }) => {
    if (ign.has(nameKey(name)) || findStudent(name)) return;
    const s = guessStudent(name); if (!s) return;
    s.aliases = (s.aliases || []).concat(name); n++;
  });
  return n;
}
function rawNames() {
  const out = [];
  const add = (src, n) => { const v = str(n).trim(); if (v && !out.some(o => o.src === src && nameKey(o.name) === nameKey(v))) out.push({ src, name: v }); };
  if (M.praise && flowOn('p.roster>roster')) M.praise.students.forEach(s => add('칭찬밭', s.name));
  if (M.pf && flowOn('f.names>roster')) M.pf.works.filter(w => inYear(w.date)).forEach(w => add('포트폴리오', w.name));
  if (M.diary) (M.diary.sheets['관찰일지_DB'] || []).slice(1).forEach(r => str(r[1]).split(',').forEach(n => add('원다이어리 관찰일지', n)));
  return out;
}
export function matcher(st) {
  const keys = new Set([st.name].concat(st.aliases || []).map(nameKey).filter(Boolean));
  return n => keys.has(nameKey(n));
}
export function findStudent(name) {
  const k = nameKey(name); if (!k) return null;
  return M.roster.find(s => [s.name].concat(s.aliases || []).some(x => nameKey(x) === k)) || null;
}
/** 다른 앱에 있는데 명부와 이어지지 않은 이름들 */
export function unmatchedNames() {
  const ign = new Set((M.ignoreNames || []).map(nameKey));
  return rawNames().filter(o => !findStudent(o.name) && !ign.has(nameKey(o.name))).map(o => Object.assign(o, {
    count: o.src === '포트폴리오' && M.pf ? M.pf.works.filter(w => inYear(w.date) && nameKey(w.name) === nameKey(o.name)).length : 0 }));
}

/* ---------------- 원다이어리 표 ---------------- */
function sheet(name) { return (M.diary && M.diary.sheets[name]) || []; }
export function schoolEvents() {
  return sheet('학교행사').filter(r => isDate(r[0])).map((r, i) => ({ id: 'e' + (str(r[6]) || i).replace(/[^A-Za-z0-9]/g, '').slice(-16) + i, date: ymd(r[0]), title: str(r[1]).trim(), category: str(r[4]).trim() }))
    .filter(e => e.title && inYear(e.date)).sort((a, b) => a.date.localeCompare(b.date));
}
/** 날짜별 수업 내용: 원다이어리 주간/일일기록 + 알림장의 "#오늘은..." 부분 (과목 이름은 교과 이름으로 맞춤) */
const SUBJ_ALIAS = { 자율: '학교자율', 학교자율시간: '학교자율', 학자: '학교자율' };
function subjName(n) { const k = String(n || '').replace(/[\s\d교시.()]/g, ''); return SUBJ_ALIAS[k] || k; }
/** 행사 날(과 전날) 알림장에서 그 행사 이야기가 나오는 줄 (개별 학생 안내 칸은 쓰지 않음) */
const GENERIC = /^(행사|교육|활동|운영|실시|학교|학년|학급|전교생|체험|의날|날|주간|안내|참여|프로그램)$/;
export function noticeFor(e) {
  if (!flowOn('d.notice>chang')) return [];
  if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.date || ''))) return [];
  const kws = String(e.title || '').replace(/[()\[\]·,:\-–]/g, ' ').split(/\s+/).map(w => w.replace(/(의|을|를|과|와|및)$/, '')).filter(w => w.length >= 2 && !GENERIC.test(w));
  if (!kws.length) return [];
  const prev = (() => { const [y, m, dd] = e.date.split('-').map(Number), d = new Date(y, m - 1, dd - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
  const out = [];
  sheet('알림장_DB').slice(1).forEach(r => {
    const d = ymd(r[0]); if (d !== e.date && d !== prev) return;
    [r[5], r[7], r[8]].forEach(c => str(c).split(/\r?\n/).forEach(l => {
      l = l.replace(/^[#\-•·*\d.)\s]+/, '').trim();
      if (l.length >= 6 && kws.some(k => l.indexOf(k) >= 0) && !out.includes(l)) out.push(l);
    }));
  });
  return out.slice(0, 4);
}
export function lessonsBySubject(ctx) {
  const out = {}, seen = new Set();
  const add = (date, subj, text) => {
    subj = subjName(subj); text = str(text).trim(); if (!date || !subj || !text) return;
    const k = date + subj + text.replace(/\s/g, ''); if (seen.has(k)) return; seen.add(k);
    (out[subj] = out[subj] || []).push({ date, text });
  };
  if (fo('d.lessons', ctx)) sheet('주간/일일기록_DB').slice(1).forEach(r => { if (inYear(r[0])) add(ymd(r[0]), r[2], r[3]); });
  if (fo('d.notice', ctx)) sheet('알림장_DB').slice(1).forEach(r => {
    if (!inYear(r[0])) return;
    const d = ymd(r[0]), lines = str(r[8]).split(/\r?\n/);
    const i = lines.findIndex(l => /^#\s*오늘은/.test(l.trim())); if (i < 0) return;
    for (let j = i + 1; j < lines.length; j++) {
      const l = lines[j].trim(); if (/^#/.test(l)) break;
      const m = l.match(/^-\s*([^:：]{1,12})[:：]\s*(.+)$/); if (m) add(d, m[1], m[2]);
    }
  });
  Object.values(out).forEach(a => a.sort((x, y) => x.date.localeCompare(y.date)));
  return out;
}

/* ---------------- 전입생 ---------------- */
/** 학년도 안의 월 순서 (3월=3 … 12월=12, 1월=13, 2월=14) */
export const monthOrder = m => (Number(m) < 3 ? Number(m) + 12 : Number(m));
function memoDate(text, fallback) {
  const t = str(text);
  let m = t.match(/(\d{4})[.\-/년]\s*(\d{1,2})[.\-/월]\s*(\d{1,2})/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  m = t.match(/(\d{1,2})\s*[.월/]\s*(\d{1,2})\s*일?/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12 && Number(m[2]) >= 1 && Number(m[2]) <= 31) {
    const y = Number(m[1]) < 3 ? M.year + 1 : M.year;
    return y + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
  }
  return fallback;
}
/** 교무메모에서 "전입"과 학생 이름이 함께 있는 메모를 찾아 전입일을 추정 */
export function memoTransfer(st) {
  if (!flowOn('d.memo>roster')) return null;
  const names = [st.name].concat(st.aliases || []).map(n => str(n).trim()).filter(n => n.length >= 2);
  const given = nameKey(st.name).length === 3 ? nameKey(st.name).slice(1) : '';
  for (const r of sheet('교무메모_DB').slice(1)) {
    const t = str(r[1]); if (!/전입|전학\s*(옴|왔|온)/.test(t)) continue;
    const hit = names.some(n => t.includes(n)) || (given && t.includes(given) && Math.abs(t.indexOf(given) - t.search(/전입/)) < 20);
    if (!hit) continue;
    const date = memoDate(t, ymd(r[0]));
    if (date && inYear(date)) return { date, memo: t.slice(0, 80) };
  }
  return null;
}
/** 전입일: 명부에 직접 넣은 날짜가 먼저, 없으면 교무메모 */
export function transferOf(st) {
  if (st.transferIn) return { date: st.transferIn, src: '명부' };
  const m = memoTransfer(st); return m ? { date: m.date, src: '교무메모', memo: m.memo } : null;
}
/** 평가계획 시기("10월", "9~10월", "10.14.")가 전입일보다 앞서는지 */
export function beforeTransfer(when, tdate) {
  if (!tdate || !when) return false;
  const nums = (str(when).match(/\d{1,2}(?=\s*[월.~\-]|$)/g) || []).map(Number).filter(n => n >= 1 && n <= 12);
  if (!nums.length) return false;
  return Math.max(...nums.map(monthOrder)) < monthOrder(Number(tdate.slice(5, 7)));
}
export function attendanceOf(st, ctx) {
  if (!fo('d.att', ctx)) return [];
  const m = matcher(st);
  return sheet('출결_DB').slice(1).filter(r => m(r[1]) && inYear(r[0])).map(r => ({
    date: ymd(r[0]), end: ymd(r[6]) || ymd(r[0]), status: str(r[2]).trim(), reason: str(r[3]).trim(), days: Number(r[7]) || 1
  }));
}
export function absentOn(st, date) {
  return attendanceOf(st, 'chang').some(a => /결석/.test(a.status) && date >= a.date && date <= a.end);
}

/* ---------------- 칭찬밭 ---------------- */
export function praiseOf(st) {
  if (!M.praise) return null;
  const m = matcher(st);
  return M.praise.students.find(p => m(p.name)) || null;
}

/* 칭찬밭의 요일 체크 칸(morningDailyCheck 등)과 speechCount·angelCount·homeworkCheck는 날마다·주마다 비워지므로 누적은 날짜가 남는 기록으로 셈 */
function missionDays(p, cat) { return new Set((p.missionHistory || []).filter(h => h && h.category === cat && ymd(h.date) && inYear(h.date)).map(h => ymd(h.date))); }
/** 1년 동안 한 날 n / 반에서 그 활동을 확인한 날 t (전입 앞·결석한 날 제외) */
function yearDays(st, p, cat) {
  const T = transferOf(st), att = attendanceOf(st).filter(a => /결석/.test(a.status)), all = new Set();
  M.praise.students.forEach(s => missionDays(s, cat).forEach(d => all.add(d)));
  const here = Array.from(all).filter(d => !(T && d < T.date) && !att.some(a => d >= a.date && d <= a.end)), mine = missionDays(p, cat);
  return { n: here.filter(d => mine.has(d)).length, t: here.length };
}
/** 1년 발표 횟수. 횟수(speechLog)를 남기기 전의 날은 점수 기록으로 짐작한 최소 횟수라 min = true */
function yearSpeech(p) {
  const days = {}, log = p.speechLog || {}; let min = false;
  (p.missionHistory || []).forEach(h => { if (h && h.category === '발표 칭찬' && ymd(h.date) && inYear(h.date)) days[ymd(h.date)] = Math.max(days[ymd(h.date)] || 0, /3회째/.test(h.title) ? 3 : 1); });
  Object.keys(days).forEach(d => { if (log[d] === undefined) min = true; });
  Object.keys(log).forEach(d => { if (inYear(d)) days[d] = Number(log[d]) || 0; });
  return { n: Object.keys(days).reduce((a, d) => a + days[d], 0), min };
}

/* ---------------- 앞뒤 시기 비교 (행동발달 평어의 "긍정적 변화" 근거) ---------------- */
const isFirstSem = d => { const m = Number(ymd(d).slice(5, 7)); return m >= 3 && m <= 8; };
const monthSpan = ds => { const a = Number(ds[0].slice(5, 7)), b = Number(ds[ds.length - 1].slice(5, 7)); return a === b ? a + '월' : a + '~' + b + '월'; };
/** 날짜들을 앞 시기·뒤 시기로 나눔. 1·2학기로 나누되, 한쪽이 min개보다 적으면(전입, 늦게 시작한 기록) 날짜 가운데에서 나눔. 못 나누면 null */
export function splitDates(dates, min) {
  min = min || 1;
  const ds = Array.from(new Set(dates.map(ymd).filter(Boolean))).sort();
  let a = ds.filter(isFirstSem), b = ds.filter(d => !isFirstSem(d));
  if (a.length < min || b.length < min) { const h = Math.floor(ds.length / 2); a = ds.slice(0, h); b = ds.slice(h); }
  if (a.length < min || b.length < min) return null;
  return { a, b, cut: b[0], la: monthSpan(a), lb: monthSpan(b) };
}
/* 레드카드 항목별 앞뒤 비교. 두 시기의 길이가 다르므로 '수업일 20일(한 달)에 몇 번'으로 바꿔 견줌 */
const RED_MIN_DAYS = 15;
const redList = s => (s.redCardReasons || []).filter(r => r && ymd(r.date) && inYear(r.date)).map(r => ({ date: ymd(r.date), reason: str(r.reason || r.text).replace(/\s+/g, ' ').trim() || '(항목 없음)' }));
let redCache = null;
function redBase() {
  if (redCache && redCache.src === M.praise && redCache.year === M.year) return redCache;
  const days = new Set(), reds = new Set(), put = (set, l) => (l || []).forEach(r => { const d = r && ymd(r.date); if (d && inYear(d)) set.add(d); });
  // 칭찬밭에 무엇이든 기록된 날 = 칭찬밭을 쓴 날
  M.praise.students.forEach(s => { put(days, s.missionHistory); put(days, s.angelReasons); put(days, s.redCardReasons); put(reds, s.redCardReasons); });
  return (redCache = { src: M.praise, year: M.year, days: Array.from(days).sort(), reds: Array.from(reds).sort() });
}
/** { ok, why, la, lb, da, db, a, b, rows:[{ reason, a, b, ra, rb, trend, months }] } — trend: down 줄어듦 / up 늘어남 / same 비슷함 / few 횟수가 적음 / '' 아직 견줄 수 없음 */
export function redStats(st) {
  const p = M.praise ? praiseOf(st) : null; if (!p) return null;
  const T = transferOf(st), att = attendanceOf(st).filter(a => /결석/.test(a.status)), B = redBase();
  const here = d => !(T && d < T.date) && !att.some(a => d >= a.date && d <= a.end);
  const list = redList(p), S = splitDates(B.days.filter(here), RED_MIN_DAYS), R = { ok: false, why: '', total: list.length, rows: [] };
  if (!S) R.why = '칭찬밭을 쓴 날이 앞뒤 각각 ' + RED_MIN_DAYS + '일이 되면 늘고 줄어든 것을 알려 줍니다.';
  else if (!B.reds.some(d => d < S.cut) || !B.reds.some(d => d >= S.cut)) R.why = '반 전체에서 레드카드를 쓴 기록이 한쪽 시기에만 있어, 늘거나 줄었다고 볼 수 없습니다.';
  else R.ok = true;
  if (S) Object.assign(R, { la: S.la, lb: S.lb, da: S.a.length, db: S.b.length });
  const by = {}; list.forEach(r => (by[r.reason] = by[r.reason] || []).push(r.date));
  const row = (reason, ds) => {
    const months = {}; ds.slice().sort().forEach(d => { const m = Number(d.slice(5, 7)) + '월'; months[m] = (months[m] || 0) + 1; });
    const a = S ? ds.filter(d => d < S.cut).length : 0, b = S ? ds.length - a : 0;
    const ra = S ? a / S.a.length * 20 : 0, rb = S ? b / S.b.length * 20 : 0;
    const trend = !R.ok ? '' : a >= 2 && a - b >= 2 && rb <= ra * 0.6 ? 'down' : b >= 2 && b - a >= 2 && ra <= rb * 0.6 ? 'up' : ds.length < 3 ? 'few' : 'same';
    return { reason, n: ds.length, a, b, ra, rb, trend, months: Object.keys(months).map(m => m + ' ' + months[m]).join(' · ') };
  };
  R.rows = Object.keys(by).map(k => row(k, by[k])).sort((x, y) => y.n - x.n);
  R.all = row('모두', list.map(r => r.date));
  return R;
}

const GROW_LABEL = { '아침활동': '아침 활동을 해낸 날', '1인 1역': '1인 1역을 해낸 날', '숙제': '과제를 해 온 날', '발표 칭찬': '발표로 칭찬받은 날', '잔반 ZERO': '급식을 남기지 않은 날' };
/** 앞뒤 시기를 비교해 나아진 점과 한결같이 잘한 점만 돌려줌. 줄어든 것은 근거로 쓰지 않음 */
function growthOf(st, E, on) {
  const out = [], T = transferOf(st), pc = r => Math.round(r * 100) + '%';
  const here = d => !(T && d < T.date) && !attendanceOf(st).some(a => /결석/.test(a.status) && d >= a.date && d <= a.end);
  const p = M.praise ? praiseOf(st) : null;
  // ver2에서 새로 만든 미션은 data.js가 구분을 '미션 「이름」'으로 바꿔 둠
  const own = p ? Array.from(new Set((p.missionHistory || []).map(h => h && h.category).filter(c => /^미션 「/.test(c || '')))) : [], label = c => GROW_LABEL[c] || c.slice(3) + ' 미션을 해낸 날';
  if (p) Object.keys(GROW_LABEL).concat(own).forEach(cat => {
    if (!on(cat === '1인 1역' ? 'p.roles' : 'p.missions')) return;
    const daysOf = s => (s.missionHistory || []).filter(h => h && h.category === cat && ymd(h.date) && inYear(h.date)).map(h => ymd(h.date));
    // 반에서 한 명이라도 기록된 날 = 그 활동을 확인한 날. 결석한 날과 전입 앞은 뺌
    const cls = Array.from(new Set([].concat(...M.praise.students.map(daysOf)))).filter(here), S = splitDates(cls, 5);
    if (!S) return;
    const mine = new Set(daysOf(p)), hit = ds => ds.filter(d => mine.has(d)).length;
    const na = hit(S.a), nb = hit(S.b), ra = na / S.a.length, rb = nb / S.b.length;
    const line = '칭찬밭 ' + label(cat) + ': ' + S.la + ' ' + S.a.length + '일 중 ' + na + '일(' + pc(ra) + ') → ' + S.lb + ' ' + S.b.length + '일 중 ' + nb + '일(' + pc(rb) + ')';
    const id = 'g:' + cat.replace(/\s/g, '');
    if (rb - ra >= 0.15 && (rb - ra) * S.b.length >= 2 && nb >= 3) out.push({ id, text: line + ' · 늘어남' });
    else if (ra >= 0.9 && rb >= 0.9) out.push({ id, text: line + ' · 한결같음' });
  });
  // 레드카드는 줄어든 항목만 평어 근거로. 늘어난 항목은 학생 기록(상담용) 화면에만 나옴
  const RS = on('p.red') ? redStats(st) : null;
  if (RS && RS.ok) RS.rows.filter(r => r.trend === 'down').forEach(r => out.push({ id: 'g:red:' + r.reason.replace(/[()\s]/g, ''), red: true, sensitive: COUNSEL_SENSITIVE.test(r.reason),
    text: '선생님이 "' + r.reason + '" 때문에 지도한 횟수: ' + RS.la + ' ' + r.a + '번 → ' + RS.lb + ' ' + r.b + '번 · 스스로 나아짐' }));
  const W = E.works.filter(w => ymd(w.date)), S = splitDates(W.map(w => w.date), 2);
  if (S) {
    const avg = (ws, f) => ws.reduce((n, w) => n + f(w), 0) / ws.length;
    const A = W.filter(w => ymd(w.date) < S.cut), B = W.filter(w => ymd(w.date) >= S.cut);
    const ca = avg(A, w => str(w.comment).trim().length), cb = avg(B, w => str(w.comment).trim().length);
    if (cb >= 20 && cb >= ca * 1.4) out.push({ id: 'g:comment', text: '포트폴리오에 스스로 쓴 소감 길이: ' + S.la + ' 평균 ' + Math.round(ca) + '자 → ' + S.lb + ' 평균 ' + Math.round(cb) + '자 · 자세해짐' });
    const fa = avg(A, w => w.compliments.length), fb = avg(B, w => w.compliments.length);
    if (fb - fa >= 1) out.push({ id: 'g:friends', text: '포트폴리오에서 친구들에게 받은 칭찬: ' + S.la + ' 작품마다 ' + fa.toFixed(1) + '개 → ' + S.lb + ' ' + fb.toFixed(1) + '개 · 늘어남' });
  }
  return out;
}

/* ---------------- 학생 1명의 1년 자료 ---------------- */
export function collect(st, ctx) {
  const m = matcher(st), on = k => fo(k, ctx);
  const E = { obs: [], att: attendanceOf(st, ctx), uni: [], aiOld: null, p: null, works: [], ev: [] };
  if (on('d.obs')) sheet('관찰일지_DB').slice(1).forEach((r, i) => {
    const who = str(r[1]).split(',').map(x => x.trim());
    if (who.some(m) && inYear(r[0])) E.obs.push({ id: 'o:' + (str(r[3]) || i), date: ymd(r[0]), text: str(r[2]).trim(), group: who.length > 1 });
  });
  let uniHeads = {}; try { uniHeads = JSON.parse((M.diary && M.diary.settings.hk_uni_headers) || '{}') || {}; } catch (e) {}
  if (on('d.uni')) sheet('범용기록_DB').slice(1).forEach((r, i) => {
    if (!m(r[4])) return;
    const topic = str(r[2]).trim(), hs = uniHeads[topic] || [], parts = [];
    for (let c = 0; c < 20; c++) { const v = str(r[6 + c]).trim(); if (v) parts.push((str(hs[c]).trim() || '칸' + (c + 1)) + ': ' + v); }
    const note = str(r[26]).trim(); if (note) parts.push('비고: ' + note);
    const done = /^(O|TRUE|1|V|✔|✓|ㅇ)$/i.test(str(r[5]).trim());
    E.uni.push({ id: 'u:' + i, date: ymd(r[0]) || ymd(r[1]), topic, text: '[' + topic + '] ' + (done ? '완료' : '미완료') + (parts.length ? ' / ' + parts.join(' / ') : '') });
  });
  const ai = sheet('AI평가_DB'); let heads = [];
  try { heads = JSON.parse((M.diary && M.diary.settings.hk_ai_headers) || '[]') || []; } catch (e) {}
  const ar = on('d.ai') ? ai.slice(1).find(r => m(r[0])) : null;
  if (ar) {
    const ops = []; for (let k = 1; k <= 10; k++) { const t = str(ar[k]).trim(); if (t) ops.push({ id: 'op:' + k, label: str(heads[k - 1]).trim() || ('의견' + k), text: t }); }
    E.aiOld = { ops, text: str(ar[11]).trim() };
  }
  const p = ['p.angel', 'p.roles', 'p.missions', 'p.red'].some(on) ? praiseOf(st) : null;
  if (p) {
    const cfg = (M.praise && M.praise.config) || {};
    const angel = !on('p.angel') ? [] : (p.angelReasons || []).filter(a => inYear(a.date)).map((a, i) => ({ id: 'a:' + (a.id || i), date: ymd(a.date), text: str(a.reason) + (a.note ? ' (' + a.note + ')' : '') }));
    const red = !on('p.red') ? [] : (p.redCardReasons || []).filter(a => a && inYear(a.date)).map((a, i) => ({ id: 'r:' + (a.id || i), date: ymd(a.date), text: str(a.reason || a.text || a) + (a.note ? ' (' + a.note + ')' : '') }));
    const mis = {}, onM = on('p.missions'); (onM ? p.missionHistory || [] : []).filter(x => inYear(x.date)).forEach(x => { const k = str(x.category || '미션'); (mis[k] = mis[k] || []).push(str(x.title)); });
    const roles = [], onR = on('p.roles'); (onR ? p.roleLog || [] : []).forEach((r, i) => { if (r.role) roles.push({ id: 'role:' + i, text: r.role + (r.from ? ' (' + r.from + (r.to ? '~' + r.to : '~') + ')' : '') }); });
    (onR ? [p.assignedRole1, p.assignedRole2] : []).forEach((r, i) => { if (r && !roles.some(x => x.text.indexOf(r) === 0)) roles.push({ id: 'role:now' + i, text: r + ' (현재)' }); });
    const none = { n: 0, t: 0 }, sp = onM ? yearSpeech(p) : { n: 0, min: false };
    E.p = {
      angel, red, roles,
      missions: Object.keys(mis).map(k => ({ id: 'm:' + k, text: k + ' ' + mis[k].length + '회' + (mis[k].length ? ' (예: ' + Array.from(new Set(mis[k])).slice(0, 3).join(', ') + ')' : '') })),
      speech: sp.n, speechMin: sp.min, angelCount: angel.length, points: onM ? Number(p.accumulatedPoints) || 0 : 0,
      morning: onM ? yearDays(st, p, '아침활동') : none, roleCheck: onR ? yearDays(st, p, '1인 1역') : none, zero: onM ? yearDays(st, p, '잔반 ZERO') : none,
      homework: onM ? yearDays(st, p, '숙제') : none
    };
  }
  E.daily = [];
  if (on('t.daily')) Object.keys(M.daily || {}).sort().forEach(d => ((M.daily[d] || {}).items || []).forEach(it => { if (it.sid === st.id && it.on !== false && inYear(d)) E.daily.push(Object.assign({ date: d }, it)); }));
  E.counsel = !on('t.counsel') ? [] : counselItems(((M.drafts || {})[st.id] || {}).counsel);
  if (M.pf && on('f.works')) E.works = M.pf.works.filter(w => m(w.name) && inYear(w.date || (w.createdAt && new Date(w.createdAt).toISOString()))).sort((a, b) => str(a.date).localeCompare(str(b.date)));
  if (!on('f.evals')) E.works = E.works.map(w => Object.assign({}, w, { eval: '' }));
  E.grow = ctx === 'haeng' ? growthOf(st, E, on) : [];
  E.redStat = ctx === 'record' && on('p.red') ? redStats(st) : null;
  return E;
}

/** 상담 기록 나누기: 붙여 넣은 글을 학생별로. 줄 앞쪽(번호·기호 뒤)에 학생 이름이 나오면 그 학생 부분이 시작됨 */
export function splitCounsel(text) {
  const names = [];
  M.roster.forEach(s => [s.name].concat(s.aliases || []).forEach(n => { n = str(n).trim(); if (n.length >= 2) names.push({ n, s }); if (n.length === 3 && n === s.name) names.push({ n: n.slice(1), s, given: true }); }));
  names.sort((a, b) => b.n.length - a.n.length);
  const out = {}, skipped = [];
  let cur = null;
  str(text).replace(/\r/g, '').split('\n').forEach(raw => {
    const line = raw.replace(/\s+/g, ' ').trim(); if (!line) return;
    const head = line.replace(/^[\s\-•·*▶►■□○●◆◇※>#]*(\(?\d{1,2}[.)번]?\)?\s*)?/, '');
    let hit = null, rest = '';
    for (const x of names) {
      if (!head.startsWith(x.n)) continue;
      const after = head.slice(x.n.length);
      if (x.given ? /^(이|이는|이가|이의)?([^가-힣]|$)/.test(after) : /^([^가-힣]|$|\s|학생|\()/.test(after) || /^(이|은|는|이는|이가)[\s:,]/.test(after)) { hit = x.s; rest = after.replace(/^(학생|이는|이가|이의|이|은|는)?[\s:：|,.)\]-]*/, '').replace(/^\(?[^)]{0,6}\)\s*/, m => /\d|남|여/.test(m) ? '' : m).trim(); break; }
    }
    if (hit) { cur = hit; out[cur.id] = out[cur.id] || []; if (rest) out[cur.id].push(rest); return; }
    if (cur) out[cur.id].push(line); else skipped.push(line);
  });
  return { by: out, skipped };
}
const COUNSEL_SENSITIVE = /가정|가족|부모|엄마|아빠|어머니|아버지|할머니|할아버지|이혼|별거|재혼|형편|경제|병원|치료|진단|약을|복용|ADHD|adhd|우울|불안|상담센터|wee|Wee|위클래스|학폭|폭력|따돌림|괴롭|싸움|다툼|갈등|욕설|거짓말|도벽|훔|자해|신고|민원|성적이 낮|부진|기초학력/;
/** 상담 기록 한 학생 글 → 근거 항목(한 줄 = 한 항목) */
export function counselItems(c) {
  if (!c || !str(c.text).trim()) return [];
  return str(c.text).split(/\n+/).map(l => l.replace(/^[\s\-•·*▶►■□○●◆◇※>]+/, '').trim()).filter(l => l.length >= 4).map((l, i) => ({ id: 'c:' + i, kind: '상담 기록', date: c.label || '', text: l, on: !COUNSEL_SENSITIVE.test(l), w: 2, sensitive: COUNSEL_SENSITIVE.test(l) }));
}

/**
 * 기록이 더 필요한 학생 (학기 중에 미리 알리기). 관찰일지 · 칭찬 · 하루 기록처럼 선생님이 글로 남긴 것만 셈.
 *  none: 하나도 없음 / few: 다른 학생의 절반보다 적음 / old: 반에 기록이 쌓인 날이 12일 넘게 지나도록 새 기록이 없음
 *  방학에는 반 전체 기록이 멈추므로 날짜가 아니라 '반에 기록이 있던 날'로 잼. 전입생은 전입한 뒤의 날수로 견줌
 */
export function recordGaps() {
  const rows = M.roster.map(st => {
    const E = collect(st), T = transferOf(st);
    const by = { obs: E.obs.map(x => x.date), angel: E.p ? E.p.angel.map(x => x.date) : [], daily: E.daily.map(x => x.date) };
    return { st, obs: by.obs.length, angel: by.angel.length, daily: by.daily.length, dates: [].concat(by.obs, by.angel, by.daily).filter(Boolean).sort(), from: T ? T.date : '' };
  });
  const days = Array.from(new Set([].concat(...rows.map(r => r.dates)))).sort(), out = { ready: days.length >= 10, days: days.length, median: 0, rows: [] };
  if (!out.ready) return out;
  rows.forEach(r => { r.n = r.dates.length; r.days = days.filter(d => d >= r.from).length; r.last = r.dates[r.n - 1] || ''; r.quiet = days.filter(d => d > r.last && d >= r.from).length; });
  const rate = rows.filter(r => r.days >= 5).map(r => r.n / r.days).sort((a, b) => a - b), med = rate.length ? rate[Math.floor(rate.length / 2)] : 0;
  out.median = Math.round(med * days.length);
  rows.forEach(r => {
    const want = med * r.days;
    r.why = r.days < 5 ? '' : !r.n ? 'none' : r.n < want / 2 && want - r.n >= 2 ? 'few' : r.quiet >= 12 ? 'old' : '';
    if (r.why) out.rows.push(r);
  });
  const o = { none: 0, few: 1, old: 2 }; out.rows.sort((a, b) => o[a.why] - o[b.why] || a.n - b.n || a.st.no - b.st.no);
  return out;
}

/** 행동발달 평어 근거 목록 (id, 종류, 날짜, 내용, 기본 포함 여부) */
export function evidenceList(E) {
  const L = [];
  (E.grow || []).forEach(g => L.push({ id: g.id, kind: '앞뒤 비교', text: g.text, on: !g.sensitive, w: 2, sensitive: !!g.sensitive }));
  if (E.aiOld) E.aiOld.ops.forEach(o => L.push({ id: o.id, kind: '교사 의견', text: o.label + ': ' + o.text, on: true, w: 3 }));
  if (E.aiOld && E.aiOld.text) L.push({ id: 'aiold', kind: '원다이어리 평어 초안', text: E.aiOld.text, on: true, w: 3 });
  E.obs.forEach(o => L.push({ id: o.id, kind: o.group ? '관찰(모둠)' : '관찰일지', date: o.date, text: o.text, on: true, w: 2 }));
  if (E.p) {
    E.p.angel.forEach(a => L.push({ id: a.id, kind: '칭찬', date: a.date, text: a.text, on: true, w: 1 }));
    E.p.roles.forEach(r => L.push({ id: r.id, kind: '1인1역', text: r.text, on: true, w: 1 }));
    E.p.missions.forEach(x => L.push({ id: x.id, kind: '미션', text: x.text, on: true, w: 1 }));
    const st = [];
    if (E.p.speech) st.push('발표 ' + E.p.speech + '회' + (E.p.speechMin ? ' 이상' : ''));
    if (E.p.morning.t) st.push('아침 활동 ' + E.p.morning.n + '/' + E.p.morning.t + '일');
    if (E.p.roleCheck.t) st.push('역할 수행 확인 ' + E.p.roleCheck.n + '/' + E.p.roleCheck.t + '일');
    if (E.p.homework.t) st.push('과제 확인 ' + E.p.homework.n + '/' + E.p.homework.t + '일');
    if (E.p.zero.t) st.push('제로웨이스트 ' + E.p.zero.n + '/' + E.p.zero.t + '일');
    if (st.length) L.push({ id: 'stat', kind: '누적 기록', text: '1년 동안 ' + st.join(', '), on: true, w: 1 });
    E.p.red.forEach(a => L.push({ id: a.id, kind: '지도 기록', date: a.date, text: a.text, on: false, w: 1, sensitive: true }));
  }
  (E.daily || []).forEach(d => L.push({ id: 'd:' + d.id, kind: d.kind === '지도' ? '지도 기록' : '하루 기록', date: d.date, text: (d.kind === '관찰' ? '' : '[' + d.kind + '] ') + (d.sit ? d.sit + ': ' : '') + d.text, on: d.kind !== '지도', w: d.kind === '칭찬' ? 2 : 1, sensitive: d.kind === '지도' }));
  (E.counsel || []).forEach(c => L.push(c));
  E.uni.forEach(u => L.push({ id: u.id, kind: '체크리스트', date: u.date, text: u.text, on: true, w: 1 }));
  E.works.forEach(w => {
    const c = w.compliments.length ? ' / 친구 칭찬 ' + w.compliments.length + '개' : '';
    L.push({ id: 'w:' + w.id, kind: '작품', date: w.date, text: '[' + (w.subject || '수업') + '] ' + w.title + (w.comment ? ' — 소감: ' + w.comment.slice(0, 120) : '') + (w.eval ? ' — 교사 평: ' + w.eval.slice(0, 150) : '') + c, on: false, w: 1 });
  });
  const abs = E.att.filter(a => /결석/.test(a.status)).reduce((n, a) => n + a.days, 0);
  const late = E.att.filter(a => /지각|조퇴|결과/.test(a.status)).length;
  L.push({ id: 'att', kind: '출결', text: abs || late ? '결석 ' + abs + '일, 지각·조퇴·결과 ' + late + '회 (사유는 AI에 보내지 않음)' : '결석·지각 없이 성실하게 출석함', on: false, w: 1, sensitive: !!(abs || late) });
  return L;
}

/* ---------------- 체험 모드 예시 자료 (가상의 학생) ---------------- */
export function demoData() {
  const names = ['김하람', '이도윤', '박서연', '최지호', '정다온', '강민준', '윤채아', '한겨레'];
  const y = M.year, d = (m, dd) => (m < 3 ? y + 1 : y) + '-' + String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  const events = [[3, 4, '입학식 및 시업식', '학교'], [3, 20, '학급 임원 선거', '자치'], [4, 16, '과학의 날 행사', '학교'], [4, 21, '장애이해교육', '학교'],
    [5, 8, '어버이날 감사 편지 쓰기', '학급'], [5, 27, '현장체험학습(생태공원)', '학교'], [6, 5, '환경의 날 캠페인', '학교'], [7, 10, '진로 탐색: 직업 체험의 날', '진로'],
    [9, 12, '화재 대피 훈련', '안전'], [10, 9, '한글날 우리말 사랑 행사', '학교'], [10, 24, '동아리 발표회', '동아리'], [11, 14, '진로 꿈 발표회', '진로'], [12, 3, '독서 골든벨', '학교']];
  const obsT = ['모둠 활동에서 친구들의 의견을 끝까지 듣고 정리하여 발표함', '쉬는 시간에 혼자 있는 친구에게 먼저 다가가 함께 놀이를 제안함',
    '수학 문제를 끝까지 포기하지 않고 여러 방법으로 풀어 봄', '교실 바닥의 쓰레기를 스스로 주워 정리함', '토의 시간에 근거를 들어 자신의 생각을 말함',
    '친구와 다툰 뒤 먼저 사과하고 화해함', '맡은 역할(우유 당번)을 한 번도 빠짐없이 수행함', '발표할 때 목소리가 작아 자신감을 북돋아 줌'];
  const sheets = {
    '학생명부': [['학년', '반', '번호', '이름', '성별']].concat(names.map((n, i) => [3, 1, i + 1, n, i % 2 ? '남' : '여'])),
    '관찰일지_DB': [['날짜', '학생명', '관찰내용', 'ID']],
    '출결_DB': [['시작일', '학생명', '상태', '사유', '증빙서류', 'ID', '종료일', '결석일수'], [d(5, 27), names[3], '질병결석', '감기', 'O', 'a1', d(5, 27), 1], [d(10, 24), names[6], '질병결석', '장염', 'O', 'a2', d(10, 25), 2]],
    '학교행사': events.map((e, i) => [d(e[0], e[1]), e[2], '', '', e[3], '웹앱등록', 'ev' + i, 'O']),
    'AI평가_DB': [['학생명', '의견1', '의견2', '의견3', '의견4', '의견5', '의견6', '의견7', '의견8', '의견9', '의견10', '평어', '수정일']],
    '주간/일일기록_DB': [['날짜', '교시', '과목', '내용', 'ID']],
    '알림장_DB': [['Date', '숙제1', '숙제2', '숙제3', '준비물', '안내', '해당학생안내', '기타안내', '최종알림장'],
      [d(6, 4), '', '', '', '재활용품', '내일은 환경의 날 캠페인이 있어요. 모둠별로 캠페인 구호를 정해 오세요.', '', '', ''],
      [d(6, 5), '', '', '', '', '', '', '', '# 오늘은\n- 창체: 환경의 날 캠페인 - 모둠별 구호 피켓을 만들어 복도에서 분리배출을 홍보함\n- 환경의 날 다짐: 일회용품 줄이기 약속을 쓰고 교실 게시판에 붙임\n- 동아리: 모둠별로 그림책 장면을 나누어 수채 물감으로 그림'],
      [d(11, 13), '', '', '', '', '내일 진로 꿈 발표회가 있어요. 내 꿈을 소개하는 그림 카드를 완성해 오세요.', '', '', '']],
    '설정_DB': [['키', '값', '수정일'], ['hk_ai_headers', JSON.stringify(['학습 태도', '교우 관계', '성장한 점']), '']],
    '범용기록_DB': [['날짜', '구분', '체크리스트', '', '학생명', '체크']]
  };
  let oid = 0;
  names.forEach((n, i) => {
    for (let k = 0; k < 4; k++) sheets['관찰일지_DB'].push([d(3 + ((i + k * 2) % 9), 5 + k * 5), n, obsT[(i + k) % obsT.length], 'ob' + (oid++)]);
    if (i < 6) sheets['AI평가_DB'].push([n, ['수업 시간에 집중하며 질문이 많음', '차분하게 과제를 끝까지 해냄', '호기심이 많고 실험을 좋아함'][i % 3], ['친구를 잘 돕고 배려함', '여러 친구와 두루 어울림', '처음에는 수줍었으나 점차 친해짐'][i % 3], ['발표 자신감이 크게 늘어남', '정리정돈 습관이 생김', '감정 표현이 부드러워짐'][i % 3]]);
    sheets['범용기록_DB'].push([d(6, 10), '독서', '독서록', '', n, i % 3 ? 'O' : '', '읽은 책 ' + (3 + i) + '권', '감상: 성실']);
  });
  sheets['관찰일지_DB'].push([d(6, 20), names[0] + ', ' + names[1], '두 학생이 협력하여 모둠 신문을 완성함', 'ob' + (oid++)]);
  [['국어', '이야기를 읽고 인물의 마음 짐작하기'], ['국어', '중심 생각 찾으며 글 읽기'], ['수학', '분수와 소수의 크기 비교'], ['수학', '들이와 무게 어림하기'],
    ['과학', '물체의 무게 재기'], ['사회', '우리 고장의 옛이야기'], ['도덕', '나와 너, 우리 함께'], ['체육', '줄넘기 기록 도전'], ['음악', '리코더 합주'], ['미술', '생태 세밀화 그리기']]
    .forEach((l, i) => sheets['주간/일일기록_DB'].push([d(4 + (i % 8), 10 + i), (i % 5) + 1, l[0], l[1], 'l' + i]));
  M.diary = { sheets, settings: { hk_ai_headers: JSON.stringify(['학습 태도', '교우 관계', '성장한 점']) }, demo: true };
  M.praise = {
    config: { homeworkList: ['h1', 'h2', 'h3', 'h4', 'h5'] }, students: names.map((n, i) => ({
      id: 'p' + i, name: n, num: i + 1, speechLog: { [d(5, 11)]: 2 + (i % 3), [d(10, 13)]: 1 + i },
      angelReasons: [{ id: 1 + i, date: d(4, 3 + i), reason: '친구 도와주기', note: '' }, { id: 20 + i, date: d(9, 5 + i), reason: '정리정돈 솔선수범', note: '' }, { id: 40 + i, date: d(11, 2 + i), reason: '친구 추천 칭찬', note: '모둠 친구가 추천' }].slice(0, 1 + (i % 3)),
      redCardReasons: i === 2 ? [{ id: 9, date: d(5, 13), reason: '수업 중 장난', note: '' }] : [],
      missionHistory: [{ date: d(4, 2), category: '자율 미션', title: '독서 20분' }, { date: d(5, 2), category: '자율 미션', title: '줄넘기 100개' }, { date: d(6, 2), category: '아침 미션', title: '시 한 편 필사' }].slice(0, 1 + (i % 3)),
      roleLog: [{ role: ['우유 당번', '칠판 정리', '식물 돌보기', '도서 도우미'][i % 4], from: d(3, 4), to: d(7, 20) }],
      assignedRole1: ['배식 도우미', '전등 끄기', '분리수거', '알림장 확인'][i % 4],
      homeworkCheck: { 0: true, 1: true, 2: i % 2 === 0, 3: true },
      morningDailyCheck: { [d(4, 1)]: true, [d(4, 2)]: true, [d(4, 3)]: i % 2 === 0 }
    }))
  };
  // 레드카드: 3번은 '수업 중 장난'이 줄고 '준비물 안 챙김'이 늘고, 5번은 '복도에서 뛰기'가 줄고, 4번은 비슷함
  const red = (i, reason, ds) => ds.forEach((x, k) => M.praise.students[i].redCardReasons.push({ id: 'rd' + i + reason + k, date: d(x[0], x[1]), reason, note: '' }));
  red(2, '수업 중 장난', [[4, 8], [4, 22], [5, 22], [6, 8], [10, 8]]); red(2, '준비물 안 챙김', [[5, 8], [9, 15], [10, 15], [10, 22], [11, 8]]);
  red(4, '복도에서 뛰기', [[4, 15], [5, 15], [6, 15], [6, 22]]); red(3, '복도에서 뛰기', [[4, 15], [6, 8], [9, 22], [11, 15]]);
  for (let m = 4; m <= 11; m++) if (m !== 7 && m !== 8) for (let dd = 1; dd <= 28; dd += 3) M.praise.students[7].missionHistory.push({ date: d(m, dd), category: '발표 칭찬', title: '발표' });
  // 날짜가 남는 미션 이력: 1번은 2학기에 늘고, 2번은 한결같고, 3번은 줄고, 나머지는 비슷함
  M.praise.students.forEach((s, i) => [4, 5, 6, 9, 10, 11].forEach((m, mi) => [8, 15, 22].forEach((dd, k) => {
    const late = mi >= 3, yes = i === 0 ? (late || k === 0) : i === 1 ? true : i === 2 ? (!late || k === 0) : (mi + k + i) % 2 === 0;
    if (yes) s.missionHistory.push({ date: d(m, dd), category: '아침활동', title: '아침 책 읽기' });
  })));
  const svg = (t, c) => 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="' + c + '"/><text x="150" y="160" font-size="26" text-anchor="middle" fill="#fff" font-family="sans-serif">' + t + '</text></svg>');
  const cls = [['c1', d(4, 18), '봄 꽃 관찰 기록', '과학'], ['c2', d(5, 30), '생태 세밀화', '미술'], ['c3', d(9, 20), '우리 고장 소개 책', '사회'], ['c4', d(11, 7), '긴긴밤 독서 감상문', '국어']];
  const works = [];
  names.forEach((n, i) => cls.forEach((c, j) => {
    if ((i + j) % 4 === 3) return;
    works.push({ id: 'w' + i + j, cid: c[0], name: n, comment: ['열심히 관찰했는데 꽃잎 수가 달라서 신기했다.', '나뭇잎 무늬를 자세히 그렸다.', '우리 동네 시장을 소개했다.', '노든이 펭귄을 지켜 주는 장면이 감동적이었다.'][j],
      photos: [svg(c[2].slice(0, 6), ['#6a9f8e', '#b7892d', '#2f5677', '#8a5a7a'][j])], createdAt: 0, ts: '', compliments: (i + j) % 2 ? [{ writer: '친구', text: '멋져요', date: '', at: 0 }] : [],
      eval: j === 3 && i < 4 ? '작품 속 인물의 마음을 자신의 경험과 연결하여 깊이 있게 표현함.' : '', date: c[1], title: c[2], subject: c[3], category: '' });
  }));
  M.pf = { classes: cls.map(c => ({ id: c[0], date: c[1], title: c[2], subject: c[3] })), works, roster: names.slice(0, -1).map((n, i) => ({ no: i + 1, name: n })), categories: [], geminiKey: '' };
}

/* 교육과정 자료 묶음(JSON): 평가계획 + 단원별 주요 활동 + 창체 운영계획 + 창체·행발 평가 지침 */
export function parseCurriculum(text) {
  const j = JSON.parse(text);
  if (j.app !== 'teacher-master-curriculum') throw new Error('교육과정 자료 파일이 아닙니다.');
  return { plans: j.plansTsv ? parsePlanTsv(j.plansTsv) : (j.plans || []), curr: { units: j.units || [], chang: j.chang || [], guides: j.guides || {} } };
}
export function unitsFor(subj, sem) {
  if (!flowOn('t.plan>subj')) return [];
  return ((M.curr && M.curr.units) || []).filter(u => u.subj === subj && (!sem || sem === '전체' || u.sem === sem));
}
/** 교육과정 창체 계획의 '7.14.(화)' 같은 시기를 학년도 날짜로 */
export function currDate(when) {
  const m = String(when || '').match(/(\d{1,2})\.\s*(\d{1,2})\./);
  if (!m) return '';
  const mo = Number(m[1]), y = mo < 3 ? M.year + 1 : M.year;
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0');
}

/* ---------------- 교과 평어 엑셀 (학생별 활동 평어 + 수준별 기준 평어) ----------------
 * 시트 모양: [번호 · 이름] 열이 있는 머리글 줄, 그 위 줄에 교과 이름(병합 칸은 왼쪽 값을 이어 씀)
 *  - 점수 열(숫자) 다음에 오는 평어 열은 같은 활동으로 묶음
 *  - "교과 · 항목 · 수준 · 평어" 머리글이 있는 시트는 상·중·하 기준 평어로 읽음 */
function xlSubj(v) {
  const k = String(v || '').replace(/\s/g, '');
  if (!k) return '';
  if (/자율/.test(k)) return '학교자율';
  return SUBJECTS.find(s => k.indexOf(s) >= 0) || '';
}
function xlLabel(h, subj) {
  let t = String(h || '').replace(/\s+/g, ' ').trim();
  if (t.indexOf('|') >= 0) t = t.split('|').map(x => x.trim()).filter(x => x && !/이름/.test(x)).sort((a, b) => b.length - a.length)[0] || '';
  t = t.replace(/\]?\s*교과\s*평어$/, '').replace(/\s*평어$/, '').replace(/교과학습발달사항\s*초안/, '').replace(/^[\[\]\s]+|[\[\]\s]+$/g, '').trim();
  return t || (subj === '학교자율' ? '학교자율시간' : subj);
}
const isNum = v => v !== '' && v !== null && v !== undefined && !isNaN(Number(String(v).trim()));
export function parseGradeSheets(sheets) {
  const students = [], bank = [], cols = [];
  sheets.forEach(({ rows }) => {
    rows = rows.map(r => (r || []).map(c => (c === null || c === undefined ? '' : String(c).trim())));
    const hi = rows.findIndex(r => r.some(c => c === '이름' || c === '성명'));
    const bh = rows.findIndex(r => r.includes('교과') && r.includes('수준') && r.some(c => /평어/.test(c)));
    if (bh >= 0 && (hi < 0 || bh <= hi)) {
      const h = rows[bh], ci = { s: h.indexOf('교과'), i: h.indexOf('항목'), l: h.indexOf('수준'), t: h.findIndex(c => /평어/.test(c)) };
      rows.slice(bh + 1).forEach(r => {
        const subj = xlSubj(r[ci.s]), lv = String(r[ci.l] || '').trim(), text = r[ci.t];
        if (!subj || !/^(상|중|하)$/.test(lv) || !text) return;
        const label = String(r[ci.i] || '').replace(/\s+/g, ' ').trim() || subj;
        let b = bank.find(x => x.subj === subj && x.label === label);
        if (!b) bank.push(b = { subj, label, lv: {} });
        b.lv[lv] = text;
      });
      return;
    }
    if (hi < 0) return;
    const H = rows[hi], nameC = H.findIndex(c => c === '이름' || c === '성명'), noC = H.indexOf('번호');
    const body = rows.slice(hi + 1).filter(r => r[nameC] && !/^(이름|성명)$/.test(r[nameC]));
    // 교과 줄: 머리글 위 줄들 중 교과 이름이 가장 많은 줄
    let subjRow = [];
    for (let k = hi - 1; k >= 0 && k >= hi - 3; k--) { const n = rows[k].filter(xlSubj).length; if (n > subjRow.filter(xlSubj).length) subjRow = rows[k]; }
    let last = '';
    const subjOf = H.map((h, c) => { const s = xlSubj(subjRow[c]) || (c > nameC && !subjRow[c] ? last : xlSubj(subjRow[c])); if (c > nameC) last = s || last; return s; });
    const local = [];
    for (let c = nameC + 1; c < H.length; c++) {
      const subj = subjOf[c] || xlSubj(H[c]); if (!subj) continue;
      const vals = body.map(r => r[c] || '').filter(Boolean);
      if (!vals.length && !H[c]) continue;
      const numeric = vals.length && vals.every(isNum);
      if (numeric || (!vals.length && /단원$/.test(H[c]) && /평어/.test(H[c + 1] || ''))) continue; // 점수 열은 다음 평어 열에 붙임
      let label = xlLabel(H[c], subj);
      const prevNum = c - 1 > nameC && subjOf[c - 1] === subj && body.every(r => !r[c - 1] || isNum(r[c - 1])) && body.some(r => r[c - 1]);
      if (local.some(x => x.subj === subj && x.label === label)) { let n = 2; while (local.some(x => x.subj === subj && x.label === label + ' (' + n + ')')) n++; label += ' (' + n + ')'; }
      local.push({ c, subj, label, scoreC: prevNum ? c - 1 : -1 });
    }
    local.forEach(x => cols.push({ subj: x.subj, label: x.label }));
    body.forEach(r => {
      // 빈칸도 남김: AI가 그 활동(단원)을 교육과정·수행평가로 채워 쓰도록
      const items = local.map(x => ({ subj: x.subj, label: x.label, score: x.scoreC >= 0 ? r[x.scoreC] || '' : '', text: r[x.c] || '' }));
      if (items.some(x => x.text || x.score)) students.push({ no: noC >= 0 ? r[noC] : '', name: r[nameC], items });
    });
  });
  return { students, bank, cols };
}
