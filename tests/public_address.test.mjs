import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('public business identity and privacy contact use the confirmed registered office', () => {
  const page = read('courier-larisa.html');
  const json = JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.equal(json.address.streetAddress, 'Μανδηλαρά 1');
  assert.equal(json.address.postalCode, '41222');
  assert.match(page, /Μανδηλαρά 1, Λάρισα 41222/);
  assert.doesNotMatch(page, /Κουτλιμπάνα 5/);
  assert.match(read('privacy.html'), /ΜΑΝΔΗΛΑΡΑ 1, ΛΑΡΙΣΑ, ΤΚ 41222/);
  assert.match(read('privacy.html'), /MANDILARA 1, LARISSA 41222/);
  assert.match(read('legal/versions/privacy-v2.1-2026-09-07.html'), /ΚΟΥΤΛΙΜΠΑΝΑ 5/);
  assert.match(read('legal-archive.html'), /privacy-v2\.1-2026-09-07\.html/);
});
