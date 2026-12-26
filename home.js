/* 폰·태블릿 바탕화면(홈 화면)에 앱 아이콘 만들기. 원본: 바로가기아이콘/공통/home.js (고친 뒤 넣기.js로 앱마다 복사)
   <script src="home.js" data-bottom="16" data-show="#menu" data-keep="c"></script>
   data-bottom: 아래에서 띄울 거리(px) · data-top: 위쪽에 둘 때 거리(px) · data-show: 이 요소가 보일 때만 단추 표시 · data-keep: 주소의 이 값을 아이콘에도 남김(학생 링크)
   PC에서는 단추를 보이지 않는다(주소창의 설치 아이콘 사용). 파일로 직접 열거나 다른 화면 안에 들어 있으면 아무 일도 하지 않는다. */
(() => {
  const me = document.currentScript, opt = me.dataset, ua = navigator.userAgent;
  if (!/^https?:$/.test(location.protocol) || window.top !== window) return;
  if ('serviceWorker' in navigator && opt.sw !== '0') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  const link = document.querySelector('link[rel=manifest]'), keep = opt.keep && new URLSearchParams(location.search).get(opt.keep);
  if (link && keep) fetch(link.href).then(r => r.json()).then(m => { // 학생 링크로 열었으면 아이콘도 같은 링크로 열리게
    m.start_url = m.id = `${location.origin}${location.pathname}?${opt.keep}=${encodeURIComponent(keep)}`; m.scope = new URL('./', location.href).href;
    m.icons.forEach(i => { i.src = new URL(i.src, link.href).href; }); link.href = 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(m));
  }).catch(() => {});

  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), touch = ios || /Android/i.test(ua);
  const app = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const KEY = 'home-icon:' + location.pathname, get = () => { try { return +localStorage.getItem(KEY) || 0; } catch { return 0; } }, hide = days => { try { localStorage.setItem(KEY, Date.now() + days * 864e5); } catch {} };
  if (!touch || app || get() > Date.now()) return;

  let ask = null; const box = document.createElement('div'), root = box.attachShadow({ mode: 'open' });
  const steps = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(ua) ? ['카카오톡 같은 앱 안에서는 만들 수 없어요.', ['화면 구석의 <b>메뉴(⋮ 또는 …)</b>를 눌러요.', '<b>다른 브라우저로 열기</b>를 눌러요.', '열린 화면에서 <b>바탕화면에 추가</b>를 다시 눌러요.']]
    : ios ? ['아이폰과 아이패드는 이렇게 해요.', ['<b>공유 단추(네모에 위 화살표)</b>를 눌러요.', '목록을 내려 <b>홈 화면에 추가</b>를 눌러요.', '오른쪽 위 <b>추가</b>를 누르면 끝이에요.']]
    : /SamsungBrowser/i.test(ua) ? ['삼성 인터넷은 이렇게 해요.', ['아래쪽 <b>메뉴(≡)</b>를 눌러요.', '<b>현재 페이지 추가</b>를 누르고 <b>홈 화면</b>을 골라요.', '<b>추가</b>를 누르면 끝이에요.']]
    : ['크롬은 이렇게 해요.', ['오른쪽 위 <b>메뉴(⋮)</b>를 눌러요.', '<b>홈 화면에 추가</b>를 눌러요.', '<b>설치</b> 또는 <b>추가</b>를 누르면 끝이에요.']];
  root.innerHTML = `<style>
:host{all:initial}*{box-sizing:border-box;font-family:"Pretendard","Noto Sans KR","Malgun Gothic",sans-serif;word-break:keep-all}
.p{position:fixed;left:50%;${opt.top ? `top:calc(${+opt.top}px + env(safe-area-inset-top))` : `bottom:calc(${+opt.bottom || 16}px + env(safe-area-inset-bottom))`};transform:translateX(-50%);z-index:2147483000;display:flex;background:#14201a;border-radius:99px;box-shadow:0 4px 16px #0005}
button{border:0;background:none;color:#fff;font-size:15px;font-weight:700;min-height:46px;cursor:pointer;white-space:nowrap}.a{padding:0 6px 0 20px}.x{width:44px;font-weight:400;font-size:20px;opacity:.85}
.p[hidden],.d[hidden]{display:none}.d{position:fixed;inset:0;z-index:2147483001;background:#0008;display:grid;place-items:center;padding:20px}
.c{background:#fff;color:#14201a;border-radius:18px;padding:22px;width:min(360px,100%);font-size:16px;line-height:1.55}h2{font-size:20px;margin:0 0 6px}p{margin:0}ol{margin:12px 0 18px;padding-left:22px}li{margin:7px 0}
.k{background:#14201a;border-radius:12px;width:100%}button:focus-visible{outline:3px solid #ffcf4a;outline-offset:2px}</style>
<div class="p"><button class="a">바탕화면에 추가</button><button class="x" aria-label="닫기">×</button></div>
<div class="d" hidden><div class="c" role="dialog" aria-modal="true" aria-label="바탕화면에 추가하는 방법"><h2>바탕화면에 추가</h2><p>${steps[0]}</p><ol>${steps[1].map(s => `<li>${s}</li>`).join('')}</ol><button class="k">알겠어요</button></div></div>`;
  const q = s => root.querySelector(s), end = days => { hide(days); box.remove(); };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
  addEventListener('appinstalled', () => end(3650));
  q('.a').onclick = async () => { if (!ask) { q('.d').hidden = false; q('.k').focus(); return; } const e = ask; ask = null; e.prompt(); if ((await e.userChoice).outcome === 'accepted') end(3650); };
  q('.x').onclick = () => end(7); q('.k').onclick = () => { q('.d').hidden = true; };
  for (const t of ['keydown', 'pointerdown', 'touchstart', 'mousedown', 'click']) box.addEventListener(t, e => e.stopPropagation());
  const put = () => { document.body.append(box); if (!opt.show) return; const see = () => { q('.p').hidden = ![...document.querySelectorAll(opt.show)].some(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'); }; see(); setInterval(see, 500); };
  document.body ? put() : addEventListener('DOMContentLoaded', put);
})();
