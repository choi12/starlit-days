// 헤드리스 Chrome(CDP)으로 320·390·1280px 를 찍고 넘침·숨은 카드·콘솔 오류·제목 글꼴의 빠진 글자를 세며 사전 신청 폼을 실제로 제출해 보고 사이트 데이터를 막은 브라우저에서도 동작하는지 보는 점검 (pnpm run check, 개발 서버와 로컬 api가 떠 있어야 함)
import { spawn } from 'node:child_process';
import { writeFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const CHROME =
  process.env.CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'http://localhost:8788';
const API = 'http://localhost:3000';
// 폼은 브라우저에서 로컬 api로 실제 신청을 보낸다(출처가 달라 CORS까지 거친다)
try {
  if (!(await fetch(`${API}/health`)).ok) throw new Error('not healthy');
} catch {
  console.log(
    `api가 ${API}에서 응답하지 않습니다. apps/api에서 pnpm start:dev로 띄운 뒤 다시 돌리세요.`,
  );
  process.exit(1);
}
const OUT = process.argv[2] || path.join(os.tmpdir(), 'starlit-shots');
await mkdir(OUT, { recursive: true });
console.log('screenshots ->', OUT);
const prof = await mkdtemp(path.join(os.tmpdir(), 'cdp-'));
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--remote-debugging-port=9333',
    `--user-data-dir=${prof}`,
    '--no-first-run',
    // 맥 Chrome은 켤 때마다 앱 전체를 복제하고, 신호로 끄면 그 복제본이 재부팅 전까지 남는다
    '--disable-features=MacAppCodeSignClone',
    'about:blank',
  ],
  { stdio: 'ignore' },
);
// 스크립트가 도중에 죽어도 Chrome을 남기지 않는다
process.on('exit', () => chrome.kill());
// Chrome이 끝난 뒤 프로필을 지우고 나간다
const quit = async (code) => {
  if (chrome.exitCode === null && chrome.signalCode === null) {
    const exited = new Promise((r) => chrome.once('exit', r));
    chrome.kill();
    await exited;
  }
  await rm(prof, { recursive: true, force: true });
  process.exit(code);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let stage = 'start';
setTimeout(() => {
  console.log('TIMEOUT at stage:', stage);
  quit(2);
}, 150000);
let tabs;
for (let i = 0; i < 40; i++) {
  try {
    tabs = await (await fetch('http://127.0.0.1:9333/json')).json();
    break;
  } catch {
    await sleep(250);
  }
}
const ws = new WebSocket(
  tabs.find((t) => t.type === 'page').webSocketDebuggerUrl,
);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
const events = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method) events.push(m);
});
const send = (method, params = {}) =>
  new Promise((r) => {
    const i = ++id;
    pending.set(i, r);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const evaluate = async (expr) =>
  (
    await send('Runtime.evaluate', {
      expression: expr,
      awaitPromise: true,
      returnByValue: true,
    })
  ).result?.result?.value;
await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Network.enable');

async function shot(width, height, name, full = false) {
  stage = 'shot ' + name;
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 600,
  });
  await send('Page.navigate', {
    url: `${BASE}/?utm_source=meta&utm_campaign=test&utm_content=char-a`,
  });
  await sleep(9000);
  await evaluate(
    `(async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=400){scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}await new Promise(r=>setTimeout(r,900));scrollTo(0,0);})()`,
  );
  await sleep(600);
  const sw = await evaluate('document.documentElement.scrollWidth');
  const hidden = await evaluate(
    `[...document.querySelectorAll('.reveal')].filter(e=>!e.classList.contains('is-visible')).length`,
  );
  const wide = await evaluate(
    `[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect(); if(!r.width) return false; if(e.closest('.phones')||e.closest('.sprite')||e.closest('.hp')||e.closest('.sticker')||e.closest('.hero__visual')) return false; return r.right>innerWidth+1||r.left<-1;}).slice(0,5).map(e=>e.tagName+'.'+[...e.classList].join('.'))`,
  );
  const chip = await evaluate(
    `document.querySelector('[data-count]')?.textContent`,
  );
  console.log(
    `   hidden-reveal=${hidden} overflow=${JSON.stringify(wide)} count-chip=${chip}`,
  );
  let clip;
  if (full) {
    const h = await evaluate('document.documentElement.scrollHeight');
    clip = { x: 0, y: 0, width, height: h, scale: 1 };
  }
  const r = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: full,
    ...(clip ? { clip } : {}),
  });
  await writeFile(path.join(OUT, name), Buffer.from(r.result.data, 'base64'));
  console.log(
    `${name}: viewport ${width}, scrollWidth ${sw}, images=${await evaluate('JSON.stringify([...document.images].filter(i=>!i.loading||i.complete).map(i=>i.naturalWidth>0).reduce((a,ok)=>(ok?a.ok++:a.broken++,a),{ok:0,broken:0}))')}`,
  );
}
await shot(390, 844, 'mobile-hero.png');
await shot(390, 844, 'mobile-full.png', true);
await shot(1280, 800, 'desktop-hero.png');
await shot(320, 640, 'w320.png');

// 폼 흐름: 동의 없이 제출 → 오류, 동의 후 미리 채운 시연 주소로 제출 → 성공, 실제 주소 → 시연 오류
stage = 'form';
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 1,
  mobile: true,
});
await send('Page.navigate', {
  url: `${BASE}/?utm_source=tiktok&utm_content=char-b`,
});
await sleep(1500);
await send('Page.navigate', { url: `${BASE}/privacy` });
await sleep(800); // 처리방침을 보고 돌아와도 UTM이 남는지
await send('Page.navigate', { url: `${BASE}/` });
await sleep(1500);
console.log(
  'no-consent:',
  await evaluate(
    `(async () => { const f=document.querySelector('[data-signup]'); f.ageConfirmed.checked=true; f.querySelector('button[type=submit]').click(); await new Promise(r=>setTimeout(r,500)); return document.querySelector('[data-message]').textContent; })()`,
  ),
);
console.log(
  'ok:',
  await evaluate(
    `(async () => { const f=document.querySelector('[data-signup]'); f.privacyConsent.checked=true; f.newsletter.checked=true; f.querySelector('input[value=study]').checked=true; const sent=f.email.value; f.querySelector('button[type=submit]').click(); await new Promise(r=>setTimeout(r,1000)); return document.querySelector('[data-message]').textContent + ' | sent=' + JSON.stringify(sent) + ' | email after reset=' + JSON.stringify(f.email.value); })()`,
  ),
);
console.log(
  'real address:',
  await evaluate(
    `(async () => { const f=document.querySelector('[data-signup]'); f.email.value='someone@gmail.com'; f.ageConfirmed.checked=true; f.privacyConsent.checked=true; f.querySelector('button[type=submit]').click(); await new Promise(r=>setTimeout(r,1000)); return document.querySelector('[data-message]').textContent; })()`,
  ),
);
// 요청 제한(429)과 연결 실패는 api를 그 상태로 만들기 번거로워서, 페이지의 fetch를 잠깐 바꿔 안내 문구만 본다
const submitWithFetch = (stub) =>
  evaluate(
    `(async () => { const f=document.querySelector('[data-signup]'); const orig=window.fetch; window.fetch=${stub}; f.email.value='demo-stub@example.com'; f.ageConfirmed.checked=true; f.privacyConsent.checked=true; f.querySelector('button[type=submit]').click(); await new Promise(r=>setTimeout(r,500)); window.fetch=orig; return document.querySelector('[data-message]').textContent; })()`,
  );
console.log(
  'rate limited:',
  await submitWithFetch(
    `async () => new Response(JSON.stringify({ statusCode: 429, message: 'ThrottlerException: Too Many Requests' }), { status: 429, headers: { 'content-type': 'application/json' } })`,
  ),
);
console.log(
  'network down:',
  await submitWithFetch(
    `async () => { throw new TypeError('Failed to fetch'); }`,
  ),
);
// 브라우저가 api로 실제로 보낸 신청과 응답 상태. 처리방침을 보고 돌아와도 UTM이 함께 가는지 본다
const sent = events.filter(
  (e) =>
    e.method === 'Network.requestWillBeSent' &&
    e.params.request.method === 'POST' &&
    e.params.request.url === `${API}/signups`,
);
const statusOf = (requestId) =>
  events.find(
    (e) =>
      e.method === 'Network.responseReceived' &&
      e.params.requestId === requestId,
  )?.params.response.status;
console.log(
  'sent:',
  JSON.stringify(
    sent.map((e) => ({
      status: statusOf(e.params.requestId),
      body: JSON.parse(e.params.request.postData ?? 'null'),
    })),
  ),
);

// 사이트 데이터를 막은 브라우저는 저장소에 손대는 순간 SecurityError를 낸다. 그래도 첫 화면 하늘의 별이 그려지고, 폼이 이메일을 주소창에 싣지 않고 api로 보내는지 본다.
stage = 'blocked storage';
const blockStorage = await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException("Failed to read the 'sessionStorage' property from 'Window': Access is denied for this document.", 'SecurityError'); } });`,
});
await send('Page.navigate', { url: `${BASE}/?utm_source=blocked-storage` });
await sleep(6000);
const blockedSkyStars = await evaluate(
  `document.querySelectorAll('[data-stars] .star').length`,
);
// 스크립트가 멈췄으면 브라우저가 폼을 직접 보내 페이지가 바뀌므로, 누른 뒤에 따로 읽는다
await evaluate(
  `(() => { const f=document.querySelector('[data-signup]'); f.ageConfirmed.checked=true; f.privacyConsent.checked=true; f.querySelector('button[type=submit]').click(); })()`,
);
await sleep(1500);
console.log(
  'blocked storage:',
  JSON.stringify({
    skyStars: blockedSkyStars,
    message: await evaluate(
      `document.querySelector('[data-message]').textContent`,
    ),
    url: await evaluate('location.href'),
  }),
);
await send('Page.removeScriptToEvaluateOnNewDocument', {
  identifier: blockStorage.result.identifier,
});

// 방문은 이 탭이 처음 열릴 때 첫 주소의 UTM으로 한 번만 간다. 같은 주소를 다시 열거나 다른 UTM 주소·처리방침을 다녀와도,
// 저장소가 막힌 페이지에서도 다시 가지 않는다. 헤드리스 크롬이라 api는 봇으로 보고 저장하지 않지만 똑같이 204로 답한다.
console.log(
  'visits sent:',
  JSON.stringify(
    events
      .filter(
        (e) =>
          e.method === 'Network.requestWillBeSent' &&
          e.params.request.method === 'POST' &&
          e.params.request.url === `${API}/visits`,
      )
      .map((e) => ({
        status: statusOf(e.params.requestId),
        body: JSON.parse(e.params.request.postData ?? 'null'),
      })),
  ),
);

// 제목 도트 글꼴(갈무리11 Bold)에 없는 글자와 자리만 있고 모양이 빈 글자를 찾는다. 두 대체 글꼴로 폭을 재서 달라지면 없는 글자, 그린 픽셀이 0이면 빈 글자다.
stage = 'glyphs';
const GLYPH_CHECK = `(async () => { await document.fonts.load('48px "Galmuri11-Bold"', document.body.innerText); await document.fonts.ready; const els=[...document.querySelectorAll('h1,h2,.brand,.note__tape,.gifts div > b')]; const chars=[...new Set(els.map(e=>e.textContent).join('').replace(/\\s/g,''))]; const cv=document.createElement('canvas'); cv.width=cv.height=80; const c=cv.getContext('2d',{willReadFrequently:true}); const w=(ch,f)=>{ c.font='48px "Galmuri11-Bold", '+f; return c.measureText(ch).width; }; const ink=(ch)=>{ c.clearRect(0,0,80,80); c.font='48px "Galmuri11-Bold", monospace'; c.fillText(ch,10,50); return c.getImageData(0,0,80,80).data.some((v,i)=>i%4===3&&v>0); }; return JSON.stringify({ chars: chars.length, missing: chars.filter(ch=>w(ch,'monospace')!==w(ch,'serif')), blank: chars.filter(ch=>!ink(ch)) }); })()`;
console.log('title glyphs (index):', await evaluate(GLYPH_CHECK));
await send('Page.navigate', { url: `${BASE}/privacy` });
await sleep(1000);
console.log('title glyphs (privacy):', await evaluate(GLYPH_CHECK));
// 실제 주소를 넣어 본 단계의 400 응답은 브라우저가 오류로 남기지만 예상한 것이라 따로 센다.
const isExpected400 = (e) =>
  e.method === 'Log.entryAdded' &&
  e.params.entry.url === `${API}/signups` &&
  e.params.entry.text.includes('status of 400');
console.log(
  'expected 400 (real address):',
  events.filter(isExpected400).length,
);
const errs = events.filter(
  (e) =>
    !isExpected400(e) &&
    (e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Log.entryAdded' && e.params.entry.level === 'error')),
);
console.log(
  'console errors:',
  errs.length,
  errs.map((e) => JSON.stringify(e.params).slice(0, 200)),
);
await quit(0);
