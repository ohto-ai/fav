/**
 * Signed admin session cookie used after an ohtoai SSO login.
 * The cookie contains only the email and an expiry; no OAuth tokens.
 */

const COOKIE = 'fav_admin';

function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

async function hmac(secret, value) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return base64url(new Uint8Array(signature));
}

function equals(a, b) {
  const aa = new TextEncoder().encode(a);
  const bb = new TextEncoder().encode(b);
  let diff = aa.length ^ bb.length;
  for (let i = 0; i < Math.max(aa.length, bb.length); i += 1) {
    diff |= (aa[i] || 0) ^ (bb[i] || 0);
  }
  return diff === 0;
}

function parseCookie(header, name) {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return part.slice(index + 1).trim();
    }
  }
  return undefined;
}

function secure(request) {
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return true;
  }
}

function cookieValue(secret) {
  return secret && secret.length >= 16 ? secret : null;
}

export async function createSsoAdminCookie(
  request,
  env,
  email,
  sessionExpiresAt,
) {
  const secret = cookieValue(env.SSO_STATE_SECRET);
  if (!secret) throw new Error('SSO_STATE_SECRET is not configured');
  const expiresAtMs = sessionExpiresAt * 1000;
  const payload = {
    v: 1,
    email: String(email || '').slice(0, 320),
    exp: expiresAtMs,
  };
  const body = base64url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await hmac(secret, body);
  const attributes = [
    `${COOKIE}=${encodeURIComponent(`${body}.${signature}`)}`,
    'Path=/',
    `Max-Age=${Math.max(60, Math.floor((expiresAtMs - Date.now()) / 1000))}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (secure(request)) attributes.push('Secure');
  return attributes.join('; ');
}

export async function readSsoAdminCookie(request, env) {
  const secret = cookieValue(env.SSO_STATE_SECRET);
  if (!secret) return null;
  const raw = parseCookie(request.headers.get('Cookie'), COOKIE);
  if (!raw) return null;
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;
  const body = raw.slice(0, dot);
  const signature = raw.slice(dot + 1);
  if (!equals(signature, await hmac(secret, body))) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromBase64url(body)));
    if (
      !payload ||
      payload.v !== 1 ||
      typeof payload.email !== 'string' ||
      !payload.email ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Date.now()
    ) {
      return null;
    }
    return { email: payload.email, exp: payload.exp };
  } catch {
    return null;
  }
}

export function clearSsoAdminCookie(request) {
  const attributes = [
    `${COOKIE}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (secure(request)) attributes.push('Secure');
  return attributes.join('; ');
}
