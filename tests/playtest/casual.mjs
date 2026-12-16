import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
const dir = resolve('.');
const OUT = resolve('out/playtest/casual'); mkdirSync(OUT, { recursive: true });
function findPlaywright() {
  const roots = [dir, resolve(dir, '..'), ...readdirSync(resolve(dir, '..')).map((d) => resolve(dir, '..', d))];
  for (const r of roots) { const p = join(r, 'node_modules', 'playwright-core'); if (existsSync(p)) return createRequire(join(r, 'package.json'))('playwright-core'); }
  throw new Error('playwright-core not found');
}
const { chromium } = findPlaywright();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ts': 'text/plain', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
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
const { launchChrome } = await import('/home/albert/games/tools/gpu-chrome.mjs');
const { browser, gpu, close } = await launchChrome(chromium);
const log = []; const L = (s) => { const m = `[${((Date.now() - T0) / 1000).toFixed(1)}s clicks=${clicks}] ${s}`; console.log(m); log.push(m); writeFileSync(join(OUT, 'log.txt'), log.join('\n')); };
const T0 = Date.now(); let clicks = 0, n = 0;
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => problems.push('pageerror ' + e.message));
const snap = async (label) => {
  const id = String(++n).padStart(2, '0');
  try { await page.screenshot({ path: join(OUT, id + '.png'), timeout: 20000 }); } catch (e) {}
  let t = '', a = '';
  try { t = await page.evaluate(() => document.body.innerText); } catch {}
  try { a = await page.locator('body').ariaSnapshot({ timeout: 10000 }); } catch {}
  writeFileSync(join(OUT, id + '.txt'), `# ${label}\n## text\n${t}\n## aria\n${a}\n`);
  return a + t;
};
const find = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).or(page.getByRole('checkbox', { name, exact: typeof name === 'string' })).first();
const press = async (name, to = 20000) => {
  const el = find(name);
  try { await el.waitFor({ timeout: to }); const b = await el.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); clicks++; await page.waitForTimeout(400); return true; }
  catch (e) { L(`press ${name} FAILED`); return false; }
};
const names = async () => { const t = await page.locator('body').ariaSnapshot({ timeout: 8000 }).catch(() => ''); return [...t.matchAll(/button "([^"]+)"/g)].map((m) => m[1]).join(' | '); };
const playFor = async (ms, label) => {
  const end = Date.now() + ms; let i = 0;
  while (Date.now() < end) {
    if (await page.getByText('Breakdown', { exact: true }).count()) { L(`${label}: RESULTS at ${i} steps`); return true; }
    await page.keyboard.press('KeyS'); await page.waitForTimeout(150);
    const btn = page.getByRole('button', { name: /^(Check|Call \d[\d,]*|Deal|Next hand|Continue)$/ }).first();
    if (await btn.count()) { await page.keyboard.press('KeyC'); clicks++; }
    await page.waitForTimeout(300);
    if (++i % 8 === 0) { await snap(label + ' step ' + i); }
  }
  L(`${label}: time up`); return false;
};
const leave = async () => {
  const lt = page.getByRole('button', { name: 'Leave table', exact: true });
  for (let k = 0; k < 4; k++) {
    if (await page.getByRole('button', { name: 'Play', exact: true }).count()) return;
    if (await page.getByRole('button', { name: 'Back to title', exact: true }).count()) { await press('Back to title', 3000); await page.waitForTimeout(2500); continue; }
    if (!(await lt.count())) { await press('Pause', 3000); await page.waitForTimeout(1500); }
    if (!(await lt.count())) { await page.keyboard.press('Escape'); await page.waitForTimeout(1500); }
    if (await lt.count()) {
      await press('Leave table', 4000); await page.waitForTimeout(1500); await snap('leave clicked'); L('after leave click: ' + await names());
      // confirm dialog: Stay + Leave table
      if ((await lt.count()) && (await page.getByRole('button', { name: 'Stay', exact: true }).count())) { await press('Leave table', 4000); await page.waitForTimeout(2000); L('after confirm: ' + await names()); }
    }
  }
};
try {
  L('chrome on ' + gpu);
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 }).catch(() => {});
  L('engine state started');
  await page.getByRole('button').first().waitFor({ timeout: 90000 }).catch(() => L('no button after 90s'));
  L('first UI buttons visible'); const tStart = Date.now(); clicks = 0;
  await snap('title'); L('buttons: ' + await names());
  // Daily
  await press('Daily challenge'); await snap('daily menu'); L('buttons: ' + await names());
  await press('Play today’s table'); await snap('after play daily');
  await page.getByText('Table status').first().waitFor({ timeout: 60000 }).catch(() => L('table not seated'));
  L(`FIRST TABLE seated: ${((Date.now() - tStart) / 1000).toFixed(1)}s since UI, clicks=${clicks}`);
  await snap('daily table'); L('buttons: ' + await names());
  const tFirst = Date.now();
  await press('Deal', 5000); L('Deal pressed (first hand)');
  const r = await playFor(360000, 'daily');
  L(`daily first result ${r}: ${((Date.now() - tFirst) / 1000).toFixed(1)}s`);
  await snap('daily end'); L('buttons: ' + await names());
  await leave(); await snap('after leave'); L('buttons: ' + await names());
  // Learn
  await press('Play', 8000); await snap('play menu'); L('buttons: ' + await names());
  await press(/Learn/, 8000); await snap('learn'); L('buttons: ' + await names());
  await press(/1\. /, 8000);
  await page.waitForTimeout(3000); await snap('lesson'); L('buttons: ' + await names());
  await playFor(60000, 'learn'); await snap('learn end');
  await leave(); await snap('after leave 2');
  await press('Play', 8000); await press(/Practice/, 8000); await snap('practice setup'); L('buttons: ' + await names());
  await press('Take your seat', 8000);
  await page.getByText('Table status').first().waitFor({ timeout: 60000 }).catch(() => {});
  await snap('practice table');
  await playFor(60000, 'practice'); await snap('practice end');
} catch (e) { L('ERROR ' + e.message); await snap('error'); }
L('console problems: ' + JSON.stringify(problems.slice(0, 10)));
await close(); server.close(); process.exit(0);
