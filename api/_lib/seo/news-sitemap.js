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

module.exports = async (req, res) => {
  let items = [];

  if (supabase) {
    try {
      // Google News Sitemap focuses on articles published in the last 48-72 hours
      // Includes ALL published post kinds (on-demand 'article' and 'daily_digest')
      const cutoffIso = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from('blogs')
        .select('title, slug, post_kind, created_at, updated_at')
        .eq('is_published', true)
        .gte('created_at', cutoffIso)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!error && Array.isArray(data) && data.length > 0) {
        items = data;
      } else {
        // Fallback: include the latest 5 published posts (articles + daily briefings) so the news sitemap is never empty
        const fallback = await supabase
          .from('blogs')
          .select('title, slug, post_kind, created_at, updated_at')
          .eq('is_published', true)
          .order('created_at', { ascending: false })
          .limit(5);
        if (!fallback.error && Array.isArray(fallback.data)) {
          items = fallback.data;
        }
      }
    } catch (e) {
      console.error('[api/news-sitemap]', e.message);
    }
  }

  const urlNodes = items
    .filter((row) => row && row.slug && row.title)
    .map((row) => {
      const loc = `${SITE_ORIGIN}/blogs/${encodeURIComponent(row.slug)}`;
      const dt = row.created_at ? new Date(row.created_at) : new Date();
      const pubDate = (Number.isNaN(dt.getTime()) ? new Date() : dt)
        .toISOString()
        .replace(/\.\d{3}Z$/, 'Z');

      return [
        '  <url>',
        `    <loc>${escapeXml(loc)}</loc>`,
        '    <news:news>',
        '      <news:publication>',
        '        <news:name>Saroj Parajuli Tech Desk</news:name>',
        '        <news:language>en</news:language>',
        '      </news:publication>',
        `      <news:publication_date>${escapeXml(pubDate)}</news:publication_date>`,
        `      <news:title>${escapeXml(row.title)}</news:title>`,
        '    </news:news>',
        '  </url>'
      ].join('\n');
    })
    .join('\n\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n\n${urlNodes}\n\n</urlset>\n`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600');
  if (req.method === 'HEAD') return res.status(200).end();
  return res.status(200).send(xml);
};
