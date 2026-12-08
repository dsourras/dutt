import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../delete-account.html', import.meta.url), 'utf8');
const script = readFileSync(new URL('../account-deletion.js', import.meta.url), 'utf8');

test('only the unverified privacy intake is exposed', () => {
  assert.doesNotMatch(html + script, /formsubmit\.co|deleteDriverAccount|adminPrivacyRequests|firebaseio\.com|delete_account|verify_identity/i);
  assert.match(html, /action="https:\/\/us-central1-sendygo-cd034\.cloudfunctions\.net\/submitWebDeletionRequest" method="post" hidden/);
  assert.match(html, /<script src="\/account-deletion\.js\?rev=\d+" defer>/);
  assert.equal((script.match(/fetch\(/g) || []).length, 1);
  assert.match(script, /credentials: "omit"/);
  assert.match(script, /redirect: "error"/);
  assert.match(script, /cache: "no-store"/);
});

test('email alone is sufficient and a fixed contact address remains available', () => {
  const form = html.split('<form ')[1].split('</form>')[0];
  assert.deepEqual([...form.matchAll(/name="([^"]+)"/g)].map(m=>m[1]), ['website','email','name','reason']);
  assert.equal((form.match(/required/g) || []).length, 1);
  assert.match(form, /type="email"[^>]+required/);
  assert.match(html, /href="mailto:info@dutt\.gr"/);
  assert.match(html, /href="\/privacy\.html"/);
});

test('confirmation is conditional and is not a deletion claim in either language', () => {
  assert.match(script, /response.status !== 202/);
  assert.match(script, /result\?\.ok !== true/);
  assert.match(script, /has not been deleted/);
  assert.match(script, /δεν έχει διαγραφεί/);
  assert.match(html, /role="status" aria-live="polite"/);
  assert.doesNotMatch(script, /localStorage\.(setItem|removeItem)|sessionStorage|innerHTML|indexedDB|document\.cookie|console\.|location\.|sendBeacon/);
});
