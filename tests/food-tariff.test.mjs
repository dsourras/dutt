import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const html = read('food-tariff.html'), data = JSON.parse(read('documents/food-tariff-2026-11-24.json'));
test('food tariff contains all 120 net prices with an explicit distance rule', () => {
  assert.equal(data.vatIncluded, false); assert.equal(data.currency, 'EUR'); assert.equal(data.rows.length, 40);
  assert.deepEqual(data.cities, ['larisa', 'thessaloniki', 'athens']);
  for (const city of data.cities) {
    const values = [...html.matchAll(new RegExp(`data-city="${city}" data-net-cents="(\\d+)"`, 'g'))].map(match => Number(match[1]));
    assert.deepEqual(values, data.rows.map(row => row.netCents[city]));
    assert.ok(values.every((value, i) => Number.isSafeInteger(value) && value > (values[i - 1] || 0)));
  }
  assert.ok(html.includes('data-tariff-sha256="' + createHash('sha256').update(JSON.stringify(data)).digest('hex') + '"'));
  assert.ok(html.includes('αναλογικά ανά μέτρο')); assert.ok(html.includes('χωρίς ΦΠΑ'));
});
test('food tariff is separate, discoverable and bilingual, without an EETT filing claim', () => {
  assert.ok(read('index.html').includes('href="/food-tariff.html"'));
  assert.ok(html.includes('documents/DUTT-Food-Tariff-2026-11-24.pdf'));
  assert.ok(readFileSync(new URL('../documents/DUTT-Food-Tariff-2026-11-24.pdf', import.meta.url)).subarray(0, 4).equals(Buffer.from('%PDF')));
  assert.ok(html.includes('lang="el"')); assert.ok(html.includes('lang="en"'));
  assert.ok(html.includes('localStorage.getItem("dutt_lang")'));
  assert.ok(html.includes('χωρίς πρόσθετη χρέωση επιστροφής στο κατάστημα'));
  assert.ok(html.includes('Η αρχική χρέωση αποστολής παραμένει'));
  assert.ok(!/ΕΕΤΤ|EETT|approved tariff|driver_payment|riderOfferCents/.test(html));
});
