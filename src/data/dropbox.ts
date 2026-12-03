// Talks to Dropbox directly from the phone. There is no Pocki server.
// Pocki only has access to its own folder: Dropbox/Apps/<app name>/.
//
// Sign-in uses Dropbox's "PKCE without redirect" flow: Dropbox shows a short
// code that the user pastes into Pocki. This works reliably in iPhone Home
// Screen apps, where returning from a sign-in page is unreliable.
import { db } from '../db';
import { fromB64, randomBytes, toB64 } from '../lib/crypto';

const APP_KEY = 'nwlwb4v1tydxjco';
export const LATEST = '/pocki-latest.json';
export const DAILY_DIR = '/daily';

export interface DropboxConn {
  refreshToken: string;
  accessToken?: string;
  expiresAt?: number;
  key: string; // encryption key (base64) — stays on this phone
  salt: string; // base64
  connectedAt: number;
}

export interface DropboxStatus {
  lastSync?: number;
  error?: string;
  needsReconnect?: boolean;
}

export const getConn = async () => (await db.meta.get('dropbox'))?.value as DropboxConn | undefined;
export const saveConn = (c: DropboxConn) => db.meta.put({ key: 'dropbox', value: c });
export const getStatus = async () => ((await db.meta.get('dropboxStatus'))?.value as DropboxStatus | undefined) ?? {};
export const setStatus = (s: DropboxStatus) => db.meta.put({ key: 'dropboxStatus', value: s });

export class DropboxAuthError extends Error {}

/* ---------- Sign-in (PKCE) ---------- */

const b64url = (b: Uint8Array) => toB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Step 1: returns the Dropbox page to open. Remembers the secret verifier for step 2. */
export async function startSignIn(): Promise<string> {
  // Reuse a recent sign-in session, so a code copied from Dropbox still works
  // even if iOS closed and reopened Pocki in the meantime.
  const saved = (await db.meta.get('dropboxVerifier'))?.value as { v: string; at: number } | undefined;
  const verifier = saved && Date.now() - saved.at < 10 * 60_000 ? saved.v : b64url(randomBytes(48));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  await db.meta.put({ key: 'dropboxVerifier', value: { v: verifier, at: saved?.v === verifier ? saved.at : Date.now() } });
  const q = new URLSearchParams({
    client_id: APP_KEY, response_type: 'code', token_access_type: 'offline',
    code_challenge: challenge, code_challenge_method: 'S256',
  });
  return `https://www.dropbox.com/oauth2/authorize?${q}`;
}

/** Step 2: exchanges the pasted code for a long-lived refresh token. */
export async function finishSignIn(code: string): Promise<{ refreshToken: string; accessToken: string; expiresAt: number }> {
  const verifier = ((await db.meta.get('dropboxVerifier'))?.value as { v: string } | undefined)?.v;
  if (!verifier) throw new Error('Please close this and start the setup again.');
  const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({ code: code.trim(), grant_type: 'authorization_code', client_id: APP_KEY, code_verifier: verifier }),
  });
  if (!res.ok) throw new Error('That code didn’t work. Codes expire after a few minutes — open Dropbox again for a new one.');
  const j = await res.json();
  await db.meta.delete('dropboxVerifier');
  return { refreshToken: j.refresh_token, accessToken: j.access_token, expiresAt: Date.now() + (j.expires_in - 60) * 1000 };
}

/** A valid access token, refreshing it when it has expired (they last ~4 hours). */
async function accessToken(): Promise<string> {
  const c = await getConn();
  if (!c) throw new DropboxAuthError('Not connected');
  if (c.accessToken && c.expiresAt && Date.now() < c.expiresAt) return c.accessToken;
  const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: c.refreshToken, client_id: APP_KEY }),
  });
  if (res.status === 400 || res.status === 401) throw new DropboxAuthError('Dropbox access was removed');
  if (!res.ok) throw new Error(`Dropbox error ${res.status}`);
  const j = await res.json();
  await saveConn({ ...c, accessToken: j.access_token, expiresAt: Date.now() + (j.expires_in - 60) * 1000 });
  return j.access_token;
}

/* ---------- Files ---------- */

// Dropbox puts file arguments in a header, which must be plain ASCII.
const apiArg = (o: object) => JSON.stringify(o).replace(/[\u007f-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

async function call(url: string, init: RequestInit, token?: string): Promise<Response> {
  const t = token ?? await accessToken();
  const res = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${t}` } });
  if (res.status === 401) throw new DropboxAuthError('Dropbox access was removed');
  return res;
}

export async function upload(path: string, text: string, token?: string) {
  const res = await call('https://content.dropboxapi.com/2/files/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': apiArg({ path, mode: 'overwrite', mute: true }) },
    body: text,
  }, token);
  if (!res.ok) throw new Error(`Upload failed (${res.status})`);
}

/** Returns the file's text, or null if it doesn't exist. */
export async function download(path: string, token?: string): Promise<string | null> {
  const res = await call('https://content.dropboxapi.com/2/files/download', {
    method: 'POST', headers: { 'Dropbox-API-Arg': apiArg({ path }) },
  }, token);
  if (res.status === 409) return null; // not found
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  return res.text();
}

export interface CloudFile { path: string; name: string; modified: string }

/** Daily backups, newest first. */
export async function listDaily(): Promise<CloudFile[]> {
  const res = await call('https://api.dropboxapi.com/2/files/list_folder', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: DAILY_DIR, limit: 2000 }),
  });
  if (res.status === 409) return [];
  if (!res.ok) throw new Error(`Couldn’t list backups (${res.status})`);
  const j = await res.json();
  return (j.entries as { '.tag': string; path_lower: string; name: string; server_modified: string }[])
    .filter((e) => e['.tag'] === 'file')
    .map((e) => ({ path: e.path_lower, name: e.name, modified: e.server_modified }))
    .sort((a, b) => (a.name < b.name ? 1 : -1));
}

export async function disconnect() {
  const c = await getConn();
  if (c) {
    // Tell Dropbox to revoke access; ignore failures (we forget the token anyway).
    try { await call('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST' }); } catch { /* offline */ }
  }
  await db.meta.bulkDelete(['dropbox', 'dropboxStatus', 'dropboxDirty', 'dropboxVerifier']);
}

export const keyBytes = (c: DropboxConn) => fromB64(c.key);
