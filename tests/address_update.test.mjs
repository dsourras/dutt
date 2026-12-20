import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const cutoff = Date.parse('2026-12-20T17:30:00+02:00');

function visit(page, now) {
  const changes = [];
  vm.runInNewContext(read('city-tariff-cutover.js'), {
    Date: {parse: Date.parse, now: () => now}, URL,
    window: {location: {href: `https://dutt.gr/${page}.html#pricing`, replace: x => changes.push(x)}},
    document: {addEventListener() {}},
  });
  return changes;
}

test('new address versions activate without changing prior version routing', () => {
  for (const [page, old, updated] of [
    ['service-terms','service-terms-v1.8-2026-12-04.html','service-terms-v1.9-2026-12-20.html'],
    ['consumer-charter','consumer-charter-v1.7-2026-12-04.html','consumer-charter-v1.8-2026-12-20.html'],
  ]) {
    assert.deepEqual(visit(page, cutoff - 1), [`/documents/${old}#pricing`]);
    assert.deepEqual(visit(page, cutoff), [`/documents/${updated}#pricing`]);
    const current = read(`documents/${updated}`);
    assert.match(current, /ΜΑΝΔΗΛΑΡΑ 1, ΛΑΡΙΣΑ, ΤΚ 41222/);
    assert.match(current, /MANDILARA 1, LARISSA 41222, GREECE/);
    assert.doesNotMatch(current, /ΚΟΥΤΛΙΜΠΑΝΑ 5|KOUTLIMPANA 5/);
    assert.match(read(`documents/${old}`), /ΚΟΥΤΛΙΜΠΑΝΑ 5/);
    assert.ok(read('legal-archive.html').includes(`/documents/${old}`));
    assert.ok(read('legal-archive.html').includes(`/documents/${updated}`));
    assert.doesNotMatch(current, /<a href="\/documents\/DUTT-(?:Service-Terms|Consumer-Charter)-v(?:1\.8|1\.7)-2026-12-04\.pdf">(?:Πλήρες έγγραφο PDF|Full document PDF \(Greek\))<\/a>/);
  }
});

test('privacy and machine-readable business identity use the new office', () => {
  assert.match(read('privacy.html'), /ΜΑΝΔΗΛΑΡΑ 1/);
  assert.match(read('privacy.html'), /MANDILARA 1/);
  assert.match(read('legal/versions/privacy-v2.1-2026-09-07.html'), /ΚΟΥΤΛΙΜΠΑΝΑ 5/);
  const page = read('courier-larisa.html');
  const json = JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.equal(json.address.streetAddress, 'Μανδηλαρά 1');
  assert.equal(json.address.postalCode, '41222');
});
