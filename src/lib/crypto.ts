// Password-based encryption for cloud backups, using the browser's built-in
// Web Crypto (no extra libraries):
//   password + random salt --PBKDF2 (310,000 rounds)--> 256-bit key
//   key + random IV --AES-GCM--> encrypted data (tamper-proof)
// Without the password the file is unreadable — including to Dropbox.

const ITERATIONS = 310_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(b: Uint8Array) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export async function deriveKey(password: string, salt: Uint8Array, iterations = ITERATIONS): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, 256);
  return new Uint8Array(bits);
}

export interface Envelope {
  app: 'pocki';
  enc: 1;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  iv: string;
  savedAt: string; // readable without the password, to show "backup from …"
  data: string;
}

export async function encrypt(key: Uint8Array, salt: Uint8Array, plaintext: string, iterations = ITERATIONS): Promise<string> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, ['encrypt']);
  const iv = randomBytes(12);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, k, enc.encode(plaintext)));
  const env: Envelope = {
    app: 'pocki', enc: 1, kdf: 'PBKDF2-SHA256', iter: iterations,
    salt: toB64(salt), iv: toB64(iv), savedAt: new Date().toISOString(), data: toB64(data),
  };
  return JSON.stringify(env);
}

export class WrongPassword extends Error {
  constructor() { super('Wrong password'); }
}

export function readEnvelope(text: string): Envelope {
  const env = JSON.parse(text) as Envelope;
  if (env?.app !== 'pocki' || env.enc !== 1) throw new Error('Not a Pocki cloud backup');
  return env;
}

export async function decryptWithPassword(text: string, password: string): Promise<string> {
  const env = readEnvelope(text);
  const key = await deriveKey(password, fromB64(env.salt), env.iter);
  const k = await crypto.subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, ['decrypt']);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(env.iv) as BufferSource }, k, fromB64(env.data) as BufferSource);
    return dec.decode(plain);
  } catch {
    throw new WrongPassword();
  }
}
