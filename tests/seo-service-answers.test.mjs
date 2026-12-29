import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('service answers are visible and link to practical guides', () => {
  const page = read('astikes-dianomes.html');
  assert.ok(page.includes('<section aria-labelledby="service-answers"><h2 id="service-answers">'));
  assert.ok(page.includes('Η express παράδοση γίνεται πάντα την ίδια ημέρα;'));
  assert.ok(page.includes('διαθεσιμότητα ελέγχεται με τα δύο συγκεκριμένα σημεία'));
  assert.ok(page.includes('href="/blog/pos-stelno-dema-courier.html"'));
  assert.ok(page.includes('href="/downloads/integrations.html"'));
  assert.ok(read('blog/amesi-paradosi-eshop.html').includes('href="/astikes-dianomes.html"'));
});
