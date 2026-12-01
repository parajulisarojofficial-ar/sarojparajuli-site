if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { verifyMutationOrigin, checkRateLimit } = require('./_lib/typing-security');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const ADMIN_SECRET_KEY = process.env.ADMIN_SECRET_KEY;

const ALLOWED_ORIGINS = new Set([
  'https://sarojparajuli.com.np',
  'https://www.sarojparajuli.com.np',
  'https://sarojparajuli-site.vercel.app'
]);
if (process.env.VERCEL_URL) {
  ALLOWED_ORIGINS.add(`https://${process.env.VERCEL_URL}`);
}

const authFailures = new Map();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const MAX_AUTH_FAILURES = 8;

function getClientIp(req) {
  const vercelIp = req.headers['x-vercel-forwarded-for'];
  const realIp = req.headers['x-real-ip'];
  const forwarded = req.headers['x-forwarded-for'];
  const raw = vercelIp || realIp || (typeof forwarded === 'string' ? forwarded.split(',')[0] : '') || (req.socket && req.socket.remoteAddress) || 'unknown';
  return String(raw).trim().slice(0, 64);
}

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
  if (authFailures.size > 500) {
    for (const [key, val] of authFailures.entries()) {
      if (now - val.firstAttempt > AUTH_WINDOW_MS) authFailures.delete(key);
    }
  }
}

function clearAuthFailures(ip) {
  authFailures.delete(ip);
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
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-key');
}

module.exports = async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // 1. GET - Fetch Site Content
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    try {
      if (supabase) {
        const { data, error } = await supabase
          .from('site_content')
          .select('payload')
          .eq('id', 'main')
          .maybeSingle();

        if (!error && data && data.payload) {
          return res.status(200).json({ source: 'supabase', data: data.payload });
        }
      }

      const localPath = path.join(process.cwd(), 'data', 'default_content.json');
      if (fs.existsSync(localPath)) {
        const localData = JSON.parse(fs.readFileSync(localPath, 'utf8'));
        return res.status(200).json({ source: 'local_fallback', data: localData });
      }

      return res.status(404).json({ error: 'Content not found.' });
    } catch (err) {
      console.error('[api/content GET]', err);
      return res.status(500).json({ error: 'Unable to load site content.' });
    }
  }

  // 2. POST - Admin Verification or Content Update
  if (req.method === 'POST') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');

    if (!verifyMutationOrigin(req)) {
      return res.status(403).json({ error: 'Cross-site request blocked.' });
    }

    if (!ADMIN_SECRET_KEY) {
      return res.status(500).json({ error: 'Admin authentication is not configured on the server.' });
    }

    const clientIp = getClientIp(req);
    if (isAuthRateLimited(clientIp)) {
      return res.status(429).json({ error: 'Too many failed authentication attempts. Please try again later.' });
    }

    // Require secret strictly via HTTP header (never query string or request body)
    const adminKey = req.headers['x-admin-key'];
    if (!adminKey || typeof adminKey !== 'string' || !safeCompare(adminKey, ADMIN_SECRET_KEY)) {
      recordAuthFailure(clientIp);
      if (supabase) {
        const rl = await checkRateLimit(supabase, `admin_auth:${clientIp}`, MAX_AUTH_FAILURES, 900);
        if (!rl.allowed) {
          return res.status(429).json({ error: 'Too many failed authentication attempts. Please try again later.' });
        }
      }
      return res.status(401).json({ error: 'Unauthorized: Invalid admin credentials.' });
    }

    clearAuthFailures(clientIp);

    // Key verification check
    if (req.body && req.body.action === 'verify') {
      return res.status(200).json({ success: true, message: 'Authentication verified.' });
    }

    const { payload } = req.body || {};
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return res.status(400).json({ error: 'Invalid payload format.' });
    }

    const payloadJson = JSON.stringify(payload);
    if (payloadJson.length > 2000000) {
      return res.status(413).json({ error: 'Payload exceeds maximum limit (2MB).' });
    }

    if (!supabase) {
      return res.status(500).json({ error: 'Database service is not configured.' });
    }

    try {
      // Keep site_content.payload.posts compact by excluding automated daily digests
      // (automated digests live exclusively in public.blogs so site_content never hits the 2MB cap)
      const sanitizedPayload = { ...payload };
      if (Array.isArray(payload.posts)) {
        sanitizedPayload.posts = payload.posts.filter(
          (p) => p && typeof p === 'object' && !p.is_automated && p.post_kind !== 'daily_digest'
        );
      }

      const { error } = await supabase.from('site_content').upsert({
        id: 'main',
        payload: sanitizedPayload,
        updated_at: new Date().toISOString()
      });

      if (error) throw error;

      // Sync dedicated 'blogs' table for non-automated manual posts
      if (Array.isArray(sanitizedPayload.posts)) {
        for (const post of sanitizedPayload.posts) {
          if (!post || typeof post !== 'object' || (!post.slug && !post.title)) continue;
          const rawContent = String(post.body || post.content || post.excerpt || post.summary || '');
          // Skip metadata-only stubs that don't carry full body content (prevent clobbering DB content)
          if (!rawContent || (post._metadata_only && !post.body && !post.content)) continue;
          const blogRecord = {
            title: String(post.title || '').slice(0, 300),
            slug: post.slug ? String(post.slug).slice(0, 200) : null,
            category: String(post.category || 'Tech Updates').slice(0, 100),
            cover_image: post.image ? String(post.image).slice(0, 500) : null,
            excerpt: String(post.excerpt || post.summary || '').slice(0, 1000),
            content: rawContent,
            read_time: post.read_time ? String(post.read_time).slice(0, 40) : null,
            blog_type: post.blog_type === 'personal' || post.preferred_section === 0 ? 'personal' : 'tech',
            preferred_section: typeof post.preferred_section === 'number' ? post.preferred_section : (post.blog_type === 'personal' ? 0 : 1),
            is_published: post.is_published !== false,
            updated_at: new Date().toISOString()
          };
          if (post.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(post.id)) {
            blogRecord.id = post.id;
          }
          if (blogRecord.slug) {
            await supabase.from('blogs').upsert(blogRecord, { onConflict: 'slug' });
          }
        }
      }

      return res.status(200).json({ success: true, message: 'Content synced live to Supabase.' });
    } catch (err) {
      console.error('[api/content POST]', err);
      return res.status(500).json({ error: 'Failed to sync site content.' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed.' });
};
