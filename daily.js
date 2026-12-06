/* =====================================================================
 * daily.js : 하루 기록 — 녹음을 Gemini로 정리한 글을 읽어
 *            학생별 칭찬·지도·관찰로 나누고, 학부모 칭찬 문자를 만듦
 *  저장: tm/y{학년도}/daily/{YYYY-MM-DD} = { date, items[], msgs{}, raw, updatedAt }
 * ===================================================================== */
import { M, guessStudent, findStudent } from './model.js';

export const KINDS = ['칭찬', '관찰', '지도', '학급'];
export const KIND_TAG = { 칭찬: 'gold', 관찰: 'blue', 지도: 'warn', 학급: 'gray' };

const uid = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- Gemini에 녹음과 함께 줄 지시문 ---------- */
export function geminiPrompt(opt) {
  opt = opt || {};
  const names = opt.withNames ? M.roster.map(s => s.name).filter(Boolean).join(', ') : '';
  return [
    '첨부한 것은 초등학교 담임교사의 하루 수업·생활 녹음(또는 녹음을 받아 적은 글)입니다.',
    '이 내용에서 학생 한 명 한 명의 칭찬할 행동, 의미 있는 성장 장면, 지도가 필요했던 행동을 찾아 정리해 주세요.',
    '',
    '[찾는 방법]',
    '- 선생님이 학생 이름을 부르며 칭찬하거나 고마움을 표현한 장면 → 칭찬',
    '- 칭찬은 아니지만 학생의 성장이 보이는 장면(발표, 좋은 질문, 협력, 끈기 등) → 관찰',
    '- 선생님이 학생 이름을 부르며 주의를 주거나 바로잡은 장면 → 지도',
    '- 학급 전체에 해당하는 일(행사, 전체 칭찬, 전달 사항) → 학급',
    '- 누구인지 알 수 없는 장면은 이름 칸에 "모름"이라고 씁니다. 여러 학생이 함께한 장면은 이름을 쉼표로 나열합니다.',
    '- 잘 들리지 않거나 확실하지 않은 내용은 지어내지 말고 뺍니다.',
    '- 건강, 가정 사정, 다툼의 자세한 경위 같은 민감한 내용은 "생활 지도 1건"처럼 짧게만 씁니다.',
    '- 구체적인 행동은 나중에 생활기록부와 학부모 문자에 쓰이므로 "무엇을 어떻게 했는지" 보이게 한 문장으로 씁니다.',
    names ? '\n[우리 반 학생 이름 — 이름 표기를 이 목록에 맞춰 주세요]\n' + names : '',
    opt.extra ? '\n[선생님 추가 안내]\n' + opt.extra : '',
    '',
    '[답 형식] 인사말이나 설명 없이, 한 줄에 하나씩 아래 형식으로만 쓰세요. 표(|)로 칸을 나눕니다.',
    '[칭찬] 이름 | 상황(교시·활동) | 구체적인 행동',
    '[관찰] 이름 | 상황 | 구체적인 행동',
    '[지도] 이름 | 상황 | 구체적인 행동',
    '[학급] 상황 | 내용',
    '',
    '[예시]',
    '[칭찬] 김하람 | 2교시 수학 모둠 활동 | 문제를 어려워하는 모둠 친구에게 풀이 과정을 차근차근 설명해 줌',
    '[관찰] 이도윤 | 4교시 국어 토의 | 근거를 두 가지 들어 자신의 생각을 또박또박 말함',
    '[지도] 박서연 | 점심시간 | 복도에서 뛰다가 주의를 받고 바로 걸어서 이동함',
    '[학급] 6교시 | 학급 회의에서 교실 정리 규칙을 함께 정함'
  ].filter(x => x !== '').join('\n');
}

/* ---------- Gemini 답 읽기 ---------- */
const KIND_RE = /^(?:\[\s*(칭찬|지도|관찰|학급)\s*\]|(칭찬|지도|관찰|학급)\s*[|:：\t])\s*(.*)$/;
export function parseDaily(text) {
  const out = [], skipped = [];
  String(text || '').split(/\r?\n/).forEach(line => {
    let l = line.replace(/\*\*/g, '').replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, '').trim();
    l = l.replace(/^\|\s*/, '').replace(/\s*\|$/, '').trim();
    if (!l || /^[-|:\s]+$/.test(l)) return;
    const m = l.match(KIND_RE);
    if (!m) { if (l.length > 6 && !/^(\[?예시|\[?답 형식|구분)/.test(l)) skipped.push(l); return; }
    const kind = m[1] || m[2];
    const cells = m[3].split(/\s*[|\t]\s*/).map(s => s.trim()).filter((s, i, a) => s || i < a.length - 1);
    if (kind === '학급') {
      const sit = cells.length > 1 ? cells[0] : '', t = cells.length > 1 ? cells.slice(1).join(' / ') : cells[0];
      if (t) out.push({ id: uid(), kind, sid: '', who: '', sit, text: t, on: true });
      return;
    }
    const who = cells[0] || '', sit = cells.length >= 3 ? cells[1] : '', t = cells.length >= 3 ? cells.slice(2).join(' / ') : (cells[1] || '');
    if (!t) { skipped.push(l); return; }
    const names = who.split(/\s*(?:[,，、·/]|그리고|\s와\s|\s과\s)\s*/).map(s => s.trim()).filter(Boolean);
    (names.length ? names : ['모름']).forEach(n => {
      const st = /^(모름|미상|알 수 없음|\?)$/.test(n) ? null : (findStudent(n) || guessStudent(n));
      out.push({ id: uid(), kind, sid: st ? st.id : '', who: n, sit, text: t, on: true });
    });
  });
  return { items: out, skipped };
}

/* ---------- 학년도 하루 기록 모으기 ---------- */
export function dailyDays() { return Object.keys(M.daily || {}).sort(); }
export function dailyOf(st) {
  const out = [];
  dailyDays().forEach(d => ((M.daily[d] || {}).items || []).forEach(it => { if (it.sid === st.id && it.on !== false) out.push(Object.assign({ date: d }, it)); }));
  return out;
}
export function msgsOf(st) {
  const out = [];
  dailyDays().forEach(d => { const m = ((M.daily[d] || {}).msgs || {})[st.id]; if (m && m.sent) out.push(Object.assign({ date: d }, m)); });
  return out;
}

/* ---------- 문자: 이름 부르기, 인사말·맺음말, 길이 ---------- */
const hasBatchim = ch => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c <= 11171 && c % 28 !== 0; };
/** "김민준" → "민준이", "박지아" → "지아" (뒤에 가·는·를 조사를 바로 붙일 수 있는 꼴) */
export function callName(st) {
  const n = String(st.name || '').trim(), g = n.length === 3 ? n.slice(1) : n;
  return g && hasBatchim(g[g.length - 1]) ? g + '이' : g;
}
export const DEFAULT_MSG = { head: '안녕하세요, {이름} 보호자님. 담임교사입니다.', tail: '가정에서도 따뜻하게 칭찬해 주세요. 감사합니다.' };
export function fillName(t, st) {
  return String(t || '').replace(/\{이름\}/g, st.name).replace(/\{부르는이름\}/g, callName(st)).replace(/\[이름\]/g, callName(st));
}
export function composeMsg(body, st) {
  const S = Object.assign({}, DEFAULT_MSG, M.settings.msg || {});
  return [fillName(S.head, st), fillName(body, st), fillName(S.tail, st)].map(s => s.trim()).filter(Boolean).join('\n');
}
/** 휴대폰 문자 기준 길이 (한글 2byte) : 90byte 이하 단문, 그 이상 장문 */
export function smsBytes(t) { let b = 0; for (const ch of String(t || '')) b += ch.charCodeAt(0) < 128 ? 1 : 2; return b; }

/* ---------- 체험 모드 예시 ---------- */
export function demoDailyText() {
  const n = M.roster.map(s => s.name);
  const g = i => n[i % Math.max(1, n.length)] || '김하람';
  return [
    '[칭찬] ' + g(0) + ' | 1교시 아침 활동 | 지각한 친구의 자리를 먼저 정리해 주고 오늘 할 일을 알려 줌',
    '[칭찬] ' + g(1) + ', ' + g(2) + ' | 2교시 수학 모둠 활동 | 분수 문제를 서로 설명하며 모둠 과제를 끝까지 함께 해결함',
    '[관찰] ' + g(3) + ' | 3교시 국어 | 이야기 속 인물의 마음을 자신의 경험에 빗대어 발표함',
    '[칭찬] ' + g(4) + ' | 점심시간 | 배식 후 남은 식판과 수저를 자발적으로 정리함',
    '[지도] ' + g(5) + ' | 쉬는 시간 | 복도에서 뛰다가 주의를 받고 바로 걸어서 이동함',
    '[칭찬] ' + g(6) + ' | 5교시 과학 | 실험 도구를 조심스럽게 다루고 결과를 꼼꼼하게 기록함',
    '[관찰] 모름 | 5교시 과학 | 실험 결과가 예상과 다른 이유를 질문함',
    '[학급] 6교시 | 학급 회의에서 교실 정리 규칙을 함께 정함'
  ].join('\n');
}
export function demoBody(items) {
  const t = items.map(i => i.text.replace(/[.。]\s*$/, '')).slice(0, 2).join(', 또 ');
  return '[체험용 예시] 오늘 [이름]가 ' + t + '. 작은 일이지만 정말 대견했어요.';
}
