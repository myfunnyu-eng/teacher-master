/* =====================================================================
 * subjsrc.js : 교과 평어 소스 정리
 *  - 학기의 모든 단원마다 소스를 모음
 *  - 소스 순위: 1) 선생님이 쓴 개별 평어(포트폴리오 AI평어 · 올해 엑셀)  2) 출판사·예시 평어(문장 은행)  3) 교육과정 활동으로 AI 작성
 *  - 문장 수만큼 단원을 고름: 수행평가 단원은 항상, 개별 평어 단원 최소 1개, 나머지는 1순위 → 2순위 → 3순위에서 무작위
 * ===================================================================== */
import { M, unitsFor, plansFor } from './model.js';

const SKIP_UNIT = /^(수학\s*잇기|학기\s*[말초].*|계|합계|소계|단원\s*도입)$/;
const SKIP_ACT = /배울 내용|마무리|단원 도입|살펴보기$/;
export const unitNo = s => { const m = String(s || '').match(/^\s*(\d{1,2})\s*[.단)\s]/) || String(s || '').match(/(\d{1,2})\s*단원/); return m ? m[1] : ''; };
const core = s => String(s || '').replace(/^\s*\d{1,2}\s*[.)]?\s*(단원)?/, '').replace(/[\s()·,.'"‘’]/g, '');
const words = s => Array.from(new Set(String(s || '').replace(/[()×÷,·‘’'"?!~\[\]⑴⑵★]/g, ' ').split(/\s+/)
  .map(w => w.replace(/(하기|해요|해\s*볼까요|볼까요|하며|하고|에서|으로|에게|을|를|이|가|의|에|와|과|은|는|로|기)$/, ''))
  .filter(w => w.length >= 2 && !/^(알아|알기|이해|여러|가지|다양한|통해|활동|구해|만들어|해요|볼까요|자리|창의|역량)$/.test(w))));

/**
 * 출판사 평어 txt 읽기: "1. 단원 이름" → "잘함/보통/노력 요함" → "- 문장(여러 줄로 끊김)" 모양을
 * "단원 [수준]<탭>문장" 한 줄씩으로. 모양이 다르면 줄 그대로.
 */
const LEVEL_RE = /^(매우\s*잘함|잘함|보통|노력\s*요함|노력\s*필요|상|중|하)$/;
export function parseBankText(text) {
  const out = []; let unit = '', lv = '', cur = '';
  const flush = () => { const s = cur.replace(/\s+/g, ' ').trim(); if (s.length > 15) out.push((unit || lv ? (unit + (lv ? ' [' + lv + ']' : '')).trim() + '\t' : '') + s); cur = ''; };
  String(text || '').replace(/\r/g, '').split('\n').forEach(raw => {
    const l = raw.trim(); if (!l) return;
    if (l.indexOf('\t') >= 0) { flush(); out.push(l); return; }
    if (LEVEL_RE.test(l)) { flush(); lv = l.replace(/\s/g, ' '); return; }
    if (/^\d{1,2}\s*[.)]\s*\S/.test(l) && l.length <= 40 && !/[.다함음]$/.test(l)) { flush(); unit = l; lv = ''; return; }
    if (/^[-•·▪◦○*]\s*/.test(l)) { flush(); cur = l.replace(/^[-•·▪◦○*]\s*/, ''); return; }
    if (cur) { cur += ' ' + l; if (/(함|음|임|됨|있음|[.])$/.test(l)) flush(); return; }
    if (l.length > 15) { cur = l; flush(); }
  });
  flush();
  return out.join('\n');
}
const LV_OF = { 상: /매우|잘함|^상$/, 중: /보통|^중$/, 하: /노력|^하$/ };

/** 문장 은행 줄들 (묶음이 여러 개면 모두) */
export function bankLines(kind) {
  const b = (M.banks || {})[kind] || {};
  const packs = Array.isArray(b.packs) ? b.packs : (b.text ? [{ name: '기존 자료', text: b.text }] : []);
  const out = [];
  packs.forEach(p => String(p.text || '').split('\n').forEach(l => {
    const parts = l.split('\t'), s = parts.pop().trim(), tag = parts.join(' ').trim();
    if (s.length > 15) out.push({ tag, s, pack: p.name || '' });
  }));
  return out;
}

/** 단원 하나에 어울리는 은행 문장 (분류가 단원 번호·이름과 맞거나, 문장에 단원 낱말이 들어간 것) */
function bankFor(lines, u, level) {
  const lvl = level && LV_OF[level];
  const lvTag = l => (String(l.tag).match(/\[([^\]]+)\]/) || [])[1] || '';
  const n = unitNo(u.unit), c = core(u.unit).slice(0, 4), ws = words(u.unit + ' ' + (u.acts || []).filter(a => !SKIP_ACT.test(a)).join(' ')).slice(0, 30);
  return lines.map(l => {
    let sc = 0;
    if (l.tag && ((n && unitNo(l.tag) === n) || (c.length >= 2 && core(l.tag).indexOf(c) >= 0))) sc += 5;
    else if (l.tag && (unitNo(l.tag) || core(l.tag).length >= 4)) return { l, sc: 0 }; // 다른 단원 이름이 붙은 문장
    if (c.length >= 2 && l.s.replace(/\s/g, '').indexOf(c) >= 0) sc += 3;
    sc += ws.filter(w => l.s.indexOf(w) >= 0).length;
    const lt = lvTag(l);
    if (lt && sc >= 2) sc += lvl ? (lvl.test(lt) ? 3 : -2) : (LV_OF.상.test(lt) ? 1 : 0); // 학생 수준에 맞는 예시를 먼저
    return { l, sc };
  }).filter(x => x.sc >= 3).sort((a, b) => b.sc - a.sc).slice(0, 3).map(x => x.l.s);
}

/** 활동 이름·날짜로 단원 찾기 */
function findUnit(units, label, date) {
  const n = unitNo(label);
  if (n) { const u = units.find(u => unitNo(u.unit) === n); if (u) return u; }
  const t = String(label || '').replace(/\s/g, '');
  const byName = units.find(u => { const c = core(u.unit); return c.length >= 2 && (t.indexOf(c.slice(0, 4)) >= 0 || c.indexOf(t) >= 0 && t.length >= 3); });
  if (byName) return byName;
  const ws = words(label);
  const byAct = units.map(u => ({ u, sc: ws.filter(w => (u.acts || []).join(' ').indexOf(w) >= 0).length + 2 * ws.filter(w => String(u.unit).indexOf(w) >= 0).length })).sort((a, b) => b.sc - a.sc)[0];
  if (byAct && byAct.sc >= 2) return byAct.u;
  const mo = Number(String(date || '').slice(5, 7));
  if (mo) {
    const ord = m => (m < 3 ? m + 12 : m);
    const cand = units.filter(u => Number(u.month) && ord(Number(u.month)) <= ord(mo)).sort((a, b) => ord(Number(b.month)) - ord(Number(a.month)));
    if (cand.length) return cand[0];
  }
  return null;
}

/**
 * 학생 한 명의 단원별 소스표
 * opt: { works, xl, X (학생 교과 초안), xbank, sem, transferDate, beforeTransfer }
 */
export function subjUnits(subj, sem, opt) {
  const X = opt.X || {}, lv = X.lv || {}, offW = X.offW || {}, offX = X.offX || {}, xlv = X.xlv || {};
  // 같은 단원이 여러 줄(달)로 나뉘어 있으면 하나로 합치고, 시기 → 단원 번호 순으로 정렬
  const ord = m => { m = Number(m) || 0; return m && m < 3 ? m + 12 : m; };
  const units = [];
  unitsFor(subj, sem).filter(u => !SKIP_UNIT.test(String(u.unit).trim())).forEach(u => {
    const id = unitNo(u.unit) ? 'n' + unitNo(u.unit) : 'c' + core(u.unit);
    const acts = (u.acts || []).filter(a => !SKIP_ACT.test(a));
    const old = units.find(x => x.id === id);
    if (old) { acts.forEach(a => { if (!old.acts.includes(a)) old.acts.push(a); }); if (ord(u.month) && (!ord(old.month) || ord(u.month) < ord(old.month))) old.month = u.month; return; }
    units.push({ id, key: 'u:' + id, unit: u.unit, month: u.month, acts, plans: [], pf: [], xl: [], xlv: [], bank: [] });
  });
  units.sort((a, b) => (ord(a.month) || 99) - (ord(b.month) || 99) || (Number(unitNo(a.unit)) || 99) - (Number(unitNo(b.unit)) || 99)).forEach((u, i) => { u.order = i; });
  const extra = (label, date) => { const old = units.find(u => u.extra && u.unit === label); if (old) return old; const u = { key: 'x:' + label, unit: label, month: String(date || '').slice(5, 7).replace(/^0/, ''), acts: [], order: 900 + units.length, plans: [], pf: [], xl: [], xlv: [], bank: [], extra: true }; units.push(u); return u; };
  const td = opt.transferDate;
  plansFor(subj, sem).forEach(p => {
    if (td && opt.beforeTransfer && opt.beforeTransfer(p.month, td)) return;
    const u = findUnit(units, p.unit) || extra(p.unit || p.content);
    u.plans.push({ id: p.id, content: p.content, type: p.type, std: p.std, level: lv[p.id] || '', crit: lv[p.id] && p.lv ? p.lv[lv[p.id]] : '', lv: p.lv });
  });
  (opt.xl || []).forEach(i => {
    if (offX[i.label]) return;
    const u = findUnit(units, i.label) || extra(i.label);
    if (i.text) u.xl.push({ label: i.label, text: i.text });
    else u.xlBlank = (u.xlBlank || []).concat(i.label);
  });
  (opt.xbank || []).forEach(b => { const l = xlv[b.label]; if (l && b.lv[l]) { const u = findUnit(units, b.label) || extra(b.label); u.xlv.push(b.lv[l]); } });
  (opt.works || []).forEach(w => {
    if (offW[w.id] || !w.eval) return;
    if ((opt.xl || []).some(i => i.text && !offX[i.label] && opt.same && opt.same(i.text, w.eval))) return; // 엑셀에 같은 평어 → 한 번만
    const u = findUnit(units, w.title, w.date) || extra(w.title, w.date);
    u.pf.push({ id: w.id, title: w.title, date: w.date, text: w.eval, at: Number(w.createdAt) || 0 });
  });
  const lines = bankLines('subj_' + subj);
  units.forEach(u => {
    u.bank = u.xlv.concat(bankFor(lines, u, (u.plans.find(p => p.level) || {}).level));
    u.tier = (u.pf.length || u.xl.length) ? 1 : u.bank.length ? 2 : 3;
    u.must = u.plans.length > 0;
  });
  return units.filter(u => !u.extra || u.plans.length || u.pf.length || u.xl.length || u.xlv.length);
}

const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** 단원 고르기: 수행평가 단원 전부 + 개별 평어 단원 최소 1개 + 남은 자리는 1→2→3순위 무작위 */
export function pickUnits(units, n) {
  const sel = units.filter(u => u.must);
  if (!sel.some(u => u.tier === 1)) { const t1 = shuffle(units.filter(u => u.tier === 1 && !sel.includes(u))); if (t1.length) sel.push(t1[0]); }
  [1, 2, 3].forEach(t => shuffle(units.filter(u => u.tier === t && !sel.includes(u))).forEach(u => { if (sel.length < n) sel.push(u); }));
  return sel.sort((a, b) => a.order - b.order).map(u => u.key);
}
export const sentsHi = s => Number(String(s || '3~4').split('~').pop()) || 4;
/** 저장된 선택이 있으면 그대로(지금 단원표에 있는 것만), 없으면 새로 고름 */
/** 단원의 개별 평어 출처 (포트폴리오 작품 w:id, 엑셀 x:단원) */
const srcIds = u => u.pf.map(w => 'w:' + w.id).concat(u.xl.map(x => 'x:' + x.label));
/** 고를 때 이미 있던 개별 평어 출처를 적어 둠 → 그 뒤 새로 생긴 개별 평어 단원은 자동으로 체크 */
export function markPicked(units, X) { X.seen1 = units.reduce((a, u) => a.concat(srcIds(u)), []); }
export function chosenUnits(units, X, sents) {
  let keys = Array.isArray(X.pick) ? X.pick.filter(k => units.some(u => u.key === k)) : null;
  if (!keys || !keys.length) { keys = pickUnits(units, sentsHi(sents)); X.pick = keys; markPicked(units, X); }
  else {
    if (!Array.isArray(X.seen1)) {
      // 예전에 고른 학생: 마지막 초안을 쓴 뒤 올린 포트폴리오 작품만 새것으로 봄
      const t = Number(X.genAt) || 0;
      X.seen1 = units.reduce((a, u) => a.concat(u.pf.filter(w => !t || !w.at || w.at <= t).map(w => 'w:' + w.id), u.xl.map(x => 'x:' + x.label)), []);
    }
    const seen = new Set(X.seen1);
    units.forEach(u => {
      const fresh = srcIds(u).filter(id => !seen.has(id));
      if (!fresh.length) return;
      if (!keys.includes(u.key)) keys.push(u.key);
      fresh.forEach(id => { seen.add(id); X.seen1.push(id); });
    });
    X.pick = keys;
  }
  units.filter(u => u.must && !keys.includes(u.key)).forEach(u => keys.push(u.key));
  return units.filter(u => keys.includes(u.key));
}
