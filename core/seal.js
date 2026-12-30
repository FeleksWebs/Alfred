'use strict';
const crypto = require('crypto');

const MAX_TEXT = 4000;
const MAX_ENVELOPE_BYTES = 8192;
const ALG = 'RSA-OAEP-256+AES-256-GCM';
const ENVELOPE_KEYS = ['v', 'alg', 'id', 'sentAt', 'ek', 'iv', 'tag', 'ct'];
const B64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function generateKeys() {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
}

function isPlainText(s) {
  if (typeof s !== 'string') return false;
  const trimmed = s.trim();
  if (!trimmed || trimmed.length > MAX_TEXT) return false;
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(s)) return false;
  if (/data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,/i.test(s)) return false;
  return true;
}

function isPublicKeyPem(pem) {
  return typeof pem === 'string' && /-----BEGIN PUBLIC KEY-----/.test(pem) && /-----END PUBLIC KEY-----/.test(pem) && !/PRIVATE KEY/.test(pem);
}

function seal(plainText, publicKeyPem, meta = {}) {
  if (!isPlainText(plainText)) throw new Error('Report must be plain UTF-8 text up to 4000 characters with no attachments.');
  if (!isPublicKeyPem(publicKeyPem)) throw new Error('Invalid public key.');
  const payload = JSON.stringify({
    t: plainText.trim(),
    v: typeof meta.version === 'string' ? meta.version.slice(0, 32) : '',
    at: typeof meta.at === 'string' ? meta.at.slice(0, 40) : new Date().toISOString()
  });
  const aesKey = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  const ct = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const ek = crypto.publicEncrypt({
    key: publicKeyPem,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha256'
  }, aesKey);

  const envelope = {
    v: 1,
    alg: ALG,
    id: crypto.randomBytes(8).toString('hex'),
    sentAt: new Date().toISOString(),
    ek: ek.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: ct.toString('base64')
  };
  const bytes = Buffer.byteLength(JSON.stringify(envelope), 'utf8');
  if (bytes > MAX_ENVELOPE_BYTES) throw new Error('Sealed report exceeds 8 KB limit.');
  return envelope;
}

function validEnvelope(env) {
  if (!env || typeof env !== 'object' || Array.isArray(env)) return false;
  const keys = Object.keys(env);
  if (keys.length !== ENVELOPE_KEYS.length) return false;
  for (const k of ENVELOPE_KEYS) if (!Object.prototype.hasOwnProperty.call(env, k)) return false;
  if (env.v !== 1 || env.alg !== ALG) return false;
  if (typeof env.id !== 'string' || !/^[a-f0-9]{16}$/.test(env.id)) return false;
  if (typeof env.sentAt !== 'string' || env.sentAt.length > 40 || Number.isNaN(Date.parse(env.sentAt))) return false;
  for (const f of ['ek', 'iv', 'tag', 'ct']) {
    if (typeof env[f] !== 'string' || !env[f] || !B64_RE.test(env[f])) return false;
  }
  const iv = Buffer.from(env.iv, 'base64');
  const tag = Buffer.from(env.tag, 'base64');
  const ek = Buffer.from(env.ek, 'base64');
  const ct = Buffer.from(env.ct, 'base64');
  if (iv.length !== 12 || tag.length !== 16 || ek.length < 128 || ek.length > 1024 || ct.length < 2 || ct.length > 6000) return false;
  if (Buffer.byteLength(JSON.stringify(env), 'utf8') > MAX_ENVELOPE_BYTES) return false;
  return true;
}

function open(envelope, privateKeyPem) {
  if (!validEnvelope(envelope)) throw new Error('Invalid sealed report envelope.');
  if (typeof privateKeyPem !== 'string' || !privateKeyPem.includes('PRIVATE KEY')) throw new Error('Invalid private key.');
  const aesKey = crypto.privateDecrypt({
    key: privateKeyPem,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha256'
  }, Buffer.from(envelope.ek, 'base64'));
  if (aesKey.length !== 32) throw new Error('Invalid session key.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, Buffer.from(envelope.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const plainBuf = Buffer.concat([decipher.update(Buffer.from(envelope.ct, 'base64')), decipher.final()]);
  const data = JSON.parse(plainBuf.toString('utf8'));
  if (!data || !isPlainText(data.t)) throw new Error('Decrypted report is not valid plain text.');
  return {
    id: envelope.id,
    sentAt: envelope.sentAt,
    text: data.t,
    version: typeof data.v === 'string' ? data.v : '',
    at: typeof data.at === 'string' ? data.at : envelope.sentAt
  };
}

module.exports = { MAX_TEXT, MAX_ENVELOPE_BYTES, ALG, generateKeys, isPlainText, isPublicKeyPem, seal, validEnvelope, open };
