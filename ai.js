/* =====================================================================
 * ai.js : AI 초안 작성 (학생 이름은 보내지 않음), 기재요령 점검, 글자 수
 * ===================================================================== */
import { M, nameKey, flowOn, ymd, splitDates } from './model.js';
import { bankLines } from './subjsrc.js';

export const DEFAULT_FORBIDDEN = [
  '대회', '수상', '상장', '입상', '인증\\s*(?:시험|제|평가)', '자격증', '공인', '토익', '토플', '텝스', '어학\\s*연수', '해외', '유학', '학원', '과외', '사교육',
  '[가-힣]+대학교', '부모님?의?\\s*직업', '아버지', '어머니', '유네스코', 'UNESCO', 'OECD', 'WHO', 'IMF', '\\bUN\\b', '방과\\s*후\\s*학교', '영재'
].join('\n');
export const DEFAULT_LIMITS = { haeng: 500, subj: 500, chang: 300, dong: 500, jinro: 300 };
export const LIMIT_LABEL = { haeng: '행동특성 및 종합의견', subj: '교과 세부능력 및 특기사항', chang: '자율·자치활동 특기사항', dong: '동아리활동 특기사항', jinro: '진로활동 특기사항' };
/** 동아리 글을 학생마다 다르게 쓰도록 돌아가며 주는 초점 */
export const CLUB_ANGLES = ['활동 과정에서 맡은 역할과 해낸 일', '만든 결과물이나 발표한 내용', '친구들과 협력하며 해낸 일', '새로 익힌 기능이나 방법', '활동에서 느끼고 알게 된 점', '활동을 거듭하며 나아진 점'];

/* ---------- 글자 수 (나이스는 한글 3바이트, 줄바꿈 2바이트) ---------- */
export function measure(t) {
  t = String(t || ''); let b = 0;
  for (const ch of t) { const c = ch.codePointAt(0); b += ch === '\n' ? 2 : c < 128 ? 1 : 3; }
  return { chars: [...t].length, bytes: b };
}

/* ---------- 한 글 안 반복 표현 찾기 ----------
 * 교과 용어(자리, 계산 등)는 반복이 자연스러우므로 세지 않음. 꾸밈 표현만 봄:
 * 자주 겹치는 꾸밈말 3번 이상 · 상투 구절 2번 이상 · '~게/~히'가 든 두 어절 구절 2번 이상 */
const REP_STOP = new Set(['친구', '친구들', '활동', '학생', '자신', '수업', '시간', '다른', '함께', '통해', '대한', '더욱', '앞으로', '1인', '1역', '모둠', '그리고', '바탕', '모습', '마음', '교육', '체험', '경험', '만큼', '동안', '참여', '무게']);
const REP_FILLER = ['꾸준', '성실', '책임감', '적극', '끝까지', '스스로', '열심히', '차분', '즐겁게', '돋보', '뛰어'];
const REP_PHRASE = ['모습을 보', '태도를 지', '것으로 기대', '모습이 돋보', '자세가 돋보'];
const repStem = w => w.replace(/[.,!?~·()"'‘’“”]/g, '').replace(/(으로써|으로|에서|에게|까지|부터|처럼|보다|하며|하고|하여|해서|하는|하게|하기|했으며|했고|이며|이고|이라|이나|과|와|을|를|이|가|은|는|에|의|도|로|만|며|고|한|할|함|임)$/, '');
export function repeats(text) {
  const t = String(text || ''), found = [];
  const has = w => found.some(x => x.indexOf(w) >= 0 || w.indexOf(x.split(' ')[0].replace(/"/g, '')) >= 0);
  REP_PHRASE.forEach(f => { const n = t.split(f).length - 1; if (n >= 2) found.push('"' + f + '~" ' + n + '번'); });
  REP_FILLER.forEach(f => { const n = t.split(f).length - 1; if (n >= 3 && !has(f)) found.push(f + ' ' + n + '번'); });
  const st = t.split(/\s+/).map(repStem).filter(w => w.length >= 2);
  const bi = {};
  for (let i = 0; i + 1 < st.length; i++) { if (REP_STOP.has(st[i]) || REP_STOP.has(st[i + 1]) || !/(게|히)$/.test(st[i]) && !/(게|히)$/.test(st[i + 1])) continue; const k = st[i] + ' ' + st[i + 1]; bi[k] = (bi[k] || 0) + 1; }
  Object.keys(bi).filter(k => bi[k] >= 2 && !has(k)).forEach(k => found.push('"' + k + '" ' + bi[k] + '번'));
  return found.slice(0, 6);
}

/* ---------- 점검: 금지어, 이름, 문체 ---------- */
export function check(text, limitChars) {
  const t = String(text || ''), out = [];
  const lines = String(M.settings.forbidden || DEFAULT_FORBIDDEN).split('\n').map(s => s.trim()).filter(Boolean);
  lines.forEach(src => { let re; try { re = new RegExp(src, 'g'); } catch (e) { return; } const m = t.match(re); if (m) out.push({ lv: 'red', msg: '기재 금지 의심: ' + Array.from(new Set(m)).join(', ') }); });
  M.roster.forEach(s => { [s.name].concat(s.aliases || []).forEach(n => { if (n && n.length >= 2 && t.indexOf(n) >= 0) out.push({ lv: 'red', msg: '학생 이름 포함: ' + n }); }); });
  if (/\n/.test(t)) out.push({ lv: 'gold', msg: '줄바꿈 있음' });
  if (/이 학생|본 학생|위 학생|해당 학생/.test(t)) out.push({ lv: 'gold', msg: '"이 학생" 같은 주어 사용' });
  if (/토의|토론/.test(t)) out.push({ lv: 'gold', msg: '"토의·토론" 대신 "이야기를 나눔" 권장' });
  if (/[A-Za-z]{3,}/.test(t.replace(/UNESCO|OECD|WHO|IMF/g, ''))) out.push({ lv: 'gold', msg: '영문 포함' });
  if (/[“”"'‘’]/.test(t) && !/‘[^’]+’/.test(t)) out.push({ lv: 'gold', msg: '따옴표 확인' });
  const sents = t.split(/(?<=\.)\s+/).filter(s => s.trim());
  const bad = sents.filter(s => !/(함|임|됨|음|짐|봄|냄|섬|줌|김|늚|있음|없음|보임|돋보임|기대됨)\.\s*$/.test(s.trim()));
  if (sents.length && bad.length) out.push({ lv: 'gold', msg: '문장 끝맺음 확인 ' + bad.length + '곳 (~함. ~임. 형태 권장)' });
  const rep = repeats(t);
  if (rep.length) out.push({ lv: 'gold', msg: '한 글 안에서 반복된 표현: ' + rep.join(', ') });
  if (limitChars) { const c = measure(t).chars; if (c > limitChars) out.push({ lv: 'red', msg: '글자 수 초과 (' + c + '/' + limitChars + '자)' }); }
  return out;
}

/* ---------- 이름 가리기: 대상 학생 → "학생", 다른 학생 → "친구" ---------- */
export function mask(text, target) {
  let t = String(text || '');
  const list = [];
  M.roster.forEach(s => [s.name].concat(s.aliases || []).forEach(n => { n = String(n || '').trim(); if (n.length >= 2) list.push({ n, me: s === target }); }));
  M.roster.forEach(s => { const n = String(s.name || '').trim(); if (n.length === 3) list.push({ n: n.slice(1), me: s === target, given: true }); });
  list.sort((a, b) => b.n.length - a.n.length);
  list.forEach(x => {
    const re = x.given ? new RegExp(x.n + '(이가|이는|이를|이의|이도|이와|이랑|이)?(?=[\\s,.!?~)]|$)', 'g') : new RegExp(x.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const w = x.me ? '학생' : '친구';
    const J = x.me ? { 이가: '이', 이는: '은', 이를: '을', 이의: '의', 이도: '도', 이와: '과', 이랑: '이랑', 이: '이' } : { 이가: '가', 이는: '는', 이를: '를', 이의: '의', 이도: '도', 이와: '와', 이랑: '랑', 이: '가' };
    t = t.replace(re, (m, p) => w + (p ? J[p] : ''));
  });
  return t;
}

/* ---------- AI 호출 ---------- */
const pfKey = () => (flowOn('f.key>ai') && M.pf && M.pf.geminiKey) || '';
const diaryKey = () => (flowOn('d.key>ai') && M.diary && M.diary.settings && M.diary.settings.hk_api_key) || '';
export function apiKey() {
  return String(M.settings.apiKey || pfKey() || diaryKey() || '').trim();
}
export function keySource() {
  if (String(M.settings.apiKey || '').trim()) return '통합앱 설정';
  if (pfKey()) return '포트폴리오 설정에서 가져옴';
  if (diaryKey()) return '원다이어리 설정에서 가져옴';
  return '';
}
const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
/* 키 없이 쓰기: 프롬프트를 복사해 Gemini 채팅(학교 계정)에 붙여 넣고 답을 다시 붙여 넣음 */
let manualHandler = null;
export function setManualHandler(fn) { manualHandler = fn; }
export function manualMode() { return M.settings.aiMode === 'manual' || !apiKey(); }
async function callAI(prompt, wantJson) {
  const key = apiKey();
  if (M.settings.aiMode === 'manual' || !key) {
    if (!manualHandler) throw new Error('AI 키가 없습니다. [기초데이터 → 연결·설정]에서 Gemini API 키를 넣거나 "복사해서 Gemini 채팅에 붙여 넣기" 방식을 고르세요.');
    const tail = wantJson ? '\n\n[답 형식] 위에서 말한 JSON 한 덩어리로만 답하세요. 설명이나 인사말은 쓰지 마세요.' : '\n\n[답 형식] 결과 글만 쓰세요. 설명이나 인사말은 쓰지 마세요.';
    return manualHandler(prompt + tail, wantJson);
  }
  if (/^sk-/.test(key)) {
    const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ model: 'gpt-4o-mini', temperature: 0.8, messages: [{ role: 'user', content: prompt }], response_format: wantJson ? { type: 'json_object' } : undefined }) });
    if (!r.ok) throw new Error('AI 오류 ' + r.status + ': ' + (await r.text()).slice(0, 200));
    return (await r.json()).choices[0].message.content;
  }
  const models = Array.from(new Set((M.settings.models ? String(M.settings.models).split(',').map(s => s.trim()).filter(Boolean) : []).concat(M.pf && M.pf.geminiModel ? [M.pf.geminiModel] : [], GEMINI_MODELS)));
  let last = null, daily = 0;
  for (const mdl of models) {
    if (dayFull.has(mdl)) { daily++; continue; }
    let r, tries = 0;
    while (true) {
      r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + mdl + ':generateContent', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: Object.assign({ temperature: 0.8 }, wantJson ? { responseMimeType: 'application/json' } : {}) })
      });
      if (r.status !== 429 && r.status !== 503) break;
      const info = await r.text().catch(() => '');
      // 하루 한도: 다음 모델로 넘어감 / 1분 한도·서버 혼잡: 기다렸다 다시
      if (r.status === 429 && /PerDay|per day|daily/i.test(info)) { dayFull.add(mdl); break; }
      if (++tries > 4) break;
      const m = info.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
      const sec = Math.min(70, Math.max(5, m ? Math.ceil(Number(m[1])) + 2 : 20 * tries));
      await waitWithNotice(sec, r.status === 503 ? 'AI 서버가 붐빕니다' : '1분 사용 한도에 걸렸습니다');
    }
    if (r.status === 404) { last = '모델 없음: ' + mdl; continue; }
    if (dayFull.has(mdl)) { daily++; last = '오늘 사용 한도 다 씀: ' + mdl; continue; }
    if (r.status === 429 || r.status === 503) throw new Error('AI 사용 한도에 걸렸습니다. 몇 분 뒤에 [빈 학생 모두 AI 초안]을 다시 누르면 남은 학생부터 이어서 씁니다.');
    if (!r.ok) throw new Error('AI 오류 ' + r.status + ': ' + (await r.text()).slice(0, 200));
    const j = await r.json(), c = j.candidates && j.candidates[0];
    if (!c || !c.content) throw new Error('AI가 결과를 돌려주지 않았습니다.');
    return c.content.parts.filter(p => !p.thought).map(p => p.text || '').join('');
  }
  if (daily) throw new Error('오늘의 AI 사용 한도(하루)를 다 썼습니다. 내일 이어서 하거나, [연결 · 설정 → AI 사용 방식]을 "Gemini 채팅에 복사·붙여 넣기"로 바꿔 계속할 수 있습니다.');
  throw new Error(last || 'AI 호출 실패');
}
/* 하루 한도를 다 쓴 모델 (이번 접속 동안 기억) */
const dayFull = new Set();
let waitHandler = null;
export function setWaitHandler(fn) { waitHandler = fn; }
async function waitWithNotice(sec, why) {
  for (let s = sec; s > 0; s--) { if (waitHandler) waitHandler(why + ' · ' + s + '초 뒤 이어서 씁니다'); await new Promise(r => setTimeout(r, 1000)); }
  if (waitHandler) waitHandler('');
}
function parseJson(s) {
  s = String(s || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(s); } catch (e) { const m = s.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]); throw new Error('AI 답을 읽지 못했습니다. 다시 시도해 주세요.'); }
}
const clean = t => String(t || '').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').replace(/^["'“”\s]+|["'“”\s]+$/g, '').trim();

const STYLE = [
  '- 대한민국 초등학교 학교생활기록부 문체로 씁니다. 문장 끝은 "~함.", "~임." 같은 명사형 종결로 맺습니다.',
  '- 학생 이름이나 "이 학생", "학생은" 같은 주어를 쓰지 않고 생략합니다.',
  '- 한 문단으로 쓰고 줄바꿈·번호·글머리표·따옴표·영문을 쓰지 않습니다.',
  '- 자료에 없는 사실, 수치, 상황을 지어내지 않습니다.',
  '- [반복 금지] 한 글 안에서 같은 낱말이나 비슷한 표현(예: 꾸준히, 성실하게, 책임감 있게, 적극적으로, 끝까지, ~하는 모습을 보임, ~하는 태도를 지님)을 두 번 쓰지 않습니다. 문장마다 다른 장면을 다른 표현으로 쓰고, 같은 내용을 말만 바꾸어 다시 쓰지 않습니다.',
  '- "토의", "토의함", "토론함"이라는 낱말은 쓰지 않고 "이야기를 나눔"(예: "모둠별로 이야기를 나누어 ~함.")으로 씁니다.',
  '- 다음은 기재 금지: 대회·수상·인증시험·자격증·어학연수·해외활동·사교육·특정 대학/기관/상호명·부모의 직업이나 사회경제적 지위 암시, 결석 사유나 질병 등 민감 정보.'
].join('\n');
function bankSample(kind, keys, n) {
  const lines = bankLines(kind).map(x => x.s);
  if (!lines.length) return '';
  const ks = (keys || []).filter(Boolean);
  const scored = lines.map(l => ({ l, s: ks.reduce((a, k) => a + (l.indexOf(k) >= 0 ? 1 : 0), 0) + Math.random() * 0.5 }));
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, n || 6).map(x => '- ' + x.l).join('\n');
}
function styleBlock(kind, keys) {
  const s = bankSample(kind, keys, 6);
  const own = String(M.settings['tone_' + kind] || (/^subj_/.test(kind) ? M.settings.tone_subj : '') || '').trim();
  return (own ? '[선생님 작성 지침]\n' + own + '\n\n' : '') + (s ? '[문체 참고 예시 — 표현을 그대로 베끼지 말고 문체만 참고]\n' + s + '\n\n' : '');
}

function schoolGuide(k, title) {
  const g = String(((M.curr || {}).guides || {})[k] || '').trim();
  return g ? '[' + title + ']\n' + g.slice(0, 1400) + '\n\n' : '';
}

/* ---------- 체험 모드: 키가 없으면 자료를 이어 붙인 예시 문장 ---------- */
function demoText(parts, limit) {
  const t = parts.filter(Boolean).map(p => String(p).replace(/[.。]\s*$/, '') + '함.').join(' ').replace(/함함\./g, '함.');
  return '[체험용 예시] ' + t.slice(0, (limit || 500) - 12);
}
const useDemo = () => M.demoMode && !apiKey() && M.settings.aiMode !== 'manual';

/* ---------- 1) 행동특성 및 종합의견 ---------- */
export async function draftHaeng(st, evidence, opt) {
  const limit = (M.settings.limits || DEFAULT_LIMITS).haeng;
  const used = evidence.filter(e => e.on);
  if (!used.length && !opt.keywords && !opt.growth) throw new Error('포함된 근거가 없습니다. 근거를 하나 이상 체크하거나 키워드를 적어 주세요.');
  // 앞 시기·뒤 시기로 나눠 보내 변화를 견주게 함
  const SP = splitDates(used.map(e => e.date || ''));
  const line = e => '- (' + e.id + ') [' + e.kind + (e.date ? ' ' + e.date : '') + '] ' + mask(e.text, st);
  const cmp = used.filter(e => e.kind === '앞뒤 비교'), rest = used.filter(e => e.kind !== '앞뒤 비교');
  const early = SP ? rest.filter(e => ymd(e.date) && ymd(e.date) < SP.cut) : [], late = SP ? rest.filter(e => ymd(e.date) >= SP.cut) : [];
  const other = rest.filter(e => !early.includes(e) && !late.includes(e));
  const ev = [['앞뒤 비교 — 두 시기를 세어 견준 자료', cmp], ['앞 시기 ' + (SP ? SP.la : ''), early], ['뒤 시기 ' + (SP ? SP.lb : ''), late], [SP ? '1년 전체 · 날짜 없는 기록' : '시기를 나눌 수 없는 기록', other]]
    .filter(g => g[1].length).map(g => '〈' + g[0] + '〉\n' + g[1].map(line).join('\n')).join('\n');
  if (useDemo()) return { text: demoText([opt.keywords, ...rest.slice(0, 4).map(e => e.text.split(':').pop())], limit), basis: rest.slice(0, 4).map(e => e.id), change: { before: early.slice(0, 1).map(e => e.id), after: late.slice(-1).concat(cmp.slice(0, 1)).map(e => e.id) } };
  const prompt = [
    '당신은 초등학교 담임교사의 생활기록부 "행동특성 및 종합의견" 작성을 돕는 보조자입니다.',
    '아래 1년 동안의 기록을 종합하여 학생의 생활 습관·정서, 학습 태도·특기, 교우 관계·책임감, 성장을 4단계 틀에 맞춰 담은 글을 쓰세요.',
    '',
    '[작성 원칙]',
    STYLE,
    '- [4단계 틀] 다음 순서로 3~5개의 긴 문장을 씁니다. ① 생활 습관·정서(차분함, 긍정적 태도, 감정 조절, 자신감) → ② 학습 태도·특기·흥미(호기심, 발표, 독서, 예체능, 문제 해결) → ③ 교우 관계·책임감(배려, 공감, 양보, 1인 1역·맡은 일) → ④ 1년 동안의 긍정적 변화(근거와 함께)와 앞으로에 대한 격려.',
    '- 교과 수업 활동과 작품 내용(글쓰기, 미술 작품, 단원 활동 등)은 쓰지 않습니다. 교과 평어에 이미 들어가기 때문입니다.',
    '- 출결(결석·지각 없이 등)은 쓰지 않습니다.',
    '- 우선순위: 담임교사 키워드·교사 의견·원다이어리 평어 초안 > 관찰일지·칭찬(칭찬밭)·상담 기록 > 하루 기록·역할·미션 등 누적 기록.',
    '- [고르고 잇기] 기록을 새로 지어 두루뭉술하게 바꾸지 말고, 분량에 맞게 4단계 틀의 네 영역에서 고루 골라 기록의 구체적인 내용을 살린 채 문장과 문장이 자연스럽게 이어지도록 다듬습니다. 한 영역의 기록만으로 채우지 않습니다.',
    '- "원다이어리 평어 초안"은 선생님이 그때그때 써 둔 글이라 빠진 영역이 있을 수 있습니다. 그 내용은 살리고, 빠진 영역은 다른 기록으로 채웁니다.',
    '- [상담 기록] 담임교사가 학생 상담을 준비하며 적은 메모입니다. 학생의 노력, 달라진 모습, 장점, 스스로 정한 목표와 그 실천만 골라 씁니다. 가정 사정·가족·건강·교우 갈등·부모님 말씀·학업 부진은 글에 드러내지 않습니다. 메모의 짧은 표현은 그대로 옮기지 말고 생활기록부 문장으로 바꿉니다. 상담에서 확인된 성장 모습은 1년의 변화("~하던 모습에서 ~하게 됨")를 보여 주는 근거로 쓰면 좋습니다.',
    '- [긍정적 변화 — 꼭 넣기] 앞 시기(학기 초·1학기) 기록과 뒤 시기(2학기·최근) 기록을 견주어, 같은 면에서 나아진 점을 하나(많아도 둘) 찾아 한 문장으로 씁니다. 여러 앱의 기록(원다이어리 관찰일지·교사 의견, 칭찬밭 칭찬·미션, 포트폴리오, 하루 기록, 상담 기록)을 서로 맞대어 보고, 두 곳 이상에서 같은 변화가 보이면 그것을 먼저 고릅니다.',
    '- [변화의 근거] 변화 문장에는 달라졌다고 볼 수 있는 실제 근거(앞에서 보인 모습과 뒤에서 보인 구체적인 행동)를 함께 씁니다. 예: "학기 초에는 작은 목소리로 조심스럽게 발표하였으나, 2학기에는 모둠 대표로 나서서 의견을 정리해 말하는 등 자신감이 크게 자람." "자신감이 향상됨"처럼 근거 없이 결과만 쓰지 않습니다.',
    '- "앞뒤 비교" 자료는 두 시기의 기록을 앱이 세어 견준 것입니다. 횟수·퍼센트·글자 수와 앱 이름은 쓰지 말고 말로 풀어 씁니다(예: "아침 활동을 스스로 챙기는 날이 눈에 띄게 늘어남"). "한결같음"은 변화가 아니라 1년 내내 이어 온 꾸준함의 근거입니다.',
    '- 선생님이 지도한 횟수가 줄어든 "앞뒤 비교" 자료는 스스로 노력해 나아진 점으로만 씁니다. 지도·레드카드·벌·잘못이라는 말과 지도한 항목 이름을 그대로 쓰지 말고 바른 행동으로 바꿔 씁니다(예: 수업 중 장난이 줄어듦 → "수업 약속을 스스로 지키며 선생님과 친구의 말에 귀 기울이는 시간이 길어짐").',
    '- 앞의 모습은 낮추지 않고 부드럽게 씁니다. 앞 시기나 뒤 시기 가운데 한쪽 기록만 있거나 나아진 점이 보이지 않으면 변화를 지어내지 말고, 1년 동안 한결같이 이어 온 모습을 근거와 함께 씁니다. 변화 문장과 실제 사례가 같은 장면이면 한 번만 씁니다.',
    '- 구체적인 행동 사례를 근거로 특성을 서술하고(예: 어떤 상황에서 어떻게 행동함), 막연한 칭찬만 나열하지 않습니다.',
    '- [실제 사례 한 가지] 1년 기록 가운데 그 학생만의 구체적인 장면(언제·어떤 상황에서·무엇을 했는지)이 담긴 칭찬할 만한 기록이 있으면, 가장 그 학생다운 것 하나를 골라 실제 있었던 일로 한 문장에 넣습니다. 예: "체육 시간에 넘어진 친구를 먼저 일으켜 보건실까지 데려다주는 등 ~함." 이렇게 하면 글이 그 학생의 진짜 모습으로 읽힙니다.',
    '- 이 사례는 관찰일지·칭찬·하루 기록·상담 기록 같은 실제 기록에서만 고르고, "지도 기록"이나 단점이 드러나는 장면은 고르지 않습니다. 기록에 구체적인 장면이 없으면 사례를 지어내지 말고 넣지 않습니다. 날짜·다른 학생 이름은 쓰지 않습니다.',
    '- 글 전체를 학생의 장점과 칭찬 중심으로 씁니다. 단점은 쓰지 않는 것이 기본입니다.',
    '- [성장이 필요한 점]이 "없음"이 아닐 때만, 마지막에 한 문장으로 아주 완곡하게 다루고 반드시 발전 가능성과 함께 긍정적으로 감쌉니다. (예: "~하는 습관을 기른다면 더욱 크게 성장할 것으로 기대됨.")',
    '- "지도 기록"은 단점으로 쓰지 않습니다. 쓰더라도 그 뒤의 노력·변화·성장 모습으로만 긍정적으로 표현합니다.',
    '- 마지막 문장은 앞으로의 성장과 가능성에 대한 기대로 따뜻하게 마무리합니다.',
    '- 공백 포함 ' + Math.round(limit * 0.88) + '~' + limit + '자로 쓰고 ' + limit + '자를 넘기지 않습니다.',
    opt.tone ? '- 글의 분위기: ' + opt.tone : '',
    '',
    styleBlock('haeng', (opt.keywords || '').split(/[,\s]+/)),
    schoolGuide('haeng', '학교 행동 발달 상황 평가 계획 — 행동 덕목과 평가 장면을 참고하되, 칭찬 중심 원칙이 우선'),
    '[담임교사 키워드(강점)] ' + (mask(opt.keywords, st) || '없음'),
    '[성장이 필요한 점 — 있을 때만, 발전 가능성과 함께 긍정적으로] ' + (mask(opt.growth, st) || '없음'),
    opt.memo ? '[추가 메모] ' + mask(opt.memo, st) : '',
    '',
    '[1년 기록 — 괄호 안은 근거 번호]',
    ev,
    '',
    '아래 JSON 형식으로만 답하세요.',
    '{"text": "완성된 행동특성 및 종합의견 한 문단", "basis": ["실제로 반영한 근거 번호들"], "case": "실제 사례로 넣은 근거 번호 하나 (넣지 않았으면 빈 문자열)", "change": {"before": ["변화 문장에서 앞 모습의 근거 번호"], "after": ["뒤 모습의 근거 번호"]}}',
    '- change에는 변화 문장에 실제로 쓴 근거만 넣고, 변화를 쓰지 않았으면 두 목록을 모두 비웁니다. "앞뒤 비교" 자료는 after에 넣습니다.'
  ].filter(x => x !== '').join('\n');
  const j = parseJson(await callAI(prompt, true));
  const known = new Set(used.map(e => e.id)), ids = v => (Array.isArray(v) ? v : []).map(x => String(x).replace(/[()]/g, '').trim()).filter(x => known.has(x));
  const ch = j.change || {};
  return { text: clean(j.text), change: { before: ids(ch.before), after: ids(ch.after) }, basis: Array.isArray(j.basis) ? j.basis.map(String) : [], caseId: j.case ? String(j.case).replace(/[()\s]/g, '') : '' };
}

/* ---------- 2) 교과 평어 : 포트폴리오 활동 평어 + 평가계획 → 3~4문장 ---------- */
export async function draftSubject(st, subj, info) {
  const TR = info.transfer, prevTxt = TR && TR.prev ? String(TR.prev).trim() : '';
  const limit = Math.max(120, (M.settings.limits || DEFAULT_LIMITS).subj - (prevTxt ? prevTxt.length + 1 : 0));
  const picked = info.picked || [], sents = prevTxt ? '1~2' : (info.sents || '4~5');
  if (!picked.length) throw new Error('고른 단원이 없습니다. 단원을 하나 이상 체크해 주세요.');
  if (useDemo()) return { text: demoText(picked.map(u => (u.pf[0] || u.xl[0] || {}).text || u.bank[0] || ((u.acts[0] || u.unit) + ' 활동을 수행')).map(t => String(t).replace(/[.]\s*$/, '').replace(/함$/, '')), Math.min(limit, 420)) };
  const subjName = subj === '학교자율' ? '학교자율시간' : subj;
  const block = picked.map((u, i) => {
    const L = [(i + 1) + ') [' + u.unit + ']' + (u.tier === 1 ? ' — 1순위: 선생님이 쓴 이 학생의 평어 있음' : u.tier === 2 ? ' — 2순위: 출판사·예시 평어로' : ' — 3순위: 교육과정 활동으로')];
    u.plans.forEach(p => L.push('   수행평가: ' + p.content + (p.type ? ' (' + p.type + ')' : '') + ' / 이 학생 수준: ' + (p.level || '미입력') + (p.crit ? ' → ' + p.crit : '')));
    u.pf.forEach(w => L.push('   선생님 평어(포트폴리오 ' + (w.title || '') + '): ' + mask(w.text, st)));
    u.xl.forEach(x => L.push('   선생님 평어(' + x.label + '): ' + mask(x.text, st)));
    if (u.tier > 1 && u.bank.length) L.push('   예시 평어: ' + u.bank.slice(0, 3).join(' / '));
    if (u.tier > 1 || !u.plans.length) L.push('   단원 주요 활동: ' + (u.acts.slice(0, 8).join(', ') || u.unit));
    return L.join('\n');
  }).join('\n');
  const prompt = [
    '당신은 초등학교 담임교사의 "' + subjName + '" 교과 평어(세부능력 및 특기사항) 작성을 돕는 보조자입니다.',
    '아래 [고른 단원]마다 한 문장씩 써서, 단원 순서대로 자연스럽게 이어진 한 문단을 만듭니다.',
    '',
    '[작성 원칙]',
    STYLE,
    '- 단원 하나에 한 문장이 기본입니다(모두 ' + picked.length + '개 단원). 수행평가가 같은 단원에 둘 이상이면 한 문장에 합칩니다. 목표 분량은 ' + sents + '문장이며, 단원을 빼지 않습니다.',
    '- 1순위 단원: 선생님이 쓴 이 학생의 평어가 바탕입니다. 그 내용(무엇을 했고 무엇을 할 수 있는지)을 살려 한 문장으로 줄이고 다듬기만 합니다. 새로 지어내거나 두루뭉술하게 바꾸지 않습니다.',
    '- 1순위 단원 가운데 적어도 한 문장은 그 평어의 구체적인 내용(작품·활동 이름, 학생이 한 일)이 그대로 드러나게 씁니다. 이 문장이 이 학생만의 평어임을 보여 줍니다.',
    '- 2순위 단원: 예시 평어의 표현을 참고해 이 단원 활동으로 씁니다. 예시를 그대로 베끼지 않고, 수준이 있으면 그 수준에 맞춥니다.',
    '- 3순위 단원: 단원 주요 활동 가운데 대표 활동 하나를 골라, 그 활동에서 할 수 있게 된 것을 씁니다.',
    '- 수행평가가 있는 단원은 그 평가 내용이 무엇이었는지 드러나게 씁니다. 수준이 "하"이면 할 수 있게 된 부분까지만 사실대로 씁니다(예: "도움을 받아 ~함").',
    '',
    '[문체 — 결과·행동 중심, 간결하게]',
    '- 각 문장은 "어떤 활동에서 무엇을 어떻게 해냈는지(할 수 있는지)"만 씁니다. 예: "~을 읽고 인물의 마음을 짐작하여 까닭과 함께 말함.", "~의 원리를 이해하고 ~을 바르게 계산함."',
    '- 정성적인 표현은 쓰지 않습니다: 성실하게, 적극적으로, 즐겁게, 열심히, 흥미를 가지고, 뛰어난, 돋보임, 인상적임, 훌륭함, 우수함, 자신감 있게 같은 태도·감정·칭찬 꾸밈말과 "~기대됨", "~보임" 같은 끝맺음.',
    '- 선생님 평어에 칭찬·태도 표현이 있어도 그 안의 학습 결과만 남깁니다.',
    '- "상·중·하", "수준", "평가", "1순위" 같은 낱말과 성취기준 번호, 점수는 쓰지 않습니다.',
    '- 공백 포함 ' + limit + '자를 넘기지 않습니다.',
    TR ? '\n[전입생] ' + TR.date.slice(5, 7).replace(/^0/, '') + '월 ' + TR.date.slice(8).replace(/^0/, '') + '일에 전입한 학생입니다. 아래 단원은 전입 뒤의 것만 남겼습니다.' +
      (prevTxt ? '\n- 이전 학교 기록(아래)은 이미 나이스에 있습니다. 그 뒤에 이어 붙일 우리 학교 활동 내용만 씁니다. 이전 기록을 되풀이하지 않습니다.\n[이전 학교 기록 — 참고만]\n' + mask(prevTxt, st) : '') : '',
    '',
    styleBlock('subj_' + subj, picked.map(u => String(u.unit).replace(/^\d+\.\s*/, '').split(' ')[0])),
    '[고른 단원]',
    block,
    info.memo ? '\n[교사 메모 — 꼭 반영] ' + mask(info.memo, st) : '',
    '',
    '아래 JSON 형식으로만 답하세요. {"text": "완성된 최종 평어 한 문단"}'
  ].filter(x => x !== '').join('\n');
  return { text: clean(parseJson(await callAI(prompt, true)).text) };
}

/* ---------- 3) 창의적 체험활동 ---------- */
export async function draftChang(st, info) {
  const L = Object.assign({}, DEFAULT_LIMITS, M.settings.limits || {});
  const fmt = arr => arr.map(e => '- ' + (e.date || e.when || '') + ' ' + e.title + (e.detail ? ' — 세부: ' + mask(e.detail, st) : '')).join('\n') || '- 없음';
  const dong = info.dong || [], hasClub = !!(dong.length || info.clubNote || info.clubMemo);
  if (useDemo()) return { jayul: demoText(info.jayul.slice(0, 3).map(e => e.title + '에 참여'), 300),
    dong: hasClub ? demoText([info.angle ? '(' + info.angle + ')' : ''].concat(String(info.clubNote || '').split(/[.\n]/).filter(s => s.trim()).slice(0, 2), dong.map(e => e.title + '에 참여'), info.clubMemo ? [info.clubMemo] : []), 250) : '',
    jinro: info.jinro.length ? demoText(info.jinro.map(e => e.title + '에 참여'), 200) : '' };
  const avoid = (info.avoid || []).filter(Boolean).slice(0, 6);
  const prompt = [
    '당신은 초등학교 담임교사의 창의적 체험활동 특기사항 작성을 돕는 보조자입니다. 자율·자치, 동아리, 진로 세 영역을 따로 씁니다.',
    '',
    '[작성 원칙]',
    STYLE,
    '- 활동마다 "무엇을 했고, 그 과정에서 무엇을 느끼거나 배웠는지"를 학생 개인의 모습이 드러나게 한두 문장으로 씁니다.',
    '- 같은 반 다른 학생과 문장이 똑같아지지 않도록 활동의 초점과 표현을 다양하게 고릅니다.',
    '- 학생 개인 기록이 있으면 그 활동과 연결해 구체적으로 씁니다. 없으면 활동의 의미 중심으로 씁니다.',
    '- 자율·자치 글은 공백 포함 ' + L.chang + '자 이내, 동아리 글은 ' + L.dong + '자 이내, 진로 글은 ' + L.jinro + '자 이내로 씁니다. 활동이 많으면 중요한 활동을 골라 씁니다.',
    '- 동아리 활동은 자율·자치 글에 넣지 않고 동아리 글에만 씁니다.',
    '',
    '[행사 고르기와 세부 내용 — 복붙처럼 보이지 않게]',
    '- 영역마다 대표 행사 2~4개를 골라, 행사 이름만 나열하지 말고 그 행사에서 실제로 한 구체적인 활동을 씁니다.',
    '- "세부"는 선생님 메모와 알림장에서 이 학생 몫으로 고른 조각입니다. 문장을 그대로 옮기지 말고 2~3개로 쪼개거나 비슷한 표현으로 바꿔 씁니다. 세부에 없는 활동은 지어내지 않습니다.',
    info.actAngle ? '- 이 학생 글의 초점: ' + info.actAngle + '. 행사마다 이 초점으로 풀어 씁니다.' : '',
    (info.avoidJ || []).filter(Boolean).length ? '- 아래는 이미 다른 학생에게 쓴 자율·자치 글입니다. 첫머리, 문장 구조, 핵심 표현이 겹치지 않게 씁니다.\n' + info.avoidJ.filter(Boolean).slice(0, 4).map(t => '  · ' + mask(t, st)).join('\n') : '',
    '',
    hasClub ? [
      '[동아리 글 쓰는 법]',
      '- 아래 [선생님이 기록한 동아리 활동]이 바탕입니다. 기록에 없는 활동은 지어내지 않습니다.',
      '- 같은 동아리 학생들의 글이 서로 다르게 보이도록, 이 학생은 기록 가운데 일부 활동을 골라 순서와 문장 구조, 낱말을 바꿔 씁니다. 기록 문장을 그대로 옮기지 않습니다.',
      info.angle ? '- 이 학생 글의 초점: ' + info.angle + '. 이 초점을 중심으로 쓰되 기록에 있는 사실 안에서 씁니다.' : '',
      info.clubMemo ? '- [이 학생 동아리 메모]가 있으면 꼭 넣어 이 학생만의 모습을 드러냅니다.' : '',
      avoid.length ? '- 아래는 이미 다른 학생에게 쓴 동아리 글입니다. 첫머리, 문장 구조, 핵심 표현이 이 글들과 겹치지 않게 씁니다.\n' + avoid.map(t => '  · ' + mask(t, st)).join('\n') : ''
    ].filter(Boolean).join('\n') : '',
    '',
    styleBlock('chang', info.jayul.concat(info.jinro, dong).map(e => e.title.split(/\s/)[0])),
    schoolGuide('chang', '학교 창의적 체험활동 평가 계획 — 평가 관점 참고'),
    '[자율·자치 활동 (학생이 참여한 행사)]\n' + fmt(info.jayul),
    '',
    '[동아리 활동 (학생이 참여한 행사)]\n' + fmt(dong),
    info.clubNote ? '[선생님이 기록한 동아리 활동]\n' + mask(info.clubNote, st) : '',
    info.clubMemo ? '[이 학생 동아리 메모] ' + mask(info.clubMemo, st) : '',
    '',
    '[진로 활동 (학생이 참여한 행사)]\n' + fmt(info.jinro),
    '',
    info.personal ? '[학생 개인 기록]\n' + mask(info.personal, st) : '',
    info.memo ? '[교사 메모] ' + mask(info.memo, st) : '',
    '',
    '아래 JSON 형식으로만 답하세요. 동아리나 진로 자료가 없으면 그 칸은 빈 문자열로 둡니다.',
    '{"jayul": "자율·자치활동 특기사항", "dong": "동아리활동 특기사항", "jinro": "진로활동 특기사항"}'
  ].filter(x => x !== '').join('\n');
  const j = parseJson(await callAI(prompt, true));
  return { jayul: clean(j.jayul), dong: clean(j.dong), jinro: clean(j.jinro) };
}

/* ---------- 5) 하루 기록 → 학부모 칭찬 문자 본문 (여러 학생을 한 번에) ---------- */
// list: [{ st, items:[{sit,text}] }] → { [학생ID]: 본문 }. 본문의 학생 자리는 [이름] (받침 없는 이름처럼 조사)
export async function draftParentMsgs(list, opt) {
  opt = opt || {};
  const codes = list.map((x, i) => ({ code: 'S' + (i + 1), x }));
  const block = codes.map(({ code, x }) => '(' + code + ')\n' + x.items.map(it => '- ' + (it.sit ? '[' + mask(it.sit, x.st) + '] ' : '') + mask(it.text, x.st)).join('\n')).join('\n\n');
  const prompt = [
    '초등학교 담임교사가 오늘 학교에서 칭찬받을 일을 한 학생의 보호자에게 보내는 짧은 문자의 "본문"을 학생별로 쓰세요.',
    '',
    '[작성 원칙]',
    '- 따뜻하고 정중한 해요체로 2~3문장, 공백 포함 ' + (opt.len || 110) + '자 안팎.',
    '- 아래 기록에 있는 구체적인 행동을 담아, 보호자가 장면을 떠올릴 수 있게 씁니다. 기록에 없는 일은 지어내지 않고, 과장하지 않습니다.',
    '- 학생은 반드시 "[이름]"이라고만 쓰고, 조사는 받침 없는 이름처럼 붙입니다. (예: [이름]가, [이름]는, [이름]를, [이름]와, [이름]의)',
    '- 다른 학생은 "친구"라고 씁니다.',
    '- 인사말("안녕하세요")과 맺음말("감사합니다"), 교사 이름은 쓰지 않습니다. 본문만 씁니다.',
    '- 지적, 비교, 성적 이야기는 쓰지 않습니다.',
    '- 학생마다 첫머리와 표현을 다르게 써서 같은 문장이 되풀이되지 않게 합니다.',
    opt.tone ? '- 선생님 지침: ' + opt.tone : '',
    '',
    '[오늘의 칭찬 기록 — 괄호 안은 학생 번호]',
    block,
    '',
    '아래 JSON 형식으로만 답하세요. {"S1": "본문", "S2": "본문"}'
  ].filter(x => x !== '').join('\n');
  const j = parseJson(await callAI(prompt, true));
  const out = {};
  codes.forEach(({ code, x }) => { if (j[code]) out[x.st.id] = clean(j[code]); });
  return out;
}

/* ---------- 4) 학부모용 앨범의 담임 편지 초안 ---------- */
export async function draftLetter(st, summary) {
  if (useDemo()) return '[체험용 예시] 한 해 동안 ' + summary.slice(0, 80) + ' 모습을 보여 주어 고마웠어요. 앞으로도 지금처럼 밝게 자라길 응원합니다.';
  const prompt = [
    '초등학교 담임교사가 학년 말에 학생과 학부모에게 건네는 짧은 편지를 쓰세요.',
    '- 학생에게 직접 말하듯 따뜻한 존댓말(해요체)로 4~6문장, 300자 안팎.',
    '- 아래 기록에 있는 구체적인 모습 2~3가지를 언급하고, 내년을 응원하며 마무리합니다.',
    '- 이름은 "학생" 자리에 [이름]이라고 씁니다. 자료에 없는 일은 지어내지 않습니다.',
    '',
    '[한 해 기록 요약]', mask(summary, st),
    '', '편지 본문만 출력하세요.'
  ].join('\n');
  return String(await callAI(prompt, false)).trim().replace(/\[이름\]/g, st.name.length === 3 ? st.name.slice(1) : st.name);
}
