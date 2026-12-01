if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const { pingIndexNow } = require('./_lib/daily-tech-digest/notify');
const { runDigestPipeline } = require('./_lib/daily-tech-digest/index');
const { verifyMutationOrigin, checkRateLimit } = require('./_lib/typing-security');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ADMIN_SECRET_KEY = process.env.ADMIN_SECRET_KEY || '';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const raw =
    req.headers['x-vercel-forwarded-for'] ||
    req.headers['x-real-ip'] ||
    (typeof req.headers['x-forwarded-for'] === 'string' ? req.headers['x-forwarded-for'].split(',')[0] : '') ||
    (req.socket && req.socket.remoteAddress) ||
    'unknown';
  return String(raw).trim().slice(0, 64);
}

function isAuthRateLimited(ip) {
  const now = Date.now();
  const rec = authFailures.get(ip);
  if (!rec) return false;
  if (now - rec.firstAttempt > AUTH_WINDOW_MS) {
    authFailures.delete(ip);
    return false;
  }
  return rec.count >= MAX_AUTH_FAILURES;
}

function recordAuthFailure(ip) {
  const now = Date.now();
  const rec = authFailures.get(ip);
  if (!rec || now - rec.firstAttempt > AUTH_WINDOW_MS) {
    authFailures.set(ip, { count: 1, firstAttempt: now });
  } else {
    rec.count += 1;
  }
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

const supabase = SUPABASE_URL && SUPABASE_SERVICE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
  : null;

module.exports = async (req, res) => {
  setCorsHeaders(req, res);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');

  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'POST' && !verifyMutationOrigin(req)) {
    return res.status(403).json({ error: 'Cross-site request blocked.' });
  }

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

  if (!supabase) {
    return res.status(500).json({ error: 'SUPABASE_SERVICE_ROLE_KEY is required for digest management.' });
  }

  // GET: Fetch settings, recent runs, and recent daily digests (including drafts)
  if (req.method === 'GET') {
    try {
      const [settingsRes, runsRes, digestsRes] = await Promise.all([
        supabase.from('digest_settings').select('*').eq('id', 'main').maybeSingle(),
        supabase.from('digest_runs').select('*').order('created_at', { ascending: false }).limit(20),
        supabase
          .from('blogs')
          .select('id, title, slug, digest_date, read_time, is_published, created_at, updated_at, editorial_meta')
          .eq('post_kind', 'daily_digest')
          .order('digest_date', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false })
          .limit(30)
      ]);

      return res.status(200).json({
        success: true,
        settings: settingsRes.data || null,
        runs: runsRes.data || [],
        digests: digestsRes.data || [],
        githubDispatchConfigured: Boolean(process.env.GITHUB_DISPATCH_TOKEN)
      });
    } catch (err) {
      console.error('[api/digest-admin GET]', err);
      return res.status(500).json({ error: 'Failed to load digest automation status.' });
    }
  }

  // POST: Manage settings, publish/unpublish/delete drafts, or trigger GitHub workflow
  if (req.method === 'POST') {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const action = String(body.action || '').trim();

    try {
      if (action === 'update_settings') {
        const patch = { id: 'main', updated_at: new Date().toISOString() };
        if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
        if (typeof body.auto_publish === 'boolean') patch.auto_publish = body.auto_publish;
        if (typeof body.notify_on_success === 'boolean') patch.notify_on_success = body.notify_on_success;
        if (typeof body.notify_on_failure === 'boolean') patch.notify_on_failure = body.notify_on_failure;
        if (typeof body.notify_email === 'string') {
          const email = body.notify_email.trim().slice(0, 150);
          if (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            patch.notify_email = email || null;
          }
        }
        if (Array.isArray(body.excluded_keywords)) {
          patch.excluded_keywords = body.excluded_keywords
            .map((k) => String(k || '').trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 50);
        }

        const { data, error } = await supabase
          .from('digest_settings')
          .upsert(patch, { onConflict: 'id' })
          .select('*')
          .single();

        if (error) throw error;
        return res.status(200).json({ success: true, settings: data, message: 'Automation settings saved.' });
      }

      if (action === 'toggle_publish') {
        const id = String(body.id || '').trim();
        const isPublished = Boolean(body.is_published);
        if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'Invalid digest ID.' });

        const { data, error } = await supabase
          .from('blogs')
          .update({ is_published: isPublished, updated_at: new Date().toISOString() })
          .eq('id', id)
          .eq('post_kind', 'daily_digest')
          .select('id, slug, is_published')
          .single();

        if (error) throw error;
        if (isPublished && data && data.slug) {
          await pingIndexNow(data.slug).catch(() => {});
        }
        return res.status(200).json({
          success: true,
          digest: data,
          message: isPublished ? 'Daily briefing published live!' : 'Daily briefing unpublished (reverted to draft).'
        });
      }

      if (action === 'delete_digest') {
        const id = String(body.id || '').trim();
        if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'Invalid digest ID.' });

        const { error } = await supabase
          .from('blogs')
          .delete()
          .eq('id', id)
          .eq('post_kind', 'daily_digest');

        if (error) throw error;
        return res.status(200).json({ success: true, message: 'Daily briefing deleted.' });
      }

      if (action === 'trigger_workflow') {
        const mode = ['default', 'draft', 'publish'].includes(body.mode) ? body.mode : 'default';
        const force = Boolean(body.force);

        const result = await runDigestPipeline({
          triggerSource: 'admin_panel',
          modeOverride: mode === 'default' ? null : mode,
          force
        });

        const msg = result && result.status === 'skipped'
          ? `Skipped (${result.reason}): edition already exists or automation is paused.`
          : `Completed (${result?.status || 'ok'}): ${result?.title || result?.slug || 'Daily briefing ready'}.`;

        return res.status(200).json({
          success: true,
          result,
          message: msg
        });
      }

      return res.status(400).json({ error: 'Unknown action.' });
    } catch (err) {
      console.error('[api/digest-admin POST]', err);
      return res.status(500).json({ error: 'Unable to complete requested action right now.' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed.' });
};
