if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const { createClient } = require('@supabase/supabase-js');
const { SITE_ORIGIN, escapeXml } = require('../blog-renderer');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_I3_EYP6XFV1gqUC1x4r55w_q4aeYwgn';

const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const STATIC_ENTRIES = [
  { loc: `${SITE_ORIGIN}/`, lastmod: '2026-12-01', changefreq: 'daily', priority: '1.0' },
  { loc: `${SITE_ORIGIN}/blogs`, lastmod: '2026-12-01', changefreq: 'daily', priority: '0.95' },
  { loc: `${SITE_ORIGIN}/blogs/archive`, lastmod: '2026-12-01', changefreq: 'daily', priority: '0.9' },
  {
    loc: `${SITE_ORIGIN}/typing-tutor`,
    lastmod: '2026-11-30',
    changefreq: 'weekly',
    priority: '0.95',
    images: [
      { loc: `${SITE_ORIGIN}/assets/typing-tutor-og.jpg` },
      { loc: `${SITE_ORIGIN}/assets/typing-tutor-keyboard.jpg` }
    ]
  },
  {
    loc: `${SITE_ORIGIN}/blogs/history-of-gta-evolution-gta6-launch-analysis`,
    lastmod: '2026-11-30',
    changefreq: 'monthly',
    priority: '0.8',
    images: [
      { loc: `${SITE_ORIGIN}/og/history-of-gta-evolution-gta6-launch-analysis.png` }
    ]
  },
  {
    loc: `${SITE_ORIGIN}/blogs/nepal-vs-india-a-cricket-diagnostic-report`,
    lastmod: '2026-11-30',
    changefreq: 'monthly',
    priority: '0.8',
    images: [
      { loc: `${SITE_ORIGIN}/blogs/assets/nepal-cricket-autopsy-hero.jpg` }
    ]
  },
  {
    loc: `${SITE_ORIGIN}/blogs/how-to-claim-free-com-np-domain-nepal`,
    lastmod: '2026-11-30',
    changefreq: 'monthly',
    priority: '0.8',
    images: [
      { loc: `${SITE_ORIGIN}/og/how-to-claim-free-com-np-domain-nepal.png` }
    ]
  },
  {
    loc: `${SITE_ORIGIN}/blogs/optogenetics-retinitis-pigmentosa`,
    lastmod: '2026-11-30',
    changefreq: 'monthly',
    priority: '0.8',
    images: [
      { loc: `${SITE_ORIGIN}/og/optogenetics-retinitis-pigmentosa.png` }
    ]
  }
];

function toIsoDate(raw) {
  if (!raw) return new Date().toISOString().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw))) return String(raw);
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
  return dt.toISOString().slice(0, 10);
}

module.exports = async (req, res) => {
  const entriesByLoc = new Map();
  for (const entry of STATIC_ENTRIES) {
    entriesByLoc.set(entry.loc, {
      ...entry,
      images: Array.isArray(entry.images) ? entry.images.map((img) => ({ ...img })) : []
    });
  }

  let latestPostDate = null;

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('blogs')
        .select('slug, title, cover_image, post_kind, digest_date, created_at, updated_at')
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(1000);

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (!row.slug) continue;
          const loc = `${SITE_ORIGIN}/blogs/${encodeURIComponent(row.slug)}`;
          const lastmod = toIsoDate(row.updated_at || row.digest_date || row.created_at);
          if (!latestPostDate || lastmod > latestPostDate) {
            latestPostDate = lastmod;
          }
          const existing = entriesByLoc.get(loc);
          const entry = {
            loc,
            lastmod,
            changefreq: row.post_kind === 'daily_digest' ? 'weekly' : 'monthly',
            priority: row.post_kind === 'daily_digest' ? '0.85' : '0.8',
            images: existing && Array.isArray(existing.images) ? [...existing.images] : []
          };
          if (row.cover_image && entry.images.length === 0) {
            const imgLoc = /^https?:\/\//i.test(row.cover_image)
              ? row.cover_image
              : `${SITE_ORIGIN}/${row.cover_image.replace(/^\/+/, '')}`;
            entry.images.push({ loc: imgLoc });
          } else if (entry.images.length === 0) {
            entry.images.push({
              loc: `${SITE_ORIGIN}/og/${encodeURIComponent(row.slug)}.png`
            });
          }
          entriesByLoc.set(loc, entry);
        }
      }
    } catch (err) {
      console.error('[api/sitemap] Supabase query fallback:', err.message);
    }
  }

  if (latestPostDate) {
    entriesByLoc.get(`${SITE_ORIGIN}/`).lastmod = latestPostDate;
    entriesByLoc.get(`${SITE_ORIGIN}/blogs`).lastmod = latestPostDate;
    entriesByLoc.get(`${SITE_ORIGIN}/blogs/archive`).lastmod = latestPostDate;
  }

  const urlNodes = Array.from(entriesByLoc.values())
    .map((u) => {
      const imgXml = (u.images || [])
        .map(
          (img) =>
            `    <image:image>\n      <image:loc>${escapeXml(img.loc)}</image:loc>\n    </image:image>`
        )
        .join('\n');
      return [
        '  <url>',
        `    <loc>${escapeXml(u.loc)}</loc>`,
        `    <lastmod>${escapeXml(u.lastmod)}</lastmod>`,
        `    <changefreq>${escapeXml(u.changefreq)}</changefreq>`,
        `    <priority>${escapeXml(u.priority)}</priority>`,
        imgXml,
        '  </url>'
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n\n${urlNodes}\n\n</urlset>\n`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400');
  if (req.method === 'HEAD') return res.status(200).end();
  return res.status(200).send(xml);
};
