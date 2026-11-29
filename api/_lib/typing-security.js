/**
 * ============================================================================
 * Super Typist — Security, Cryptography, Session & Rate-Limit Utilities
 * Hardened for Vercel Serverless + Express (Node 20+)
 * ============================================================================
 */

if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}

const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const SESSION_COOKIE_NAME = 'st_session';
const SESSION_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 days
const OTP_TTL_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DAY_KEY_REGEX = /^W([1-5])-D([1-6])$/;

const ALLOWED_ORIGINS = new Set([
  'https://sarojparajuli.com.np',
  'https://www.sarojparajuli.com.np',
  'https://sarojparajuli-site.vercel.app'
]);
if (process.env.VERCEL_URL) {
  ALLOWED_ORIGINS.add(`https://${process.env.VERCEL_URL}`);
}

let cachedSupabase = null;
function getServiceSupabase() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  if (!cachedSupabase) {
    cachedSupabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return cachedSupabase;
}

function getHmacSecret() {
  const secret =
    process.env.TYPING_SESSION_SECRET ||
    process.env.ADMIN_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    '';
  if (!secret || secret.length < 16) {
    return null;
  }
  return secret;
}

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  const isProd = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  if (!isProd && (/^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin))) {
    return true;
  }
  return false;
}

function applySecurityHeaders(req, res, methods = 'GET, POST, OPTIONS') {
  const origin = req.headers.origin || '';
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
}

function verifyMutationOrigin(req) {
  const origin = req.headers.origin;
  if (origin && !isOriginAllowed(origin)) {
    return false;
  }
  const fetchSite = (req.headers['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
    return false;
  }
  return true;
}

function getClientIp(req) {
  const vercelIp = req.headers['x-vercel-forwarded-for'];
  const realIp = req.headers['x-real-ip'];
  const forwarded = req.headers['x-forwarded-for'];
  const raw =
    vercelIp ||
    realIp ||
    (typeof forwarded === 'string' ? forwarded.split(',')[0] : '') ||
    (req.socket && req.socket.remoteAddress) ||
    'unknown';
  return String(raw).trim().slice(0, 64);
}

function sanitizeText(val, maxLen = 120) {
  if (typeof val !== 'string') return '';
  return val.replace(CONTROL_CHARS_REGEX, '').trim().slice(0, maxLen);
}

function normalizeEmail(val) {
  if (typeof val !== 'string') return '';
  const cleaned = val.replace(CONTROL_CHARS_REGEX, '').trim().toLowerCase();
  if (cleaned.length < 5 || cleaned.length > 254 || !EMAIL_REGEX.test(cleaned)) {
    return '';
  }
  return cleaned;
}

function validatePassword(pw) {
  if (typeof pw !== 'string') {
    return 'Password is required.';
  }
  if (pw.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (pw.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const N = 16384;
    const r = 8;
    const p = 1;
    crypto.scrypt(password, salt, 64, { N, r, p }, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt$${N}$${r}$${p}$${salt}$${derivedKey.toString('hex')}`);
    });
  });
}

function verifyPassword(password, storedHash) {
  return new Promise((resolve) => {
    if (typeof password !== 'string' || typeof storedHash !== 'string') {
      return resolve(false);
    }
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
      return resolve(false);
    }
    const N = parseInt(parts[1], 10);
    const r = parseInt(parts[2], 10);
    const p = parseInt(parts[3], 10);
    const salt = parts[4];
    const hashHex = parts[5];
    if (!salt || !hashHex || Number.isNaN(N) || Number.isNaN(r) || Number.isNaN(p)) {
      return resolve(false);
    }
    crypto.scrypt(password, salt, 64, { N, r, p }, (err, derivedKey) => {
      if (err) return resolve(false);
      try {
        const expected = Buffer.from(hashHex, 'hex');
        if (expected.length !== derivedKey.length) return resolve(false);
        resolve(crypto.timingSafeEqual(expected, derivedKey));
      } catch (e) {
        resolve(false);
      }
    });
  });
}

function hmacHash(purpose, value) {
  const secret = getHmacSecret();
  if (!secret) throw new Error('Server signing secret is not configured.');
  return crypto
    .createHmac('sha256', secret)
    .update(`${purpose}:${String(value)}`)
    .digest('hex');
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch (e) {
    return false;
  }
}

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const map = {};
  if (!header) return map;
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch (e) {
        map[key] = val;
      }
    }
  });
  return map;
}

function isSecureRequest(req) {
  if (process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production') {
    return true;
  }
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function setSessionCookie(req, res, token) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req, res) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function createSession(supabase, req, res, userId) {
  const rawToken = generateSessionToken();
  const tokenHash = hmacHash('session', rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  const userAgent = sanitizeText(req.headers['user-agent'] || '', 200);

  const { error } = await supabase.from('typing_sessions').insert({
    user_id: userId,
    token_hash: tokenHash,
    user_agent: userAgent,
    expires_at: expiresAt
  });

  if (error) throw error;
  setSessionCookie(req, res, rawToken);
  return { expiresAt };
}

async function getAuthenticatedUser(supabase, req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 32 || rawToken.length > 128) {
    return null;
  }

  let tokenHash;
  try {
    tokenHash = hmacHash('session', rawToken);
  } catch (e) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const { data: session, error: sessErr } = await supabase
    .from('typing_sessions')
    .select('id, user_id, expires_at')
    .eq('token_hash', tokenHash)
    .gt('expires_at', nowIso)
    .maybeSingle();

  if (sessErr || !session) {
    return null;
  }

  const { data: user, error: userErr } = await supabase
    .from('typing_users')
    .select('id, email, display_name, is_verified, preferences, key_stats, total_minutes, streak_days, last_practice_date, created_at')
    .eq('id', session.user_id)
    .maybeSingle();

  if (userErr || !user || !user.is_verified) {
    return null;
  }

  // Opportunistically update last_seen_at without blocking response
  supabase
    .from('typing_sessions')
    .update({ last_seen_at: nowIso })
    .eq('id', session.id)
    .then(() => {})
    .catch(() => {});

  return { sessionId: session.id, user };
}

async function revokeCurrentSession(supabase, req, res) {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (rawToken && supabase) {
    try {
      const tokenHash = hmacHash('session', rawToken);
      await supabase.from('typing_sessions').delete().eq('token_hash', tokenHash);
    } catch (e) {}
  }
  clearSessionCookie(req, res);
}

// In-memory fallback limiter in case RPC is unavailable transiently
const localBuckets = new Map();

async function checkRateLimit(supabase, bucketKey, limit, windowSeconds) {
  const cleanKey = String(bucketKey).slice(0, 128);
  try {
    const { data, error } = await supabase.rpc('typing_check_rate_limit', {
      p_bucket: cleanKey,
      p_limit: limit,
      p_window_seconds: windowSeconds
    });
    if (!error && Array.isArray(data) && data.length > 0) {
      return {
        allowed: Boolean(data[0].allowed),
        remaining: Number(data[0].remaining || 0),
        retryAfter: Number(data[0].retry_after || windowSeconds)
      };
    }
  } catch (e) {}

  // Fallback to local process bucket
  const now = Date.now();
  const rec = localBuckets.get(cleanKey);
  if (!rec || rec.resetAt <= now) {
    localBuckets.set(cleanKey, { hits: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true, remaining: Math.max(0, limit - 1), retryAfter: windowSeconds };
  }
  rec.hits += 1;
  return {
    allowed: rec.hits <= limit,
    remaining: Math.max(0, limit - rec.hits),
    retryAfter: Math.max(1, Math.ceil((rec.resetAt - now) / 1000))
  };
}

function parseJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch (e) {
      return {};
    }
  }
  return {};
}

module.exports = {
  SESSION_COOKIE_NAME,
  OTP_TTL_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  DAY_KEY_REGEX,
  getServiceSupabase,
  getHmacSecret,
  applySecurityHeaders,
  verifyMutationOrigin,
  getClientIp,
  sanitizeText,
  normalizeEmail,
  validatePassword,
  hashPassword,
  verifyPassword,
  hmacHash,
  timingSafeHexEqual,
  generateOtpCode,
  createSession,
  getAuthenticatedUser,
  revokeCurrentSession,
  clearSessionCookie,
  checkRateLimit,
  parseJsonBody
};
