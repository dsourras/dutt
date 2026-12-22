import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const page = read('business/index.html');
const script = read('business/registration.mjs');
const source = script.match(/const strings = ([\s\S]*?);\s*const form =/)[1];
const strings = vm.runInNewContext('(' + source + ')');

test('public business registration is discoverable with a canonical URL', () => {
  assert.ok(page.includes('<link rel="canonical" href="https://dutt.gr/business/">'));
  assert.match(page, /<meta name="description" content="[^"]+">/);
  assert.ok(read('sitemap.xml').includes('<loc>https://dutt.gr/business/</loc>'));
  assert.match(page, /<form id="registration-form" novalidate>/);
});

test('business introduction is visible without JavaScript and stays bilingual', () => {
  assert.match(page, /data-i18n="intro">Η DUTT εξυπηρετεί σήμερα τη Λάρισα/);
  for (const key of ['seoTitle', 'intro', 'guide', 'integrations']) {
    assert.ok(strings.el[key] && strings.en[key], key);
  }
  assert.match(strings.en.intro, /currently serves Larissa/);
  assert.match(script, /document.title = tr\('seoTitle'\)/);
  for (const [, target] of page.matchAll(/href="\/(blog\/[^"]+|downloads\/[^"]+)"/g)) {
    assert.ok(existsSync(new URL('../' + target, import.meta.url)), target);
  }
});
