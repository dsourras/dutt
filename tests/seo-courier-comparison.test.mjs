import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

test('courier comparison guide has a transparent example and clear coverage', () => {
  const page = readFileSync(new URL('../blog/epilogi-courier-epixeiriseis.html', import.meta.url), 'utf8');
  const article = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(article.mainEntityOfPage, 'https://dutt.gr/blog/epilogi-courier-epixeiriseis.html');
  assert.ok(page.includes('υποθετικό παράδειγμα'));
  assert.ok(page.includes('Σύνολο 64 €'));
  assert.ok(page.includes('Σύνολο 66 €'));
  assert.equal(20 * 3 + 2 * 2, 64);
  assert.ok(Math.abs(20 * 3.3 - 66) < 0.00001);
  assert.ok(page.includes('εξυπηρετεί σήμερα αστικές διανομές στη Λάρισα'));
});
