import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const asset = name => readFileSync(new URL('../customer/' + name, import.meta.url));
test('installation is a visible header action outside the collapsed navigation', () => {
  assert.match(html, /<a href="#apps" class="nav-install" data-install-entry>/);
  assert.match(html, /<span data-i18n="navComputer" data-install-label>Εγκατάσταση για PC\/Mac<\/span>/);
  assert.match(html, /navComputer: "Install on PC\/Mac"/);
  assert.match(html, /navComputer: "Εγκατάσταση για PC\/Mac"/);
  assert.match(html, /querySelectorAll\("\.nav-links a, \.nav-actions > a, \.nav-right > a"\)/);
  const links = html.split('<div class="nav-links">')[1].split('</div>')[0];
  assert.doesNotMatch(links, /navComputer|nav-install/);
  assert.match(html, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});
test('the computer installation action is explicit in both website languages', () => {
  assert.match(html, /class="desktop-download" href="customer\/\?install=1"/);
  assert.match(html, /<span data-i18n="computerOpen">Εγκατάσταση για PC\/Mac<\/span>/);
  assert.match(html, /computerOpen: "Install on PC\/Mac"/);
  assert.doesNotMatch(html, /computer(?:Title|Open): "[^"\n]*Customer/);
  for (const key of ['navComputer', 'navMobile', 'computerTitle', 'computerOpen', 'computerPlatforms']) {
    assert.equal((html.match(new RegExp(key + ':', 'g')) || []).length, 2);
  }
});

test('published application has a standalone identity and real install icons', () => {
  const manifest = JSON.parse(asset('manifest.json'));
  assert.equal(manifest.id, '/customer/');
  assert.equal(manifest.name, 'DUTT');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.scope, './');
  for (const icon of manifest.icons) {
    assert.match(icon.src, /^icons\/Icon-(?:maskable-)?(?:192|512)\.png$/);
    const bytes = asset(icon.src);
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
    const size = Number(icon.sizes.split('x')[0]);
    assert.equal(bytes.readUInt32BE(16), size);
    assert.equal(bytes.readUInt32BE(20), size);
  }
});

test('published package contains its boot code, offline shell and local engine', () => {
  assert.match(asset('index.html').toString(), /<base href="\/customer\/">/);
  assert.match(asset('customer-config.js').toString(), /release: 'customer-pwa-[a-f0-9]{16}'/);
  for (const file of ['flutter_bootstrap.js', 'flutter.js', 'main.dart.js', 'customer-sw.js', 'customer-shell.css', 'customer-runtime.js', 'canvaskit/chromium/canvaskit.wasm']) {
    assert.ok(asset(file).length > 100, file);
  }
  assert.match(asset('customer-sw.js').toString(), /headers\.has\('authorization'\)/);
  assert.match(asset('customer-sw.js').toString(), /url\.origin !== self\.location\.origin/);
});

test('the verified compiled files are not changed by Git line-ending conversion', () => {
  const attributes = readFileSync(new URL('../.gitattributes', import.meta.url), 'utf8');
  assert.match(attributes, /^\/customer\/\*\* -text$/m);
});
