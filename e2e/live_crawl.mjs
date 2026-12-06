// READ-ONLY crawl of the deployed site using a session the user created by logging in manually (login_capture.mjs).
// usage: node e2e/live_crawl.mjs <storageState.json> <outDir>   — it only navigates and screenshots; it never clicks a save/pay button.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const SITE = process.env.SITE || 'https://rentflow-one-ashy.vercel.app';
const [STATE, OUT] = [process.argv[2], process.argv[3] || 'live_out'];
fs.mkdirSync(OUT + '/shots', { recursive: true });
const ROUTES = ['/', '/owners', '/vehicles', '/drivers', '/customers', '/duties', '/expenses', '/expenses/daily-report', '/maintenance', '/agreements', '/documents', '/billing', '/owner-payables', '/payroll', '/due-collection', '/accounts', '/settlements', '/vehicle-search', '/reports', '/notifications', '/settings', '/audit', '/cashbook'];
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ storageState: STATE, viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const ev = { console: [], pageerrors: [], failed: [] };
let cur = '';
page.on('console', m => { if (m.type() === 'error') ev.console.push({ at: cur, text: m.text().slice(0, 300) }); });
page.on('pageerror', e => ev.pageerrors.push({ at: cur, text: String(e).slice(0, 300) }));
page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/_next/')) ev.failed.push({ at: cur, status: r.status(), url: r.url().replace(SITE, '').slice(0, 140) }); });
const res = [];
for (const r of ROUTES) {
  cur = r; const rec = { route: r };
  try {
    await page.goto(SITE + r, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(600);
    rec.url = new URL(page.url()).pathname;
    rec.errorBoundary = await page.evaluate(() => /Application error|Something went wrong|Unhandled Runtime Error/i.test(document.body.innerText));
    rec.textLen = await page.evaluate(() => document.body.innerText.length);
    rec.rows = await page.evaluate(() => document.querySelectorAll('table tbody tr').length);
    rec.overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: `${OUT}/shots/${r.replace(/\//g, '_') || '_home'}.png` });
  } catch (e) { rec.error = String(e).slice(0, 200); }
  res.push(rec);
}
fs.writeFileSync(OUT + '/results.json', JSON.stringify({ res, ev }, null, 1));
for (const r of res) console.log(r.route.padEnd(26), r.url, 'rows', r.rows, 'len', r.textLen, r.errorBoundary ? 'ERRBOUNDARY' : '', r.error || '', r.overflowX > 1 ? 'OVERFLOW ' + r.overflowX : '');
console.log('console errors', ev.console.length, 'page errors', ev.pageerrors.length, 'failed requests', ev.failed.length);
for (const f of ev.failed.slice(0, 15)) console.log('  FAILED', JSON.stringify(f));
for (const f of ev.console.slice(0, 10)) console.log('  CONSOLE', JSON.stringify(f));
await b.close();
