// Browser workflows for owner profile/statement, daily allowance, salary scenario, expense approval/adjustment, legacy notices.
// LOCAL disposable stack only (see README). Needs E2E_USER / E2E_PASS.
import {chromium} from 'playwright-core';
import fs from 'fs';
const BASE = 'http://127.0.0.1:3100';
const OUT = process.argv[2] || 'final_out';
fs.mkdirSync(OUT, {recursive: true});
const b = await chromium.launch({channel: 'msedge', headless: true});
const ctx = await b.newContext({viewport: {width: Number(process.env.VW || 1440), height: 900}, acceptDownloads: true});
await ctx.addInitScript(() => { window.print = () => {}; const o = window.open; window.open = (...a) => { window.__opened = (window.__opened || 0) + 1; return o.apply(window, a); }; });
const page = await ctx.newPage();
page.setDefaultTimeout(12000);
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR ' + String(e).slice(0, 160)));
page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/_next/')) errors.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '').slice(0, 90)}`); });
let fails = 0;
async function step(name, fn) {
  try { const v = await fn(); console.log('PASS', name, v ? '| ' + v : ''); }
  catch (e) { fails++; console.log('FAIL', name, '::', String(e).split('\n')[0].slice(0, 240)); await page.screenshot({path: `${OUT}/fail-${name.replace(/\W+/g, '_').slice(0, 40)}.png`}).catch(() => {}); }
}
const dlg = () => page.locator('[role=dialog]').last();
const api = async (method, path, body) => {
  const csrf = (await ctx.cookies()).find(c => c.name === 'csrftoken')?.value || '';
  const r = await page.request.fetch(BASE + '/backend' + path, {method, data: body ? JSON.stringify(body) : undefined, headers: {'Content-Type': 'application/json', 'X-CSRFToken': csrf, 'Idempotency-Key': Math.random().toString(36).slice(2)}});
  return {status: r.status(), body: await r.json().catch(() => null)};
};
const confirmFlow = async (label) => { await dlg().getByRole('button', {name: label}).click(); const yes = dlg().getByRole('button', {name: 'Yes, confirm'}); if (await yes.count()) await yes.click(); await page.locator('[role=dialog]').waitFor({state: 'detached', timeout: 10000}).catch(() => {}); };
const text = async (sel) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ');

await page.goto(BASE + '/login');
await page.fill('input[autocomplete="username"]', process.env.E2E_USER);
await page.fill('input[type="password"]', process.env.E2E_PASS);
await page.click('button[type="submit"]');
await page.waitForURL(x => !x.pathname.startsWith('/login'));

// ── Task 01/02: owner profile + statement (15,000 previous + 3 vehicles 120,000; pay 50,000 then 30,000)
await step('owner profile opens with real data', async () => {
  await page.goto(BASE + '/owners/1', {waitUntil: 'networkidle'});
  await page.getByText('OWN-001 · Karim Owner').waitFor();
  for (const t of ['Brac Bank', 'DHA-A', 'DHA-B', 'DHA-C']) await page.getByText(t).first().waitFor();
  return await text('text=Monthly rent (all vehicles) >> xpath=..');
});
await step('monthly rent accrual via UI', async () => {
  await page.getByRole('button', {name: /Monthly rent accrual/}).click();
  await dlg().getByText('DHA-C').waitFor();
  await confirmFlow(/Post 3 accrual/);
  await page.getByText('Rent accrual updated').waitFor();
});
for (const [amt, ref] of [['50000', 'REF-1'], ['30000', 'REF-2']]) {
  await step(`pay owner ${amt} from bank via UI`, async () => {
    await page.getByRole('button', {name: /Pay owner/}).click();
    await dlg().locator('input[type=number]').first().fill(amt);
    await dlg().locator('select[aria-label="Payment method"]').selectOption('Bank Transfer');
    await dlg().locator('select[aria-label="Account"]').selectOption({index: 1});
    await dlg().locator('label', {hasText: 'Reference'}).locator('input').fill(ref);
    await confirmFlow(/Record payment/);
    await page.waitForTimeout(1500);
  });
}
await step('statement totals are 135,000 / 80,000 / 55,000', async () => {
  await page.reload({waitUntil: 'networkidle'});
  const card = page.locator('text=Owner statement').first().locator('xpath=ancestor::div[contains(@class,"card") or self::div][1]');
  const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  for (const t of ['৳ 135,000.00', '৳ 80,000.00', '৳ 55,000.00']) if (!body.includes(t)) throw new Error('missing ' + t);
  if (!body.includes('Main Bank')) throw new Error('payment account not shown');
  return 'ok';
});
await step('statement Excel download is a real .xlsx', async () => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name: 'Excel'}).click()]);
  const p = `${OUT}/${d.suggestedFilename()}`; await d.saveAs(p);
  const head = fs.readFileSync(p).subarray(0, 2).toString();
  if (head !== 'PK') throw new Error('not a zip/xlsx'); return d.suggestedFilename();
});
await step('PDF/print and receipt open a print window', async () => {
  await page.evaluate(() => { window.__opened = 0; });
  await page.getByRole('button', {name: /PDF \/ Print A4/}).click();
  await page.getByRole('button', {name: /Receipt/}).first().click();
  await page.waitForTimeout(800);
  const n = await page.evaluate(() => window.__opened); if (n < 2) throw new Error('print windows opened: ' + n); return 'windows ' + n;
});
await step('month filter shows only that month', async () => {
  await page.locator('select[aria-label="Period type"]').selectOption('month');
  await page.waitForTimeout(800);
  const body = (await page.locator('body').innerText()).replace(/\s+/g, ' '); if (!body.includes('৳ 55,000.00')) throw new Error('closing balance missing');
});
await step('owners list due matches profile', async () => {
  await page.goto(BASE + '/owners', {waitUntil: 'networkidle'});
  const body = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  if (!body.includes('55,000')) throw new Error('owners list does not show 55,000'); if (body.includes('01 Nov 2026')) throw new Error('hardcoded row still present');
});
await step('owner profile reachable from list', async () => {
  await page.getByRole('link', {name: /Profile, Statement/}).first().click(); await page.waitForURL(/\/owners\/1/);
});

// ── Task 03/04: allowance + salary
await step('allowance setting then generate via UI', async () => {
  const r = await api('PUT', '/orgs/1/finance-settings', {allowance_mode: 'per_attendance'}); if (r.status !== 200) throw new Error('settings ' + r.status);
  const today = new Date(); const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1); const period = prev.toISOString().slice(0, 7);
  for (let d = 1; d <= 20; d++) { const x = await api('POST', '/orgs/1/driver-attendance', {driver_id: 2, date: `${period}-${String(d).padStart(2, '0')}`, status: 'Present'}); if (x.status !== 200) throw new Error('attendance ' + x.status + JSON.stringify(x.body)); }
  await page.goto(BASE + '/drivers', {waitUntil: 'networkidle'});
  const answers = [period, undefined]; page.on('dialog', d => { const a = answers.shift(); d.accept(a).catch(() => {}); });
  await page.getByRole('button', {name: 'Generate daily allowances'}).click();
  await page.waitForTimeout(500);
  await page.getByText(/Allowance added for 1 driver/).waitFor();
  const f = await api('GET', '/orgs/1/drivers/2/finance'); if (f.body.remainingSalaryDue !== '6000.00') throw new Error('salary due ' + f.body.remainingSalaryDue); return '6000.00';
});
await step('second generation adds nothing', async () => {
  const today = new Date(); const period = new Date(today.getFullYear(), today.getMonth() - 1, 1).toISOString().slice(0, 7);
  const r = await api('POST', '/orgs/1/allowance-runs', {period}); if (r.body.total !== '0.00') throw new Error(JSON.stringify(r.body));
});
await step('expense approval flow via UI (no cash change until Pay)', async () => {
  const before = (await api('GET', '/orgs/1/tasin-accounts')).body.find(a => a.name === 'Main Cash').currentBalance;
  await page.goto(BASE + '/expenses', {waitUntil: 'networkidle'});
  await page.getByRole('button', {name: 'New expense request'}).click();
  await dlg().locator('label', {hasText: 'Title'}).locator('input').fill('E2E diesel');
  await dlg().locator('label', {hasText: 'Amount'}).locator('input').fill('5000');
  await dlg().locator('label', {hasText: 'Pay from account'}).locator('select').selectOption({label: 'Main Cash'});
  await confirmFlow(/Submit for approval/);
  await page.getByText('Submitted for approval').waitFor();
  const row = page.locator('#expense-approvals tr', {hasText: 'E2E diesel'});
  const mid = (await api('GET', '/orgs/1/tasin-accounts')).body.find(a => a.name === 'Main Cash').currentBalance; if (mid !== before) throw new Error('cash changed on submit');
  await row.getByRole('button', {name: 'Approve'}).click(); await row.getByText('Approved', {exact: true}).waitFor();
  const mid2 = (await api('GET', '/orgs/1/tasin-accounts')).body.find(a => a.name === 'Main Cash').currentBalance; if (mid2 !== before) throw new Error('cash changed on approve');
  await row.getByRole('button', {name: 'Pay'}).click();
  await dlg().locator('select').selectOption({index: 1}); await confirmFlow(/Pay now/);
  await page.getByText('Expense paid').waitFor();
  const after = (await api('GET', '/orgs/1/tasin-accounts')).body.find(a => a.name === 'Main Cash').currentBalance; if (after !== before - 5000) throw new Error(`after ${after} before ${before}`);
  return `${before} -> ${after}`;
});
await step('adjust the paid expense 5,000 -> 7,000', async () => {
  const before = (await api('GET', '/orgs/1/tasin-accounts')).body.find(a => a.name === 'Main Cash').currentBalance;
  await page.getByText('Transaction recorded').first().locator('xpath=ancestor::*[.//button][1]').getByRole('button').first().click().catch(() => {});   // the app's own receipt popup covers the row buttons
  await page.waitForTimeout(400);
  const row = page.locator('#expense-approvals tr', {hasText: 'E2E diesel'});
  await row.getByRole('button', {name: 'Adjust'}).click();
  await dlg().locator('label', {hasText: 'Amount'}).locator('input').fill('7000');
  await dlg().locator('label', {hasText: 'Reason'}).locator('input').fill('typed wrong');
  await confirmFlow(/Post adjustment/);
  await page.getByText('Expense adjusted').waitFor();
  const after = (await api('GET', '/orgs/1/tasin-accounts')).body.find(a => a.name === 'Main Cash').currentBalance; if (after !== before - 2000) throw new Error(`after ${after} before ${before}`);
});
await step('reject needs a reason and keeps cash', async () => {
  const r = await api('POST', '/orgs/1/expense-requests', {date: new Date().toISOString().slice(0, 10), category: 'Fuel', title: 'to reject', amount: 100, submit: true});
  const x = await api('POST', `/orgs/1/expense-requests/${r.body.id}/reject`, {reason: ''}); if (x.status === 200) throw new Error('rejected without reason');
  const y = await api('POST', `/orgs/1/expense-requests/${r.body.id}/reject`, {reason: 'no receipt'}); if (y.body.status !== 'rejected') throw new Error('not rejected');
});
await step('quick expense Correct expense dialog', async () => {
  const mk = await api('POST', '/orgs/1/tasin-expenses', {date: new Date().toISOString().slice(0, 10), category: 'Parking', title: 'Quick parking', amount: 500, account_name: 'Main Cash'});
  await page.goto(BASE + '/expenses', {waitUntil: 'networkidle'});
  await page.getByText('Quick parking').first().locator('xpath=ancestor::div[1]').locator('button[title="View Voucher"]').click();
  await page.getByRole('button', {name: 'Correct expense'}).click();
  await dlg().locator('label', {hasText: 'Amount'}).locator('input').fill('700');
  await dlg().locator('label', {hasText: 'Reason'}).locator('input').fill('wrong amount');
  await confirmFlow(/Post correction/);
  await page.getByText(/Expense corrected/).waitFor();
});
await step('legacy screens carry the notice', async () => {
  for (const p of ['billing', 'owner-payables', 'payroll', 'settlements', 'cashbook']) { await page.goto(`${BASE}/${p}`, {waitUntil: 'domcontentloaded'}); await page.getByText('Legacy screen (older agreement engine)').waitFor(); }
});
await page.screenshot({path: `${OUT}/last.png`});
console.log('ERRORS', JSON.stringify([...new Set(errors)].slice(0, 15)));
console.log(fails ? `FAILED ${fails}` : 'ALL PASSED');
await b.close();
