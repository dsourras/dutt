"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { chromium } = require(process.env.DUTT_PLAYWRIGHT_MODULE || "playwright");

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
    browser = await chromium.launch({ headless: true });
    for (const width of [320, 360, 390, 480, 760, 900, 901, 1024, 1440]) {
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
            const expected = await page.locator(".nav-links a, .nav-business-signup, .nav-right > a").evaluateAll(links => links.map(link => ({ href: link.getAttribute("href"), text: link.textContent })));
            assert.equal(expected.length, 8);
            assert.deepEqual(await page.locator(".mobile-menu-links a").evaluateAll(links => links.map(link => ({ href: link.getAttribute("href"), text: link.textContent }))), expected);
            assert.deepEqual(await page.locator('.nav-inner > a, .nav-right, .nav-menu-toggle').evaluateAll(elements => elements.filter(element => element.getBoundingClientRect().width).filter(element => {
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
              assert.equal(await page.locator(".nav-links").isVisible(), true);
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
    assert.deepEqual(errors, [], "Browser application errors");
    const existingAssets = new Set([
      "https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg",
      "https://developer.apple.com/assets/elements/badges/download-on-the-app-store.svg",
    ]);
    assert(externalRequests.every(url => existingAssets.has(url) || url.endsWith("/duttCustomerDatabaseCommand")), JSON.stringify([...new Set(externalRequests)]));
    const evidence = { passed: true, cases: results, applicationErrors: errors, productionRequestsSent: 0, existingPageOverflows,
      signupAvailabilityRequestsBlocked: externalRequests.filter(url => url.endsWith("/duttCustomerDatabaseCommand")).length,
      existingBadgeRequestsBlocked: externalRequests.filter(url => existingAssets.has(url)).length, previewOrigin: origin };
    await fs.writeFile(path.join(output, "browser-verification.json"), JSON.stringify(evidence, null, 2) + "\n");
    console.log(JSON.stringify(evidence));
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
