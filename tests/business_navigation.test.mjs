import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const nav = html.match(/<nav class="nav">([\s\S]*?)<\/nav>/)[1];

test('business signup has its own direct entry in the main navigation', () => {
  assert.match(nav, /<a href="business\/" class="nav-business-signup" data-i18n="businessSignup">Business registration<\/a>/);
  const ordinaryLinks = nav.match(/<div class="nav-links">([\s\S]*?)<\/div>/)[1];
  assert.doesNotMatch(ordinaryLinks, /nav-business-signup/);
  assert.match(html, /businessSignup: "Εγγραφή επιχείρησης"/);
  assert.match(html, /businessSignup: "Business registration"/);
});

test('the business entry stays outside groups hidden on mobile', () => {
  const right = nav.match(/<div class="nav-right">([\s\S]*)/)[1];
  assert.doesNotMatch(right, /nav-business-signup/);
  assert.match(nav, /<div class="nav-actions">[\s\S]*class="nav-business-signup"/);
  assert.match(html, /\.nav-actions\s*\{[^}]*grid-column: 1 \/ -1;[^}]*grid-row: 2;[^}]*justify-self: stretch;/);
  assert.doesNotMatch(html, /\.nav-actions\s*\{[^}]*display:\s*none/);
  assert.doesNotMatch(html, /\.nav-business-signup\s*\{[^}]*display:\s*none/);
  assert.match(html, /\.nav-business-signup:focus-visible/);
});

test('existing navigation and e-shop signup remain available', () => {
  for (const anchor of ['features', 'eshops', 'apps', 'drivers', 'investors', 'contact']) {
    assert.match(nav, new RegExp(`href="#${anchor}"`));
    assert.match(html, new RegExp(`id="${anchor}"`));
  }
  assert.match(nav, /data-lang="en"/);
  assert.match(nav, /data-lang="el"/);
  assert.match(nav, /data-i18n="navSignup"/);
  assert.match(html, /class="btn btn-secondary" href="business\/" data-i18n="businessSignup"/);
});
