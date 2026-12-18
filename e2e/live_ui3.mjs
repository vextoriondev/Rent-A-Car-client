// READ-ONLY check on the deployed site: vehicle statement period, Excel downloads, receipts, login history.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const SITE = 'https://rentflow-one-ashy.vercel.app';
const [STATE, OUT] = [process.argv[2], process.argv[3]];
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ storageState: STATE, viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
await ctx.addInitScript(() => { window.print = () => {}; });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(SITE, '').slice(0, 120)); });
const step = async (name, fn) => { try { console.log('PASS', name, '|', (await fn()) ?? ''); } catch (e) { console.log('FAIL', name, '|', String(e).split('\n')[0].slice(0, 200)); await page.screenshot({ path: `${OUT}/fail_${name.replace(/\W+/g, '_')}.png` }); } };
const download = async (click, file) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), click()]); await d.saveAs(`${OUT}/${file}`); return file; };

await step('accounts excel', async () => { await page.goto(SITE + '/accounts', { waitUntil: 'networkidle' }); return download(() => page.getByRole('button', { name: 'Excel' }).click(), 'ledger.xlsx'); });
await step('vehicle statement by period', async () => {
  await page.goto(SITE + '/vehicle-search', { waitUntil: 'networkidle' });
  await page.getByPlaceholder(/search/i).first().fill('DHAKA METRO GA 11-2200');
  await page.getByRole('button', { name: /View Statement|Viewing/ }).first().click();
  await page.getByLabel('Statement from').waitFor({ timeout: 15000 });
  const read = async () => (await page.locator('[role=tabpanel]:visible').first().innerText()).replace(/\n+/g, ' ').slice(0, 420);
  const all = await read();
  await page.getByLabel('Statement from').fill('2026-10-01');
  await page.getByLabel('Statement to').fill('2026-10-31');
  await page.getByText('Selected period').waitFor();
  await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/vehicle_october.png`, fullPage: true });
  return `\n  ALL: ${all}\n  OCT: ${await read()}`;
});
await step('driver excel + receipts', async () => {
  await page.goto(SITE + '/drivers', { waitUntil: 'networkidle' });
  await page.locator('tr', { hasText: 'Karim Uddin (QA)' }).first().click();
  const panel = page.locator('#driver-finance');
  await panel.getByText(/Financial summary/).waitFor({ timeout: 15000 });
  await download(() => panel.getByRole('button', { name: /^Excel$/ }).click(), 'driver.xlsx');
  const buttons = panel.getByRole('button', { name: /^Receipt$/ });
  const texts = [];
  for (const i of [0, (await buttons.count()) - 1]) {
    const [pop] = await Promise.all([page.waitForEvent('popup', { timeout: 15000 }), buttons.nth(i).click()]);
    await pop.waitForLoadState();
    texts.push((await pop.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 200));
    await pop.pdf({ path: `${OUT}/receipt_${texts.length}.pdf`, format: 'A4' }).catch(() => {});
    await pop.close();
  }
  return `\n  ${texts.join('\n  ')}`;
});
await step('login history', async () => {
  await page.goto(SITE + '/audit', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Login history' }).click();
  await page.getByText(/auth\.login/).first().waitFor({ timeout: 15000 });
  await page.screenshot({ path: `${OUT}/login_history.png` });
  return 'entries visible';
});
console.log('errors:', errors.length, errors.slice(0, 6));
await b.close();
