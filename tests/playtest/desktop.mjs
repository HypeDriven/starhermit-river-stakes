import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
const dir = resolve('.');
const OUT = 'out/playtest/desktop'; mkdirSync(OUT, { recursive: true });
function findPW() { const roots = [dir, resolve(dir, '..'), ...readdirSync(resolve(dir, '..')).map((d) => resolve(dir, '..', d))];
  for (const r of roots) { const p = join(r, 'node_modules', 'playwright-core'); if (existsSync(p)) return createRequire(join(r, 'package.json'))('playwright-core'); } throw new Error('no pw'); }
const { chromium } = findPW();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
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
console.log('# chrome on', gpu);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('CONSOLE', m.type(), m.text().slice(0, 200)); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
let n = 0;
const snap = async (label) => {
  n++; const id = String(n).padStart(2, '0');
  const text = await page.evaluate(() => document.body.innerText).catch((e) => 'ERR ' + e);
  const aria = await page.locator('body').ariaSnapshot().catch((e) => 'ERR ' + e);
  writeFileSync(`${OUT}/${id}.txt`, `# ${label}\n## TEXT\n${text}\n## ARIA\n${aria}\n`);
  await page.screenshot({ path: `${OUT}/${id}.png` }).catch(() => {});
  console.log(id, label);
};
const find = (name, exact = true) => page.getByRole('button', { name, exact }).or(page.getByRole('checkbox', { name, exact })).first();
const click = async (name, exact = true) => {
  const el = find(name, exact);
  await el.waitFor({ timeout: 45000 });
  const b = await el.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(1500);
};
const tryDo = async (label, f) => { try { await f(); } catch (e) { console.log('FAIL', label, String(e.message).split('\n')[0]); await snap('FAIL ' + label); } };
const names = () => page.getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.textContent)).catch(() => []);
const clickBox = async (loc) => { const b = await loc.boundingBox(); if (!b) throw new Error('no box'); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
const cbText = async (cb) => ((await cb.ariaSnapshot().catch(() => '')) + ' ' + (await cb.evaluate((e) => (e.value || '') + ' ' + (e.textContent || '') + ' ' + (e.getAttribute('aria-valuetext') || '')).catch(() => ''))).replace(/\s+/g, ' ');
const poll = async (f, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f().catch(() => false)) return true; await page.waitForTimeout(500); } return false; };
const choose = async (name, option) => {
  const cb = page.getByRole('combobox', { name }).first();
  await cb.waitFor({ timeout: 60000 });
  const esc = option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const has = async () => (await cbText(cb)).includes(option);
  if (await has()) { console.log('CHOOSE', name, option, 'already'); return; }
  const optLoc = page.getByRole('option', { name: new RegExp('^' + esc) }).first();
  const open = async () => (await optLoc.count()) > 0;
  const methods = [
    async () => { const b = await cb.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(300); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up(); },
    async () => { await cb.click({ force: true }); },
    async () => { await cb.dispatchEvent('click'); },
    async () => { await cb.focus(); await page.keyboard.press('Enter'); },
  ];
  for (let m = 0; m < methods.length && !(await open()); m++) {
    await methods[m]().catch((e) => console.log('METHOD', m, 'err', String(e.message).split('\n')[0]));
    const ok = await poll(open, 15000); console.log('OPEN method', m, ok, 'expanded=', await cb.getAttribute('aria-expanded').catch(() => '?'));
  }
  await snap('opened ' + name);
  if (await open()) {
    const ob = await optLoc.boundingBox(); await page.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2); await page.waitForTimeout(300); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up();
    await poll(has, 15000);
    if (!(await has())) { await optLoc.click({ force: true }).catch(() => {}); await poll(has, 15000); }
  }
  for (let i = 0; i < 14 && !(await has()); i++) { await cb.focus().catch(() => {}); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(1500); }
  if (await has()) await page.keyboard.press('Enter');
  console.log('CHOOSE', name, option, '->', (await cbText(cb)).slice(0, 100), (await has()) ? 'OK' : 'MISMATCH');
};
const press = async (name) => {
  const el = find(name); await el.waitFor({ timeout: 60000 });
  const gone = async () => !(await el.isVisible().catch(() => false));
  const b = await el.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(300); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up();
  if (await poll(gone, 25000)) return;
  console.log('PRESS retry', name); await el.click({ force: true }).catch(() => {}); if (await poll(gone, 25000)) return;
  await el.focus().catch(() => {}); await page.keyboard.press('Enter'); await poll(gone, 25000);
};
const bodyText = () => page.evaluate(() => document.body.innerText).catch(() => '');
let hands = 0, stall = 0, lastSig = '';
const play = async (maxSteps, style) => {
  for (let i = 0; i < maxSteps; i++) {
    const txt = await bodyText();
    if (/Breakdown|Match over|You win|Eliminated|Final standings/i.test(txt) && !(await names()).some((x) => /^Fold/.test(x || ''))) { await snap('results'); return 'results'; }
    const nm = await names();
    const has = (re) => nm.find((x) => re.test(x || ''));
    let pick = null;
    if (has(/^Next hand$/)) { pick = has(/^Next hand$/); hands++; }
    else if (has(/^(Deal|Continue|Next|Play again)/)) pick = has(/^(Deal|Continue|Next|Play again)/);
    else if (style === 'aggro' && has(/^(Raise to|Bet|All in)/)) pick = has(/^(Raise to|Bet)/) || has(/^All in/);
    else if (style === 'fold' && has(/^Fold/) && i % 3 === 0) pick = has(/^Fold/);
    else if (has(/^(Check|Call)/)) pick = has(/^(Check|Call)/);
    else if (has(/^Fold/)) pick = has(/^Fold/);
    const sig = (txt.match(/Hand \d+ · Street: \w+/) || [''])[0] + (txt.match(/Pot:\s*\d+/) || [''])[0] + pick;
    if (sig === lastSig) stall++; else stall = 0; lastSig = sig;
    if (pick) await click(pick).catch(() => {}); else { await page.keyboard.press('KeyS'); }
    if (stall > 6) { await page.keyboard.press(stall % 2 ? 'KeyC' : 'KeyS'); }
    if (stall === 12) await snap('STALL ' + sig);
    if (i % 8 === 0) await snap(`play ${style} step ${i} hands=${hands} buttons=${nm.slice(0, 14).join('|')}`);
    await page.waitForTimeout(500);
  }
  return 'cap';
};
const toModes = async () => {
  for (let k = 0; k < 8; k++) {
    const nm = await names();
    if (nm.includes('Play Practice')) return true;
    if (nm.includes('Play')) { await click('Play'); continue; }
    const q = nm.find((x) => /^(Leave table|Leave|Quit|Confirm|Yes)/i.test(x || ''));
    if (q) { await click(q); await page.waitForTimeout(800); continue; }
    if (nm.includes('Back')) { await click('Back'); continue; }
    await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  }
  return false;
};
const toMenu = async () => {
  for (let k = 0; k < 8; k++) {
    const nm = await names();
    if (nm.includes('Play') || nm.includes('Tournaments') || nm.includes('How to play') && nm.includes('Play Practice')) return;
    const q = nm.find((x) => /^(Leave table|Leave|Quit|Confirm|Yes|Back|Main menu|Close)/i.test(x || ''));
    if (q) await click(q); else await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
  }
};
try {
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 120000 }).catch(() => {});
  await page.getByRole('button').first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(3000);
  await snap('title');
  await click('Play'); await snap('play menu');
  const runFmt = async (fmt, seats, rules, steps, style) => {
    await tryDo('format ' + fmt + ' ' + seats, async () => {
      await toModes(); for (let t = 0; t < 3 && !(await page.getByRole('combobox', { name: 'Game format' }).count()); t++) { await click('Play Practice'); await page.waitForTimeout(2500); }
      await choose('Game format', fmt);
      await choose('Seats at the table', seats);
      if (rules.length) { await click('More table rules'); await snap('more rules ' + fmt); for (const r of rules) await click(r).catch((e) => console.log('NORULE', r)); }
      await snap('configured ' + fmt + ' ' + seats + ' ' + rules.join('+'));
      await press('Take your seat'); await page.getByRole('button', { name: /^(Fold|Check|Call)/ }).first().waitFor({ timeout: 60000 }).catch(() => {});
      await snap('table ' + fmt);
      await page.keyboard.press('KeyH'); await page.waitForTimeout(600); await snap('hint');
      const r = await play(steps, style);
      await snap('after ' + fmt + ' ' + r);
      await page.keyboard.press('Escape'); await page.waitForTimeout(500); await snap('pause');
      await toModes();
    });
  };
  await runFmt('No-limit', '4 seats', [], 90, 'aggro');
  await runFmt('Fixed-limit', '9 seats', [], 70, 'call');
  await runFmt('Pot-limit Omaha', '6 seats', [], 70, 'call');
  await runFmt('No-limit', '3 seats', ['Sit & go', 'Knockout bounties'], 250, 'aggro');
  await tryDo('howto', async () => {
    await toModes(); await toMenu();
    await click('How to play'); await snap('howto'); await click('Starting hands', false); await snap('chart');
    await toMenu();
  });
  await tryDo('tourney', async () => {
    await toMenu(); await click('Tournaments'); await snap('tournaments');
    await click('Join', false); await page.waitForTimeout(4000); await snap('joined');
    await play(80, 'call'); await snap('tourney after');
  });
} catch (e) { console.log('FATAL', e.message); await snap('fatal'); }
await close(); server.close();
