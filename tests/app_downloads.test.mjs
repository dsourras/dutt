import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { isMobileDevice, configure } = createRequire(import.meta.url)('../app-downloads.js');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

for (const [device, mobile] of [
  [{ userAgent: 'Android Chrome/145', userAgentData: { mobile: true } }, true],
  [{ userAgent: 'Android Firefox/145' }, true],
  [{ userAgent: 'Android Tablet', userAgentData: { mobile: false } }, true],
  [{ userAgent: 'iPhone Version/18 Safari/605.1' }, true],
  [{ userAgent: 'iPad Version/18 Safari/605.1' }, true],
  [{ userAgent: 'Macintosh Safari/605.1', platform: 'MacIntel', maxTouchPoints: 5 }, true],
  [{ userAgentData: { mobile: true } }, true],
  [{ userAgent: 'Windows NT 10.0 Chrome/145', maxTouchPoints: 10 }, false],
  [{ userAgent: 'Windows NT 10.0 Firefox/161' }, false],
  [{ userAgent: 'Macintosh Safari/605.1', platform: 'MacIntel', maxTouchPoints: 0 }, false],
  [{ userAgent: 'Linux Firefox/161' }, false],
  [{}, false],
]) test(`download device ${JSON.stringify(device)}`, () => assert.equal(isMobileDevice(device), mobile));

test('header and cloned menu use the same device destination and translated text', () => {
  const links = Array.from({ length: 2 }, () => ({ href: '', label: { textContent: '' }, setAttribute(key, value) { this[key] = value; }, querySelector() { return this.label; } }));
  const card = { hidden: true };
  const document = { querySelectorAll: selector => ({ '[data-install-entry]': links, '[data-computer-download]': [card] })[selector] || [] };
  for (const device of [{ userAgent: 'Android' }, { userAgent: 'Windows Firefox/161' }]) {
    for (const labels of [{ desktop: 'Εγκατάσταση για PC/Mac', mobile: 'Android / iPhone' }, { desktop: 'Install on PC/Mac', mobile: 'Android / iPhone' }]) {
      const mobile = configure(document, device, labels);
      assert.equal(card.hidden, mobile);
      for (const link of links) {
        assert.equal(link.href, mobile ? '#apps' : 'customer/?install=1');
        assert.equal(link.label.textContent, mobile ? labels.mobile : labels.desktop);
      }
    }
  }
});

test('Windows shows the Chrome recommendation without requiring Chrome', () => {
  const tips = [{ hidden: true }, { hidden: true }, { hidden: true }];
  const links = [{ href: '#apps', setAttribute(key, value) { this[key] = value; }, querySelector() { return null; } }];
  const elements = { '[data-install-entry]': links, '[data-windows-install-tip]': tips };
  const document = { querySelectorAll: selector => elements[selector] || [] };
  for (const [device, visible] of [
    [{ userAgent: 'Windows NT 10.0 Chrome/145' }, true],
    [{ userAgent: 'Windows NT 10.0 Firefox/161' }, true],
    [{ userAgent: 'Windows NT 10.0 Chrome/145 Edg/145' }, true],
    [{ userAgentData: { platform: 'Windows' } }, true],
    [{ userAgent: 'Macintosh Safari/605.1' }, false],
    [{ userAgent: 'Linux Firefox/161' }, false],
    [{ userAgent: 'Android Chrome/145', userAgentData: { platform: 'Windows', mobile: true } }, false],
    [{ userAgent: 'iPhone Safari/605.1' }, false],
  ]) {
    const mobile = configure(document, device, {});
    assert.ok(tips.every(tip => tip.hidden === !visible));
    assert.equal(links[0].href, mobile ? '#apps' : 'customer/?install=1');
  }
  assert.equal((html.match(/data-i18n="windowsInstallTip" data-windows-install-tip hidden/g) || []).length, 2);
  assert.match(html, /windowsInstallTip: "Windows: Google Chrome recommended"/);
  assert.match(html, /windowsInstallTip: "Windows: προτείνεται το Google Chrome"/);
});

test('download routing is local and does not change application identity or contact forms', () => {
  const source = readFileSync(new URL('../app-downloads.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|setInterval|setTimeout|localStorage|https?:\/\//);
  assert.match(html, /data-computer-download hidden/);
  assert.match(html, /#apps \[data-computer-download\]\[hidden\] \{ display: none; \}/);
  assert.match(html, /DuttDownloads\.configure\(document, navigator/);
  assert.doesNotMatch(source, /driver-form|submitDriverWebApplication/);
});

test('driver applications go to DUTT only, with registration available independently', () => {
  const intake = readFileSync(new URL('../driver-application.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html + intake, /formsubmit\.co/i);
  assert.match(html, /<form class="driver-form" method="post" action="https:\/\/us-central1-sendygo-cd034\.cloudfunctions\.net\/submitDriverWebApplication" hidden>/);
  const form = html.split('<form class="driver-form"')[1].split('</form>')[0];
  assert.deepEqual([...form.matchAll(/name="([^"]+)"/g)].map(m => m[1]),
    ['website', 'fullName', 'phone', 'email', 'city', 'vehicle', 'availability', 'message']);
  assert.match(html, /play\.google\.com\/store\/apps\/details\?id=gr\.dutt\.driver"/);
  assert.match(html, /apps\.apple\.com\/gr\/app\/dutt-rider\/id6762471943"/);
  assert.match(html, /<script src="driver-application\.js[^"]*" defer>/);
  assert.match(intake, /fetch\(form.action,/);
  assert.doesNotMatch(intake, /localStorage|sessionStorage|\.innerHTML|console\.|setInterval/);
});

test('availability hints use neutral time examples in both languages', () => {
  assert.match(html, /id="availability" name="availability" maxlength="150" placeholder="e.g. evenings or weekends"/);
  assert.match(html, /availabilityPlaceholder: "π.χ. απογεύματα ή Σαββατοκύριακα"/);
  assert.match(html, /availabilityPlaceholder: "e.g. evenings or weekends"/);
  assert.doesNotMatch(html, /Full-time|Part-time|Πλήρης απασχόληση|Μερική απασχόληση/);
});
