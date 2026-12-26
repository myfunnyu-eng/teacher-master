/* =====================================================================
 * report.js : 나이스 생활통지표 양식에 평어를 채워 줄 수와 쪽수를 잼
 *   칸 크기(mm)·줄 바꿈·쪽 넘김은 2026학년도 2학기 나이스 통지표를 재서 맞춘 값.
 *   실제 통지표 26명분(글 칸 321개)과 줄 수·쪽 나눔이 모두 같았음. 숫자를 바꾸면 어긋남.
 * ===================================================================== */
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* 통지표 과목 순서 */
export const RP_SUBJ = ['국어', '학교자율', '사회', '도덕', '수학', '과학', '체육', '음악', '미술', '영어'];

const EM = 3.528, LINE = 4.98, TOP = 16.9, BOTTOM = 278, HEAD = 9.5; // 10pt 한 글자, 한 줄, 새 쪽 시작, 쪽 아래 끝, 파란 제목 높이
const WIDTH = { subj: 140.3, chang: 131.3, haeng: 174.5 }; // 글이 들어가는 너비
/* 글자 너비(em). 굴림은 글자마다 다르고(교과·행발), 굴림체는 반각이 0.5(창체) */
const GULIM = [.333, .333, .375, .75, .598, .875, .688, .283, .375, .375, .5, .625, .334, .625, .334, .417, .574, .574, .574, .574, .574, .574, .574, .574, .574, .574, .334, .334, .625, .625, .625, .542, 1, .646, .677, .718, .722, .625, .596, .77, .73, .27, .5, .635, .543, .812, .699, .77, .637, .773, .666, .633, .582, .711, .6, .895, .625, .625, .625, .5, .917, .5, .542, .5, .333, .562, .605, .572, .605, .567, .342, .605, .571, .241, .241, .5, .231, .861, .58, .605, .605, .605, .333, .525, .313, .57, .5, .75, .5, .5, .5, .5, .5, .5, .792];
const GULIM_ETC = { '·': .375, '“': .5, '”': .5, '‘': .333, '’': .333, '×': .833, '÷': .833, '–': .5 };
const glyph = (ch, mono) => { const c = ch.charCodeAt(0); if (c >= 32 && c < 127) return mono ? .5 : GULIM[c - 32]; return mono ? 1 : GULIM_ETC[ch] || 1; };

/** 글 → 줄 목록. 나이스는 낱말이 아니라 글자 단위로 줄을 바꾸고, 줄 끝 공백은 넘쳐도 둠 */
export function breakLines(text, kind) {
  const out = [], W = WIDTH[kind], mono = kind === 'chang';
  String(text || '').replace(/\r/g, '').split('\n').forEach(p => {
    let line = '', w = 0;
    for (const ch of p) {
      const a = glyph(ch, mono) * EM;
      if (w + a > W && ch !== ' ') { out.push({ t: line, w, full: true }); line = ''; w = 0; }
      line += ch; w += a;
    }
    out.push({ t: line, w, full: false });
  });
  return out;
}
const rowH = n => n === 1 ? 6 : n * LINE;

/** 창체 칸의 글: 자율·자치 / 동아리(부서명) / 덧붙는 줄(스포츠클럽 등) / 진로 */
export function changText(c, o) {
  const dong = String(c.dong || '').trim(), P = [String(c.jayul || c.text || '').trim(), dong && o.club && dong[0] !== '(' ? '(' + o.club + ') ' + dong : dong].filter(Boolean);
  String(o.extra || '').split('\n').map(s => s.trim()).filter(Boolean).forEach(x => P.push('', x));
  if (String(c.jinro || '').trim()) P.push('', String(c.jinro).trim());
  return P.join('\n').trim();
}

/** 한 학생의 통지표를 쪽으로 나눔.
 *  R = { no, name, chang, haeng, subj: { 국어: 글 } }, o = 설정, guess = 빈 칸을 몇 줄로 어림할지 { subj:{국어:n}, chang, haeng }
 *  → { pages: [[조각]], lines: {…}, end } */
export function layout(R, o, guess) {
  guess = guess || {};
  const pages = [[]], lines = { subj: {}, subjAll: 0 }; let y = 39.8;
  const cur = () => pages[pages.length - 1];
  const turn = () => { pages.push([]); y = TOP; };
  const heading = (t, need) => { if (y + HEAD + need > BOTTOM) turn(); cur().push({ k: 'title', t, y: y + 3 }); y += HEAD; };
  const cell = (text, kind, g) => { const has = !!String(text || '').trim(), n = Math.max(1, g || 3); return has ? { L: breakLines(text, kind), empty: false } : { L: Array.from({ length: n }, () => ({ t: '', full: false })), empty: true }; };
  /* 표: 머리줄 + 글 줄들. 쪽이 넘치면 줄 단위로 자르고, 새 쪽에 머리줄을 다시 붙임 */
  const table = (kind, headH, rows) => {
    let box = null;
    const open = () => { box = { k: kind, y, rows: [], h: headH }; cur().push(box); y += headH; };
    open();
    rows.forEach(r => {
      let rest = r.L;
      while (rest.length) {
        let n = rest.length; while (n && y + rowH(n) > BOTTOM) n--;
        if (!n) { if (!box.rows.length) cur().pop(); turn(); open(); continue; }
        box.rows.push(Object.assign({}, r, { L: rest.slice(0, n), h: rowH(n) })); box.h += rowH(n); y += rowH(n); rest = rest.slice(n);
      }
    });
  };
  const subj = () => {
    const rows = RP_SUBJ.map(s => Object.assign({ label: s === '학교자율' ? o.own || '학교자율시간' : s, subj: s }, cell((R.subj || {})[s], 'subj', (guess.subj || {})[s])));
    rows.forEach(r => { lines.subj[r.subj] = r.empty ? 0 : r.L.length; lines.subjAll += r.L.length; });
    heading('학기말 종합의견', 12); table('subj', 6, rows);
  };
  const rest = () => {
    heading('출결상황', 18.9); cur().push({ k: 'att', y }); y += 18.9;
    const c = cell(R.chang, 'chang', guess.chang || 25), h = cell(R.haeng, 'haeng', guess.haeng || 6);
    lines.chang = c.empty ? 0 : c.L.length; lines.haeng = h.empty ? 0 : h.L.length;
    heading('창의적체험활동상황', Math.min(12 + rowH(c.L.length), BOTTOM - TOP - HEAD)); // 창체 표는 자르지 않고 통째로 다음 쪽으로 넘김
    table('chang', 12, [c]);
    heading('행동특성 및 종합의견', 12); table('haeng', 6, [h]);
  };
  if (o.order === 'first') { rest(); subj(); } else { subj(); rest(); }
  return { pages, lines, end: y, left: Math.max(0, Math.floor((BOTTOM - y) / LINE)) };
}

/* ---------------- 그리기 ---------------- */
const box = (x, y, w, h, html, cls) => `<div class="c ${cls || ''}" style="left:${x.toFixed(2)}mm;top:${y.toFixed(2)}mm;width:${w.toFixed(2)}mm;height:${h.toFixed(2)}mm">${html}</div>`;
const strip = (x, y, h, cells) => cells.map(([w, t, b]) => { const s = box(x, y, w, h, esc(t), 'bd' + (b ? ' b' : '')); x += w; return s; }).join('');
/* 줄마다 너비를 정해 그려서, 컴퓨터에 굴림이 없거나 화면 글꼴 폭이 달라도 줄이 넘치지 않음 */
function linesHtml(r, W, mono) {
  if (r.empty) return `<span class="none">앱에 아직 글이 없어요 (${r.L.length}줄로 어림)</span>`;
  const h = r.L.length * LINE;
  return `<svg width="${W}mm" height="${h.toFixed(2)}mm" viewBox="0 0 ${W} ${h.toFixed(2)}">` + r.L.map((l, i) => {
    const t = l.t.replace(/\s+$/, ''); if (!t) return '';
    const w = l.full ? W : Math.min(W, l.w - (l.t.length - t.length) * glyph(' ', mono) * EM);
    return `<text x="0" y="${(i * LINE + 3.65).toFixed(2)}" textLength="${w.toFixed(2)}">${esc(t)}</text>`;
  }).join('') + '</svg>';
}
function pieceHtml(p) {
  let y = p.y;
  if (p.k === 'title') return box(16.6, y + 1, 3.7, 4, '', 'mk') + box(20.8, y, 80, 6.2, esc(p.t), 'tt');
  if (p.k === 'att') {
    const x = 16.9, U = [10.5, 12.3, 10.5]; let s = box(x, y, 15.4, 13.3, '수업일수', 'bd b') + box(x + 148.2, y, 30.9, 13.3, '특기사항', 'bd b');
    ['결석일수', '지각', '조퇴', '결과'].forEach((t, i) => { let q = x + 15.4 + i * 33.2; s += box(q, y, 33.2, 5.6, t, 'bd b'); ['질병', '미인정', '기타'].forEach((u, j) => { const w = U[j]; s += box(q, y + 5.6, w, 7.7, u, 'bd b') + box(q, y + 13.3, w, 5.6, '.', 'bd'); q += w; }); });
    return s + box(x, y + 13.3, 15.4, 5.6, esc(p.days || ''), 'bd') + box(x + 148.2, y + 13.3, 30.9, 5.6, '', 'bd');
  }
  if (p.k === 'chang') {
    const h = p.rows.reduce((a, r) => a + r.h, 0), x = 16.8;
    return box(x, y, 180, 6, '창 의 적 체 험 활 동 상 황', 'bd b') + box(x, y + 6, 44.9, 6, '영역', 'bd b') + box(x + 44.9, y + 6, 135.1, 6, '특기사항', 'bd b')
      + ['자율·자치활동', '동아리활동', '진로활동'].map((t, i) => box(x, y + 12 + i * h / 3, 44.9, h / 3, t, 'bd')).join('') + box(x + 44.9, y + 12, 135.1, h, p.rows.map(q => linesHtml(q, 131.5, true)).join(''), 'bd tx che');
  }
  if (p.k === 'haeng') return box(16.7, y, 179.8, 6, '행동특성 및 종합의견', 'bd b') + box(16.7, y + 6, 179.8, p.rows[0].h, linesHtml(p.rows[0], 174.5), 'bd tx wide');
  let s = box(16.7, y, 34.7, 6, '교과(목)', 'bd b') + box(51.4, y, 145.1, 6, '학기말 종합의견', 'bd b'); y += 6;
  p.rows.forEach(r => { s += box(16.7, y, 34.7, r.h, esc(r.label), 'bd') + box(51.4, y, 145.1, r.h, linesHtml(r, 141.5), 'bd tx'); y += r.h; });
  return s;
}
/** 통지표 쪽들의 HTML. o = 설정 + { year, grade, cls } */
export function pagesHtml(R, L, o) {
  const n = L.pages.length;
  return L.pages.map((P, i) => `<section class="rp" aria-label="${esc(R.name)} 통지표 ${i + 1}쪽">` + (i ? '' :
    box(16.4, 13.1, 180, 9.9, '생활통지표', 'big') + box(130, 23, 66.4, 5.8, `<b>${esc(o.year)}</b> 학년도 <b>${esc(o.sem)}</b> 학기`, 'yr')
    + box(16.6, 26.4, 3.7, 4, '', 'mk') + box(20.8, 25.4, 80, 6.2, '기본학적사항', 'tt')
    + strip(16.6, 33.5, 6.3, [[10.8, '학년', 1], [14.5, o.grade], [9.2, '반', 1], [18.4, o.cls], [11.6, '번호', 1], [12.4, R.no], [11.8, '성명', 1], [36.2, R.name], [14.8, '담임명', 1], [39.7, o.teacher || '']]))
    + P.map(p => pieceHtml(p.k === 'att' ? Object.assign({ days: o.days }, p) : p)).join('')
    + box(16.6, 284, 80, 6.4, esc(o.school || ''), 'sch') + box(102, 284, 12, 6, (i + 1) + '/' + n, 'b')
    + strip(118.5, 284, 5.7, [[9.3, '반', 1], [14.3, o.cls, 1], [10.5, '번호', 1], [14.7, R.no, 1], [10.8, '성명', 1], [18.1, R.name, 1]]) + '</section>').join('');
}
