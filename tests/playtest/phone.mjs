// First-time phone player playtest. node tests/playtest/phone.mjs
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
const dir = resolve('.');
const OUT = join(dir, 'out/playtest/phone'); mkdirSync(OUT, { recursive: true });
function findPlaywright() {
  for (const r of [dir, resolve(dir, '..'), ...readdirSync(resolve(dir, '..')).map((d) => resolve(dir, '..', d))]) {
    const p = join(r, 'node_modules', 'playwright-core');
    if (existsSync(p)) return createRequire(join(r, 'package.json'))('playwright-core');
  }
  throw new Error('no playwright-core');
}
const { chromium } = findPlaywright();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ts': 'text/plain', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  if (path === 'api/v1/time') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ serverTime: Date.now(), serverTimeIso: new Date().toISOString() })); return; }
  const parts = path.split('/');
  if (parts.some((p) => p.startsWith('.') || p === '..') || ['tests', 'tools', 'node_modules', 'out'].includes(parts[0])) { res.writeHead(404).end(); return; }
  const file = join(dir, path);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const { launchChrome } = await import('/home/albert/games/tools/gpu-chrome.mjs');
const { browser, gpu, close } = await launchChrome(chromium);
console.log('# chrome on', gpu);
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('CONSOLE', m.type(), m.text().slice(0, 200)); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 }).catch(() => console.log('not started'));
await page.getByRole('button').first().waitFor({ timeout: 90000 }).catch(() => console.log('no button'));
await page.waitForTimeout(3000);

let n = 0;
const snap = async (label) => {
  n++; const id = String(n).padStart(2, '0');
  await page.screenshot({ path: join(OUT, `${id}.png`) }).catch(() => {});
  const body = await page.evaluate(() => document.body.innerText).catch((e) => 'ERR ' + e.message);
  const aria = await page.locator('body').ariaSnapshot().catch((e) => 'ERR ' + e.message);
  writeFileSync(join(OUT, `${id}.txt`), `# ${label}\n## text\n${body}\n## aria\n${aria}\n`);
  console.log(`[${id}] ${label}`);
  return aria;
};
const btns = async () => page.evaluate(() => [...document.querySelectorAll('[role=button],[role=checkbox],button,[role=combobox],select,[role=switch]')].map((e) => (e.getAttribute('aria-label') || e.innerText || '').trim()).filter(Boolean)).catch(() => []);
const tap = async (x, y) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await page.waitForTimeout(80);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
};
const loc = (name) => (name instanceof RegExp ? page.getByRole('button', { name }).or(page.getByRole('checkbox', { name })) : page.getByRole('button', { name, exact: true }).or(page.getByRole('checkbox', { name, exact: true }))).first();
const press = async (name, t = 15000) => {
  const el = loc(name);
  try { await el.waitFor({ state: 'attached', timeout: t }); } catch { console.log('MISSING', String(name), 'buttons:', JSON.stringify(await btns())); return false; }
  await el.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
  let b = await el.boundingBox({ timeout: 3000 }).catch(() => null);
  for (let k = 0; b && (b.y + b.height / 2 > 800 || b.y < 20 || b.height < 5) && k < 12; k++) {
    await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 650, speed: 600,  yDistance: b.y < 20 && b.height >= 5 ? 300 : -300, gestureSourceType: 'touch' }).catch(() => {});
    await page.waitForTimeout(2500); b = await el.boundingBox({ timeout: 3000 }).catch(() => null);
  }
  if (b) console.log('press', String(name), Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height));
  if (!b) { console.log('NOBOX', String(name)); return false; }
  await tap(b.x + b.width / 2, b.y + b.height / 2);
  return true;
};
const step = async (label, fn) => { try { await fn(); } catch (e) { console.log('ERR', label, e.message.split('\n')[0]); } await snap(label); };


const W = 45000;
const btnList = async (label) => console.log(label, JSON.stringify(await btns()));
const hasBtn = async (re) => (await btns()).some((x) => re.test(x));
const toTitle = async () => {
  for (let i = 0; i < 10; i++) {
    if (await page.getByRole('button', { name: 'Daily challenge', exact: true }).count()) return;
    const names = await btns();
    // At a table: open Pause, then Leave table (the paused dialog hides the action tray).
    if (names.includes('Leave table')) await press('Leave table', 3000);
    else if (names.includes('Pause')) await press('Pause', 3000);
    else if (names.includes('Back')) await press('Back', 3000);
    else if (names.includes('Close')) await press('Close', 3000);
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(3500);
  }
};
const waitBtn = async (re, t = W) => { const t0 = Date.now(); while (Date.now() - t0 < t) { if (await hasBtn(re)) return true; await page.waitForTimeout(1000); } console.log('waitBtn timeout', String(re)); return false; };
const toModes = async () => {
  await toTitle();
  for (let k = 0; k < 4; k++) {
    if (await hasBtn(/^Play Practice$/)) break;
    if (await hasBtn(/^Play$/)) await press('Play', W);
    await waitBtn(/^Play Practice$/, 40000);
  }
  await page.waitForTimeout(1500);
};
const toSetup = async () => {
  for (let k = 0; k < 4; k++) {
    if (await hasBtn(/^Take your seat$/)) return true;
    if (!(await hasBtn(/^Play Practice$/))) await toModes();
    await press('Play Practice', W);
    if (await waitBtn(/^Take your seat$/, 40000)) return true;
  }
  return false;
};
await step('title', () => btnList('title'));
await step('How to play', () => press('How to play', W));
await page.waitForTimeout(2500);
await step('howto page', () => btnList('howto'));
for (let i = 0; i < 1; i++) { await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: -450, gestureSourceType: 'touch' }).catch(() => {}); await page.waitForTimeout(800); await snap('howto scroll ' + i); }
await toModes();
await step('Tournaments', () => press('Tournaments', W));
await page.waitForTimeout(2000);
await step('tournaments page', () => btnList('tournaments'));
await toModes();
await step('Play Learn', () => press('Play Learn', W));
await waitBtn(/^1\. Posting the Blinds$/); await snap('lesson list');
await step('lesson 1', () => press('1. Posting the Blinds', W));
await waitBtn(/^Deal$/, 90000); await page.waitForTimeout(2500);
await snap('lesson started');
const playLoop = async (label, maxSteps, policy) => {
  for (let i = 0; i < maxSteps; i++) {
    if (await page.getByText('Breakdown', { exact: true }).count() || (label === 'lesson' && i > 3 && /wins|Next hand/.test(await page.evaluate(() => document.body.innerText).catch(() => '')))) { await snap(label + ' RESULTS'); return true; }
    const names = await btns();
    const pick = policy(names, i);
    if (pick) { const ok = await press(pick, 4000); if (i % 4 === 0 || !ok) { console.log(label, i, 'btns', JSON.stringify(names), 'pick', String(pick)); await snap(`${label} ${i} ${pick}`); } }
    else { if (i % 5 === 0) { console.log(label, i, 'no pick', JSON.stringify(names), 'TEXT', JSON.stringify((await page.evaluate(() => document.body.innerText).catch(() => '')).slice(0, 700))); await snap(`${label} ${i} nopick`); } await page.waitForTimeout(1500); }
    await page.waitForTimeout(2500); // one tap at a time: the software-GPU UI redraws slowly and late taps hit the next tray
  }
  await snap(label + ' TIMEOUT'); return false;
};
await playLoop('lesson', 20, (names) => names.find((x) => /^(Deal|Check|Call \d[\d,]*|Next hand|Continue|Next|Got it|OK|Done)$/.test(x)));
await btnList('after lesson');
await toModes();
await step('Play Practice', () => toSetup()); await page.waitForTimeout(1500);
await step('setup', () => btnList('setup'));
await step('More table rules', () => press(/More table rules/i, 8000));
await page.waitForTimeout(1000); await snap('rules opened'); await btnList('after rules');
await btnList('before seat');
await step('seat', () => press('Take your seat', W));
await page.waitForTimeout(5000); await snap('seated'); await btnList('seated');
const policy = (names, i) => {
  const t = names.find((x) => /^(Next hand|Continue|Deal)$/.test(x)); if (t) return t;
  if (i % 7 === 3) { const r = names.find((x) => /^(Raise to|Bet)/i.test(x)); if (r) return r; }
  if (i % 11 === 9) { const f = names.find((x) => /^Fold/i.test(x)); if (f) return f; }
  return names.find((x) => /^(Check|Call)/.test(x)) || names.find((x) => /^(Raise to|Bet|Fold)/i.test(x));
};
await playLoop('practice', 50, policy);
await btnList('FINAL1');
// Second table: Pot-limit Omaha
const pressOpt = async (re) => { const o = page.getByRole('option', { name: re }).or(page.getByRole('button', { name: re })).first(); try { await o.waitFor({ timeout: 6000 }); await o.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {}); const b = await o.boundingBox(); if (b) { await tap(b.x + b.width / 2, b.y + b.height / 2); return true; } } catch {} console.log('NOOPT', String(re)); return false; };
await toModes();
await step('Play Practice 2', () => toSetup()); await page.waitForTimeout(1500);
await step('Game format combobox', async () => { const c = page.getByRole('combobox', { name: /Game format/i }).first(); await c.waitFor({ timeout: 8000 }); await c.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {}); const b = await c.boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); });
await page.waitForTimeout(1000); await snap('format options');
await step('pick PLO', () => pressOpt(/Pot-limit Omaha/i));
await page.waitForTimeout(1000); await btnList('setup PLO');
await step('seat PLO', () => press('Take your seat', W));
await page.waitForTimeout(5000); await btnList('seated PLO');
await playLoop('plo', 20, policy);
await btnList('FINAL2');
// Starting hands chart
await toModes();
await step('How to play 2', () => press('How to play', W));
await page.waitForTimeout(2500);
await step('chart btn', () => press(/Starting hands/i, 8000));
await page.waitForTimeout(2500); await btnList('chart');
for (let i = 0; i < 4; i++) { await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: -450, gestureSourceType: 'touch' }).catch(() => {}); await page.waitForTimeout(800); await snap('chart scroll ' + i); }
await ctx.close(); await close(); server.close();
