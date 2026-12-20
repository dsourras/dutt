import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {createHash} from 'node:crypto';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const cutoff = Date.parse('2026-12-20T17:45:00+02:00');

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


test('current root HTML exposes the address without JavaScript and archives the prior root', () => {
  for (const [page, archived] of [['service-terms','service-terms-v1.6-2026-11-07.html'], ['consumer-charter','consumer-charter-v1.5-2026-11-07.html']]) {
    const html = read(`${page}.html`);
    assert.match(html, /ΜΑΝΔΗΛΑΡΑ 1, ΛΑΡΙΣΑ, ΤΚ 41222/);
    assert.match(html, /MANDILARA 1, LARISSA 41222, GREECE/);
    assert.doesNotMatch(html, /ΚΟΥΤΛΙΜΠΑΝΑ 5|KOUTLIMPANA 5/);
    assert.match(read(`legal/versions/${archived}`), /ΚΟΥΤΛΙΜΠΑΝΑ 5/);
    assert.ok(read('legal-archive.html').includes(`/legal/versions/${archived}`));
  }
});

test('the previous root documents remain byte-for-byte identical', () => {
  for (const [file, hash] of [
    ['service-terms-v1.6-2026-11-07.html', 'b70fd4878c11fb06dbb039898ff735cac33f571b325e4716bae12017ea95bfc8'],
    ['consumer-charter-v1.5-2026-11-07.html', '87b721ea88750555ce9b52cc50700df37d8d9ed1608f1a0759548d9b1de49e1d'],
  ]) assert.equal(createHash('sha256').update(read(`legal/versions/${file}`)).digest('hex'), hash);
});

test('current root content matches the versioned documents and price tables are unchanged', () => {
  for (const [page, old, updated] of [
    ['service-terms','service-terms-v1.8-2026-12-04.html','service-terms-v1.9-2026-12-20.html'],
    ['consumer-charter','consumer-charter-v1.7-2026-12-04.html','consumer-charter-v1.8-2026-12-20.html'],
  ]) {
    const root = read(`${page}.html`);
    const current = read(`documents/${updated}`);
    assert.equal(root.replaceAll('\r\n', '\n').replace('  <script src="/city-tariff-cutover.js?rev=20261220"></script>\n', ''), current.replaceAll('\r\n', '\n'));
    const tables = html => [...html.matchAll(/<tbody data-city-tariff="[^"]+">[\s\S]*?<\/tbody>/g)].map(m => m[0]);
    assert.ok(tables(current).length >= 6);
    assert.deepEqual(tables(current), tables(read(`documents/${old}`)));
  }
});

test('new legal versions change only office, version, date and PDF links', () => {
  for (const [page, oldVersion, newVersion, previous, current] of [
    ['Service-Terms','1.8','1.9','service-terms-v1.8-2026-12-04.html','service-terms-v1.9-2026-12-20.html'],
    ['Consumer-Charter','1.7','1.8','consumer-charter-v1.7-2026-12-04.html','consumer-charter-v1.8-2026-12-20.html'],
  ]) {
    let expected = read(`documents/${previous}`).replaceAll('\r\n', '\n')
      .replaceAll(`status-value">${oldVersion}</span>`, `status-value">${newVersion}</span>`)
      .replaceAll('status-value">04 / 12 / 2026</span>', 'status-value">20 / 12 / 2026</span>')
      .replaceAll('ΚΟΥΤΛΙΜΠΑΝΑ 5', 'ΜΑΝΔΗΛΑΡΑ 1')
      .replaceAll('KOUTLIMPANA 5', 'MANDILARA 1')
      .replaceAll(`DUTT-${page}-v${oldVersion}-2026-12-04.pdf`, `DUTT-${page}-v${newVersion}-2026-12-20.pdf`);
    if (page === 'Consumer-Charter') expected = expected.replaceAll('07 / 11 / 2026', '20 / 12 / 2026');
    assert.equal(expected, read(`documents/${current}`).replaceAll('\r\n', '\n'));
  }
});
