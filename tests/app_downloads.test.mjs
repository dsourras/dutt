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
  const document = { querySelectorAll: selector => selector === '[data-install-entry]' ? links : [card] };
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

test('download routing is local and does not change application identity or contact forms', () => {
  const source = readFileSync(new URL('../app-downloads.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|setInterval|setTimeout|localStorage|https?:\/\//);
  assert.match(html, /data-computer-download hidden/);
  assert.match(html, /#apps \[data-computer-download\]\[hidden\] \{ display: none; \}/);
  assert.match(html, /DuttDownloads\.configure\(document, navigator/);
  assert.match(html, /action="https:\/\/formsubmit\.co\/info@dutt.gr" method="POST"/);
});

test('availability hints use neutral time examples in both languages', () => {
  assert.match(html, /id="availability" name="Availability" placeholder="e.g. evenings or weekends"/);
  assert.match(html, /availabilityPlaceholder: "π.χ. απογεύματα ή Σαββατοκύριακα"/);
  assert.match(html, /availabilityPlaceholder: "e.g. evenings or weekends"/);
  assert.doesNotMatch(html, /Full-time|Part-time|Πλήρης απασχόληση|Μερική απασχόληση/);
});
