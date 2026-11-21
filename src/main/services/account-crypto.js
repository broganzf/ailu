'use strict';

const crypto = require('crypto');
const zlib = require('zlib');

const DEFAULT_AILUACC_KEY = crypto.createHash('sha256').update('ailu-account-key-v1').digest();
const MAGIC_V1 = Buffer.from('AIL1', 'utf8');
const MAGIC_V2 = Buffer.from('AILU', 'utf8');
const MAX_INPUT_BYTES = 64 * 1024 * 1024;
const MAX_INFLATE_BYTES = 50 * 1024 * 1024;

function deriveKeyFromPassphrase(passphrase, salt) {
  return crypto.scryptSync(String(passphrase), salt, 32);
}

/**
 * Encrypt an account payload.
 * When a non-empty passphrase is provided, uses v2 ("AILU") with a random 16-byte
 * salt and scrypt-derived AES-256-GCM key. Otherwise uses v1 ("AIL1").
 */
function encryptAccount(dataObj, passphrase = '') {
  const jsonStr = typeof dataObj === 'string' ? dataObj : JSON.stringify(dataObj);
  const compressed = zlib.deflateRawSync(Buffer.from(jsonStr, 'utf8'));
  const iv = crypto.randomBytes(12);

  if (passphrase && typeof passphrase === 'string') {
    const salt = crypto.randomBytes(16);
    const key = deriveKeyFromPassphrase(passphrase, salt);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([MAGIC_V2, salt, iv, tag, encrypted]);
  }

  const cipher = crypto.createCipheriv('aes-256-gcm', DEFAULT_AILUACC_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC_V1, iv, tag, encrypted]);
}

function decryptV2(buffer, passphrase) {
  if (buffer.length < 48) throw new Error('Invalid v2 account file');
  if (!passphrase || typeof passphrase !== 'string') {
    throw new Error('Passphrase required to decrypt this account file');
  }
  const salt = buffer.subarray(4, 20);
  const iv = buffer.subarray(20, 32);
  const tag = buffer.subarray(32, 48);
  const encrypted = buffer.subarray(48);
  const key = deriveKeyFromPassphrase(passphrase, salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  const decompressed = zlib.inflateRawSync(decrypted, { maxOutputLength: MAX_INFLATE_BYTES });
  return JSON.parse(decompressed.toString('utf8'));
}

function decryptV1(buffer) {
  const iv = buffer.subarray(4, 16);
  const tag = buffer.subarray(16, 32);
  const encrypted = buffer.subarray(32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', DEFAULT_AILUACC_KEY, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  const decompressed = zlib.inflateRawSync(decrypted, { maxOutputLength: MAX_INFLATE_BYTES });
  return JSON.parse(decompressed.toString('utf8'));
}

/**
 * Decrypt an account payload from either v2 ("AILU" + passphrase) or v1 ("AIL1").
 */
function decryptAccount(buffer, passphrase = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length < 32 || buffer.length > MAX_INPUT_BYTES) {
    throw new Error('Invalid account file');
  }

  const header = buffer.subarray(0, 4).toString('utf8');
  if (header === 'AILU') {
    return decryptV2(buffer, passphrase);
  }

  if (header === 'AIL1') {
    return decryptV1(buffer);
  }

  throw new Error('Invalid file header');
}

module.exports = { encryptAccount, decryptAccount };
