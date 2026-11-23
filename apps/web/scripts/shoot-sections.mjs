// 첫 화면부터 바닥글까지 섹션마다 한 화면씩 찍는 점검 (인자: 출력 폴더, 폭, 높이, 파일 앞글자 · 개발 서버가 떠 있어야 함)
import { spawn } from 'node:child_process';
import { writeFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const CHROME =
  process.env.CHROME_PATH ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [
  OUT = path.join(os.tmpdir(), 'starlit-shots'),
  W = '1280',
  H = '800',
  PREFIX = 'd',
] = process.argv.slice(2);
await mkdir(OUT, { recursive: true });
console.log('screenshots ->', OUT);
const prof = await mkdtemp(path.join(os.tmpdir(), 'cdp-'));
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--remote-debugging-port=9335',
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs;
for (let i = 0; i < 40; i++) {
  try {
    tabs = await (await fetch('http://127.0.0.1:9335/json')).json();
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
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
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
await send('Emulation.setDeviceMetricsOverride', {
  width: +W,
  height: +H,
  deviceScaleFactor: 1,
  mobile: +W < 600,
});
await send('Page.navigate', { url: 'http://localhost:8788/' });
await sleep(8500);
await evaluate(
  `(async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=400){scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}await new Promise(r=>setTimeout(r,900));})()`,
);
const targets = [
  'top',
  'screens',
  'character',
  'todo',
  'goals',
  'room',
  'neighbors',
  'safe',
  'promises',
  'signup',
  'faq',
  'footer',
];
for (const t of targets) {
  const y = await evaluate(
    `(()=>{const el=${t === 'screens' ? `document.querySelector('.screens')` : t === 'footer' ? `document.querySelector('.cta')` : `document.getElementById('${t}')`}; return el ? el.getBoundingClientRect().top + scrollY - 64 : 0;})()`,
  );
  const got = await evaluate(
    `(async()=>{scrollTo({top:${Math.max(0, y)}, behavior:'instant'}); await new Promise(r=>setTimeout(r,300)); return Math.round(scrollY);})()`,
  );
  console.log(t, Math.round(y), got);
  await sleep(500);
  const r = await send('Page.captureScreenshot', {
    format: 'jpeg',
    quality: 70,
  });
  await writeFile(
    path.join(OUT, `${PREFIX}-${t}.jpg`),
    Buffer.from(r.result.data, 'base64'),
  );
}
console.log(
  'page height',
  await evaluate('document.documentElement.scrollHeight'),
);
// Chrome이 끝난 뒤 프로필을 지운다
const exited = new Promise((r) => chrome.once('exit', r));
chrome.kill();
await exited;
await rm(prof, { recursive: true, force: true });
process.exit(0);
