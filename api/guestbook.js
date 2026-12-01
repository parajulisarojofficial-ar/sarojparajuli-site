if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
const { verifyMutationOrigin, checkRateLimit } = require('./_lib/typing-security');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const ADMIN_SECRET_KEY = process.env.ADMIN_SECRET_KEY;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const ALLOWED_ORIGINS = new Set([
  'https://sarojparajuli.com.np',
  'https://www.sarojparajuli.com.np',
  'https://sarojparajuli-site.vercel.app'
]);
if (process.env.VERCEL_URL) {
  ALLOWED_ORIGINS.add(`https://${process.env.VERCEL_URL}`);
}

function safeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function getClientIp(req) {
  const vercelIp = req.headers['x-vercel-forwarded-for'];
  const realIp = req.headers['x-real-ip'];
  const forwarded = req.headers['x-forwarded-for'];
  const raw = vercelIp || realIp || (typeof forwarded === 'string' ? forwarded.split(',')[0] : '') || (req.socket && req.socket.remoteAddress) || 'unknown';
  return String(raw).trim().slice(0, 64);
}

// Per-IP guestbook submission rate limiting (cooldown + rolling 10-minute cap)
const recentPosts = new Map();
function isPostRateLimited(ip) {
  const now = Date.now();
  const record = recentPosts.get(ip);
  if (record) {
    if (now - record.lastPost < 5000) return true;
    if (now - record.windowStart < 10 * 60 * 1000 && record.count >= 10) return true;
    if (now - record.windowStart >= 10 * 60 * 1000) {
      recentPosts.set(ip, { lastPost: now, windowStart: now, count: 1 });
    } else {
      record.lastPost = now;
      record.count += 1;
    }
  } else {
    recentPosts.set(ip, { lastPost: now, windowStart: now, count: 1 });
  }
  if (recentPosts.size > 500) {
    for (const [k, v] of recentPosts.entries()) {
      if (now - v.lastPost > 10 * 60 * 1000) recentPosts.delete(k);
    }
  }
  return false;
}

// Per-IP admin auth failure rate limiting
const authFailures = new Map();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const MAX_AUTH_FAILURES = 8;

function isAuthRateLimited(ip) {
  const now = Date.now();
  const record = authFailures.get(ip);
  if (!record) return false;
  if (now - record.firstAttempt > AUTH_WINDOW_MS) {
    authFailures.delete(ip);
    return false;
  }
  return record.count >= MAX_AUTH_FAILURES;
}

function recordAuthFailure(ip) {
  const now = Date.now();
  const record = authFailures.get(ip);
  if (!record || now - record.firstAttempt > AUTH_WINDOW_MS) {
    authFailures.set(ip, { count: 1, firstAttempt: now });
  } else {
    record.count += 1;
  }
}

function sanitizeText(val) {
  if (typeof val !== 'string') return '';
  return val.replace(CONTROL_CHARS_REGEX, '').trim();
}

function sanitizePublicContact(contact) {
  if (!contact || typeof contact !== 'string') return null;
  const trimmed = contact.trim();
  if (!trimmed) return null;
  // Never expose private email addresses or phone numbers on the public guestbook wall
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  if (/^\+?\d[\d\s().-]{6,}$/.test(trimmed)) return null;
  return trimmed;
}

let supabase = null;
if (SUPABASE_URL && SUPABASE_KEY) {
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || '';
  const isDevLocal =
    process.env.VERCEL_ENV !== 'production' &&
    (/^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin));

  if (origin && (ALLOWED_ORIGINS.has(origin) || isDevLocal)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-key');
}

module.exports = async (req, res) => {
  setCorsHeaders(req, res);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if ((req.method === 'POST' || req.method === 'DELETE') && !verifyMutationOrigin(req)) {
    return res.status(403).json({ error: 'Cross-site request blocked.' });
  }

  if (!supabase) {
    return res.status(500).json({ error: 'Database service is not configured.' });
  }

  // 1. GET - Fetch Guestbook Messages (masks private email/phone PII unless admin-authenticated)
  if (req.method === 'GET') {
    const adminHeader = req.headers['x-admin-key'];
    const isAdmin = Boolean(ADMIN_SECRET_KEY && typeof adminHeader === 'string' && safeCompare(adminHeader, ADMIN_SECRET_KEY));

    try {
      const { data, error } = await supabase
        .from('guestbook_messages')
        .select('id, sender_name, sender_contact, message, created_at')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;

      const messages = (data || []).map(row => ({
        id: row.id,
        sender_name: row.sender_name,
        sender_contact: isAdmin ? row.sender_contact : sanitizePublicContact(row.sender_contact),
        message: row.message,
        created_at: row.created_at
      }));

      return res.status(200).json({ success: true, messages });
    } catch (err) {
      console.error('[api/guestbook GET]', err);
      return res.status(500).json({ error: 'Unable to load guestbook messages.' });
    }
  }

  // 2. POST - Add new message with strict validation & anti-bot honeypot
  if (req.method === 'POST') {
    const ip = getClientIp(req);
    if (isPostRateLimited(ip)) {
      return res.status(429).json({ error: 'Please wait a moment before submitting another note.' });
    }

    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Invalid request body.' });
    }

    const { sender_name, sender_contact, message, website_hp } = req.body;

    // Anti-bot honeypot
    if (website_hp) {
      return res.status(200).json({ success: true, message: 'Message recorded.' });
    }

    const cleanName = sanitizeText(sender_name);
    const cleanContact = sanitizeText(sender_contact);
    const cleanMessage = sanitizeText(message);

    if (cleanName.length < 1 || cleanName.length > 100) {
      return res.status(400).json({ error: 'Name must be between 1 and 100 characters.' });
    }
    if (cleanContact.length > 100) {
      return res.status(400).json({ error: 'Handle or affiliation must not exceed 100 characters.' });
    }
    if (cleanMessage.length < 2 || cleanMessage.length > 2000) {
      return res.status(400).json({ error: 'Message must be between 2 and 2000 characters.' });
    }

    try {
      const newEntry = {
        sender_name: cleanName,
        sender_contact: cleanContact || null,
        message: cleanMessage,
        created_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('guestbook_messages')
        .insert([newEntry])
        .select('id, sender_name, sender_contact, message, created_at')
        .single();

      if (error) throw error;

      const safeEntry = data
        ? {
            id: data.id,
            sender_name: data.sender_name,
            sender_contact: sanitizePublicContact(data.sender_contact),
            message: data.message,
            created_at: data.created_at
          }
        : null;

      return res.status(200).json({ success: true, message: 'Thank you. Your note has been published.', entry: safeEntry });
    } catch (err) {
      console.error('[api/guestbook POST]', err);
      return res.status(500).json({ error: 'Unable to publish note right now.' });
    }
  }

  // 3. DELETE - Delete a message (Admin key strictly via x-admin-key header)
  if (req.method === 'DELETE') {
    if (!ADMIN_SECRET_KEY) {
      return res.status(500).json({ error: 'Admin authentication is not configured on the server.' });
    }

    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      return res.status(429).json({ error: 'Too many failed authentication attempts. Please try again later.' });
    }

    const adminKey = req.headers['x-admin-key'];
    if (!adminKey || typeof adminKey !== 'string' || !safeCompare(adminKey, ADMIN_SECRET_KEY)) {
      recordAuthFailure(ip);
      if (supabase) {
        const rl = await checkRateLimit(supabase, `admin_auth:${ip}`, MAX_AUTH_FAILURES, 900);
        if (!rl.allowed) {
          return res.status(429).json({ error: 'Too many failed authentication attempts. Please try again later.' });
        }
      }
      return res.status(401).json({ error: 'Unauthorized: Invalid admin credentials.' });
    }

    authFailures.delete(ip);

    const id = (req.query && req.query.id) || (req.body && req.body.id);
    if (!id || typeof id !== 'string' || !UUID_REGEX.test(id)) {
      return res.status(400).json({ error: 'Missing or invalid message ID format.' });
    }

    try {
      const { error } = await supabase
        .from('guestbook_messages')
        .delete()
        .eq('id', id);

      if (error) throw error;
      return res.status(200).json({ success: true, message: 'Message deleted successfully.' });
    } catch (err) {
      console.error('[api/guestbook DELETE]', err);
      return res.status(500).json({ error: 'Unable to delete message.' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed.' });
};
