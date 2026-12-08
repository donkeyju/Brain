/* =========================================================
   서비스 워커 — 인터넷 없이도 두뇌 놀이터가 열리게 해요
   처음 한 번 인터넷이 될 때 아래 FILES를 휴대폰에 모두 저장해 두고,
   그다음부터는 저장해 둔 파일로 열어요 (비행기 모드에서도).

   ★ 파일을 고치거나 새 놀이를 넣으면 꼭 두 가지를 해 주세요
     1) 새 파일이면 아래 FILES 목록에 추가
     2) VERSION 숫자를 올리기 (js/core.js의 APP_VERSION과 같게)
     → 인터넷이 될 때 휴대폰이 새 버전을 받아서, 다음에 처음 화면으로 올 때 바뀌어요.
   ========================================================= */
const VERSION = '0.22.0';
const CACHE = 'brain-' + VERSION;
const FILES = [
  './', 'index.html', 'manifest.webmanifest',
  'css/fonts.css', 'css/style.css',
  'fonts/jua.woff2', 'fonts/noto-kr-500.woff2', 'fonts/noto-kr-700.woff2', 'fonts/noto-kr-900.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'js/core.js', 'js/report.js', 'js/app.js',
  'js/games/towel.js', 'js/games/fruit.js', 'js/games/shop.js',
  'js/games/proverb-data.js', 'js/games/proverb.js', 'js/games/word-data.js', 'js/games/word.js',
  'js/games/hidden.js', 'js/games/mimic-data.js', 'js/games/mimic.js',
  'js/games/route.js', 'js/games/pattern.js', 'js/games/neighbor.js', 'js/games/latin.js',
  'js/games/change.js', 'js/games/train.js', 'js/games/honey.js',
  'js/games/shape.js', 'js/games/puzzle.js',
  'js/games/letters.js', 'js/games/order.js', 'js/games/spot.js', 'js/games/mole.js', 'js/games/wallet.js', 'js/games/sort.js', 'js/games/dots.js', 'js/games/drum.js',
];

// 설치: 모든 파일을 저장해요. 하나라도 못 받으면 설치를 다시 시도해요(반쪽 저장 방지).
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
// 새 버전이 켜지면 예전 버전 저장분을 지워요
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('brain-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// 파일 요청: 저장해 둔 것이 있으면 그것을, 없으면 인터넷에서 받아요
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {                       // 페이지 열기는 언제나 저장해 둔 index.html로
    e.respondWith(caches.match('index.html').then(r => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
