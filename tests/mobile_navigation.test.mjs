import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('mobile menu has a real button and a labelled modal drawer', () => {
  assert.match(html, /<button class="nav-menu-toggle" type="button"[^>]*aria-controls="mobile-navigation" aria-expanded="false"/);
  assert.match(html, /<dialog class="mobile-menu" id="mobile-navigation" aria-labelledby="mobile-menu-title">/);
  assert.match(html, /class="mobile-menu-close"[^>]*type="button"/);
  assert.match(html, /mobileMenu\.showModal\(\)/);
});

test('drawer reuses all desktop destinations instead of a second manual list', () => {
  assert.match(html, /querySelectorAll\("\.nav-links a, \.nav-business-signup, \.nav-right > a"\)/);
  assert.match(html, /const copy = link\.cloneNode\(true\)/);
  assert.match(html, /copy\.removeAttribute\("class"\)/);
  assert.match(html, /mobileMenuLinks\.append\(copy\)/);
});

test('drawer closes on navigation, outside click, native Escape, resize and page exit', () => {
  assert.match(html, /event\.target\.closest\("a"\)/);
  assert.match(html, /event\.clientX < bounds\.left/);
  assert.match(html, /mobileMenu\.addEventListener\("close"/);
  assert.match(html, /mobileLayout\.addEventListener\("change"/);
  assert.match(html, /mobileMenu\.addEventListener\("keydown"/);
  assert.match(html, /last\.focus\(\)/);
  assert.match(html, /window\.addEventListener\("pagehide"/);
  assert.doesNotMatch(html, /mobileMenu\.addEventListener\("cancel"[^;]*preventDefault/);
});

test('menu names translate and its code adds no network activity', () => {
  for (const key of ['navMenu', 'navOpenMenu', 'navCloseMenu']) {
    assert.equal((html.match(new RegExp(`${key}:`, 'g')) || []).length, 2);
  }
  assert.match(html, /querySelectorAll\("\[data-i18n-aria-label\]"\)/);
  const script = html.split('const menuToggle =')[1].split('const translations =')[0];
  assert.doesNotMatch(script, /fetch\(|XMLHttpRequest|setInterval|setTimeout|Firebase|https?:\/\//);
});
