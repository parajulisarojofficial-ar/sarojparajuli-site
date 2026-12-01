if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const { createClient } = require('@supabase/supabase-js');
const { SITE_ORIGIN, escapeXml } = require('./_lib/blog-renderer');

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
      const cutoffIso = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from('blogs')
        .select('title, slug, tags, category, created_at, updated_at')
        .eq('is_published', true)
        .gte('created_at', cutoffIso)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!error && Array.isArray(data) && data.length > 0) {
        items = data;
      } else {
        // Always include the latest 5 daily briefings so the news sitemap is never empty
        const fallback = await supabase
          .from('blogs')
          .select('title, slug, tags, category, created_at, updated_at')
          .eq('is_published', true)
          .eq('post_kind', 'daily_digest')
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
      const pubDate = row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString();
      const keywords = Array.isArray(row.tags) && row.tags.length > 0
        ? row.tags.slice(0, 8).join(', ')
        : (row.category || 'AI, Technology, Innovation');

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
        `      <news:keywords>${escapeXml(keywords)}</news:keywords>`,
        '    </news:news>',
        '  </url>'
      ].join('\n');
    })
    .join('\n\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n\n${urlNodes}\n\n</urlset>\n`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600');
  return res.status(200).send(xml);
};
