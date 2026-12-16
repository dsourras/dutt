'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), manifest = JSON.parse(fs.readFileSync(process.argv[2]));
const baseline = '20ecf9b9f9491d0e2fe39dddff977d0ca505dd3a';
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 25 * 1024 * 1024 });
const old = file => git(['show', `${baseline}:customer/${file}`]);
const previous = git(['ls-tree', '-r', '--name-only', baseline, 'customer/']).toString().trim().split('\n').map(file => file.slice(9));
const changed = [], added = Object.keys(manifest.files).filter(file => !previous.includes(file));
for (const [file, expected] of Object.entries(manifest.files)) {
  assert.equal(sha(fs.readFileSync(path.join(root, 'customer', file))), expected.sha256, file);
  if (previous.includes(file) && sha(old(file)) !== expected.sha256) changed.push(file);
}
assert(previous.every(file => manifest.files[file]), 'An existing file was removed');
assert.deepEqual(added, ['customer-install.js']);
assert.deepEqual(changed.sort(), ['customer-config.js', 'customer-runtime.js', 'customer-shell.css', 'customer-sw.js', 'index.html', 'manifest.json']);
assert.equal(sha(old('main.dart.js')), manifest.files['main.dart.js'].sha256);
assert.equal(sha(old('flutter_bootstrap.js')), manifest.files['flutter_bootstrap.js'].sha256);
const config = fs.readFileSync(path.join(root, 'customer/customer-config.js'), 'utf8');
assert.equal(config.replace(/release: '[^']+'/, ''), old('customer-config.js').toString().replace(/release: '[^']+'/, ''));
assert.match(config, /googlePayWebApproved: false/);
const worker = fs.readFileSync(path.join(root, 'customer/customer-sw.js'), 'utf8');
assert.equal(worker.replace(/^const RELEASE = '[^']+';/m, '').replace("'customer-install.js', ", ''), old('customer-sw.js').toString().replace(/^const RELEASE = '[^']+';/m, ''));
async function main() {
  const checks = [];
  if (process.argv[3]) {
    assert.equal(process.argv[3], 'https://dutt.gr/');
    for (const file of ['index.html', ...changed.map(file => 'customer/' + file), 'customer/customer-install.js']) {
      const response = await fetch(new URL(file, process.argv[3]), { signal: AbortSignal.timeout(30000) });
      assert.equal(response.status, 200, file);
      const expected = sha(git(['show', `HEAD:${file}`]));
      assert.equal(sha(Buffer.from(await response.arrayBuffer())), expected, 'Public ' + file);
      checks.push(file);
    }
  }
  const result = { release: manifest.release, files: manifest.fileCount, unchanged: previous.length - changed.length, changed, added, compiledApplicationUnchanged: true, paymentConfigUnchanged: true, workerChangedOnlyForPublicAssetAndRelease: true, publicChecks: checks };
  console.log(JSON.stringify(result));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
