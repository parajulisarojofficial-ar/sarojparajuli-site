if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { initWasm, Resvg } = require('@resvg/resvg-wasm');
const { escapeXml, formatHumanDate } = require('./_lib/blog-renderer');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_I3_EYP6XFV1gqUC1x4r55w_q4aeYwgn';

const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

let wasmReadyPromise = null;
let cachedFontBuffers = null;

function ensureWasmAndFonts() {
  if (!wasmReadyPromise) {
    const wasmPath = require.resolve('@resvg/resvg-wasm/index_bg.wasm');
    wasmReadyPromise = initWasm(fs.readFileSync(wasmPath));
  }
  if (!cachedFontBuffers) {
    const fontsDir = path.join(__dirname, '_lib', 'fonts');
    cachedFontBuffers = [
      fs.readFileSync(path.join(fontsDir, 'Inter-Regular.ttf')),
      fs.readFileSync(path.join(fontsDir, 'Inter-Bold.ttf'))
    ];
  }
  return wasmReadyPromise;
}

function wrapTextLines(text, maxCharsPerLine, maxLines) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxCharsPerLine) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,;:\s-]+$/, '').slice(0, maxCharsPerLine - 1) + '…';
  }
  return lines;
}

function buildOgSvg({ title, excerpt, category, dateLabel, sourceCount, readTime }) {
  const titleLines = wrapTextLines(title, 34, 3);
  const subtitleLines = wrapTextLines(excerpt, 68, 2);

  const titleFontSize = titleLines.length >= 3 ? 46 : 54;
  const titleLineHeight = titleLines.length >= 3 ? 58 : 66;
  const titleStartY = 218;

  const titleTspans = titleLines
    .map(
      (line, idx) =>
        `<text x="72" y="${titleStartY + idx * titleLineHeight}" fill="#f8fafc" font-family="Inter" font-size="${titleFontSize}" font-weight="700">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  const subtitleStartY = titleStartY + titleLines.length * titleLineHeight + 28;
  const subtitleTspans = subtitleLines
    .map(
      (line, idx) =>
        `<text x="72" y="${subtitleStartY + idx * 34}" fill="#94a3b8" font-family="Inter" font-size="24" font-weight="400">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  const catLabel = String(category || 'TECH & AI BRIEFING').toUpperCase().slice(0, 34);
  const catWidth = Math.min(480, Math.max(180, Math.round(catLabel.length * 11.5 + 44)));
  const metaRight = [dateLabel, readTime, sourceCount > 0 ? `${sourceCount} Verified Sources` : '']
    .filter(Boolean)
    .join('  •  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#050a14"/>
      <stop offset="55%" stop-color="#0b1528"/>
      <stop offset="100%" stop-color="#081c2e"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0ea5e9"/>
      <stop offset="50%" stop-color="#22d3ee"/>
      <stop offset="100%" stop-color="#10b981"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="0" y="0" width="1200" height="8" fill="url(#accent)"/>

  <!-- Subtle editorial grid accent -->
  <circle cx="1090" cy="110" r="190" fill="#0ea5e9" fill-opacity="0.08"/>
  <circle cx="1010" cy="540" r="240" fill="#10b981" fill-opacity="0.06"/>

  <!-- Outer card border -->
  <rect x="34" y="36" width="1132" height="558" rx="28" fill="#0d172a" fill-opacity="0.72" stroke="#1e293b" stroke-width="2"/>

  <!-- Top category pill & date metadata -->
  <rect x="72" y="78" width="${catWidth}" height="42" rx="21" fill="#0284c7" fill-opacity="0.2" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="1.5"/>
  <text x="${72 + 22}" y="105" fill="#38bdf8" font-family="Inter" font-size="16" font-weight="700" letter-spacing="1.2">${escapeXml(catLabel)}</text>
  <text x="${72 + catWidth + 24}" y="105" fill="#cbd5e1" font-family="Inter" font-size="18" font-weight="400">${escapeXml(metaRight)}</text>

  <!-- Main Article Headline -->
  ${titleTspans}

  <!-- Concise Summary -->
  ${subtitleTspans}

  <!-- Bottom Author & Domain Branding Bar -->
  <line x1="72" y1="504" x2="1128" y2="504" stroke="#1e293b" stroke-width="1.5"/>
  <rect x="72" y="528" width="12" height="36" rx="6" fill="url(#accent)"/>
  <text x="98" y="546" fill="#f8fafc" font-family="Inter" font-size="22" font-weight="700">Saroj Parajuli</text>
  <text x="98" y="570" fill="#64748b" font-family="Inter" font-size="16" font-weight="400">Statistics • Data Analytics • Tech &amp; AI Intelligence Desk</text>
  <text x="1128" y="556" text-anchor="end" fill="#38bdf8" font-family="Inter" font-size="22" font-weight="700">sarojparajuli.com.np</text>
</svg>`;
}

const STATIC_BLOG_OG_META = {
  'how-to-claim-free-com-np-domain-nepal': {
    title: 'How Nepali Citizens Can Claim a Free .com.np Domain',
    excerpt: 'Step-by-step registration guide through Mercantile Communication with verified cover letter template and Cloudflare/Vercel DNS setup.',
    category: 'Web & Digital Identity',
    dateLabel: 'Nov 7, 2026',
    readTime: '4 min read'
  },
  'optogenetics-retinitis-pigmentosa': {
    title: '2026 Nobel Prize in Medicine: Optogenetics & Restoring Sight',
    excerpt: 'How light-sensitive channelrhodopsin proteins from green algae are transforming Retinitis Pigmentosa treatment and clinical neuroscience.',
    category: 'Biomedical Science',
    dateLabel: 'Nov 6, 2026',
    readTime: '12 min read'
  },
  'history-of-gta-evolution-gta6-launch-analysis': {
    title: 'GTA Evolution (GTA 1 to 6): Launch Review & $1.5B Economics',
    excerpt: '29-year technical breakdown of Rockstar RAGE 9 engine, 12.4M concurrent players, 98 Metacritic consensus, and the future of open worlds.',
    category: 'Gaming Architecture',
    dateLabel: 'Nov 19, 2026',
    readTime: '14 min read'
  },
  'nepal-vs-india-a-cricket-diagnostic-report': {
    title: 'Nepal vs. India A: Diagnostic Report Card & ODI Batting Mystery',
    excerpt: 'Forensic statistical breakdown of Nepal cricket collapse in Doha, player report cards, and 7 systemic structural weaknesses.',
    category: 'Sports Analytics',
    dateLabel: 'Nov 20, 2026',
    readTime: '11 min read'
  }
};

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method not allowed');
  }

  try {
    await ensureWasmAndFonts();

    const rawSlug = String((req.query && req.query.slug) || '')
      .replace(/\.png$/i, '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .trim()
      .slice(0, 200);

    let title = String((req.query && req.query.title) || 'Daily AI, Tech & Innovation Top 10').slice(0, 140);
    let excerpt = 'Verified end-of-day AI, semiconductor, robotics, and engineering intelligence from Kathmandu, Nepal.';
    let category = String((req.query && req.query.category) || 'Saroj Parajuli Tech Desk').slice(0, 40);
    let dateLabel = '';
    let sourceCount = 0;
    let readTime = '';

    if (rawSlug && STATIC_BLOG_OG_META[rawSlug]) {
      const meta = STATIC_BLOG_OG_META[rawSlug];
      title = meta.title;
      excerpt = meta.excerpt;
      category = meta.category;
      dateLabel = meta.dateLabel;
      readTime = meta.readTime;
    } else if (rawSlug && rawSlug !== 'default' && supabase) {
      const { data, error } = await supabase
        .from('blogs')
        .select('title, category, excerpt, read_time, post_kind, digest_date, created_at, sources, editorial_meta')
        .eq('slug', rawSlug)
        .eq('is_published', true)
        .maybeSingle();

      if (!error && data) {
        let meta = data.editorial_meta;
        if (typeof meta === 'string') {
          try { meta = JSON.parse(meta); } catch (e) { meta = {}; }
        }
        meta = meta && typeof meta === 'object' ? meta : {};

        title = meta.seo_title || data.title || title;
        excerpt = data.excerpt || excerpt;
        category = data.category || (data.post_kind === 'daily_digest' ? 'Daily AI & Tech Top 10' : 'Tech & Research Article');
        dateLabel = formatHumanDate(data.digest_date || data.created_at);
        readTime = data.read_time || '';
        sourceCount = Array.isArray(data.sources) ? data.sources.length : 0;
      }
    }

    const svg = buildOgSvg({ title, excerpt, category, dateLabel, sourceCount, readTime });
    const resvg = new Resvg(svg, {
      fitTo: { mode: 'width', value: 1200 },
      font: {
        fontBuffers: cachedFontBuffers,
        defaultFontFamily: 'Inter'
      }
    });
    const pngBuffer = Buffer.from(resvg.render().asPng());

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(pngBuffer);
  } catch (err) {
    console.error('[api/og-image]', err);
    return res.status(500).send('Unable to generate OG image');
  }
};
