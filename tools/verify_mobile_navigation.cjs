"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { chromium } = require(process.env.DUTT_PLAYWRIGHT_MODULE || "playwright");

async function verifyInstallEntry(browser, origin, output) {
  const results = [];
  async function context(options = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', ...options });
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      // Exercise the real installation shell without starting Flutter or provider IO.
      if (/\/(flutter_bootstrap|customer-runtime)\.js$/.test(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: '' });
      return route.continue();
    });
    return ctx;
  }
  for (const [platform, userAgent, expected] of [
    ['edge-windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/145.0 Safari/537.36 Edg/145.0', /browser/],
    ['firefox-windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Gecko/20100101 Firefox/145.0', /Firefox/],
    ['safari-macos', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1 Version/18.0 Safari/605.1', /Dock/],
    ['firefox-linux', 'Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/145.0', /browser/],
  ]) {
    for (const language of ['el', 'en']) {
      const ctx = await context({ userAgent, locale: language });
      try {
        const page = await ctx.newPage();
        await page.goto(origin);
        await page.locator(`.lang-btn[data-lang="${language}"]`).click();
        await page.locator('.nav-install').focus();
        await page.keyboard.press('Enter');
        await page.locator('#install-dialog').waitFor({ state: 'visible' });
        assert.match(await page.locator('#install-instructions').innerText(), expected);
        assert.equal(await page.locator('#install-app').isVisible(), true);
        assert.equal(await page.locator('#install-confirm').isVisible(), false);
        assert.equal(new URL(page.url()).searchParams.has('install'), false);
        assert.equal(await page.locator('#install-dialog').getAttribute('lang'), language);
        assert.equal(await page.locator('#install-dialog').evaluate(dialog => dialog.scrollWidth > dialog.clientWidth), false);
        await page.screenshot({ path: path.join(output, `install-guidance-${platform}-${language}.png`) });
        await page.locator('#install-close').click();
        assert.equal(await page.locator('#install-dialog').isVisible(), false);
        await page.locator('#install-app').click();
        await page.locator('#install-dialog').waitFor({ state: 'visible' });
        results.push({ test: 'header-to-install-dialog', platform, language, passed: true, layer: 'real-Chrome-component-flow-with-simulated-user-agent' });
      } finally { await ctx.close(); }
    }
  }
  for (const outcome of ['accepted', 'dismissed', 'error', 'pending-double-click']) {
    const ctx = await context();
    try {
      const page = await ctx.newPage();
      await page.goto(`${origin}/customer/?install=1&orderId=synthetic&lang=en`);
      await page.locator('#install-dialog').waitFor({ state: 'visible' });
      assert.equal(new URL(page.url()).searchParams.get('orderId'), 'synthetic');
      assert.equal(new URL(page.url()).searchParams.get('lang'), 'en');
      await page.evaluate(outcome => {
        window.installPromptCalls = 0;
        const event = new Event('beforeinstallprompt', { cancelable: true });
        event.prompt = async () => { window.installPromptCalls++; if (outcome === 'error') throw Error('synthetic unavailable prompt'); };
        event.userChoice = outcome === 'pending-double-click' ? new Promise(resolve => { window.resolveInstallChoice = resolve; }) : Promise.resolve({ outcome });
        window.dispatchEvent(event);
      }, outcome);
      await page.locator('#install-confirm').click();
      if (outcome === 'pending-double-click') {
        assert.equal(await page.locator('#install-app').isDisabled(), true);
        assert.deepEqual(await page.evaluate(() => Promise.all([DuttInstall.install(), DuttInstall.install()])), [false, false]);
        await page.evaluate(() => window.resolveInstallChoice({ outcome: 'accepted' }));
      }
      const accepted = outcome === 'accepted' || outcome === 'pending-double-click';
      await page.waitForFunction(accepted => document.querySelector('#install-app').hidden === accepted && !document.querySelector('#install-app').disabled, accepted);
      assert.equal(await page.evaluate(() => window.installPromptCalls), 1);
      assert.equal(await page.locator('#install-dialog').isVisible(), !accepted);
      results.push({ test: outcome, passed: true, layer: 'real-Chrome-shell-with-mocked-native-prompt-not-OS-installation' });
    } finally { await ctx.close(); }
  }
  const standalone = await context();
  try {
    await standalone.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = query => query === '(display-mode: standalone)' ? { matches: true, addEventListener() {} } : original(query);
    });
    const page = await standalone.newPage();
    await page.goto(`${origin}/customer/?install=1`);
    assert.equal(await page.locator('#install-app').isVisible(), false);
    assert.equal(await page.locator('#install-dialog').isVisible(), false);
    results.push({ test: 'already-standalone', passed: true, layer: 'simulated-display-mode-not-OS-installation' });
  } finally { await standalone.close(); }
  return results;
}

async function verifyDeviceDownloads(browser, origin, output) {
  const results = [];
  for (const [device, userAgent, width, mobile, ipadDesktop] of [
    ['android-chrome', 'Mozilla/5.0 (Linux; Android 15) Chrome/145.0 Mobile Safari/537.36', 390, true],
    ['android-firefox', 'Mozilla/5.0 (Android 15; Mobile) Gecko/145.0 Firefox/145.0', 360, true],
    ['iphone-safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1 Version/18.0 Mobile Safari/605.1', 390, true],
    ['ipad-desktop-mode', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1 Version/18.0 Safari/605.1', 1366, true, true],
    ['narrow-windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/145.0 Safari/537.36', 360, false],
    ['desktop-mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1 Version/18.0 Safari/605.1', 1440, false],
  ]) {
    for (const language of ['el', 'en']) {
      const context = await browser.newContext({ userAgent, viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const pwaNavigations = [], errors = [];
      try {
        if (ipadDesktop) await context.addInitScript(() => {
          Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
          Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
        });
        await context.route('**/*', route => {
          const request = route.request(), url = new URL(request.url());
          if (url.origin !== origin || !['GET', 'HEAD'].includes(request.method())) return route.abort();
          if (request.isNavigationRequest() && url.pathname.startsWith('/customer/')) pwaNavigations.push(url.href);
          return route.continue();
        });
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin, { waitUntil: 'networkidle' });
        await page.locator(`.lang-btn[data-lang="${language}"]`).click();
        const label = mobile ? 'Android / iPhone' : language === 'el' ? 'Εγκατάσταση για PC/Mac' : 'Install on PC/Mac';
        assert.equal(await page.locator('.nav-install [data-install-label]').innerText(), label);
        assert.equal(await page.locator('.nav-install').getAttribute('href'), mobile ? '#apps' : 'customer/?install=1');
        assert.equal(await page.locator('[data-computer-download]').isVisible(), !mobile);
        const drawer = page.locator('#mobile-navigation [data-install-entry]');
        assert.equal(await drawer.getAttribute('href'), mobile ? '#apps' : 'customer/?install=1');
        assert.equal((await drawer.locator('[data-install-label]').innerText()).trim(), label);
        const windows = !mobile && userAgent.includes('Windows NT');
        const recommendation = language === 'el' ? 'Windows: προτείνεται το Google Chrome' : 'Windows: Google Chrome recommended';
        for (const hint of [page.locator('.nav-install [data-windows-install-tip]'), page.locator('#apps [data-windows-install-tip]')]) {
          assert.equal(await hint.isVisible(), windows);
          if (windows) assert.equal(await hint.innerText(), recommendation);
        }
        assert.equal(await drawer.locator('[data-windows-install-tip]').getAttribute('hidden') === null, windows);
        assert.equal(await page.locator('#availability').getAttribute('placeholder'), language === 'el' ? 'π.χ. απογεύματα ή Σαββατοκύριακα' : 'e.g. evenings or weekends');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await page.screenshot({ path: path.join(output, `device-${device}-${language}.png`) });
        if (mobile) {
          await page.locator('.nav-install').click();
          assert.equal(new URL(page.url()).hash, '#apps');
          assert.equal(new URL(page.url()).pathname, '/');
          assert.equal(await page.locator('#apps a[href="https://play.google.com/store/apps/details?id=gr.dutt.customer"]').isVisible(), true);
          assert.equal(await page.locator('#apps a[href="https://apps.apple.com/us/app/dutt/id6762260774"]').isVisible(), true);
          if (width <= 900) {
            await page.locator('.nav-menu-toggle').click();
            await drawer.click();
            await page.locator('#mobile-navigation').waitFor({ state: 'hidden' });
            assert.equal(new URL(page.url()).hash, '#apps');
          }
          assert.deepEqual(pwaNavigations, []);
        }
        assert.deepEqual(errors, []);
        results.push({ device, language, width, mobile, passed: true, pwaNavigations: pwaNavigations.length, layer: 'real-Chrome-DOM-flow-with-simulated-device-signals' });
      } finally { await context.close(); }
    }
  }
  return results;
}

async function main() {
  const root = path.resolve(__dirname, "..");
  const output = path.resolve(process.env.DUTT_NAV_EVIDENCE || "output/playwright/mobile-navigation");
  const baselineRef = process.env.DUTT_NAV_BASELINE || "c5f0e6d686f433cbedab08935b0a6555071f8c4f";
  assert.match(baselineRef, /^[a-f0-9]{40}$/);
  const baselineHtml = execFileSync("git", ["show", `${baselineRef}:index.html`], { cwd: root, encoding: "utf8" });
  await fs.mkdir(output, { recursive: true });
  const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
  const server = http.createServer(async (request, response) => {
    try {
      if (!["GET", "HEAD"].includes(request.method)) throw Error("Read-only preview");
      let pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
      if (pathname === "/__baseline") {
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(baselineHtml);
        return;
      }
      if (pathname.endsWith("/")) pathname += "index.html";
      const file = path.resolve(root, `.${pathname}`);
      if (!file.startsWith(root + path.sep)) throw Error("Outside preview root");
      response.setHeader("Content-Type", `${types[path.extname(file)] || "application/octet-stream"}; charset=utf-8`);
      response.end(await fs.readFile(file));
    } catch { response.writeHead(404); response.end("Not found"); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  const results = [], errors = [], externalRequests = [], existingPageOverflows = [];
  try {
    browser = await chromium.launch({ headless: true, channel: process.env.DUTT_NAV_BROWSER || undefined });
    for (const width of [320, 360, 390, 480, 760, 900, 901, 1024, 1440, 1600, 1601, 1920]) {
      for (const language of ["el", "en"]) {
        for (const scale of [1, 2]) {
          const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: "reduce", hasTouch: width <= 900 });
          try {
            await context.route("**/*", route => {
              if (new URL(route.request().url()).origin === origin) return route.continue();
              externalRequests.push(route.request().url());
              return route.abort();
            });
            const page = await context.newPage();
            page.on("pageerror", error => errors.push(error.message));
            await page.goto(origin, { waitUntil: "networkidle" });
            await page.locator(`.lang-btn[data-lang="${language}"]`).click();
            if (scale === 2) await page.addStyleTag({ content: "html { font-size: 200%; }" });
            const expected = await page.locator(".nav-links a, .nav-actions > a, .nav-right > a").evaluateAll(links => links.map(link => ({ href: link.getAttribute("href"), text: link.textContent })));
            assert.equal(expected.length, 9);
            assert.deepEqual(await page.locator(".mobile-menu-links a").evaluateAll(links => links.map(link => ({ href: link.getAttribute("href"), text: link.textContent }))), expected);
            assert.deepEqual(await page.locator('.nav-inner > a, .nav-actions, .nav-actions > a, .nav-right, .nav-menu-toggle').evaluateAll(elements => elements.filter(element => element.getBoundingClientRect().width).filter(element => {
              const bounds = element.getBoundingClientRect();
              return bounds.left < -1 || bounds.right > innerWidth + 1;
            }).map(element => element.className)), [], `Header overflow: ${width}/${language}/${scale}`);
            const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
            if (pageWidth > width) {
              assert.equal(scale, 2, `Normal-size page overflow: ${width}/${language}`);
              const baseline = await context.newPage();
              try {
                await baseline.goto(`${origin}/__baseline`, { waitUntil: "networkidle" });
                await baseline.locator(`.lang-btn[data-lang="${language}"]`).click();
                await baseline.addStyleTag({ content: "html { font-size: 200%; }" });
                const baselineWidth = await baseline.evaluate(() => document.documentElement.scrollWidth);
                assert(pageWidth <= baselineWidth, `New page overflow: ${width}/${language}`);
                existingPageOverflows.push({ width, language, scale, pageWidth, baselineWidth });
              } finally { await baseline.close(); }
            }
            const toggle = page.locator(".nav-menu-toggle"), menu = page.locator("#mobile-navigation");
            assert.equal(await toggle.isVisible(), width <= 900);
            assert.equal(await page.locator(".nav-business-signup").isVisible(), true);
            const install = page.locator('.nav-install');
            assert.equal(await install.isVisible(), true);
            assert.equal(await install.getAttribute('href'), 'customer/?install=1');
            assert.equal(await install.locator('[data-install-label]').innerText(), language === 'el' ? 'Εγκατάσταση για PC/Mac' : 'Install on PC/Mac');
            const tip = install.locator('[data-windows-install-tip]');
            const windows = await page.evaluate(() => /\bWindows NT\b/i.test(navigator.userAgent));
            assert.equal(await tip.isVisible(), windows);
            assert.equal(await install.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
            assert.equal(await install.locator('img').evaluate(image => image.complete && image.naturalWidth > 0), true);
            assert.equal(await page.locator('.nav-actions').evaluate(group => {
              const [install, business] = [...group.children].map(element => element.getBoundingClientRect());
              return install.right > business.left + 1 && install.left < business.right - 1 && install.bottom > business.top + 1 && install.top < business.bottom - 1;
            }), false, `Header actions overlap: ${width}/${language}/${scale}`);
            if (width <= 900) {
              assert.equal(await menu.isVisible(), false);
              await toggle.click();
              await menu.waitFor({ state: "visible" });
              assert.equal(await toggle.getAttribute("aria-expanded"), "true");
              assert.equal(await page.evaluate(() => document.activeElement.classList.contains("mobile-menu-close")), true);
              assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), "hidden");
              assert.equal(await menu.evaluate(element => element.scrollWidth > element.clientWidth), false);
              await page.keyboard.press("Shift+Tab");
              assert.equal(await page.evaluate(() => document.activeElement === document.querySelector(".mobile-menu-links a:last-child")), true);
              await page.keyboard.press("Tab");
              assert.equal(await page.evaluate(() => document.activeElement.classList.contains("mobile-menu-close")), true);
              if ((width === 390 && scale === 1) || (width === 320 && scale === 2)) {
                await page.screenshot({ path: path.join(output, `menu-${language}-${width}-scale${scale}.png`) });
              }
              await page.keyboard.press("Escape");
              await page.waitForFunction(() => !document.documentElement.classList.contains("mobile-menu-open"));
              assert.equal(await toggle.getAttribute("aria-expanded"), "false");
              assert.equal(await page.evaluate(() => document.activeElement.classList.contains("nav-menu-toggle")), true);
              await toggle.click();
              await page.mouse.click(8, 300);
              await menu.waitFor({ state: "hidden" });
              await toggle.click();
              await page.locator(".mobile-menu-close").click();
              await menu.waitFor({ state: "hidden" });
              if (width === 390 && scale === 1) {
                for (const item of expected.filter(item => item.href.startsWith("#"))) {
                  await toggle.click();
                  await page.locator(".mobile-menu-links").getByText(item.text, { exact: true }).click();
                  await menu.waitFor({ state: "hidden" });
                  assert.equal(new URL(page.url()).hash, item.href);
                }
                await toggle.click();
                await page.setViewportSize({ width: 1440, height: 900 });
                await menu.waitFor({ state: "hidden" });
                await page.waitForFunction(() => !document.documentElement.classList.contains("mobile-menu-open"));
                assert.equal(await toggle.getAttribute("aria-expanded"), "false");
                await page.setViewportSize({ width, height: 844 });
                await toggle.click();
                await page.locator('.mobile-menu-links a[href="business/"]').click();
                await page.waitForURL(`${origin}/business/`);
                await page.goBack({ waitUntil: "networkidle" });
                await menu.waitFor({ state: "hidden" });
                assert.equal(await toggle.getAttribute("aria-expanded"), "false");
              }
            } else {
              assert.equal(await page.locator(".nav-links").isVisible(), true, JSON.stringify(await page.locator(".nav-links").evaluate(element => ({
                viewport: innerWidth, height: innerHeight, display: getComputedStyle(element).display,
                bounds: element.getBoundingClientRect().toJSON(), fontSize: getComputedStyle(document.documentElement).fontSize,
              }))));
            }
            if (width === 1440 && scale === 1) await page.screenshot({ path: path.join(output, `desktop-${language}.png`) });
            if (width === 390 && scale === 1) {
              await page.goto(origin, { waitUntil: "networkidle" });
              await page.locator(`.lang-btn[data-lang="${language}"]`).click();
              await page.screenshot({ path: path.join(output, `header-${language}-390.png`) });
            }
            results.push({ width, language, scale, passed: true });
          } finally { await context.close(); }
        }
      }
    }
    const installationFlows = await verifyInstallEntry(browser, origin, output);
    const deviceDownloadFlows = await verifyDeviceDownloads(browser, origin, output);
    assert.deepEqual(errors, [], "Browser application errors");
    const existingAssets = new Set([
      "https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg",
      "https://developer.apple.com/assets/elements/badges/download-on-the-app-store.svg",
    ]);
    const blockedHostInjection = url => new URL(url).hostname === 'gc.kis.v2.scr.kaspersky-labs.com' && new URL(url).pathname === '/FD126C42-EBFA-4E12-B309-BB3FDD723AC1/main.js';
    assert(externalRequests.every(url => existingAssets.has(url) || url.endsWith("/duttCustomerDatabaseCommand") || blockedHostInjection(url)), JSON.stringify([...new Set(externalRequests)]));
    const evidence = { passed: true, cases: results, applicationErrors: errors, productionRequestsSent: 0, existingPageOverflows,
      signupAvailabilityRequestsBlocked: externalRequests.filter(url => url.endsWith("/duttCustomerDatabaseCommand")).length,
      existingBadgeRequestsBlocked: externalRequests.filter(url => existingAssets.has(url)).length,
      hostAntivirusInjectionRequestsBlocked: externalRequests.filter(blockedHostInjection).length,
      installationFlows, deviceDownloadFlows, previewOrigin: origin };
    await fs.writeFile(path.join(output, "browser-verification.json"), JSON.stringify(evidence, null, 2) + "\n");
    console.log(JSON.stringify(evidence));
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
