// Opens a real (visible) Edge window on the deployed login page. The USER types their own credentials; this script never sees or stores
// a password. When the browser leaves /login it saves the logged-in browser session (cookies) to the file given as argv[2].
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const SITE = process.env.SITE || 'https://rentflow-one-ashy.vercel.app';
const OUT = process.argv[2];
const browser = await chromium.launch({ channel: 'msedge', headless: false });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
const page = await ctx.newPage();
await page.goto(`${SITE}/login`);
console.log('WAITING_FOR_MANUAL_LOGIN');
await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15 * 60 * 1000 });
await page.waitForTimeout(3000);
await ctx.storageState({ path: OUT });
const me = await page.evaluate(async () => (await fetch('/backend/me', { credentials: 'same-origin' })).json());
console.log('LOGGED_IN', JSON.stringify({ user: me.username || me.user, org: me.orgId ?? me.organizationId ?? me.organization, role: me.role, isSuper: me.isSuperAdmin ?? me.is_super_admin }));
await browser.close();
