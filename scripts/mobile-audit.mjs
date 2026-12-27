/**
 * Opens every screen at phone sizes and reports layout problems.
 *
 *   npm run audit:mobile                          all phone sizes, light mode
 *   npm run audit:mobile -- --dark                same in dark mode
 *   npm run audit:mobile -- --only=match,wizard   only screens whose name contains one of these
 *   npm run audit:mobile -- --sizes=1100x800      other sizes (from 1000px wide: desktop, overflow check only)
 *   npm run audit:mobile -- --out=/some/folder    where screenshots go
 *
 * Runs its own servers on free ports with a throwaway database, so local data is never touched.
 * Needs Google Chrome; set CHROME_PATH if it isn't in the usual place. Exits 1 when it finds a problem.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer as netServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split(/=(.*)/s)).map(([k, v]) => [k, v ?? true]));
const sizes = String(args.sizes ?? '320x640,360x740,390x844,740x360').split(',').map((s) => s.split('x').map(Number));
const only = args.only ? String(args.only).split(',') : null;
const out = resolve(String(args.out ?? join(tmpdir(), 'matchcraft-mobile-audit')));
const temp = mkdtempSync(join(tmpdir(), 'matchcraft-audit-'));

const freePort = () => new Promise((done, fail) => {
  const s = netServer().once('error', fail).listen(0, () => { const { port } = s.address(); s.close(() => done(port)); });
});

/** Runs in the page. Returns a list of problems. */
function measure({ desktop, tv }) {
  const width = document.documentElement.clientWidth;
  const all = [...document.querySelectorAll('body *')];
  const name = (e) => {
    const cls = typeof e.className === 'string' && e.className.trim() ? `.${e.className.trim().split(/\s+/).join('.')}` : '';
    const text = (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30);
    return `${e.tagName.toLowerCase()}${cls}${text ? ` "${text}"` : ''}`;
  };
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
  };
  const clipped = (e) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowX !== 'visible') return true;
    }
    return false;
  };
  const found = [];
  const add = (kind, list) => { for (const x of [...new Set(list)]) found.push(`${kind}: ${x}`); };
  const shown = all.filter(visible);

  if (document.documentElement.scrollWidth > width) found.push(`page scrolls sideways by ${document.documentElement.scrollWidth - width}px`);
  add('off screen', shown.filter((e) => {
    const r = e.getBoundingClientRect();
    return (r.right > width + 1 || r.left < -1) && !clipped(e);
  }).map(name));
  if (desktop) return found;
  add('name hidden or cut off', all
    .filter((e) => e.matches('.team, .tv-team, .set-name, .b-name, td.name') && e.textContent.trim())
    .filter((e) => e.clientWidth < 24 || e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2)
    .map(name));
  if (tv) return found;

  add('small tap target', shown
    .filter((e) => e.matches('button, a, select, input:not([type=checkbox]):not([type=file]), [role=option], label.btn'))
    // Links inside a sentence are exempt, as in WCAG 2.5.8.
    .filter((e) => !(e.tagName === 'A' && getComputedStyle(e).display === 'inline'))
    .map((e) => [e, e.getBoundingClientRect()])
    .filter(([, r]) => r.height < 43.5 || r.width < 35.5)
    .map(([e, r]) => `${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`));
  add('form text under 16px (iPhone zooms in)', shown
    .filter((e) => e.matches('input:not([type=checkbox]):not([type=file]):not([type=color]), textarea, select') && parseFloat(getComputedStyle(e).fontSize) < 16)
    .map(name));
  add('tabs need sideways scrolling', shown.filter((e) => e.matches('.tabs') && e.scrollWidth > e.clientWidth + 1).map((e) => e.tagName.toLowerCase()));
  return found;
}

/** Runs in the page: creates an account and one tournament per case, using the app's own engine. */
async function seed() {
  const headers = { 'Content-Type': 'application/json', 'X-Matchcraft': '1' };
  const send = async (method, url, body) => {
    const res = await fetch(`/api${url}`, { method, headers, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${await res.text()}`);
    return res.json();
  };
  const [{ createTournament }, { recompute }, { applySchedule }, { getSport }, { uid }] = await Promise.all(
    ['engine/generate', 'engine/progress', 'engine/schedule', 'sports', 'engine/uid'].map((m) => import(`/src/${m}.ts`)),
  );
  await send('POST', '/signup', { name: 'Alexandra', email: 'alexandra.longname@example.com', password: 'longenough' });

  const names = ['Real Atletico Bucharest United', 'FC Cluj', 'Wolves', 'Northern Lights Volleyball Club', 'Eagles', 'Tigers', 'Dynamo', 'Lions'];
  const make = async (label, sportId, kind, { rules, played = 6, ...extra } = {}) => {
    const s = getSport(sportId);
    const setsToWin = Math.ceil((rules?.bestOf ?? s.rules.bestOf) / 2);
    const result = s.rules.scoringMode === 'sets'
      ? { home: setsToWin, away: 0, winner: 'home', sets: Array.from({ length: setsToWin }, () => ({ home: 11, away: 7 })) }
      : { home: 3, away: 1, winner: 'home' };
    let t = createTournament({
      id: uid(), name: `${label} Championship of Everything 2026`, sportId, sportName: s.name, emoji: s.emoji, participantNoun: s.participantNoun,
      format: { kind, legs: 1, groupCount: 2, advancePerGroup: 2, thirdPlace: true, swissRounds: 5 },
      rules: { ...structuredClone(s.rules), ...rules },
      participants: names.map((n, i) => ({ id: uid(), name: n, seed: i + 1 })),
    });
    let n = 0;
    t = recompute({ ...t, matches: t.matches.map((m) => (m.home && m.away && !m.bye && n++ < played ? { ...m, result } : m)) });
    const start = new Date(2030, 5, 1, 9).getTime();
    t = { ...applySchedule(t, { start, courts: ['Centre Court', 'Court 2'], matchMinutes: 30, breakMinutes: 5 }), ...extra };
    await send('PUT', `/tournaments/${t.id}`, { tournament: t });
    const { shareId } = await send('POST', `/tournaments/${t.id}/share`, { enabled: true });
    return { id: t.id, shareId };
  };
  return {
    groups: await make('Groups', 'football', 'groups', {
      branding: { accent: '#aa3377', sponsors: [{ name: 'Acme Sports Equipment', url: 'https://example.com' }, { name: 'Bakery' }] },
    }),
    sets3: await make('Sets', 'tennis', 'league', { rules: { bestOf: 3 } }),
    sets9: await make('Long sets', 'table-tennis', 'knockout', { rules: { scoringMode: 'sets', bestOf: 9 }, played: 4 }),
    swiss: await make('Swiss', 'football', 'swiss'),
    signup: await make('Signup', 'football', 'league', {
      phase: 'setup', matches: [], schedule: undefined, registration: { open: true, capacity: 8, message: 'Entry is 10 euro per team, pay on the day.' },
    }),
  };
}

/** Makes the app believe billing is on and nothing is paid for, to reach the upgrade screens. */
async function pretendFreePlan(page) {
  await page.route('**/api/config', (r) => r.fulfill({
    json: { billing: { enabled: true, provider: 'fake', prices: { event: '€19', club: '€29 / month' }, freeParticipantLimit: 16 } },
  }));
  await page.route('**/api/tournaments', async (r) => {
    const response = await r.fetch();
    const { tournaments } = await response.json();
    await r.fulfill({ response, json: { tournaments: tournaments.map((t) => ({ ...t, pro: false })) } });
  });
}

/** Screens for one size. `user` is logged in, `guest` is not, `free` is logged in without a paid plan. */
function screens({ user, guest, free, ids }) {
  const go = (page, hash) => async () => {
    // A blank page first: changing only the hash would keep the previous screen's state.
    await page.goto('about:blank');
    await page.goto(`${base}/${hash}`);
    await page.locator('main.page > *, .tv > *').first().waitFor();
  };
  const tab = (label) => () => user.locator('nav.tabs button', { hasText: label }).click();
  const press = (selector) => () => user.locator(selector).first().click();
  const next = press('.wizard-nav .btn-primary');
  const t = (key) => go(user, `#/t/${ids[key].id}`);
  const editMatch = press('.match-row:enabled');
  return [
    ['landing', guest, go(guest, '')],
    ['login', guest, go(guest, '#/login')],
    ['signup', guest, go(guest, '#/signup')],
    ['forgot', guest, go(guest, '#/forgot')],
    ['public-results', guest, go(guest, `#/s/${ids.groups.shareId}`)],
    ['public-signup', guest, go(guest, `#/s/${ids.signup.shareId}`)],
    ['tv', guest, go(guest, `#/tv/${ids.groups.shareId}`)],
    ['home', user, go(user, '')],
    ['home-menu', user, go(user, ''), press('.avatar')],
    ['account', user, go(user, '#/account')],
    ['wizard-1-sport', user, go(user, '#/new')],
    ['wizard-2-format', user, go(user, '#/new'), press('.sport-tile:has(span:text-is("Tennis"))'), press('.format-tile:has-text("Groups")')],
    ['wizard-2-dropdown', user, go(user, '#/new'), press('.sport-tile:has(span:text-is("Tennis"))'), press('.select-input')],
    ['wizard-3-players', user, go(user, `#/new?from=${ids.signup.id}`), next],
    ['wizard-4-rules', user, go(user, `#/new?from=${ids.sets3.id}`), next, next],
    ['match-score', user, t('groups'), tab('Matches'), editMatch],
    ['match-sets-3', user, t('sets3'), tab('Matches'), editMatch],
    ['match-sets-9', user, t('sets9'), tab('Matches'), editMatch],
    ['match-swiss', user, t('swiss'), tab('Matches')],
    ['share', user, t('groups'), press('button:has-text("Share")')],
    ['standings-groups', user, t('groups'), tab('Standings')],
    ['standings-sets', user, t('sets3'), tab('Standings')],
    ['bracket', user, t('sets9'), tab('Bracket')],
    ['settings', user, t('groups'), tab('Settings')],
    ['setup-entries', user, t('signup'), tab('Entries')],
    ['plans', free, go(free, '#/account')],
    ['upgrade-dialog', free, go(free, `#/t/${ids.sets3.id}`), () => free.locator('nav.tabs button', { hasText: 'Settings' }).click(),
      () => free.locator('.settings button', { hasText: 'Upgrade' }).first().click()],
  ].filter(([name]) => !only || only.some((o) => name.includes(o)));
}

let base = '';
async function auditSize(browser, [width, height], state, ids) {
  const desktop = width >= 1000;
  const options = {
    viewport: { width, height }, isMobile: !desktop, hasTouch: !desktop, reducedMotion: 'reduce',
    colorScheme: args.dark ? 'dark' : 'light', timezoneId: 'Europe/Bucharest', locale: 'en-GB',
  };
  const user = await (await browser.newContext({ ...options, storageState: state })).newPage();
  const free = await (await browser.newContext({ ...options, storageState: state })).newPage();
  await pretendFreePlan(free);
  const guest = await (await browser.newContext(options)).newPage();
  const found = [];
  let current = '';
  for (const page of [user, guest, free]) {
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => found.push([current, `script error: ${e.message}`]));
  }
  const list = screens({ user, guest, free, ids });
  for (const [name, page, ...steps] of list) {
    current = name;
    try {
      for (const step of steps) await step();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(250);
      for (const problem of await page.evaluate(measure, { desktop, tv: name === 'tv' })) found.push([name, problem]);
    } catch (e) {
      found.push([name, `could not open: ${e.message.split('\n')[0]}`]);
    }
    // What a phone shows at once, with sticky bars and dialogs where people see them.
    await page.screenshot({ path: join(out, `${width}-${name}-view.png`), caret: 'hide' }).catch(() => undefined);
    // Then the whole page. Not `fullPage`: that drops touch emulation, so buttons would look smaller than they are.
    const tall = name === 'tv' ? height : await page.evaluate(() => document.documentElement.scrollHeight).catch(() => height);
    await page.setViewportSize({ width, height: Math.max(height, Math.min(tall, 6000)) });
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => undefined);
    await page.waitForTimeout(80);
    await page.screenshot({ path: join(out, `${width}-${name}.png`), caret: 'hide' }).catch(() => undefined);
    await page.setViewportSize({ width, height });
  }
  return { size: `${width}x${height}`, screens: list.length, found };
}

let api;
let web;
let browser;
let failed = true;
try {
  mkdirSync(out, { recursive: true });
  const [apiPort, webPort] = [await freePort(), await freePort()];
  base = `http://localhost:${webPort}`;
  // Never inherit real email or payment settings.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(SMTP_|STRIPE_|BILLING$|MAIL_)/.test(k)));
  api = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...env, NODE_ENV: 'development', PORT: String(apiPort), DATABASE_PATH: join(temp, 'audit.db'), APP_URL: base },
  });
  await new Promise((ready, fail) => {
    api.stdout.on('data', (d) => String(d).includes('listening') && ready());
    api.once('exit', () => fail(new Error('The API did not start.')));
  });
  web = await createServer({
    root, cacheDir: join(temp, 'vite'), logLevel: 'error',
    server: { port: webPort, strictPort: true, hmr: false, watch: null, proxy: { '/api': `http://localhost:${apiPort}` } },
  });
  await web.listen();

  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(base);
  await page.locator('main.page > *').first().waitFor();
  const ids = await page.evaluate(seed);
  const state = await context.storageState();
  await context.close();

  const results = await Promise.all(sizes.map((s) => auditSize(browser, s, state, ids)));
  // One line per problem, listing the screens and sizes it appears on.
  const grouped = new Map();
  for (const { size, found } of results) {
    for (const [screen, problem] of found) {
      const where = grouped.get(problem) ?? new Map();
      where.set(screen, [...(where.get(screen) ?? []), size.split('x')[0]]);
      grouped.set(problem, where);
    }
  }
  for (const [problem, where] of grouped) {
    console.log(`✗ ${problem}\n    ${[...where].slice(0, 4).map(([s, w]) => `${s} (${w.join(', ')})`).join('; ')}${where.size > 4 ? `; +${where.size - 4} more screens` : ''}`);
  }
  console.log(`\n${grouped.size ? `${grouped.size} problems` : 'No problems'} on ${results[0].screens} screens at ${results.map((r) => r.size).join(', ')}.`);
  console.log(`Screenshots: ${out}`);
  failed = grouped.size > 0 || results[0].screens === 0;
} finally {
  await browser?.close();
  await web?.close();
  if (api && api.exitCode === null) {
    const gone = new Promise((done) => api.once('exit', done));
    api.kill();
    await gone;
  }
  rmSync(temp, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
