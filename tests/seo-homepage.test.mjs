import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const home = read('index.html');
const city = read('courier-larisa.html');
const organization = html => JSON.parse(
  html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1]
);

test('homepage exposes the same verified business identity as the service page', () => {
  const org = organization(home);
  const local = organization(city);
  assert.equal(org['@id'], 'https://dutt.gr/#organization');
  for (const key of ['@type', '@id', 'name', 'legalName', 'url', 'email', 'telephone']) {
    assert.equal(org[key], local[key], key);
  }
  assert.deepEqual(org.address, local.address);
  assert.deepEqual(org.sameAs, local.sameAs);
  assert.equal(org.address.streetAddress, 'Μανδηλαρά 1');
  assert.equal(org.address.postalCode, '41222');
  assert.ok(home.includes('Μανδηλαρά 1, Λάρισα 41222'));
  for (const url of org.sameAs) assert.ok(home.includes(`href="${url}"`));
});

test('Greek delivery information is present in the initial HTML and both languages remain available', () => {
  assert.match(home, /<html lang="el">/);
  assert.match(home, /<link rel="canonical" href="https:\/\/dutt\.gr\/" \/>/);
  assert.match(home, /data-i18n="heroTitle1">Express courier<\/span>/);
  assert.match(home, /data-i18n="heroTitle2">και διανομές\.<\/span>/);
  assert.match(home, /data-i18n="heroText">[^<]*Η υπηρεσία λειτουργεί σήμερα στη Λάρισα/);
  assert.match(home, /setLanguage\(localStorage\.getItem\("dutt_lang"\) \|\| "el"\)/);
  const source = home.match(/const translations = ([\s\S]*?)\n    function setLanguage/)[1];
  const translations = vm.runInNewContext('(' + source.trim().replace(/;$/, '') + ')');
  assert.match(translations.en.heroText, /currently operates in Larissa/);
  assert.match(translations.el.heroText, /σήμερα στη Λάρισα/);
  assert.equal(translations.el.heroTitle1, 'Express courier');
});

test('homepage links to practical courier and e-shop guides in both languages', () => {
  assert.ok(home.includes('href="/blog/epilogi-courier-epixeiriseis.html"'));
  assert.ok(home.includes('href="/blog/amesi-paradosi-eshop.html"'));
  const source = home.match(/const translations = ([\s\S]*?)\n    function setLanguage/)[1];
  const translations = vm.runInNewContext('(' + source.trim().replace(/;$/, '') + ')');
  for (const language of ['el', 'en']) {
    assert.ok(translations[language].homeCourierComparison);
    assert.ok(translations[language].homeEshopGuide);
  }
});
