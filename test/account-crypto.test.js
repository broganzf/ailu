'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { encryptAccount, decryptAccount } = require('../src/main/services/account-crypto');

test('account-crypto: roundtrips passphrase-protected v2 AILU payloads', () => {
  const payload = { user: 'ailu', playlists: [{ id: 'p1', name: 'Favorites' }] };
  const buf = encryptAccount(payload, 'correct-horse-battery-staple');
  assert.equal(buf.subarray(0, 4).toString('utf8'), 'AILU');

  const decoded = decryptAccount(buf, 'correct-horse-battery-staple');
  assert.deepEqual(decoded, payload);

  assert.throws(() => decryptAccount(buf, 'wrong-passphrase'));
  assert.throws(() => decryptAccount(buf, ''), /Passphrase required/);
});

test('account-crypto: roundtrips keyless v1 AIL1 payloads', () => {
  const payload = { user: 'ailu-v1', tracks: [1, 2, 3] };
  const buf = encryptAccount(payload);
  assert.equal(buf.subarray(0, 4).toString('utf8'), 'AIL1');

  const decoded = decryptAccount(buf);
  assert.deepEqual(decoded, payload);
});

test('account-crypto: rejects malformed buffers and headers', () => {
  assert.throws(() => decryptAccount(Buffer.from('short')), /Invalid account file/);
  assert.throws(() => decryptAccount(Buffer.alloc(40, 0)), /Invalid file header/);
});
