/* =====================================================================
 * neis-guide.js : "나이스 올리기" 그림 설명서
 *  - 화면 그림은 SVG로 직접 그린 본뜬 그림입니다 (실제 학생 자료·실제 나이스 화면 캡처 없음).
 *  - 그림 속 이름(김하나·이두리·박세나)은 지어낸 이름입니다.
 * ===================================================================== */

const C = { ink: '#1f2a27', sub: '#5d6964', line: '#d9d3c4', panel: '#fffdf8', bg: '#f4f2ec', brand: '#2f5d50', soft: '#e7efe9', hi: '#d2452b', blue: '#2f5677', gold: '#b7892d' };
const X = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 12}" font-weight="${o.bold ? 700 : 400}" fill="${o.fill || C.ink}" text-anchor="${o.anchor || 'start'}">${X(s)}</text>`;
const box = (x, y, w, h, o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r == null ? 6 : o.r}" fill="${o.fill || '#fff'}" stroke="${o.stroke || C.line}" stroke-width="${o.sw || 1}"${o.dash ? ' stroke-dasharray="5 3"' : ''}/>`;
/** 버튼. hl=true면 빨간 테두리로 강조 */
const btn = (x, y, w, label, o = {}) => (o.hl ? box(x - 4, y - 4, w + 8, 34, { fill: 'none', stroke: C.hi, sw: 2.5, dash: true, r: 9 }) : '')
  + box(x, y, w, 26, { fill: o.pri ? C.brand : '#fff', stroke: o.pri ? C.brand : '#bdb6a6' }) + t(x + w / 2, y + 17, label, { anchor: 'middle', fill: o.pri ? '#fff' : C.ink, bold: o.pri, size: o.size || 12 });
/** 빨간 번호 동그라미 */
const num = (n, x, y) => `<circle cx="${x}" cy="${y}" r="12" fill="${C.hi}"/>${t(x, y + 4.5, n, { anchor: 'middle', fill: '#fff', bold: true, size: 13 })}`;
/** 마우스 화살표 */
const cur = (x, y) => `<path d="M${x} ${y} l0 18 l5 -5 l4 9 l3 -1.5 l-4 -8.5 l7 0 z" fill="#fff" stroke="#111" stroke-width="1.2"/>`;
const sel = (x, y, w, label, o = {}) => (o.hl ? box(x - 4, y - 4, w + 8, 34, { fill: 'none', stroke: C.hi, sw: 2.5, dash: true, r: 9 }) : '') + box(x, y, w, 26, { stroke: '#bdb6a6' }) + t(x + 8, y + 17, label) + t(x + w - 14, y + 17, '▾', { fill: C.sub });
/** 브라우저 창 틀 */
function win(w, h, url, body, o = {}) {
  return `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${X(o.alt || url)}" style="width:100%;max-width:${w}px;height:auto;display:block;font-family:inherit">
  ${box(1, 1, w - 2, h - 2, { fill: C.bg, stroke: '#c9c2b2', r: 10 })}
  <rect x="1" y="1" width="${w - 2}" height="34" rx="10" fill="#e9e5da"/><rect x="1" y="24" width="${w - 2}" height="11" fill="#e9e5da"/>
  <circle cx="18" cy="18" r="5" fill="#e0685a"/><circle cx="34" cy="18" r="5" fill="#e6b84a"/><circle cx="50" cy="18" r="5" fill="#6cbf6a"/>
  ${box(70, 8, w - 150, 20, { fill: '#fff', stroke: '#d6d0c2', r: 10 })}${t(82, 22, url, { size: 11, fill: C.sub })}
  ${o.ext ? o.ext : ''}
  ${body}</svg>`;
}
/** 확장 프로그램 아이콘(도구 막대) */
const extIcon = (x, y, hl) => (hl ? box(x - 5, y - 5, 30, 30, { fill: 'none', stroke: C.hi, sw: 2.5, dash: true, r: 8 }) : '') + box(x, y, 20, 20, { fill: C.brand, stroke: C.brand, r: 5 }) + t(x + 10, y + 14.5, 'N', { anchor: 'middle', fill: '#fff', bold: true, size: 11 });

/* ---------- 그림들 ---------- */
const IMG = {
  install: () => win(620, 300, 'whale://extensions   (크롬은 chrome://extensions, 엣지는 edge://extensions)', `
    ${t(24, 66, '확장 앱', { size: 18, bold: true })}
    ${t(470, 66, '개발자 모드', { size: 12, anchor: 'end' })}
    ${box(482, 52, 40, 20, { fill: C.brand, stroke: C.brand, r: 10 })}<circle cx="511" cy="62" r="7" fill="#fff"/>
    ${box(476, 46, 52, 32, { fill: 'none', stroke: C.hi, sw: 2.5, dash: true, r: 10 })}${num(1, 548, 62)}
    ${btn(24, 92, 200, '압축해제된 확장 앱 로드', { hl: true })}${num(2, 244, 105)}${btn(262, 92, 110, '확장 앱 압축')}${btn(392, 92, 90, '업데이트')}
    ${box(300, 140, 300, 140, { fill: '#fff', stroke: '#aaa' })}${t(312, 162, '폴더 선택', { bold: true })}
    ${t(320, 188, '📁 통합', { fill: C.sub })}
    ${box(312, 198, 276, 24, { fill: '#dbe8f5', stroke: '#9fbbd8', r: 4 })}${t(320, 215, '📁 나이스올리기-확장프로그램', { bold: true })}
    ${t(320, 242, '📁 기초자료', { fill: C.sub })}${btn(500, 248, 80, '폴더 선택', { pri: true, hl: true })}${num(3, 590, 236)}
    ${box(24, 140, 256, 110, { fill: '#fff' })}${extIcon(38, 156)}${t(68, 171, '나이스 올리기', { bold: true, size: 13 })}${t(38, 198, '나이스 입력 화면에 통합앱 글을 넣어요', { size: 11, fill: C.sub })}
    ${t(38, 232, '세부정보   삭제', { size: 11, fill: C.blue })}${t(262, 232, '↻', { size: 16, anchor: 'end', fill: C.brand, bold: true })}
    ${t(24, 284, '↑ 로드되면 이렇게 보여요. 파일을 고친 뒤에는 ↻(새로고침)을 눌러요.', { size: 11, fill: C.sub })}`, { alt: '확장 프로그램 설치 화면' }),

  pin: () => win(620, 220, 'gen.neis.go.kr', `
    ${t(560 - 30, 22, '🧩', { size: 15 })}${box(522, 6, 28, 26, { fill: 'none', stroke: C.hi, sw: 2.5, dash: true, r: 7 })}${num(1, 506, 19)}
    ${box(330, 40, 270, 120, { fill: '#fff', stroke: '#aaa' })}${t(344, 62, '확장 앱', { bold: true })}
    ${extIcon(344, 76)}${t(372, 91, '나이스 올리기')}${t(574, 91, '📌', { size: 14, anchor: 'end' })}
    ${box(552, 72, 30, 28, { fill: 'none', stroke: C.hi, sw: 2.5, dash: true, r: 7 })}${num(2, 596, 86)}
    ${t(344, 128, '📌을 누르면 주소창 옆에 아이콘이', { size: 11, fill: C.sub })}${t(344, 146, '늘 보여서 찾기 쉬워요.', { size: 11, fill: C.sub })}
    ${t(24, 196, '→ 그다음부터는 주소창 옆', { size: 13 })}${extIcon(200, 181)}${t(230, 196, '아이콘을 누르면 확장 프로그램 창이 열려요.', { size: 13 })}`, { alt: '확장 프로그램 고정하기', ext: '' }),

  app: () => win(620, 330, '통합앱 › 연말 종합 › 나이스 올리기', `
    ${box(12, 44, 130, 274, { fill: '#f0ece2', stroke: 'none' })}
    ${t(24, 68, '연말 종합', { bold: true, size: 12, fill: C.sub })}${t(24, 92, '행동발달 평어', { size: 12 })}${t(24, 114, '창체 평어', { size: 12 })}${t(24, 136, '교과 평어', { size: 12 })}
    ${box(18, 146, 118, 26, { fill: C.soft, stroke: C.brand })}${t(26, 163, '🏫 나이스 올리기', { bold: true, size: 12, fill: C.brand })}${num(1, 136, 140)}
    ${box(154, 44, 454, 60, { fill: '#fff' })}${t(166, 64, '① 영역 고르기', { bold: true })}${sel(166, 72, 170, '교과 학기말 종합의견', { hl: true })}${sel(350, 72, 90, '과학')}${num(2, 330, 62)}
    ${box(154, 112, 454, 64, { fill: '#fff' })}${t(166, 132, '② 미리보기 · 바이트 검사', { bold: true })}
    ${t(166, 160, '26/26 바로 넣을 수 있음', { size: 12, fill: C.brand, bold: true })}${t(340, 160, '빨간 표시 줄은 넣지 않아요', { size: 11, fill: C.sub })}
    ${box(154, 184, 454, 134, { fill: '#fff' })}${t(166, 204, '③ 나이스용 엑셀', { bold: true })}
    ${btn(166, 214, 150, '📗 나이스용 엑셀 받기')}${btn(324, 214, 150, '엑셀 · CSV 가져와서 검사')}
    ${btn(166, 262, 210, '확장 프로그램용 자료 복사', { hl: true, pri: true })}${num(3, 396, 275)}
    ${t(420, 270, '누르면 "복사합니다" 창 →', { size: 11, fill: C.sub })}${t(420, 288, '[확인]을 눌러요', { size: 11, fill: C.sub })}${cur(300, 280)}`, { alt: '통합앱 나이스 올리기 화면' }),

  neis: () => win(620, 280, 'gen.neis.go.kr  ·  나이스 입력 화면', `
    ${t(24, 66, '교과 학기말 종합의견', { size: 16, bold: true })}
    ${sel(24, 80, 110, '2학기')}${sel(144, 80, 110, '과학')}${btn(400, 80, 60, '조회', { hl: true })}${num(1, 478, 93)}${btn(500, 80, 60, '저장')}
    ${box(24, 124, 500, 140, { fill: '#fff' })}
    ${box(24, 124, 500, 24, { fill: '#eef1f4', stroke: C.line, r: 0 })}${t(40, 141, '번호', { bold: true, size: 11 })}${t(90, 141, '이름', { bold: true, size: 11 })}${t(170, 141, '학기말 종합의견', { bold: true, size: 11 })}
    ${[['1', '김하나', '(비어 있음)'], ['2', '이두리', '(비어 있음)'], ['3', '박세나', '(비어 있음)']].map((r, i) => `${t(44, 172 + i * 30, r[0], { size: 12 })}${t(90, 172 + i * 30, r[1], { size: 12 })}${t(170, 172 + i * 30, r[2], { size: 12, fill: '#aaa' })}<line x1="24" x2="524" y1="${180 + i * 30}" y2="${180 + i * 30}" stroke="${C.line}"/>`).join('')}
    ${t(24, 276, '↑ 학생 목록이 보여야 확장 프로그램이 읽을 수 있어요. 이 화면은 그대로 두고 다음으로!', { size: 11, fill: C.sub })}`, { alt: '나이스 화면에서 조회 누르기' }),

  popup: () => win(620, 400, 'gen.neis.go.kr', `
    ${extIcon(560, 8, true)}${num(1, 540, 18)}
    ${box(250, 40, 356, 350, { fill: '#fff', stroke: '#999' })}${t(264, 64, '나이스 올리기', { bold: true, size: 14 })}
    ${box(264, 74, 328, 56, { fill: '#fafaf7' })}${t(274, 94, '{"app":"teacher-master","kind":"neis-upload", ...', { size: 10, fill: C.sub })}${t(274, 112, '← 여기에 Ctrl+V 로 붙여 넣기', { size: 11, fill: C.hi, bold: true })}
    ${box(260, 70, 336, 64, { fill: 'none', stroke: C.hi, sw: 2.5, dash: true, r: 9 })}${num(2, 236, 102)}
    ${t(264, 150, '자료 26줄 · 교과 26', { size: 11, fill: C.sub })}
    ${t(264, 178, '영역', { size: 12 })}${sel(300, 162, 130, '교과', { hl: true })}${t(444, 178, '과목', { size: 12 })}${sel(478, 162, 100, '과학', { hl: true })}${num(3, 236, 176)}
    ${t(264, 216, '이미 글이 있는 칸:', { size: 12 })}${sel(380, 200, 150, '건너뜀')}${num(4, 236, 214)}
    ${t(264, 248, '☑ 처음엔 한 명만 시험', { size: 12, bold: true, fill: C.brand })}${num(5, 236, 244)}
    ${btn(264, 266, 100, '화면 확인', { hl: true })}${num(6, 384, 279)}${btn(400, 266, 80, '넣기', { pri: true })}
    ${box(264, 306, 328, 72, { fill: '#f6f8f5' })}${t(274, 326, '나이스 화면: 교과 학기말 종합의견 · 과학 · 2학기', { size: 11 })}
    ${t(274, 346, '넣을 학생 1명 (한 명만 시험: 1번)', { size: 11, bold: true })}${t(274, 366, '건너뛸 학생 없음', { size: 11, fill: C.sub })}
    ${t(24, 180, '같은 나이스 탭에서', { size: 13 })}${t(24, 200, '아이콘을 눌러요.', { size: 13 })}${t(24, 236, '자료는 한 번 붙여 넣으면', { size: 12, fill: C.sub })}${t(24, 254, '창을 닫았다 열어도 남아요.', { size: 12, fill: C.sub })}${t(24, 272, '(브라우저를 닫으면 지워짐)', { size: 12, fill: C.sub })}`, { alt: '확장 프로그램 창에 붙여 넣고 화면 확인' }),

  fill: () => win(620, 300, 'gen.neis.go.kr', `
    ${box(330, 40, 276, 120, { fill: '#fff', stroke: '#999' })}${t(344, 62, '나이스 올리기', { bold: true, size: 13 })}
    ${btn(344, 74, 90, '화면 확인')}${btn(446, 74, 80, '넣기', { pri: true, hl: true })}${num(1, 546, 87)}
    ${t(344, 126, '1명 넣음. 나이스 화면에서 글과', { size: 11 })}${t(344, 144, '바이트를 확인한 뒤 [저장]은 직접!', { size: 11, bold: true })}
    ${t(24, 66, '교과 학기말 종합의견', { size: 15, bold: true })}
    ${btn(230, 80, 60, '저장', { hl: true })}${num(3, 310, 93)}${t(230, 128, '← 마지막은 꼭', { size: 12, fill: C.hi, bold: true })}${t(230, 146, '선생님이 직접!', { size: 12, fill: C.hi, bold: true })}
    ${box(24, 170, 582, 116, { fill: '#fff' })}
    ${box(24, 170, 582, 24, { fill: '#eef1f4', stroke: C.line, r: 0 })}${t(40, 187, '번호', { bold: true, size: 11 })}${t(90, 187, '이름', { bold: true, size: 11 })}${t(170, 187, '학기말 종합의견', { bold: true, size: 11 })}${t(590, 187, '바이트', { bold: true, size: 11, anchor: 'end' })}
    ${box(26, 198, 578, 28, { fill: '#fff6d8', stroke: C.gold, r: 3 })}${t(44, 217, '1', { size: 12 })}${t(90, 217, '김하나', { size: 12 })}${t(170, 217, '바닷물의 특징과 갯벌 생물을 알아보고 …', { size: 12 })}${t(590, 217, '612', { size: 12, anchor: 'end' })}${num(2, 16, 212)}
    ${t(44, 250, '2', { size: 12 })}${t(90, 250, '이두리', { size: 12 })}${t(170, 250, '(아직 비어 있음 — 시험 뒤 나머지를 넣어요)', { size: 12, fill: '#aaa' })}
    ${t(44, 276, '3', { size: 12 })}${t(90, 276, '박세나', { size: 12 })}${t(170, 276, '(아직 비어 있음)', { size: 12, fill: '#aaa' })}`, { alt: '넣기 누르고 나이스에서 확인 후 직접 저장' }),

  append: () => `<svg viewBox="0 0 620 210" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="기존 글 뒤에 붙이기" style="width:100%;max-width:620px;height:auto;display:block;font-family:inherit">
    ${t(10, 22, '나이스에 이미 있는 글', { bold: true, size: 13 })}
    ${box(10, 32, 260, 70, { fill: '#fff' })}${box(18, 42, 160, 22, { fill: '#e5edf4', stroke: '#b9cbe0', r: 4 })}${t(26, 58, '1단원 글 … 3단원 글 …', { size: 12, fill: C.blue })}
    ${t(18, 88, '(이미 써 둔 1·3단원)', { size: 11, fill: C.sub })}
    ${t(296, 74, '+', { size: 28, bold: true, anchor: 'middle', fill: C.sub })}
    ${t(320, 22, '통합앱 자료', { bold: true, size: 13 })}
    ${box(320, 32, 290, 70, { fill: '#fff' })}${box(328, 42, 160, 22, { fill: '#e7efe9', stroke: '#a9c9b8', r: 4 })}${t(336, 58, '2단원 글 … 4단원 글 …', { size: 12, fill: C.brand })}
    ${t(328, 88, '(통합앱에서 쓴 2·4단원)', { size: 11, fill: C.sub })}
    ${t(310, 130, '▼  "기존 글 뒤에 붙임"', { size: 13, bold: true, anchor: 'middle', fill: C.hi })}
    ${box(10, 142, 600, 56, { fill: '#fff', stroke: C.gold, sw: 1.5 })}
    ${box(18, 158, 160, 22, { fill: '#e5edf4', stroke: '#b9cbe0', r: 4 })}${t(26, 174, '1단원 글 … 3단원 글 …', { size: 12, fill: C.blue })}
    ${t(184, 174, '␣', { size: 12, fill: C.sub })}
    ${box(198, 158, 160, 22, { fill: '#e7efe9', stroke: '#a9c9b8', r: 4 })}${t(206, 174, '2단원 글 … 4단원 글 …', { size: 12, fill: C.brand })}
    ${t(372, 174, '→ 합쳐서 1,500바이트 안이면 넣어요', { size: 11, fill: C.sub })}</svg>`
};

/* ---------- 단계 ---------- */
const STEP = (n, title, img, items, o = {}) => `
  <div class="card" id="ng-${o.id || n}" style="display:grid;grid-template-columns:minmax(0,1fr);gap:10px">
    <h3 style="margin:0;display:flex;gap:10px;align-items:center"><span style="flex:none;width:30px;height:30px;border-radius:50%;background:${o.color || C.brand};color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:15px">${n}</span>${title}</h3>
    ${img ? `<div style="background:#faf8f2;border:1px solid var(--line);border-radius:10px;padding:10px;overflow:auto">${img}</div>` : ''}
    <ol style="margin:0;padding-left:22px;line-height:1.75;font-size:14px">${items.map(x => `<li>${x}</li>`).join('')}</ol>
    ${o.tip ? `<div class="note green" style="margin:0">💡 ${o.tip}</div>` : ''}
  </div>`;

export function neisGuideHTML() {
  return `
  <div class="card" style="border:2px solid var(--brand)">
    <h3 style="margin:0 0 6px">📘 나이스 올리기 그림 설명서</h3>
    <p class="small" style="margin:0 0 10px">통합앱에서 쓴 평어를 나이스 입력 화면에 넣는 방법입니다. 그림의 <b style="color:${C.hi}">빨간 번호</b> 순서대로 누르면 됩니다. 그림은 이해를 돕기 위한 본뜬 화면이라 실제 화면과 글자·위치가 조금 다를 수 있어요.</p>
    <div class="row" style="flex-wrap:wrap;gap:6px">
      <a class="btn sm" href="javascript:void 0" data-ng="install">⓪ 처음 한 번: 설치</a>
      <a class="btn sm" href="javascript:void 0" data-ng="1">① 통합앱에서 복사</a>
      <a class="btn sm" href="javascript:void 0" data-ng="2">② 나이스 화면 열기</a>
      <a class="btn sm" href="javascript:void 0" data-ng="3">③ 붙여 넣고 확인</a>
      <a class="btn sm" href="javascript:void 0" data-ng="4">④ 넣기 · 저장</a>
      <a class="btn sm" href="javascript:void 0" data-ng="append">이어 붙이기 (과학 등)</a>
      <a class="btn sm" href="javascript:void 0" data-ng="trouble">막힐 때</a>
    </div>
  </div>
  <div class="note" style="margin-bottom:14px">🗺️ <b>한눈에 보는 순서</b> — 통합앱 <b>[확장 프로그램용 자료 복사]</b> → 나이스에서 영역 화면 열고 <b>[조회]</b> → 확장 프로그램 창에 <b>붙여 넣기</b> → <b>[화면 확인]</b> → <b>[넣기]</b> → 나이스에서 눈으로 확인 → <b>[저장]은 선생님이 직접</b></div>

  ${STEP('⓪', '처음 한 번만: 확장 프로그램 설치하기', IMG.install() + '<div style="height:10px"></div>' + IMG.pin(), [
    '확장 프로그램 폴더 <b>나이스올리기-확장프로그램</b>을 컴퓨터에 받아 둡니다. (압축 파일이면 먼저 풀어 둡니다)',
    '나이스를 여는 브라우저 주소창에 <code>whale://extensions</code>를 입력합니다. 크롬은 <code>chrome://extensions</code>, 엣지는 <code>edge://extensions</code>입니다.',
    '오른쪽 위 <b>개발자 모드</b>를 켭니다. <span style="color:' + C.hi + '">(그림 ①)</span>',
    '<b>압축해제된 확장 앱 로드</b>를 누르고 <span style="color:' + C.hi + '">(②)</span> 폴더를 고른 뒤 <b>폴더 선택</b>을 누릅니다. <span style="color:' + C.hi + '">(③)</span>',
    '주소창 옆 🧩 퍼즐 아이콘을 누르고 <b>나이스 올리기</b> 옆 📌을 눌러 고정합니다. 이제 주소창 옆에 아이콘이 늘 보입니다.'
  ], { id: 'install', color: '#6a6f6c', tip: '설치는 한 번만 하면 됩니다. 확장 프로그램 파일을 새로 받았을 때만 같은 화면에서 ↻(새로고침)을 눌러 주세요.' })}

  ${STEP(1, '통합앱에서 자료 복사하기', IMG.app(), [
    '통합앱 왼쪽 메뉴 <b>연말 종합 › 🏫 나이스 올리기</b>를 엽니다. <span style="color:' + C.hi + '">(①)</span>',
    '<b>① 영역 고르기</b>에서 넣을 영역을 고릅니다. 교과는 과목도 고릅니다. <span style="color:' + C.hi + '">(②)</span> 나이스 화면 하나에 한 영역씩 넣으니, 영역도 하나씩 고르는 게 편합니다.',
    '엑셀 파일(평어 완성본)에 있는 글을 넣고 싶으면 <b>엑셀 · CSV 가져와서 검사</b>로 파일을 먼저 불러옵니다. 앱의 평어는 바뀌지 않습니다.',
    '<b>② 미리보기</b>에서 빨간 표시가 있는지 봅니다. 빨간 줄(비어 있음 · 바이트 초과 등)은 넣지 않습니다.',
    '<b>확장 프로그램용 자료 복사</b>를 누르고 <span style="color:' + C.hi + '">(③)</span> 창이 뜨면 <b>[확인]</b>을 누릅니다.'
  ], { tip: '복사한 자료에는 학생 글이 들어 있어요. 확장 프로그램 창에만 붙여 넣고 메신저 · 메일에는 붙이지 마세요.' })}

  ${STEP(2, '나이스에서 넣을 화면 열기', IMG.neis(), [
    '나이스(gen.neis.go.kr)에 평소처럼 로그인합니다. <b>로그인은 늘 선생님이 직접</b> 합니다.',
    '넣을 영역의 입력 화면을 엽니다. (행동특성 및 종합의견 / 자율·자치 / 동아리 / 진로 / 교과 학기말 종합의견)',
    '교과는 학기와 과목을 고른 뒤 <b>[조회]</b>를 누릅니다. <span style="color:' + C.hi + '">(①)</span> 학생 목록이 보여야 합니다.',
    '같은 화면을 탭 두 개에 열어 두지 마세요. 확장 프로그램이 어느 화면인지 몰라 멈춥니다.'
  ], { tip: '동아리 화면에 넣은 글은 나이스가 부서명을 붙여 자율·자치 칸에 자동으로 합칩니다. 그래서 자율·자치에는 자율 글만 넣으면 됩니다.' })}

  ${STEP(3, '확장 프로그램 창에 붙여 넣고 [화면 확인]', IMG.popup(), [
    '나이스 화면이 열린 탭에서 주소창 옆 <b>나이스 올리기</b> 아이콘을 누릅니다. <span style="color:' + C.hi + '">(①)</span>',
    '큰 칸을 한 번 누르고 <b>Ctrl+V</b>로 붙여 넣습니다. <span style="color:' + C.hi + '">(②)</span> 아래에 "자료 ○줄"이 보이면 성공입니다.',
    '<b>영역</b>을 나이스 화면과 같게 고릅니다. 교과는 <b>과목</b>도 고릅니다. <span style="color:' + C.hi + '">(③)</span>',
    '<b>이미 글이 있는 칸</b>은 보통 <b>건너뜀</b>으로 둡니다. <span style="color:' + C.hi + '">(④)</span> 나이스 글 뒤에 이어 쓰려면 <b>기존 글 뒤에 붙임</b>을 고릅니다. (아래 "이어 붙이기" 참고)',
    '<b>처음엔 한 명만 시험</b>은 켜 둔 채로 <span style="color:' + C.hi + '">(⑤)</span> <b>[화면 확인]</b>을 누릅니다. <span style="color:' + C.hi + '">(⑥)</span> 넣을 학생 · 건너뛸 학생이 목록으로 나옵니다.'
  ], { tip: '[화면 확인]은 나이스 화면을 읽기만 하고 아무것도 바꾸지 않아요. 마음 놓고 눌러 보세요.' })}

  ${STEP(4, '[넣기] → 나이스에서 확인 → [저장]은 직접', IMG.fill(), [
    '<b>[넣기]</b>를 누르고 확인 창에서 <b>[확인]</b>을 누릅니다. <span style="color:' + C.hi + '">(①)</span>',
    '나이스 화면에서 그 학생 칸에 글이 들어갔는지, 바이트가 한도 안인지 <b>눈으로 확인</b>합니다. <span style="color:' + C.hi + '">(②)</span>',
    '괜찮으면 확장 프로그램 창에서 <b>처음엔 한 명만 시험</b>을 끄고 → <b>[화면 확인]</b> → <b>[넣기]</b>로 나머지 학생을 넣습니다.',
    '모두 확인한 뒤 나이스의 <b>[저장]</b>을 <b>선생님이 직접</b> 누릅니다. <span style="color:' + C.hi + '">(③)</span> 확장 프로그램은 [저장]을 절대 누르지 않습니다.',
    '잘못 들어갔다면 [저장] 전에 나이스 <b>[조회]</b>를 다시 누르면 원래대로 돌아갑니다.'
  ], { color: C.hi })}

  ${STEP('+', '이어 붙이기: 나이스에 이미 쓴 글 뒤에 넣기 (예: 과학 1·3단원 + 2·4단원)', IMG.append(), [
    '확장 프로그램 창의 <b>이미 글이 있는 칸</b>에서 <b>기존 글 뒤에 붙임</b>을 고릅니다.',
    '나이스에 있던 글 뒤에 한 칸 띄우고 통합앱 글을 붙입니다. 순서는 "있던 글 → 새 글"입니다.',
    '합친 글이 바이트 한도를 넘으면 그 학생은 건너뛰고 까닭을 보여 줍니다. 그 학생은 글을 줄여 직접 넣어 주세요.',
    '같은 글이 이미 붙어 있으면 다시 붙이지 않습니다. 실수로 두 번 눌러도 괜찮습니다.',
    '<b>한 명만 시험</b>은 이때 이미 글이 있는 학생 한 명을 골라 시험합니다.'
  ], { id: 'append', color: C.blue })}

  <div class="card" id="ng-trouble"><h3>🧯 막힐 때</h3>
    <table class="t"><thead><tr><th style="white-space:nowrap">이런 말이 나오면</th><th>이렇게 해 보세요</th></tr></thead><tbody>
      <tr><td>화면이 열려 있지 않거나 [조회]를 하지 않았습니다</td><td>나이스에서 그 영역 화면을 열고 [조회]를 누른 뒤, <b>같은 탭에서</b> 아이콘을 다시 누릅니다. 영역을 잘못 고르지 않았는지도 봅니다.</td></tr>
      <tr><td>화면이 2개 열려 있습니다</td><td>같은 입력 화면이 나이스 안에 두 개 떠 있어요. 하나만 남기고 닫습니다.</td></tr>
      <tr><td>이름이 다름</td><td>번호는 같지만 이름이 달라 넣지 않았어요. 통합앱 학생 명단(번호 · 이름)을 나이스와 똑같이 맞춥니다.</td></tr>
      <tr><td>나이스 화면에 이 번호가 없음</td><td>교과는 과목 · 학기가 맞는지, 동아리는 부서가 맞는지 봅니다. 전출 학생이면 넘어가도 됩니다.</td></tr>
      <tr><td>바이트 초과</td><td>통합앱에서 글을 줄인 뒤 다시 복사합니다. (한글 1자 = 3바이트, 줄바꿈 = 2바이트)</td></tr>
      <tr><td>이미 글이 있어 건너뜀</td><td>나이스에 글이 있는 학생이에요. 바꾸려면 "덮어씀", 뒤에 이어 쓰려면 "기존 글 뒤에 붙임"을 고릅니다.</td></tr>
      <tr><td>마감된 줄</td><td>나이스에서 마감된 학생은 고칠 수 없어요. 마감을 풀어야 합니다.</td></tr>
      <tr><td>아이콘이 안 보여요</td><td>🧩 퍼즐 아이콘 → 나이스 올리기 📌 고정. 목록에 없으면 ⓪ 설치를 다시 합니다.</td></tr>
      <tr><td>붙여 넣었는데 "자료 없음"</td><td>통합앱에서 [확장 프로그램용 자료 복사]를 다시 누르고 [확인]까지 눌렀는지 봅니다. 그다음 Ctrl+V.</td></tr>
    </tbody></table>
    <p class="small muted" style="margin:10px 0 0">행동특성 · 자율 · 동아리 · 진로는 나이스 자체의 [엑셀내려받기] → 글 붙이기 → [엑셀업로드]로도 넣을 수 있어요. 교과 학기말 종합의견은 나이스에 엑셀 올리기가 없어서 확장 프로그램이 편합니다.<br>학교 · 교육청에 나이스 화면 자동 입력 도구 사용 지침이 있는지 먼저 확인해 주세요.</p>
  </div>`;
}

/** 설명서 안 바로가기 버튼 */
export function bindNeisGuide(root) {
  root.querySelectorAll('[data-ng]').forEach(a => a.onclick = e => {
    e.preventDefault();
    const tg = root.querySelector('#ng-' + a.dataset.ng);
    if (tg) tg.scrollIntoView({ block: 'start' });
  });
}
