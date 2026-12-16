// Plays the web package in Chrome on the machine's GPU (~/games/tools/
// gpu-chrome.mjs; GPU_ADAPTER=software for headless SwiftShader), the loader
// index.html that `npm run package` writes, at a desktop viewport, a phone
// (DPR 3) and a phone held sideways (DPR 3): on the desktop a Practice table
// is set up, paused by Escape and played out by keys (S skips the AI's turns,
// C checks or calls) to its results; on the phone Learn lesson 1 is played by
// finger on the tray's buttons (and the Objective drawer opened); sideways
// today's Daily is played out by finger. Widgets are found through the page's
// accessibility mirror of the engine's UI. Screenshots of each step go to
// --shots. Fails on console errors or warnings, the runtime's error screen, or
// a view that does not finish.
//   node tools/browser-play.mjs [GAME_DIR] [--shots OUT_DIR]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const args = process.argv.slice(2);
const dir = resolve(args[0] && !args[0].startsWith('--') ? args[0] : '.');
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const shots = opt('--shots', null);

function findPlaywright() {
  const roots = [dir, resolve(dir, '..'), ...readdirSync(resolve(dir, '..')).map((d) => resolve(dir, '..', d))];
  for (const r of roots) {
    const p = join(r, 'node_modules', 'playwright-core');
    if (existsSync(p)) return createRequire(join(r, 'package.json'))('playwright-core');
  }
  throw new Error('playwright-core not found');
}
const { chromium } = findPlaywright();

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ts': 'text/plain',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  if (path === 'api/v1/time') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ serverTime: Date.now(), serverTimeIso: new Date().toISOString() })); return; }
  const parts = path.split('/');
  if (parts.some((p) => p.startsWith('.') || p === '..') || ['tests', 'tools', 'node_modules'].includes(parts[0])) { res.writeHead(404).end(); return; }
  const file = join(dir, path);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const views = [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  { name: 'landscape', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
];

const { launchChrome } = await import('/home/albert/games/tools/gpu-chrome.mjs');
const { browser, gpu, close } = await launchChrome(chromium);
console.log(`# chrome on ${gpu}`);
let failed = false;
for (const v of views) {
  const ctx = await browser.newContext({ viewport: v.viewport, isMobile: v.isMobile, hasTouch: v.hasTouch, deviceScaleFactor: v.deviceScaleFactor });
  const page = await ctx.newPage();
  const cdp = v.hasTouch ? await ctx.newCDPSession(page) : null;
  const problems = [];
  const environment = /^No available adapters\.$|GL Driver Message/;
  page.on('console', (m) => {
    const platformRoute = /\/api\//.test(m.location()?.url ?? '');
    if ((m.type() === 'error' || m.type() === 'warning') && !environment.test(m.text()) && !platformRoute) problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400 && !/\/api\//.test(r.url())) problems.push(`http ${r.status()}: ${r.url()}`); });
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  const started = await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 }).then(() => true, () => false);
  await page.waitForTimeout(4000);
  await page.getByRole('button').first().waitFor({ timeout: 90000 }).catch(() => undefined); // the first interface frame is slow on software graphics
  const shot = async (name) => { if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: join(shots, `${v.name}-${name}.png`) }); } };
  const find = (name) => page.getByRole('button', { name, exact: true }).or(page.getByRole('checkbox', { name, exact: true })).or(page.getByText(name, { exact: true })).first();
  /** A tap / click at window coordinates (CSS px). */
  const tapAt = async (x, y) => {
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      await page.waitForTimeout(80);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await page.mouse.click(x, y);
    await page.waitForTimeout(250);
  };
  /** A press on a widget (or a table target): the mouse on the desktop, a finger on the phones. */
  const press = async (name) => {
    const el = find(name);
    await el.waitFor({ timeout: 45000 }).catch((e) => { throw new Error(`press ${name}: ${String(e.message).split('\n')[0]}`); });
    const b = await el.boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      await page.waitForTimeout(80);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await page.mouse.click(x, y);
    await page.waitForTimeout(250);
  };
  let reached = false;
  const results = async () => { await page.getByText('Breakdown', { exact: true }).first().waitFor({ timeout: 5000 }); await page.waitForTimeout(600); };
  const seated = async () => { await find('Table status').or(page.getByRole('button', { name: 'Objective', exact: true })).first().waitFor({ timeout: 60000 }); await page.waitForTimeout(1500); };
  /** Plays the table to its results: skip ahead (S), then check, call or deal from the tray (by key or by touch). */
  const playOut = async (how, maxSteps = 1200) => {
    for (let i = 0; i < maxSteps; i++) {
      if (i === 150 || i === 400) console.log(`  ${how} step ${i}:`, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role=button]')].map((e) => { const r = e.getBoundingClientRect(); return `${e.getAttribute('aria-label') || e.textContent}@${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}x${Math.round(r.height)}`; }))), (await page.locator('body').innerText()).slice(-300).replace(/\s+/g, ' '));
      if (await page.getByText('Breakdown', { exact: true }).count()) return;
      await page.keyboard.press('KeyS');
      await page.waitForTimeout(150);
      const btn = page.getByRole('button', { name: /^(Check|Call \d[\d,]*|Deal|Next hand|Continue)$/ }).first();
      if (await btn.count()) {
        if (how === 'keys') await page.keyboard.press('KeyC');
        else { const b = await btn.boundingBox().catch(() => null); if (b) await tapAt(b.x + b.width / 2, b.y + b.height / 2); }
      }
      await page.waitForTimeout(250);
    }
    throw new Error('the table did not finish');
  };
  try {
    await shot('title');
    if (v.name === 'desktop') {
      await press('Play');
      await press('Play Practice');
      await page.waitForTimeout(400);
      await shot('setup');
      await press('Take your seat');
      await seated();
      await shot('table');
      await page.keyboard.press('Escape');
      await find('Resume').waitFor({ timeout: 60000 });
      await page.waitForTimeout(500);
      await shot('pause');
      await press('Resume');
      await page.waitForTimeout(500);
      await playOut('keys');
      await results();
      await shot('results');
    } else if (v.name === 'phone') {
      await press('Play');
      await press('Play Learn');
      await press('1. Posting the Blinds');
      await page.getByRole('button', { name: 'Deal', exact: true }).first().waitFor({ timeout: 60000 });
      await page.waitForTimeout(1500);
      await shot('lesson');
      await press('Deal').catch(() => undefined); // the table also deals on its own after 1.8 s
      await page.waitForTimeout(800);
      await shot('lesson-dealt');
      await press('Objective');
      await page.waitForTimeout(500);
      await shot('drawer');
      await press('Objective');
      await playOut('touch');
      await results();
      await shot('lesson-results');
    } else {
      await press('Daily challenge');
      await press('Play today’s table');
      await seated();
      await shot('daily');
      await playOut('touch');
      await results();
      await shot('daily-results');
    }
    reached = true;
  } catch (e) { problems.push(`play: ${String(e.message || e).split('\n')[0]} @ ${String(e.stack || '').split('\n').find((l) => l.includes('browser-play')) || '?'}`); await shot('failed'); }
  const state = await page.evaluate(() => document.documentElement.dataset.starhermit ?? '');
  const ok = started && state === 'running' && problems.length === 0 && reached;
  failed ||= !ok;
  console.log(`${ok ? 'ok' : 'not ok'} - ${v.name} played: started=${started} state=${state || '-'} played=${reached}`);
  for (const p of problems) console.log(`  ${p}`);
  await ctx.close();
}
await close();
server.close();
process.exit(failed ? 1 : 0);
