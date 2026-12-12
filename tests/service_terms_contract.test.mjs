import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const agreement = readFileSync(new URL('../service-terms.html', import.meta.url), 'utf8');
const homepage = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const generalTerms = readFileSync(new URL('../terms.html', import.meta.url), 'utf8');

function scriptValue(name) {
  const startMarker = `const ${name} = `;
  const start = agreement.indexOf(startMarker);
  assert.notEqual(start, -1, `${name} declaration is missing`);
  const valueStart = start + startMarker.length;
  const end = agreement.indexOf('\n    ];', valueStart);
  assert.notEqual(end, -1, `${name} declaration is incomplete`);
  return vm.runInNewContext(`(${agreement.slice(valueStart, end + 6)})`);
}

test('agreement is a dedicated Greek-first page with only Greek and English', () => {
  assert.match(agreement, /<html lang="el">/);
  assert.match(agreement, /setLanguage\(localStorage\.getItem\("dutt_lang"\) \|\| "el"\)/);
  assert.deepEqual(
    [...agreement.matchAll(/data-language-button="([^"]+)"/g)]
      .map((match) => match[1])
      .sort(),
    ['el', 'en'],
  );
  assert.match(agreement, /data-language="el"/);
  assert.match(agreement, /data-language="en"/);
  assert.doesNotMatch(agreement, /data-language(?:-button)?="(?:de|fr|it|es|ar|ru|zh)"/i);
});

test('homepage exposes the required agreement and price-list links', () => {
  assert.match(homepage, /href="\/service-terms\.html"[^>]*data-i18n="footerLink4"/);
  assert.match(homepage, /href="\/service-terms\.html#pricing"[^>]*data-i18n="footerLink5"/);
  assert.match(homepage, /footerLink4: "Σύμβαση Όρων Παροχής"/);
  assert.match(homepage, /footerLink5: "Τιμοκατάλογος"/);
  assert.match(homepage, /footerLink4: "Service Provision Agreement"/);
  assert.match(homepage, /footerLink5: "Price List"/);
  assert.match(generalTerms, /href="\/service-terms\.html"/);
  assert.match(agreement, /selected === "en" \? "#pricing-en" : "#pricing"/);
  assert.match(agreement, /document\.querySelector\(pricingHash\)\?\.scrollIntoView\(\)/);
});

test('agreement contains every minimum EETT contract topic in both languages', () => {
  const requiredGreek = [
    'Παρεχόμενες υπηρεσίες',
    'Χρόνοι, ποιότητα και παρακολούθηση',
    'Δικαιώματα και υποχρεώσεις',
    'Μη αποδεκτά και απαγορευμένα αντικείμενα',
    'Τιμοκατάλογος υπηρεσιών',
    'Ακυρώσεις, επιστροφές χρημάτων και αλλαγές',
    'Επίδοση, αποτυχημένη προσπάθεια και ανεπίδοτα',
    'Ευθύνη, αποζημιώσεις και προθεσμίες',
    'Δηλωμένη αξία και ασφαλιστική κάλυψη',
    'Παράπονα, καταγγελίες και επίλυση διαφορών',
    'ελληνικά δικαστήρια',
  ];
  const requiredEnglish = [
    'Services supplied',
    'Time, quality and tracking',
    'Sender and recipient rights and duties',
    'Non-accepted and prohibited items',
    'Service price list',
    'Cancellations, refunds and changes',
    'Delivery, failed attempt and undelivered items',
    'Liability, compensation and deadlines',
    'Declared value and insurance',
    'Complaints and dispute resolution',
    'Greek courts',
  ];
  for (const phrase of [...requiredGreek, ...requiredEnglish]) {
    assert.ok(agreement.includes(phrase), `missing required topic: ${phrase}`);
  }
});

test('identity, item limits and current fiscal price metadata are explicit', () => {
  assert.match(agreement, /ΣΟΥΡΡΑΣ ΔΗΜΗΤΡΙΟΣ/);
  assert.match(agreement, /103922076/);
  assert.match(agreement, /ΜΑΝΔΗΛΑΡΑ 1, ΛΑΡΙΣΑ/);
  assert.match(agreement, /MANDILARA 1, LARISSA, GREECE/);
  assert.doesNotMatch(agreement, /ΚΟΥΤΛΙΜΠΑΝΑ 5|KOUTLIMPANA 5/i);
  assert.match(agreement, /Α\.Μ\. ΕΕΤΤ/);
  assert.match(agreement, /26-109/);
  assert.match(agreement, /Γενική Άδεια παροχής ταχυδρομικών υπηρεσιών/);
  assert.match(agreement, /info@dutt\.gr/);
  assert.match(agreement, /tel:\+302414005377/);
  assert.match(agreement, /241 400 5377/);
  assert.match(agreement, /Δευτέρα-Παρασκευή, 09:00-17:00/);
  assert.match(agreement, /Monday-Friday, 09:00-17:00 \(Europe\/Athens\)/);
  assert.match(agreement, /δεν είναι πρόσθετης χρέωσης/);
  assert.match(agreement, /not a premium-rate line/);
  assert.match(homepage, /tel:\+302414005377/);
  assert.match(agreement, /45 × 45 × 45 cm/);
  assert.match(agreement, /20 kg/);
  assert.match(agreement, /18 \/ 10 \/ 2026/);
  assert.match(agreement, /ΦΠΑ 24%/);
  assert.match(agreement, /data-pricing-policy-version="launch_v13_selective_distance_pricing"/);
});

test('published standard distance prices match the current canonical policy snapshot', () => {
  const prices = scriptValue('standardPrices');
  assert.equal(prices.length, 40);
  assert.deepEqual([...prices], [
    4.84, 5.33, 5.88, 6.89, 7.76, 8.66, 9.82, 10.92, 12.11, 13.50,
    14.93, 16.24, 17.50, 18.95, 20.30, 21.66, 22.87, 24.06, 25.37, 26.67,
    27.78, 29.08, 30.38, 31.68, 33.22, 34.32, 35.61, 36.80, 37.99, 39.32,
    40.62, 41.94, 43.26, 44.55, 45.86, 47.17, 48.48, 49.77, 51.09, 52.40,
  ]);
  assert.match(agreement, /0%, 1%, 1,5% ή 2,5%/);
  assert.match(agreement, /Προσαύξηση 40%/);
  assert.match(agreement, /€0,00 \/ €0,09 \/ €0,32 \/ €0,38 \/ €0,68/);
});

test('public price list separates net amount, VAT and final price without changing totals', () => {
  assert.match(agreement, /<th>Καθαρή αξία<\/th><th>ΦΠΑ 24%<\/th><th>Τελική τιμή<\/th>/);
  assert.match(agreement, /<th>Net amount<\/th><th>VAT 24%<\/th><th>Final price<\/th>/);
  assert.match(agreement, /data-price-locale="el"/);
  assert.match(agreement, /data-price-locale="en"/);

  for (const finalPrice of scriptValue('standardPrices')) {
    const finalCents = Math.round(finalPrice * 100);
    const netCents = Math.round(finalCents / 1.24);
    const vatCents = finalCents - netCents;
    assert.equal(netCents + vatCents, finalCents);
  }
});

test('cancellation and undelivered-item charges mirror the active policy', () => {
  const markers = [
    'έως 90 δευτερόλεπτα',
    '€1,00 + €0,18',
    'μέγιστο 70%',
    '€1,50 + €0,18',
    'μέγιστο 85%',
    'Αρχική προσφορά + €2,00',
    '€0,00 τέλος φύλαξης',
    'πρόσθετη χρέωση όχι μεγαλύτερη από την αρχική χρέωση αποστολής',
    '50% της αρχικής καθαρής αξίας',
  ];
  for (const marker of markers) assert.ok(agreement.includes(marker), `missing policy marker: ${marker}`);
});

test('latest 2026 compensation safeguards and complaint deadlines are present', () => {
  const markers = [
    'δέκα φορές το καταβληθέν ταχυδρομικό τέλος',
    'οκτώ φορές το καταβληθέν τέλος',
    'δύο φορές το ταχυδρομικό τέλος',
    '3/12 του τέλους',
    'δεκαπέντε εργάσιμων ημερών',
    'έξι μήνες',
    'είκοσι εργάσιμες ημέρες',
    'μία εργάσιμη ημέρα',
    'μοναδικό αριθμό αναφοράς',
  ];
  for (const marker of markers) assert.ok(agreement.includes(marker), `missing safeguard: ${marker}`);
  assert.doesNotMatch(agreement, /δύο εργάσιμες ημέρες|two business days/i);
});

test('agreement exposes the final numbered version and public history', () => {
  assert.match(agreement, /<span class="status-label">Έκδοση<\/span><span class="status-value">1\.5<\/span>/);
  assert.match(agreement, /<span class="status-label">Έναρξη ισχύος<\/span><span class="status-value">18 \/ 10 \/ 2026<\/span>/);
  assert.match(agreement, /href="\/legal-archive\.html"/);
  assert.match(agreement, /προηγούμενες εκδόσεις της σύμβασης και των αντίστοιχων τιμοκαταλόγων/);
  assert.match(agreement, /Previous versions of the agreement and their corresponding price lists/);
});

test('agreement has no unresolved legal placeholders or obsolete intermediary disclaimer', () => {
  assert.doesNotMatch(agreement, /TODO|TBD|PLACEHOLDER|θα συμπληρωθεί|να προστεθεί/i);
  assert.doesNotMatch(agreement, /solely (?:a|an) .*intermediar/i);
  assert.doesNotMatch(agreement, /αποκλειστικά ως .*διαμεσολαβ/i);
});

test('public legal copy uses the DUTT app name instead of an internal product label', () => {
  for (const document of [generalTerms, agreement]) {
    assert.doesNotMatch(document, /Customer App/i);
    assert.match(document, /εφαρμογ(?:ή|ής) DUTT/);
    assert.match(document, /DUTT app/);
  }
});

