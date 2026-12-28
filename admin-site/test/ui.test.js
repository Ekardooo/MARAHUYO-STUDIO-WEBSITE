/** Clicks through the real pages in a real browser, on a computer and on a phone. Needs Playwright (npm i -D playwright), and is skipped without it. */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { signProxy } from './fake-shopify.js';
import { start } from './run.js';

let playwright = null; try { playwright = createRequire(import.meta.url)('playwright'); } catch { /* skipped */ }
let app; let browser; const PORT = Number(process.env.PORT) || 8792; const home = `http://localhost:${PORT}`;
before(async () => { if (playwright) { app = await start(PORT); browser = await playwright.chromium.launch(); } });
after(async () => { await browser?.close(); app?.stop(); });

const SIZES = { computer: { viewport: { width: 1360, height: 860 } }, phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } };
async function visit(size) {
  const context = await browser.newContext({ ...SIZES[size], permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true }); const page = await context.newPage(); page.setDefaultTimeout(8000); const wrong = [];
  // Pictures come from here, so the test doesn't need the internet.
  await context.route('https://cdn.shopify.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path fill="#C9963B" d="M0 0h9v9H0z"/></svg>' }));
  page.on('pageerror', (e) => wrong.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/status of (4\d\d|5\d\d)/.test(m.text())) wrong.push(m.text()); });
  const go = async (path) => { await page.goto(`${home}/#${path}`); await page.waitForFunction((p) => document.querySelector('.view')?.dataset.at === p, path); await page.waitForTimeout(80); };
  const at = async (re) => { await page.waitForURL(re); await page.waitForFunction(() => document.querySelector('.view')?.dataset.at === location.hash.slice(1)); };
  const press = (name, within = page) => within.getByRole('button', { name, exact: true }).first().click();
  const pick = (name) => page.getByRole('radio', { name, exact: true }).click();
  const sees = (words) => page.getByText(words).first().waitFor({ timeout: 6000 });
  const fits = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where} is wider than the ${size}`);
  return { context, page, wrong, go, at, press, pick, sees, fits };
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const totp = (secret, shift = 0) => { const bits = [...secret].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join(''); const step = Buffer.alloc(8); step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + shift)); const mac = createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))).update(step).digest(); return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0'); };
const fromShop = (path, body, params) => fetch(`http://127.0.0.1:${PORT}/shop/${path}?${signProxy(params)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());

for (const size of Object.keys(SIZES)) {
  test(`everything works on a ${size}`, { skip: !playwright }, async () => {
    const { page, context, wrong, go, at, press, pick, sees, fits } = await visit(size); const phone = size === 'phone';
    // First time in: through Shopify.
    await page.goto(home); await fits('Login'); await page.getByRole('link', { name: 'Continue with Shopify' }).click(); await sees('On the bench');

    // Every page opens, fits the screen, and shows no stray words.
    for (const path of ['/', '/orders', '/orders?filter=all', '/orders/1001', '/orders/1002', '/orders/1004', '/orders/1005', '/orders/1006', '/photos', '/customers', '/customers/101', '/vouchers', '/vouchers/new', '/vouchers/cards', '/codes', '/codes/new', '/messages', '/complaints', '/reviews', '/settings', '/settings/security', '/gunita', '/nothing']) {
      await go(path); await fits(path); const words = await page.locator('main').innerText(); assert.doesNotMatch(words, /\b(undefined|null|NaN|false|\[object)/, `${path}: ${words.slice(0, 300)}`); assert.equal(await page.getByText('This didn’t load').count(), 0, path);
    }
    // The menu reaches every tab.
    await go('/'); for (const name of ['Orders', 'Photos', 'Customers', 'Order codes', 'Vouchers', 'Gunita QR', 'Messages', 'Complaints', 'Reviews', 'Settings']) {
      if (phone) await page.locator('.more').click(); await page.locator('#nav').getByRole('link', { name }).click(); await page.waitForFunction((n) => [...document.querySelectorAll('#nav [aria-current="page"]')].some((a) => a.textContent.includes(n)), name); await page.waitForTimeout(120);
    }

    // An order: move it, write a note, change the address, send it.
    const n = phone ? 1003 : 1006; await go(`/orders/${n}`); assert.ok(await page.locator('.item').first().isVisible(), 'the items show');
    await press('Making'); await page.locator('.step[aria-current]', { hasText: 'Making' }).waitFor(); assert.equal(app.shop.orders.find((o) => o.n === n).stage, 'making');
    await page.getByLabel('Buyer’s note and yours').fill('Unsaved words'); await page.evaluate(() => { location.hash = '#/orders'; }); await sees('Leave without saving?'); await press('Cancel'); await page.waitForTimeout(150); assert.match(page.url(), new RegExp(`orders/${n}`));
    await press('Save notes'); await sees('Notes saved'); assert.equal(app.shop.orders.find((o) => o.n === n).note, 'Unsaved words');
    await press('Change'); await page.getByLabel('City or town').fill('Lipa City'); await press('Save address'); await sees('Address saved'); await page.getByText('Lipa City').waitFor();
    await press('Send this order'); await page.getByLabel('Tracking number').fill('JT123'); await press('Mark as sent'); await sees('Marked as sent'); await page.getByText('J&T Express JT123').waitFor(); assert.equal(app.shop.orders.find((o) => o.n === n).parcels[0].tracking[0].company, 'J&T Express');
    if (!phone) { await go('/orders/1006'); await page.locator('.shot').first().click(); await page.locator('dialog img.big').waitFor(); await page.keyboard.press('Escape'); await go('/orders/1004'); await press('Mark as paid'); await press('Yes, it’s paid'); await page.locator('.tag', { hasText: /^Paid$/ }).waitFor(); }
    await go('/orders'); await page.getByLabel('Search orders').fill('miguel'); await page.keyboard.press('Enter'); await at(/q=miguel/); await page.waitForTimeout(300); assert.equal(await page.locator('.row').count(), 2);

    // Vouchers: a batch, then print files and one code off.
    await go('/vouchers/new'); await press('Make the vouchers'); await at(/vouchers\/\d+/); await sees('Vouchers are ready'); assert.equal(await page.locator('.rows .row').count(), 10);
    for (const [name, end] of [['Print the tags', 'tags.pdf'], ['Print QR stickers', 'stickers.pdf'], ['File for a print shop', 'shop.pdf'], ['Picture', '.png']]) { const wait = page.waitForEvent('download'); await press(name); assert.ok((await wait).suggestedFilename().endsWith(end)); }
    await page.locator('.rows').getByRole('button', { name: 'Turn off' }).first().click(); await page.locator('dialog').getByRole('button', { name: 'Turn off' }).click(); await page.waitForFunction(() => document.querySelectorAll('.rows .row').length === 9);
    await go('/vouchers/new'); await pick('Free item'); await press('Choose the item'); await page.locator('dialog').getByText('Sampaguita Scented Card').click(); await pick('First order only'); await pick('One code I type'); await page.getByLabel('Your own code').fill(`bango ${size}`); await press('Make the vouchers'); await at(/vouchers\/\d+/); assert.equal(app.shop.discounts[0].codes[0].code, `BANGO${size.toUpperCase()}`);
    await go('/vouchers/new'); await pick('Free shipping'); await pick('One customer'); await page.getByLabel('Find the customer').fill('ana'); await press('Find'); await page.locator('.pick .row').first().click(); await press('Make the vouchers'); await at(/vouchers\/\d+/); assert.equal(app.shop.discounts[0].context.customers.add[0], 'gid://shopify/Customer/103');
    await go('/vouchers/cards'); await press('Make gift cards'); await sees('Gift cards are ready'); assert.match(await page.locator('.codes .code').first().innerText(), /^GC[A-Z]{10}$/);

    // An order code: item, details, payment tick, QR.
    await go('/codes/new'); await press('Make the code'); await sees('Add at least one item first.'); await press('Add an item'); await page.locator('dialog').getByLabel('Search products').fill('silahis'); await page.locator('dialog .row').first().click(); await page.getByLabel('Name / Title').fill('Para kay Nanay'); await page.getByLabel('First name').fill('Joy');
    await press('Make the code'); await sees(/Tick the box after/); await page.getByText(/I saw the full/).click(); await press('Make the code'); await at(/codes\/MH[A-Z]{10}/); await sees('Code for Joy');
    await press('Copy the message for the buyer'); await sees('Copied'); const code = page.url().slice(-12); assert.match(await page.evaluate(() => navigator.clipboard.readText()), new RegExp(`#${code}`)); await fits('Order code');
    await press('Turn off'); await page.locator('dialog').getByRole('button', { name: 'Turn off' }).click(); await sees('This code is off and opens nothing.');

    // A complaint arrives, gets an answer, and is solved. A review goes on the shop.
    await fromShop('message', { kind: 'complaint', name: `Lia ${size}`, email: 'lia@example.com', body: '<b>May basag</b> po', order: '#1006' }); await fromShop('review', { name: `Miguel ${size}`, email: 'm@example.com', rating: 4, body: 'Ang ganda!' });
    await go('/complaints'); await page.getByText(`Lia ${size}`).click(); await sees('<b>May basag</b> po'); await page.getByLabel('Use a ready answer').selectOption({ index: 2 }); await press('Send answer'); await sees('Your answer is saved'); await press('Close'); await page.locator('.talk .mine').waitFor(); await pick('Solved'); await page.locator('.top .tag', { hasText: 'Solved' }).waitFor(); await fits('Conversation');
    await go('/reviews'); await press('Show on the shop'); await page.getByText('No reviews are waiting').waitFor(); assert.equal(app.shop.reviewEntries.at(-1).fields.name, `Miguel ${size}`);
    await go('/settings'); await press('Add a courier'); await page.getByLabel('Name of the courier').last().fill('Flash'); await press('Save settings'); await sees('Settings saved'); await go('/settings'); assert.equal(await page.getByLabel('Name of the courier').last().inputValue(), 'Flash');

    // Logging in the other ways: password with a code, and a passkey.
    const cdp = await context.newCDPSession(page); await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await go('/settings/security'); await press('Add a passkey on this device'); await page.locator('.row', { hasText: 'Added' }).waitFor();
    const out = async () => { if (phone) await page.locator('.more').click(); await page.locator('#nav').getByRole('button', { name: 'Log out' }).click(); await page.locator('dialog').getByRole('button', { name: 'Log out' }).click(); await page.waitForSelector('#first'); };
    await page.getByRole('button', { name: /password/ }).click(); await page.getByLabel('New password').fill('tatlong bibe sa ilog'); await page.getByLabel('Type it again').fill('tatlong bibe sa ilog'); await press('Next'); const secret = new URL(await page.getByRole('link', { name: /open the app/ }).getAttribute('href')).searchParams.get('secret');
    await page.getByLabel('Type the 6 numbers it shows').fill(totp(secret, -1)); await press('Finish'); await sees('Save your backup codes'); const spare = await page.locator('.codes .code').first().innerText(); await press('Close');
    await out(); await press('Use a passkey'); await sees('On the bench');
    await out(); await page.getByLabel('Email').fill('owner@example.com'); await page.locator('#password').fill('mali po'); await page.locator('#enter').click(); await sees('That email and password don’t match.');
    await page.locator('#password').fill('tatlong bibe sa ilog'); await page.locator('#enter').click(); await page.locator('#code').fill(totp(secret)); await sees('On the bench');
    await out(); await page.getByLabel('Email').fill('owner@example.com'); await page.locator('#password').fill('tatlong bibe sa ilog'); await page.locator('#enter').click(); await press('Use a backup code'); await page.locator('#code').fill(spare); await press('Continue'); await sees('On the bench');
    assert.deepEqual(wrong, []); await context.close();
  });
}
