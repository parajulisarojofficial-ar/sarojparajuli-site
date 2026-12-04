#!/usr/bin/env node
/**
 * ============================================================================
 * Dedicated Post-Upload SEO & GEO Manager CLI — sarojparajuli.com.np
 * ============================================================================
 * Usage:
 *   node scripts/post-upload-seo.js <slug> [--dry-run] [--skip-live] [--json]
 *   node scripts/post-upload-seo.js <path/to/bundle.json> [--dry-run] [--skip-live] [--json]
 *   node scripts/post-upload-seo.js <slug> --bundle <path/to/bundle.json> [--dry-run] [--skip-live]
 *
 * Responsibilities:
 *   1. Load blog metadata from Supabase (or a local JSON bundle).
 *   2. Audit on-page 2026 SEO & GEO quality (seo_title, excerpt, tags, faqs,
 *      tldr, cover_image / OG card, internal links).
 *   3. Verify live production endpoints (/blogs/<slug>, /og/<slug>.png magic
 *      bytes + CORP cross-origin, /sitemap.xml, /news-sitemap.xml, /llms.txt,
 *      /blogs/archive) and parse live JSON-LD @graph (Article/NewsArticle/
 *      BlogPosting + BreadcrumbList + FAQPage).
 *   4. Dispatch IndexNow ping across the post and discovery endpoints
 *      (skipped in --dry-run or --skip-live mode).
 *   5. Output a clean structured SEO Audit Summary ready for completion emails.
 * ============================================================================
 */

'use strict';

if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}

const fs = require('fs');
const path = require('path');

try {
  require('dotenv').config({ path: path.resolve(process.cwd(), '.env.local') });
  require('dotenv').config({ path: path.resolve(process.cwd(), '.env') });
} catch (e) {}

let createClient = null;
try {
  ({ createClient } = require('@supabase/supabase-js'));
} catch (e) {
  createClient = null;
}
const { pingIndexNow } = require('../api/_lib/daily-tech-digest/notify');

const SITE_ORIGIN = (process.env.SITE_ORIGIN || 'https://sarojparajuli.com.np').replace(/\/+$/, '');
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_I3_EYP6XFV1gqUC1x4r55w_q4aeYwgn';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ARTICLE_TYPES = new Set(['Article', 'NewsArticle', 'BlogPosting']);

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    target: '',
    bundlePath: '',
    dryRun: false,
    skipLive: false,
    json: false,
    help: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--skip-live') {
      opts.skipLive = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--bundle' && args[i + 1]) {
      opts.bundlePath = args[++i];
    } else if (arg.startsWith('--bundle=')) {
      opts.bundlePath = arg.slice('--bundle='.length);
    } else if (!arg.startsWith('--') && !opts.target) {
      opts.target = arg;
    }
  }

  if (!opts.bundlePath && opts.target && /\.json$/i.test(opts.target)) {
    opts.bundlePath = opts.target;
  }

  return opts;
}

function parseEditorialMeta(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }
  return typeof raw === 'object' ? raw : {};
}

function normalizeBlogRecord(raw, fallbackSlug = '') {
  const meta = parseEditorialMeta(raw.editorial_meta);
  const rawFaqs = Array.isArray(meta.faqs)
    ? meta.faqs
    : Array.isArray(raw.faqs)
      ? raw.faqs
      : [];
  const faqs = rawFaqs
    .map((f) => ({
      question: String((f && (f.question || f.q)) || '').trim(),
      answer: String((f && (f.answer || f.a)) || '').trim()
    }))
    .filter((f) => f.question && f.answer);

  const rawTldr = meta.tldr !== undefined ? meta.tldr : raw.tldr;
  const tldr = Array.isArray(rawTldr)
    ? rawTldr.map((b) => String(b || '').trim()).filter(Boolean)
    : typeof rawTldr === 'string' && rawTldr.trim()
      ? [rawTldr.trim()]
      : [];

  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => String(t || '').trim()).filter(Boolean)
    : typeof raw.tags === 'string'
      ? raw.tags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

  const title = String(raw.title || '').trim();
  const slug = String(
    raw.slug ||
    fallbackSlug ||
    title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  ).trim();
  const seoTitle = String(meta.seo_title || raw.seo_title || title || '').trim();

  return {
    slug,
    title,
    seo_title: seoTitle,
    excerpt: String(raw.excerpt || '').replace(/\s+/g, ' ').trim(),
    category: String(raw.category || '').trim(),
    post_kind: String(raw.post_kind || 'article').trim(),
    cover_image: raw.cover_image ? String(raw.cover_image).trim() : '',
    content: String(raw.content_markdown || raw.content || raw.safe_html || raw.markdown || raw.html || ''),
    tags,
    faqs,
    tldr,
    sources: Array.isArray(raw.sources) ? raw.sources : [],
    digest_date: raw.digest_date || null,
    created_at: raw.created_at || null,
    updated_at: raw.updated_at || null,
    is_published: raw.is_published !== undefined ? Boolean(raw.is_published) : true
  };
}

async function loadBlogFromSupabase(slug) {
  if (createClient) {
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
    const { data, error } = await supabase
      .from('blogs')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();

    if (error) {
      throw new Error(`Supabase query failed: ${error.message}`);
    }
    if (!data) {
      throw new Error(`Blog not found in Supabase for slug "${slug}"`);
    }
    return normalizeBlogRecord(data, slug);
  }

  // Zero-dependency PostgREST fallback when @supabase/supabase-js is not installed
  const restUrl = `${SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/blogs?select=*&slug=eq.${encodeURIComponent(slug)}&limit=1`;
  const resp = await fetchWithTimeout(restUrl, 15000, {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    Accept: 'application/json'
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`Supabase REST query failed (HTTP ${resp.status}): ${body.slice(0, 200)}`);
  }
  const rows = await resp.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`Blog not found in Supabase for slug "${slug}"`);
  }
  return normalizeBlogRecord(rows[0], slug);
}

function loadBlogFromBundle(bundlePath, fallbackSlug = '') {
  const resolved = path.resolve(process.cwd(), bundlePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Local bundle not found: ${resolved}`);
  }
  const raw = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  const blog = normalizeBlogRecord(raw, fallbackSlug);
  if (!blog.slug) {
    throw new Error(`Bundle ${resolved} is missing a "slug" field`);
  }
  return blog;
}

function countInternalLinks(content) {
  const text = String(content || '');
  const matches = new Set();

  // Markdown links: [label](/path) or [label](https://sarojparajuli.com.np/...)
  const mdRegex = /\[[^\]]+\]\(([^)\s]+)\)/g;
  let m;
  while ((m = mdRegex.exec(text)) !== null) {
    const href = m[1];
    if (/^\/(?!\/)/.test(href) || /^https?:\/\/(www\.)?sarojparajuli\.com\.np(\/|$)/i.test(href)) {
      matches.add(href);
    }
  }

  // HTML links: href="/path" or href="https://sarojparajuli.com.np/..."
  const htmlRegex = /href=["']([^"']+)["']/gi;
  while ((m = htmlRegex.exec(text)) !== null) {
    const href = m[1];
    if (/^\/(?!\/)/.test(href) || /^https?:\/\/(www\.)?sarojparajuli\.com\.np(\/|$)/i.test(href)) {
      matches.add(href);
    }
  }

  return Array.from(matches);
}

function auditBlogSeo(blog) {
  const checks = [];
  const add = (name, status, detail) => checks.push({ group: 'on-page', name, status, detail });

  // 1. seo_title length (target: 50-65 chars)
  const titleLen = blog.seo_title.length;
  if (titleLen >= 50 && titleLen <= 65) {
    add('seo_title', 'pass', `${titleLen} chars (optimal 50–65): "${blog.seo_title}"`);
  } else if (titleLen >= 40 && titleLen <= 75) {
    add('seo_title', 'warn', `${titleLen} chars (target 50–65): "${blog.seo_title}"`);
  } else {
    add('seo_title', 'fail', `${titleLen} chars (target 50–65): "${blog.seo_title || '(missing)'}"`);
  }

  // 2. excerpt length (target: 120-165 chars)
  const excerptLen = blog.excerpt.length;
  if (excerptLen >= 120 && excerptLen <= 165) {
    add('excerpt', 'pass', `${excerptLen} chars (optimal 120–165)`);
  } else if (excerptLen >= 90 && excerptLen <= 220) {
    add('excerpt', 'warn', `${excerptLen} chars (target 120–165)`);
  } else {
    add('excerpt', 'fail', `${excerptLen} chars (target 120–165)`);
  }

  // 3. tags (>= 3)
  if (blog.tags.length >= 3) {
    add('tags', 'pass', `${blog.tags.length} tags (${blog.tags.slice(0, 6).join(', ')})`);
  } else if (blog.tags.length > 0) {
    add('tags', 'warn', `Only ${blog.tags.length} tag(s); recommend >= 3`);
  } else {
    add('tags', 'fail', 'No tags set; recommend >= 3');
  }

  // 4. faqs (>= 2)
  if (blog.faqs.length >= 2) {
    add('faqs', 'pass', `${blog.faqs.length} valid FAQ(s) for FAQPage JSON-LD`);
  } else if (blog.faqs.length === 1) {
    add('faqs', 'warn', 'Only 1 FAQ; recommend >= 2 for richer FAQPage schema');
  } else {
    add('faqs', 'fail', 'No FAQs found in editorial_meta.faqs (recommend >= 2)');
  }

  // 5. tldr
  if (blog.tldr.length >= 2) {
    add('tldr', 'pass', `${blog.tldr.length} TL;DR bullet(s) present for GEO / llms-full.txt`);
  } else if (blog.tldr.length === 1) {
    add('tldr', 'warn', 'Only 1 TL;DR bullet; recommend 2–3 concise bullets');
  } else {
    add('tldr', 'fail', 'Missing editorial_meta.tldr executive summary');
  }

  // 6. cover_image or auto /og/<slug>.png
  if (blog.cover_image) {
    const validCover = /^https?:\/\//i.test(blog.cover_image) || /^\/(?!\/)/.test(blog.cover_image);
    add(
      'og_cover_image',
      validCover ? 'pass' : 'fail',
      validCover
        ? `Custom cover_image configured: ${blog.cover_image}`
        : `Invalid cover_image URL: ${blog.cover_image}`
    );
  } else {
    add('og_cover_image', 'pass', `Auto 1200x630 OG card: ${SITE_ORIGIN}/og/${encodeURIComponent(blog.slug)}.png`);
  }

  // 7. internal links
  const internalLinks = countInternalLinks(blog.content);
  if (internalLinks.length >= 1) {
    add('internal_links', 'pass', `${internalLinks.length} internal link(s) in content`);
  } else {
    add('internal_links', 'warn', '0 internal links in body content (SSR adds related cards + /blogs/archive, but 1–3 contextual links help)');
  }

  return checks;
}

async function fetchWithTimeout(url, timeoutMs = 15000, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'SarojParajuli-PostUploadSEO/2026 (+https://sarojparajuli.com.np)',
        ...extraHeaders
      }
    });
  } finally {
    clearTimeout(timer);
  }
}

function extractJsonLdBlocks(html) {
  const blocks = [];
  const regex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const raw = match[1].trim();
    if (!raw) continue;
    try {
      blocks.push(JSON.parse(raw));
    } catch (err) {
      blocks.push({ __parseError: err.message });
    }
  }
  return blocks;
}

function collectGraphNodes(jsonLdBlocks) {
  const nodes = [];
  for (const block of jsonLdBlocks) {
    if (!block || block.__parseError) continue;
    if (Array.isArray(block['@graph'])) {
      nodes.push(...block['@graph']);
    } else if (Array.isArray(block)) {
      nodes.push(...block);
    } else {
      nodes.push(block);
    }
  }
  return nodes;
}

function nodeHasType(node, allowedTypes) {
  if (!node || !node['@type']) return false;
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
  return types.some((t) => allowedTypes.has(String(t)));
}

async function verifyLiveSeo(blog) {
  const checks = [];
  const add = (name, status, detail) => checks.push({ group: 'live', name, status, detail });

  const encodedSlug = encodeURIComponent(blog.slug);
  const postUrl = `${SITE_ORIGIN}/blogs/${encodedSlug}`;
  const ogUrl = `${SITE_ORIGIN}/og/${encodedSlug}.png`;
  const sitemapUrl = `${SITE_ORIGIN}/sitemap.xml`;
  const newsSitemapUrl = `${SITE_ORIGIN}/news-sitemap.xml`;
  const llmsUrl = `${SITE_ORIGIN}/llms.txt`;
  const archiveUrl = `${SITE_ORIGIN}/blogs/archive`;

  // 1. Live blog HTML + JSON-LD @graph
  try {
    const resp = await fetchWithTimeout(postUrl);
    const html = await resp.text();
    if (resp.status !== 200) {
      add('live_post_page', 'fail', `HTTP ${resp.status} at ${postUrl}`);
    } else {
      const hasCanonical = new RegExp(`<link[^>]+rel=["']canonical["'][^>]+href=["']${postUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`, 'i').test(html);
      add(
        'live_post_page',
        hasCanonical ? 'pass' : 'warn',
        hasCanonical ? `HTTP 200 + canonical verified (${postUrl})` : `HTTP 200, but canonical tag did not match ${postUrl}`
      );

      const blocks = extractJsonLdBlocks(html);
      const parseErrors = blocks.filter((b) => b && b.__parseError);
      if (blocks.length === 0 || parseErrors.length > 0) {
        add(
          'live_jsonld_graph',
          'fail',
          parseErrors.length > 0
            ? `Invalid JSON-LD: ${parseErrors[0].__parseError}`
            : 'No application/ld+json script found'
        );
      } else {
        const nodes = collectGraphNodes(blocks);
        const articleNode = nodes.find((n) => nodeHasType(n, ARTICLE_TYPES));
        const hasBreadcrumb = nodes.some((n) => nodeHasType(n, new Set(['BreadcrumbList'])));
        const hasFaq = nodes.some((n) => nodeHasType(n, new Set(['FAQPage'])));
        const expectsFaq = blog.faqs.length > 0;

        const missing = [];
        if (!articleNode) missing.push('Article/NewsArticle/BlogPosting');
        if (!hasBreadcrumb) missing.push('BreadcrumbList');
        if (expectsFaq && !hasFaq) missing.push('FAQPage');

        if (missing.length === 0) {
          const foundTypes = [
            articleNode['@type'],
            'BreadcrumbList',
            hasFaq ? 'FAQPage' : null
          ].filter(Boolean);
          add('live_jsonld_graph', 'pass', `@graph verified: ${foundTypes.join(' + ')}`);
        } else {
          add('live_jsonld_graph', 'fail', `Missing JSON-LD @graph node(s): ${missing.join(', ')}`);
        }
      }
    }
  } catch (err) {
    add('live_post_page', 'fail', `Fetch error for ${postUrl}: ${err.message}`);
  }

  // 2. Live OG PNG card: magic bytes + Cross-Origin-Resource-Policy: cross-origin
  try {
    const resp = await fetchWithTimeout(ogUrl);
    const buf = Buffer.from(await resp.arrayBuffer());
    const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
    const corp = String(resp.headers.get('cross-origin-resource-policy') || '').toLowerCase();
    const isPngMagic = buf.length >= 8 && buf.subarray(0, 8).equals(PNG_MAGIC);

    if (resp.status === 200 && contentType.includes('image/png') && isPngMagic && corp === 'cross-origin') {
      add('live_og_image', 'pass', `HTTP 200, valid PNG (${buf.length} bytes), CORP: cross-origin`);
    } else {
      const issues = [];
      if (resp.status !== 200) issues.push(`HTTP ${resp.status}`);
      if (!contentType.includes('image/png')) issues.push(`Content-Type=${contentType || 'missing'}`);
      if (!isPngMagic) issues.push('invalid PNG magic bytes');
      if (corp !== 'cross-origin') issues.push(`CORP=${corp || 'missing'} (expected cross-origin)`);
      add('live_og_image', 'fail', `${ogUrl}: ${issues.join('; ')}`);
    }
  } catch (err) {
    add('live_og_image', 'fail', `Fetch error for ${ogUrl}: ${err.message}`);
  }

  // 3. Live sitemap.xml
  try {
    const resp = await fetchWithTimeout(sitemapUrl);
    const xml = await resp.text();
    const hasPost = xml.includes(postUrl);
    const hasDeprecatedTitle = /<image:title>/i.test(xml);

    if (resp.status === 200 && hasPost && !hasDeprecatedTitle) {
      add('live_sitemap', 'pass', `HTTP 200, post indexed, no deprecated <image:title>`);
    } else {
      const issues = [];
      if (resp.status !== 200) issues.push(`HTTP ${resp.status}`);
      if (!hasPost) issues.push(`post URL missing from sitemap.xml`);
      if (hasDeprecatedTitle) issues.push('deprecated <image:title> tag detected');
      add('live_sitemap', 'fail', issues.join('; '));
    }
  } catch (err) {
    add('live_sitemap', 'fail', `Fetch error for ${sitemapUrl}: ${err.message}`);
  }

  // 4. Live news-sitemap.xml
  try {
    const resp = await fetchWithTimeout(newsSitemapUrl);
    const xml = await resp.text();
    const hasPost = xml.includes(postUrl);
    const hasDeprecatedKeywords = /<news:keywords>/i.test(xml);
    const createdMs = blog.created_at ? new Date(blog.created_at).getTime() : NaN;
    const within72h = !Number.isNaN(createdMs) && Date.now() - createdMs <= 72 * 60 * 60 * 1000;

    if (resp.status !== 200 || hasDeprecatedKeywords) {
      const issues = [];
      if (resp.status !== 200) issues.push(`HTTP ${resp.status}`);
      if (hasDeprecatedKeywords) issues.push('deprecated <news:keywords> tag detected');
      add('live_news_sitemap', 'fail', issues.join('; '));
    } else if (hasPost) {
      add('live_news_sitemap', 'pass', 'HTTP 200, post listed, strict 2026 spec (no <news:keywords>)');
    } else if (within72h) {
      add('live_news_sitemap', 'fail', 'Post published within 72h but missing from news-sitemap.xml');
    } else {
      add('live_news_sitemap', 'warn', 'HTTP 200 & spec valid; post is older than 72h window so not listed');
    }
  } catch (err) {
    add('live_news_sitemap', 'fail', `Fetch error for ${newsSitemapUrl}: ${err.message}`);
  }

  // 5. Live llms.txt
  try {
    const resp = await fetchWithTimeout(llmsUrl);
    const text = await resp.text();
    const hasPost = text.includes(`/blogs/${encodedSlug}`) || text.includes(postUrl);
    if (resp.status === 200 && hasPost) {
      add('live_llms_txt', 'pass', 'HTTP 200, post listed in /llms.txt');
    } else {
      add(
        'live_llms_txt',
        resp.status === 200 ? 'warn' : 'fail',
        resp.status === 200 ? 'HTTP 200, but post not found in /llms.txt' : `HTTP ${resp.status} at ${llmsUrl}`
      );
    }
  } catch (err) {
    add('live_llms_txt', 'fail', `Fetch error for ${llmsUrl}: ${err.message}`);
  }

  // 6. Live /blogs/archive
  try {
    const resp = await fetchWithTimeout(archiveUrl);
    const html = await resp.text();
    const hasPost = html.includes(`/blogs/${encodedSlug}`) || html.includes(postUrl);
    if (resp.status === 200 && hasPost) {
      add('live_blogs_archive', 'pass', 'HTTP 200, post listed in /blogs/archive');
    } else {
      add(
        'live_blogs_archive',
        'fail',
        resp.status === 200 ? 'HTTP 200, but post not found in /blogs/archive' : `HTTP ${resp.status} at ${archiveUrl}`
      );
    }
  } catch (err) {
    add('live_blogs_archive', 'fail', `Fetch error for ${archiveUrl}: ${err.message}`);
  }

  return checks;
}

function summarizeReport({ blog, source, checks, indexNow, dryRun, skipLive }) {
  const counts = { pass: 0, warn: 0, fail: 0 };
  for (const c of checks) {
    if (counts[c.status] !== undefined) counts[c.status]++;
  }
  const total = checks.length || 1;
  const score = Math.round(((counts.pass + counts.warn * 0.5) / total) * 100);
  const verdict = counts.fail === 0 ? (counts.warn === 0 ? 'PASS' : 'PASS WITH WARNINGS') : 'FAIL';

  return {
    slug: blog.slug,
    title: blog.title,
    post_kind: blog.post_kind,
    url: `${SITE_ORIGIN}/blogs/${encodeURIComponent(blog.slug)}`,
    og_image: blog.cover_image || `${SITE_ORIGIN}/og/${encodeURIComponent(blog.slug)}.png`,
    source,
    dry_run: dryRun,
    skip_live: skipLive,
    verdict,
    score,
    counts,
    indexnow: indexNow,
    checks
  };
}

function formatHumanSummary(report) {
  const badge = (s) => (s === 'pass' ? '[PASS]' : s === 'warn' ? '[WARN]' : '[FAIL]');
  const lines = [
    '====================================================================',
    `SEO & GEO Audit Summary — ${report.verdict} (${report.score}/100)`,
    '====================================================================',
    `Post      : ${report.title || report.slug}`,
    `Slug      : ${report.slug} (${report.post_kind})`,
    `URL       : ${report.url}`,
    `OG Image  : ${report.og_image}`,
    `Source    : ${report.source}`,
    `Score     : ${report.counts.pass} pass | ${report.counts.warn} warn | ${report.counts.fail} fail`,
    `IndexNow  : ${report.indexnow.skipped ? `skipped (${report.indexnow.reason})` : report.indexnow.ok ? `dispatched (HTTP ${report.indexnow.status})` : `failed (${report.indexnow.error || `HTTP ${report.indexnow.status}`})`}`,
    '--------------------------------------------------------------------'
  ];

  for (const c of report.checks) {
    lines.push(`${badge(c.status)} [${c.group}] ${c.name}: ${c.detail}`);
  }

  lines.push('====================================================================');
  return lines.join('\n');
}

async function runPostUploadSeo(opts) {
  let blog;
  let source;

  if (opts.bundlePath) {
    blog = loadBlogFromBundle(opts.bundlePath, opts.target && !/\.json$/i.test(opts.target) ? opts.target : '');
    source = `bundle:${opts.bundlePath}`;
  } else {
    blog = await loadBlogFromSupabase(opts.target);
    source = 'supabase:blogs';
  }

  const checks = auditBlogSeo(blog);

  if (!opts.skipLive) {
    const liveChecks = await verifyLiveSeo(blog);
    checks.push(...liveChecks);
  }

  let indexNow;
  if (opts.dryRun) {
    indexNow = { skipped: true, reason: 'dry-run' };
  } else if (opts.skipLive) {
    indexNow = { skipped: true, reason: 'skip-live' };
  } else {
    indexNow = await pingIndexNow(blog.slug);
    checks.push({
      group: 'indexnow',
      name: 'indexnow_ping',
      status: indexNow && indexNow.ok ? 'pass' : 'warn',
      detail: indexNow && indexNow.ok
        ? `Dispatched to IndexNow (HTTP ${indexNow.status})`
        : `IndexNow ping did not confirm 200 (${(indexNow && (indexNow.error || indexNow.status)) || 'unknown'})`
    });
  }

  return summarizeReport({
    blog,
    source,
    checks,
    indexNow,
    dryRun: opts.dryRun,
    skipLive: opts.skipLive
  });
}

async function main() {
  const opts = parseArgs(process.argv);
  if (opts.help || (!opts.target && !opts.bundlePath)) {
    console.log('Usage: node scripts/post-upload-seo.js <slug|bundle.json> [--bundle <path>] [--dry-run] [--skip-live] [--json]');
    process.exit(opts.help ? 0 : 1);
  }

  try {
    const report = await runPostUploadSeo(opts);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(formatHumanSummary(report));
    }
    if (report.counts.fail > 0 && !opts.dryRun) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(`[post-upload-seo] Fatal error: ${err.message}`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  auditBlogSeo,
  verifyLiveSeo,
  runPostUploadSeo,
  normalizeBlogRecord,
  formatHumanSummary
};
