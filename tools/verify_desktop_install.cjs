'use strict';
const fs = require('node:fs/promises'), path = require('node:path'), http = require('node:http');
const os = require('node:os');
const assert = require('node:assert/strict');
const { chromium, firefox, webkit } = require(process.env.DUTT_PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const output = path.resolve(process.env.DUTT_INSTALL_EVIDENCE);
const results = [], blocked = [], errors = [];
const realOnly = process.env.DUTT_INSTALL_REAL_ONLY === '1';
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.ttf': 'font/ttf' };
let server, browser;
async function main() {
  await fs.mkdir(output, { recursive: true });
  server = http.createServer(async (req, res) => {
    try {
      assert(['GET', 'HEAD'].includes(req.method));
      let route = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (route.endsWith('/')) route += 'index.html';
      const file = path.resolve(root, '.' + route);
      assert(file.startsWith(root + path.sep));
      const bytes = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(bytes);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  for (const [name, engine, options] of [['chrome', chromium, { channel: 'chrome' }], ['edge', chromium, { channel: 'msedge' }], ['firefox', firefox, {}], ['webkit', webkit, {}]]) {
    if (realOnly && name !== 'chrome') continue;
    try { browser = await engine.launch({ ...options, headless: true, timeout: 15000 }); }
    catch (error) { blocked.push({ browser: name, reason: error.message.split('\n')[0] }); continue; }
    for (const language of (realOnly ? [] : ['el', 'en'])) for (const width of [320, 390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      try {
        await context.addInitScript(lang => localStorage.setItem('dutt_lang', lang), language);
        await context.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.pathname.endsWith('/flutter_bootstrap.js')) return route.fulfill({ contentType: 'application/javascript', body: 'document.getElementById("startup").hidden = true;' });
          if (url.origin === origin) return route.continue();
          if (['upload.wikimedia.org', 'developer.apple.com'].includes(url.hostname) && route.request().method() === 'GET') return route.continue();
          return route.abort();
        });
        const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin); await page.locator('#apps').scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        assert.equal(await page.locator('#apps > .apps-grid > .app-card').count(), 3);
        assert.equal(await page.locator('.desktop-download').isVisible(), true);
        assert.match(await page.locator('.desktop-download').innerText(), language === 'el' ? /Εγκατάσταση DUTT/ : /Install DUTT/);
        assert.doesNotMatch(await page.locator('#computer-app-title').innerText(), /Customer/);
        assert.equal(await page.locator('.desktop-download img').evaluate(image => image.complete && image.naturalWidth === 192), true);
        assert.equal(await page.locator('#apps > .apps-grid').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
        await page.locator('#apps > .apps-grid').screenshot({ path: path.join(output, `apps-${name}-${language}-${width}.png`) });
        await page.locator('.desktop-download').click();
        await page.locator('#install-dialog').waitFor({ state: 'visible' });
        assert.equal(new URL(page.url()).searchParams.has('install'), false);
        assert.equal(await page.title(), 'DUTT');
        assert.equal(await page.locator('#install-app').isVisible(), true);
        assert.equal(await page.locator('#install-confirm').isVisible(), false);
        assert.equal(await page.locator('#install-dialog').evaluate(el => el.scrollWidth <= el.clientWidth), true);
        await page.screenshot({ path: path.join(output, `install-${name}-${language}-${width}.png`) });
        await page.keyboard.press('Escape');
        await page.locator('#install-app').click(); await page.locator('#install-dialog').waitFor({ state: 'visible' });
        await page.locator('#install-close').click();
        // These are synthetic browser events, not native installation success.
        for (const outcome of ['dismissed', 'error', 'accepted']) {
          await page.evaluate(outcome => {
            window.installCalls = 0;
            const event = new Event('beforeinstallprompt', { cancelable: true });
            event.prompt = async () => { window.installCalls++; if (outcome === 'error') throw Error('Synthetic native prompt failure'); };
            event.userChoice = Promise.resolve({ outcome });
            dispatchEvent(event);
          }, outcome);
          await page.locator('#install-app').click();
          assert.equal(await page.evaluate(() => window.installCalls), 1);
          assert.equal(await page.locator('#install-app').isVisible(), outcome !== 'accepted');
          if (outcome !== 'accepted') { await page.locator('#install-dialog').waitFor({ state: 'visible' }); await page.keyboard.press('Escape'); }
        }
        results.push({ browser: name, language, width, status: 'PASS', type: 'real browser UI; mocked Flutter startup and native installation events' });
      } finally { await context.close(); }
    }
    if (name === 'chrome') {
      if (!realOnly) {
      const stateContext = await browser.newContext({ viewport: { width: 320, height: 740 }, serviceWorkers: 'block' });
      try {
        await stateContext.route('**/*', route => new URL(route.request().url()).pathname.endsWith('/flutter_bootstrap.js') ? route.fulfill({ body: '' }) : new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        const page = await stateContext.newPage();
        await page.goto(origin + '/customer/');
        await page.evaluate(() => {
          window.installCalls = 0;
          const event = new Event('beforeinstallprompt', { cancelable: true });
          event.prompt = () => { window.installCalls++; return new Promise(resolve => { window.releaseInstall = resolve; }); };
          event.userChoice = Promise.resolve({ outcome: 'dismissed' }); dispatchEvent(event);
          document.getElementById('install-app').click(); document.getElementById('install-app').click();
        });
        assert.equal(await page.evaluate(() => window.installCalls), 1);
        assert.equal(await page.locator('#install-app').isDisabled(), true);
        await page.evaluate(() => window.releaseInstall());
        await page.locator('#install-dialog').waitFor({ state: 'visible' });
        await page.addStyleTag({ content: '#install-dialog {font-size:200%} #install-dialog p,#install-dialog h2 {font-size:inherit}' });
        assert.equal(await page.locator('#install-dialog').evaluate(el => el.scrollWidth <= el.clientWidth), true);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#install-app').isDisabled(), false);
        results.push({ browser: name, status: 'PASS', type: 'pending duplicate clicks, dismissal recovery, 200% dialog text at 320px' });
        await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
        await page.reload(); assert.equal(await page.locator('#install-app').isVisible(), false);
        results.push({ browser: name, status: 'PASS', type: 'simulated standalone mode does not offer a duplicate installation' });
      } finally { await stateContext.close(); }
      for (const [platform, userAgent] of [['safari', 'Mozilla/5.0 (Macintosh) Version/18.0 Safari/605.1.15'], ['firefox', 'Mozilla/5.0 (Windows NT 10.0) Firefox/145.0'], ['ios', 'Mozilla/5.0 (iPhone) Safari/605.1.15'], ['android', 'Mozilla/5.0 (Linux; Android 15) Chrome/145.0 Safari/537.36']]) {
        const context = await browser.newContext({ userAgent, serviceWorkers: 'block' });
        try {
          await context.route('**/*', route => new URL(route.request().url()).pathname.endsWith('/flutter_bootstrap.js') ? route.fulfill({ body: '' }) : new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
          const page = await context.newPage(); await page.goto(origin + '/customer/?install=1&lang=en');
          await page.locator('#install-dialog').waitFor({ state: 'visible' });
          assert.equal(await page.locator('#install-app').isVisible(), true);
          assert.match(await page.locator('#install-instructions').innerText(), { safari: /Dock/, firefox: /Firefox/, ios: /Home Screen/, android: /Home screen/ }[platform]);
          results.push({ browser: name, simulatedUserAgent: platform, status: 'PASS', type: 'guidance simulation, not physical Safari/iOS/Android' });
        } finally { await context.close(); }
      }
      }
      const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'dutt-install-'));
      assert(path.isAbsolute(profile) && profile.startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(profile).startsWith('dutt-install-'));
      const real = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true, viewport: { width: 1280, height: 800 }, serviceWorkers: 'allow' });
      let actualPage;
      const actualConsole = [], actualRequests = [], appErrors = [];
      try {
        // Inspect installability without ever confirming an OS installation.
        await real.addInitScript(() => addEventListener('beforeinstallprompt', event => { event.preventDefault(); event.stopImmediatePropagation(); }));
        await real.addInitScript(() => {
          const register = ServiceWorkerContainer.prototype.register;
          ServiceWorkerContainer.prototype.register = function (...args) { console.log('audit_worker_register', String(args[0])); return register.apply(this, args); };
          const unregister = ServiceWorkerRegistration.prototype.unregister;
          ServiceWorkerRegistration.prototype.unregister = function () { console.log('audit_worker_unregister', this.scope); return unregister.call(this); };
          addEventListener('DOMContentLoaded', () => {
            const original = globalThis.DuttCustomerWeb?.setPushSession;
            if (original) globalThis.DuttCustomerWeb.setPushSession = async function (...args) {
              try { return await original.apply(this, args); } catch (error) { console.log('audit_push_storage_error', error.message); throw error; }
            };
          });
        });
        const page = actualPage = await real.newPage(), network = await real.newCDPSession(page);
        page.on('console', message => actualConsole.push(message.text()));
        page.on('response', response => { if (response.status() >= 400) actualRequests.push({ url: response.url(), status: response.status() }); });
        page.on('requestfailed', request => actualRequests.push({ path: new URL(request.url()).pathname, error: request.failure()?.errorText }));
        await network.send('Network.enable');
        await network.send('Network.setBlockedURLs', { urls: ['*googleapis.com*', '*cloudfunctions.net*', '*run.app*', '*firebaseio.com*', '*firebasedatabase.app*', '*vivapayments.com*', '*pay.google.com*'] });
        page.on('pageerror', error => appErrors.push(error.message));
        const roleScreen = async () => {
          const accessibility = page.getByRole('button', { name: 'Enable accessibility', exact: true });
          const role = page.getByRole('button', { name: /Ιδιώτης/ });
          await Promise.race([accessibility.waitFor({ timeout: 60000 }), role.waitFor({ timeout: 60000 })]);
          if (await accessibility.count()) await accessibility.evaluate(button => button.click());
          await role.waitFor({ timeout: 60000 });
        };
        await page.goto(origin + '/customer/'); await roleScreen();
        await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((_, reject) => setTimeout(() => reject(Error('audit_service_worker_ready_timeout')), 15000))]));
        const installability = await network.send('Page.getInstallabilityErrors');
        assert.deepEqual(installability.installabilityErrors, []);
        await real.setOffline(true); await page.reload(); await roleScreen();
        await page.locator('#install-app').click(); await page.locator('#install-dialog').waitFor({ state: 'visible' });
        await page.screenshot({ path: path.join(output, 'actual-pwa-offline-install.png') });
        assert.deepEqual(appErrors, []);
        results.push({ browser: name, status: 'PASS', type: 'actual compiled PWA startup, Chrome installability metadata, cached offline restart and offline installation help; backend blocked; no OS installation' });
      } catch (error) {
        await actualPage?.screenshot({ path: path.join(output, 'actual-pwa-failure.png') });
        const state = await actualPage?.evaluate(async () => ({ secure: isSecureContext, base: document.baseURI, controller: navigator.serviceWorker.controller?.scriptURL,
          registrations: (await navigator.serviceWorker.getRegistrations()).map(reg => ({ scope: reg.scope, active: reg.active?.state, waiting: reg.waiting?.state, installing: reg.installing?.state })), caches: await caches.keys() }));
        await fs.writeFile(path.join(output, 'actual-pwa-failure.json'), JSON.stringify({ error: error.message, console: actualConsole, failedResponses: actualRequests, appErrors, state }, null, 2));
        throw error;
      } finally { await real.close(); await fs.rm(profile, { recursive: true, force: true }); }
    }
    await browser.close(); browser = undefined;
  }
  assert(results.some(result => result.browser === 'chrome'));
  assert.deepEqual(errors, []);
  await fs.writeFile(path.join(output, 'browser-results.json'), JSON.stringify({ results, blocked, errors, realCharges: 0, productionMutations: 0 }, null, 2));
  console.log(JSON.stringify({ passed: results.length, blocked }));
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(async () => { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); });
