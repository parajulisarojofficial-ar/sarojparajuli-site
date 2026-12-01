require('dotenv').config();
if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.disable('x-powered-by');
const PORT = process.env.PORT || 3000;

// Supabase & Auth Configuration (Fail-closed when ADMIN_SECRET_KEY is unset)
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'sb_publishable_I3_EYP6XFV1gqUC1x4r55w_q4aeYwgn';
const ADMIN_SECRET_KEY = process.env.ADMIN_SECRET_KEY || '';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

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

function sanitizeText(val) {
  if (typeof val !== 'string') return '';
  return val.replace(CONTROL_CHARS_REGEX, '').trim();
}

function sanitizePublicContact(contact) {
  if (!contact || typeof contact !== 'string') return null;
  const trimmed = contact.trim();
  if (!trimmed) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  if (/^\+?\d[\d\s().-]{6,}$/.test(trimmed)) return null;
  return trimmed;
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Security & Optimization Middleware (Aligned with vercel.json)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://cdn.tailwindcss.com", "https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com", "https://static.cloudflareinsights.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdn.jsdelivr.net"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      mediaSrc: ["'self'", "https:", "blob:"],
      connectSrc: ["'self'", "https://qibqrnkvslgvgcowgabp.supabase.co", "wss://qibqrnkvslgvgcowgabp.supabase.co", "https://cloudflareinsights.com", "https://cdn.jsdelivr.net"],
      frameSrc: ["'self'", "https://www.youtube.com", "https://www.youtube-nocookie.com"],
      frameAncestors: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: null
    }
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()');
  res.setHeader('X-XSS-Protection', '0');
  next();
});

app.use(compression());

const allowedOrigins = new Set([
  'https://sarojparajuli.com.np',
  'https://www.sarojparajuli.com.np',
  'https://sarojparajuli-site.vercel.app'
]);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.has(origin) ||
      /^http:\/\/localhost(:\d+)?$/.test(origin) ||
      /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'x-admin-key']
}));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Rate Limiters
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again later.' }
});

const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages submitted from this IP, please try again in an hour.' }
});

const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many admin authentication attempts. Please try again later.' }
});

app.use('/api/', generalLimiter);
app.use('/api/', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  next();
});

// ----------------------------------------------------------------------------
// API ROUTES
// ----------------------------------------------------------------------------

// 1. Health & Connection Monitor
app.get('/api/health', async (req, res) => {
  let supabaseStatus = 'disconnected';
  try {
    const { error } = await supabase.from('site_content').select('id').limit(1);
    if (!error) supabaseStatus = 'connected';
  } catch (e) {
    supabaseStatus = 'error';
  }

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    supabase: supabaseStatus,
    domain: 'sarojparajuli.com.np'
  });
});

// 2. Get Site Content
app.get('/api/content', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('site_content')
      .select('payload')
      .eq('id', 'main')
      .maybeSingle();

    if (!error && data && data.payload) {
      return res.json({ source: 'supabase', data: data.payload });
    }

    const localPath = path.join(__dirname, 'data', 'default_content.json');
    if (fs.existsSync(localPath)) {
      const localData = JSON.parse(fs.readFileSync(localPath, 'utf8'));
      return res.json({ source: 'local_fallback', data: localData });
    }

    return res.status(404).json({ error: 'Content not found.' });
  } catch (err) {
    console.error('[server /api/content GET]', err);
    return res.status(500).json({ error: 'Unable to load site content.' });
  }
});

// 3. Save / Update Site Content (Protected strictly via x-admin-key header)
app.post('/api/content', adminLimiter, async (req, res) => {
  if (!ADMIN_SECRET_KEY) {
    return res.status(500).json({ error: 'Admin authentication is not configured on the server.' });
  }

  const adminKey = req.headers['x-admin-key'];
  if (!adminKey || typeof adminKey !== 'string' || !safeCompare(adminKey, ADMIN_SECRET_KEY)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid admin credentials.' });
  }

  if (req.body && req.body.action === 'verify') {
    return res.json({ success: true, message: 'Authentication verified.' });
  }

  const { payload } = req.body || {};
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ error: 'Invalid payload format.' });
  }

  if (JSON.stringify(payload).length > 2000000) {
    return res.status(413).json({ error: 'Payload exceeds maximum limit (2MB).' });
  }

  try {
    const { error } = await supabase.from('site_content').upsert({
      id: 'main',
      payload: payload,
      updated_at: new Date().toISOString()
    });

    if (error) throw error;

    if (Array.isArray(payload.posts)) {
      for (const post of payload.posts) {
        if (!post || typeof post !== 'object' || (!post.slug && !post.title)) continue;
        const blogRecord = {
          title: String(post.title || '').slice(0, 300),
          slug: post.slug ? String(post.slug).slice(0, 200) : null,
          category: String(post.category || 'Tech Updates').slice(0, 100),
          cover_image: post.image ? String(post.image).slice(0, 500) : null,
          excerpt: String(post.excerpt || post.summary || '').slice(0, 1000),
          content: String(post.body || post.content || post.excerpt || post.summary || ''),
          blog_type: post.blog_type === 'personal' || post.preferred_section === 0 ? 'personal' : 'tech',
          preferred_section: typeof post.preferred_section === 'number' ? post.preferred_section : (post.blog_type === 'personal' ? 0 : 1),
          is_published: post.is_published !== false,
          updated_at: new Date().toISOString()
        };
        if (post.id && UUID_REGEX.test(post.id)) {
          blogRecord.id = post.id;
        }
        if (blogRecord.slug) {
          await supabase.from('blogs').upsert(blogRecord, { onConflict: 'slug' });
        }
      }
    }

    try {
      const localPath = path.join(__dirname, 'data', 'default_content.json');
      fs.writeFileSync(localPath, JSON.stringify(payload, null, 2), 'utf8');
    } catch (fsErr) {
      console.warn('Could not write local data backup:', fsErr.message);
    }

    return res.json({ success: true, message: 'Content synced live to Supabase & local backup.' });
  } catch (err) {
    console.error('[server /api/content POST]', err);
    return res.status(500).json({ error: 'Failed to update site content.' });
  }
});

// 4. Get Guestbook Messages (Masks PII unless admin-authenticated)
app.get('/api/guestbook', async (req, res) => {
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

    return res.json({ success: true, messages });
  } catch (err) {
    console.error('[server /api/guestbook GET]', err);
    return res.status(500).json({ error: 'Unable to load guestbook messages.' });
  }
});

// 5. Submit Guestbook Message (With anti-spam honeypot & strict validation)
app.post('/api/guestbook', contactLimiter, async (req, res) => {
  const { sender_name, sender_contact, message, website_hp } = req.body || {};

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

    return res.json({ success: true, message: 'Thank you. Your note has been published.', entry: safeEntry });
  } catch (err) {
    console.error('[server /api/guestbook POST]', err);
    return res.status(500).json({ error: 'Unable to publish note right now.' });
  }
});

// 6. Delete Guestbook Message (Protected Admin Operation)
async function handleDeleteGuestbook(req, res) {
  if (!ADMIN_SECRET_KEY) {
    return res.status(500).json({ error: 'Admin authentication is not configured on the server.' });
  }

  const adminKey = req.headers['x-admin-key'];
  if (!adminKey || typeof adminKey !== 'string' || !safeCompare(adminKey, ADMIN_SECRET_KEY)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid admin credentials.' });
  }

  const id = req.params.id || req.query.id || (req.body && req.body.id);
  if (!id || typeof id !== 'string' || !UUID_REGEX.test(id)) {
    return res.status(400).json({ error: 'Missing or invalid message ID format.' });
  }

  try {
    const { error } = await supabase
      .from('guestbook_messages')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return res.json({ success: true, message: 'Message deleted successfully.' });
  } catch (err) {
    console.error('[server /api/guestbook DELETE]', err);
    return res.status(500).json({ error: 'Unable to delete message.' });
  }
}

app.delete('/api/guestbook/:id', adminLimiter, handleDeleteGuestbook);
app.delete('/api/guestbook', adminLimiter, handleDeleteGuestbook);

// 7. Super Typist Tutor Auth & Cloud Progress Endpoints (Shared Vercel Handlers)
const typingAuthHandler = require('./api/typing-auth');
const typingProgressHandler = require('./api/typing-progress');
const blogPageHandler = require('./api/blog-page');
const sitemapHandler = require('./api/sitemap');
const rssHandler = require('./api/rss');
app.all('/api/typing-auth', (req, res) => typingAuthHandler(req, res));
app.all('/api/typing-progress', (req, res) => typingProgressHandler(req, res));
app.all('/api/digest-admin', adminLimiter, (req, res) => {
  const digestAdminHandler = require('./api/digest-admin');
  return digestAdminHandler(req, res);
});

// ----------------------------------------------------------------------------
// EXPLICIT ALLOWLISTED STATIC ASSETS & PAGE ROUTING (Never expose project root)
// ----------------------------------------------------------------------------
const staticOpts = { dotfiles: 'deny', index: false };
app.use('/assets', express.static(path.join(__dirname, 'assets'), { ...staticOpts, maxAge: '7d' }));
app.use('/blogs', express.static(path.join(__dirname, 'blogs'), {
  ...staticOpts,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
  }
}));
app.use('/css', express.static(path.join(__dirname, 'css'), { ...staticOpts, maxAge: 0 }));
app.use('/js', express.static(path.join(__dirname, 'js'), { ...staticOpts, maxAge: 0 }));

app.get('/data/default_content.json', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'data', 'default_content.json'));
});

app.get('/robots.txt', (req, res) => res.sendFile(path.join(__dirname, 'robots.txt')));
app.get('/sitemap.xml', (req, res) => sitemapHandler(req, res));
app.get(['/rss.xml', '/feed.xml'], (req, res) => rssHandler(req, res));

app.get(['/admin', '/admin.html'], (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.sendFile(path.join(__dirname, 'admin.html'));
});

app.get(['/typing-tutor', '/typing-tutor.html'], (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'typing-tutor.html'));
});

app.get('/home', (req, res) => res.redirect(301, '/'));

app.get('/blogs/:slug', (req, res) => {
  req.query = { ...(req.query || {}), slug: req.params.slug };
  return blogPageHandler(req, res);
});

app.get(['/', '/index.html', '/about', '/blogs', '/music', '/career', '/extras', '/extras/typing-tutor', '/contact'], (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((req, res) => {
  res.status(404).send('Not Found');
});

app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`Saroj Parajuli Website running on port ${PORT}`);
  console.log(`Public URL   : http://localhost:${PORT}`);
  console.log(`Admin Studio : http://localhost:${PORT}/admin`);
  console.log(`Supabase     : ${SUPABASE_URL}`);
  console.log(`====================================================`);
});
