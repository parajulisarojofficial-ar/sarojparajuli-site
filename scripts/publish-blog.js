#!/usr/bin/env node
/**
 * ============================================================================
 * sarojparajuli.com.np — On-Demand Blog CLI Uploader
 * Reads a JSON bundle or Markdown/HTML+frontmatter file, validates & sanitizes
 * all fields (including Chart.js specs, images, sources, FAQs, TL;DR), runs an
 * in-memory SSR preflight render, and upserts cleanly into Supabase public.blogs.
 *
 * Usage:
 *   node scripts/publish-blog.js <path-to-bundle.json|post.md|post.html> [--dry-run] [--draft] [--post-kind=article|daily_digest]
 *
 * Stdout: Strictly structured JSON ({ ok, dry_run, id, slug, url, og_image, ... })
 *         so downstream SEO & notification scripts can chain reliably.
 * ============================================================================
 */

if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}

const fs = require('fs');
const path = require('path');
const {
  SITE_ORIGIN,
  sanitizeUrl,
  sanitizeChartSpec,
  renderBlogHtmlPage
} = require('../api/_lib/blog-renderer');

let dotenv = null;
try { dotenv = require('dotenv'); } catch (e) {}

let createClient = null;
try { ({ createClient } = require('@supabase/supabase-js')); } catch (e) {}

function loadEnvFileFallback(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

// Load .env.local then .env silently if present
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath)) {
    if (dotenv) {
      dotenv.config({ path: fullPath, override: false });
    } else {
      loadEnvFileFallback(fullPath);
    }
  }
}

const DEFAULT_SUPABASE_URL = 'https://qibqrnkvslgvgcowgabp.supabase.co';
const RESERVED_SLUGS = new Set(['blog_template', 'readme', 'archive', 'assets', 'index']);

function parseCliArgs(argv) {
  const opts = {
    inputPath: '',
    dryRun: false,
    draft: false,
    postKindOverride: ''
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--draft') {
      opts.draft = true;
    } else if (arg.startsWith('--post-kind=')) {
      opts.postKindOverride = arg.split('=')[1].trim();
    } else if (arg === '--post-kind' && argv[i + 1]) {
      opts.postKindOverride = argv[++i].trim();
    } else if (!arg.startsWith('-') && !opts.inputPath) {
      opts.inputPath = arg;
    }
  }
  return opts;
}

function getNepalIsoDate() {
  const now = new Date();
  const npt = new Date(now.getTime() + (5 * 60 + 45) * 60 * 1000);
  return npt.toISOString().slice(0, 10);
}

function toCleanSlug(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 160);
}

/**
 * Safely converts semantic HTML (safe_html) into clean Markdown while stripping
 * all dangerous tags (<script>, <style>, <iframe>, <object>, <embed>, <form>),
 * event handlers, and unsafe URLs.
 */
function safeHtmlToMarkdown(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  let s = rawHtml.replace(/\r\n/g, '\n');

  // Strip dangerous blocks entirely
  s = s.replace(/<\s*(script|style|iframe|object|embed|noscript|template|form)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  s = s.replace(/<\s*(script|style|iframe|object|embed|meta|link|base)\b[^>]*\/?>/gi, '');

  // Preserve <figure> with <img> + <figcaption>
  s = s.replace(/<figure[^>]*>([\s\S]*?)<\/figure>/gi, (_, inner) => {
    const imgMatch = inner.match(/<img\b[^>]*>/i);
    if (!imgMatch) return '';
    const imgTag = imgMatch[0];
    const srcM = imgTag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const altM = imgTag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const capM = inner.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
    const src = sanitizeUrl((srcM && (srcM[1] || srcM[2])) || '');
    if (!src || src === '#') return '';
    const alt = stripHtmlTags((altM && (altM[1] || altM[2])) || '').replace(/[\[\]]/g, '').trim();
    const cap = capM ? stripHtmlTags(capM[1]).replace(/"/g, "'").trim() : '';
    return cap ? `\n\n![${alt}](${src} "${cap}")\n\n` : `\n\n![${alt}](${src})\n\n`;
  });

  // Standalone <img>
  s = s.replace(/<img\b[^>]*>/gi, (tag) => {
    const srcM = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const altM = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const src = sanitizeUrl((srcM && (srcM[1] || srcM[2])) || '');
    if (!src || src === '#') return '';
    const alt = stripHtmlTags((altM && (altM[1] || altM[2])) || '').replace(/[\[\]]/g, '').trim();
    return `\n\n![${alt}](${src})\n\n`;
  });

  // Code blocks
  s = s.replace(/<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_, code) => {
    return `\n\n\`\`\`\n${decodeBasicEntities(code).trim()}\n\`\`\`\n\n`;
  });

  // Headings
  s = s.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, t) => `\n\n## ${stripHtmlTags(t).trim()}\n\n`);
  s = s.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, t) => `\n\n## ${stripHtmlTags(t).trim()}\n\n`);
  s = s.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, t) => `\n\n### ${stripHtmlTags(t).trim()}\n\n`);
  s = s.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, (_, t) => `\n\n#### ${stripHtmlTags(t).trim()}\n\n`);

  // Blockquotes
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, t) => {
    const lines = stripHtmlTags(t).trim().split('\n').map((l) => `> ${l.trim()}`).join('\n');
    return `\n\n${lines}\n\n`;
  });

  // Links
  s = s.replace(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi, (_, h1, h2, label) => {
    const href = sanitizeUrl(h1 || h2 || '');
    const cleanLabel = stripHtmlTags(label).trim();
    if (!href || href === '#') return cleanLabel;
    return `[${cleanLabel || href}](${href})`;
  });

  // Inline formatting
  s = s.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
  s = s.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, c) => `\`${decodeBasicEntities(c).trim()}\``);

  // Lists
  s = s.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, item) => `\n- ${stripHtmlTags(item).trim()}`);
  s = s.replace(/<\/?(ul|ol)[^>]*>/gi, '\n');

  // Paragraphs & breaks
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<hr\s*\/?>/gi, '\n\n---\n\n');
  s = s.replace(/<\/p>/gi, '\n\n');
  s = s.replace(/<p[^>]*>/gi, '');

  // Strip any remaining HTML tags
  s = stripHtmlTags(s);
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

function decodeBasicEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripHtmlTags(str) {
  return decodeBasicEntities(String(str || '').replace(/<[^>]+>/g, ''));
}

function parseFrontmatterDocument(rawText, isHtmlFile) {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!fmMatch) {
    throw new Error('Markdown/HTML input must begin with YAML-style frontmatter delimited by --- lines.');
  }

  const metaBlock = fmMatch[1];
  const body = fmMatch[2].trim();
  const data = {};

  for (const line of metaBlock.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    let val = trimmed.slice(colonIdx + 1).trim();

    if ((val.startsWith('[') && val.endsWith(']')) || (val.startsWith('{') && val.endsWith('}'))) {
      try {
        data[key] = JSON.parse(val);
        continue;
      } catch (e) {}
    }

    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }

    if (val === 'true') data[key] = true;
    else if (val === 'false') data[key] = false;
    else if (val === 'null') data[key] = null;
    else if (/^\d+$/.test(val)) data[key] = Number(val);
    else if (key === 'tags' && val.includes(',')) {
      data[key] = val.split(',').map((t) => t.trim()).filter(Boolean);
    } else {
      data[key] = val;
    }
  }

  if (isHtmlFile) {
    data.safe_html = body;
  } else {
    data.content_markdown = body;
  }
  return data;
}

function loadBundleFile(filePath) {
  const absPath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Input file not found: ${absPath}`);
  }
  const ext = path.extname(absPath).toLowerCase();
  const raw = fs.readFileSync(absPath, 'utf8').replace(/^\uFEFF/, '');

  if (ext === '.json') {
    // Tolerate accidental ```json ... ``` wrapper from Gemini Web copy-paste
    const unwrapped = raw.trim().replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/, '');
    try {
      return JSON.parse(unwrapped);
    } catch (e) {
      throw new Error(`Invalid JSON in ${filePath}: ${e.message}`);
    }
  }

  if (ext === '.md' || ext === '.markdown' || ext === '.html' || ext === '.htm') {
    return parseFrontmatterDocument(raw, ext === '.html' || ext === '.htm');
  }

  throw new Error(`Unsupported file extension "${ext}". Use .json, .md, or .html.`);
}

function deriveExcerpt(markdown) {
  const plain = String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`>#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.slice(0, 158).trim();
}

function countInlineChartBlocks(markdown) {
  const blocks = [];
  const re = /```(?:chartjs|chart)\s*\n([\s\S]*?)```/gi;
  let m;
  let idx = 0;
  while ((m = re.exec(String(markdown || ''))) !== null) {
    idx += 1;
    const spec = sanitizeChartSpec(m[1], `inline-chart-${idx}`);
    if (!spec) {
      throw new Error(`Invalid \`\`\`chartjs block #${idx}: must be valid JSON with allowed Chart.js type and numeric data.datasets.`);
    }
    blocks.push(spec);
  }
  return blocks;
}

function buildBlogRecord(bundle, cliOpts) {
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
    throw new Error('Bundle root must be a JSON object.');
  }

  const title = String(bundle.title || '').trim();
  if (title.length < 10 || title.length > 300) {
    throw new Error(`Invalid "title": must be between 10 and 300 characters (got ${title.length}).`);
  }

  let contentMarkdown = '';
  if (typeof bundle.content_markdown === 'string' && bundle.content_markdown.trim()) {
    contentMarkdown = bundle.content_markdown.trim();
  } else if (typeof bundle.content === 'string' && bundle.content.trim()) {
    contentMarkdown = bundle.content.trim();
  } else if (typeof bundle.safe_html === 'string' && bundle.safe_html.trim()) {
    contentMarkdown = safeHtmlToMarkdown(bundle.safe_html);
  }

  if (contentMarkdown.length < 50) {
    throw new Error('Article body ("content_markdown", "content", or "safe_html") must be at least 50 characters.');
  }

  const slug = toCleanSlug(bundle.slug || title);
  if (!slug || slug.length < 3 || RESERVED_SLUGS.has(slug)) {
    throw new Error(`Invalid or reserved slug: "${slug}".`);
  }

  const postKindRaw = cliOpts.postKindOverride || bundle.post_kind || 'article';
  const postKind = postKindRaw === 'daily_digest' ? 'daily_digest' : 'article';
  const blogType = bundle.blog_type === 'personal' ? 'personal' : 'tech';
  const preferredSection =
    typeof bundle.preferred_section === 'number'
      ? (bundle.preferred_section === 0 ? 0 : 1)
      : (blogType === 'personal' ? 0 : 1);

  const category = String(
    bundle.category ||
      (postKind === 'daily_digest'
        ? 'Daily AI & Tech Top 10'
        : (preferredSection === 0 ? 'Personal' : 'AI & Tech Deep Dive'))
  ).trim().slice(0, 80);

  const excerpt = String(bundle.excerpt || deriveExcerpt(contentMarkdown))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1000);

  const tags = Array.isArray(bundle.tags)
    ? Array.from(
        new Set(
          bundle.tags
            .map((t) => String(t || '').trim().toLowerCase().replace(/^#/, '').slice(0, 40))
            .filter(Boolean)
        )
      ).slice(0, 10)
    : ['ai', 'technology'];

  // Validate inline ```chartjs blocks and bundle.charts
  const inlineCharts = countInlineChartBlocks(contentMarkdown);
  const metaCharts = [];
  if (Array.isArray(bundle.charts)) {
    bundle.charts.forEach((c, idx) => {
      const spec = sanitizeChartSpec(c, `chart-${idx + 1}`);
      if (!spec) {
        throw new Error(`Invalid charts[${idx}] specification in bundle.`);
      }
      metaCharts.push(spec);
    });
  }

  // Validate cover_image & images[]
  let coverImage = null;
  if (typeof bundle.cover_image === 'string' && bundle.cover_image.trim()) {
    const safeCover = sanitizeUrl(bundle.cover_image.trim());
    if (safeCover === '#') {
      throw new Error(`Unsafe "cover_image" URL: ${bundle.cover_image}`);
    }
    coverImage = safeCover;
  }

  const images = [];
  if (Array.isArray(bundle.images)) {
    bundle.images.slice(0, 12).forEach((img, idx) => {
      if (!img || typeof img !== 'object' || !img.url) return;
      const safeImgUrl = sanitizeUrl(String(img.url).trim());
      if (!safeImgUrl || safeImgUrl === '#') {
        throw new Error(`Unsafe URL in images[${idx}]: ${img.url}`);
      }
      images.push({
        id: img.id ? String(img.id).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) : `img-${idx + 1}`,
        url: safeImgUrl,
        alt: String(img.alt || '').trim().slice(0, 240),
        caption: String(img.caption || '').trim().slice(0, 320),
        credit: String(img.credit || '').trim().slice(0, 120)
      });
    });
  }

  // Validate verified primary sources (https?:// only, deduplicated)
  const seenSourceUrls = new Set();
  const sources = [];
  if (Array.isArray(bundle.sources)) {
    for (const src of bundle.sources) {
      if (!src || typeof src !== 'object' || !src.url) continue;
      const safeUrl = sanitizeUrl(String(src.url).trim());
      if (!/^https?:\/\//i.test(safeUrl) || seenSourceUrls.has(safeUrl)) continue;
      seenSourceUrls.add(safeUrl);
      sources.push({
        title: String(src.title || src.source || safeUrl).trim().slice(0, 240),
        url: safeUrl,
        source: src.source ? String(src.source).trim().slice(0, 80) : ''
      });
      if (sources.length >= 25) break;
    }
  }

  // Validate TL;DR & FAQs
  const tldr = Array.isArray(bundle.tldr)
    ? bundle.tldr.map((b) => String(b || '').trim().slice(0, 260)).filter(Boolean).slice(0, 5)
    : [];

  const faqs = Array.isArray(bundle.faqs)
    ? bundle.faqs
        .filter((f) => f && f.question && f.answer)
        .slice(0, 5)
        .map((f) => ({
          question: String(f.question).trim().slice(0, 200),
          answer: String(f.answer).trim().slice(0, 500)
        }))
    : [];

  const wordCount = contentMarkdown
    .replace(/```[\s\S]*?```/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  const computedReadMinutes = Math.max(2, Math.ceil(wordCount / 220));
  const readTime = String(bundle.read_time || `${computedReadMinutes} min read`).trim().slice(0, 32);

  const seoTitle = String(
    bundle.seo_title || (bundle.editorial_meta && bundle.editorial_meta.seo_title) || title
  ).trim().slice(0, 75);

  const isPublished = cliOpts.draft ? false : (bundle.is_published !== false);
  const isAutomated = Boolean(bundle.is_automated === true);

  let digestDate = null;
  if (typeof bundle.digest_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(bundle.digest_date.trim())) {
    digestDate = bundle.digest_date.trim();
  } else if (postKind === 'daily_digest') {
    digestDate = getNepalIsoDate();
  }

  const nowIso = new Date().toISOString();
  const editorialMeta = {
    ...(bundle.editorial_meta && typeof bundle.editorial_meta === 'object' ? bundle.editorial_meta : {}),
    seo_title: seoTitle,
    tldr,
    faqs,
    charts: metaCharts,
    images,
    cover_alt: bundle.cover_alt ? String(bundle.cover_alt).trim().slice(0, 240) : undefined,
    cover_caption: bundle.cover_caption ? String(bundle.cover_caption).trim().slice(0, 320) : undefined,
    word_count: wordCount,
    verified_sources_count: sources.length,
    published_via: 'cli-publish-blog',
    published_at: nowIso
  };

  // Remove undefined keys from editorial_meta
  Object.keys(editorialMeta).forEach((k) => {
    if (editorialMeta[k] === undefined) delete editorialMeta[k];
  });

  const record = {
    title,
    slug,
    category,
    cover_image: coverImage,
    excerpt,
    content: contentMarkdown,
    blog_type: blogType,
    preferred_section: preferredSection,
    post_kind: postKind,
    read_time: readTime,
    tags,
    sources,
    digest_date: digestDate,
    is_automated: isAutomated,
    is_published: isPublished,
    editorial_meta: editorialMeta,
    updated_at: nowIso
  };

  return {
    record,
    stats: {
      word_count: wordCount,
      charts_count: inlineCharts.length + metaCharts.length,
      images_count: images.length + (coverImage ? 1 : 0),
      sources_count: sources.length,
      faqs_count: faqs.length,
      tldr_count: tldr.length
    }
  };
}

async function main() {
  const cliOpts = parseCliArgs(process.argv.slice(2));
  if (!cliOpts.inputPath) {
    console.error('Usage: node scripts/publish-blog.js <bundle.json|post.md|post.html> [--dry-run] [--draft] [--post-kind=article|daily_digest]');
    process.exit(1);
  }

  const bundle = loadBundleFile(cliOpts.inputPath);
  const { record, stats } = buildBlogRecord(bundle, cliOpts);

  // Preflight SSR render check to catch any renderer edge cases before mutating Supabase
  const renderedHtml = renderBlogHtmlPage({
    ...record,
    created_at: record.updated_at
  });
  if (!renderedHtml || renderedHtml.length < 500) {
    throw new Error('Preflight SSR render failed sanity check.');
  }

  const publicUrl = `${SITE_ORIGIN}/blogs/${encodeURIComponent(record.slug)}`;
  const ogImageUrl = record.cover_image
    ? (/^https?:\/\//i.test(record.cover_image) ? record.cover_image : `${SITE_ORIGIN}/${record.cover_image.replace(/^\/+/, '')}`)
    : `${SITE_ORIGIN}/og/${encodeURIComponent(record.slug)}.png`;

  if (cliOpts.dryRun) {
    const out = {
      ok: true,
      dry_run: true,
      id: null,
      slug: record.slug,
      url: publicUrl,
      og_image: ogImageUrl,
      title: record.title,
      seo_title: record.editorial_meta.seo_title,
      category: record.category,
      post_kind: record.post_kind,
      preferred_section: record.preferred_section,
      is_automated: record.is_automated,
      is_published: record.is_published,
      ...stats,
      ssr_html_bytes: Buffer.byteLength(renderedHtml, 'utf8')
    };
    process.stdout.write(JSON.stringify(out, null, 2) + '\n');
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseServiceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is required for live publishing. Use --dry-run for local validation.');
  }

  let data = null;
  if (createClient) {
    const sb = createClient(supabaseUrl, supabaseServiceKey);
    const res = await sb
      .from('blogs')
      .upsert(record, { onConflict: 'slug' })
      .select('id, slug, post_kind, is_published')
      .single();
    if (res.error) {
      throw new Error(`Supabase upsert failed: ${res.error.message}`);
    }
    data = res.data;
  } else {
    // Zero-dependency PostgREST fallback when node_modules is not installed
    const endpoint = `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/blogs?on_conflict=slug&select=id,slug,post_kind,is_published`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: supabaseServiceKey,
        Authorization: `Bearer ${supabaseServiceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation'
      },
      body: JSON.stringify(record)
    });
    const text = await resp.text();
    if (!resp.ok) {
      throw new Error(`Supabase REST upsert failed (${resp.status}): ${text.slice(0, 300)}`);
    }
    const parsed = JSON.parse(text);
    data = Array.isArray(parsed) ? parsed[0] : parsed;
  }

  const out = {
    ok: true,
    dry_run: false,
    id: data ? data.id : null,
    slug: data ? data.slug : record.slug,
    url: publicUrl,
    og_image: ogImageUrl,
    title: record.title,
    seo_title: record.editorial_meta.seo_title,
    category: record.category,
    post_kind: data ? data.post_kind : record.post_kind,
    preferred_section: record.preferred_section,
    is_automated: record.is_automated,
    is_published: data ? data.is_published : record.is_published,
    ...stats
  };

  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}

main().catch((err) => {
  console.error(`[publish-blog] ERROR: ${err.message}`);
  process.exit(1);
});
