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

function toRfc822(raw) {
  const dt = raw ? new Date(raw) : new Date();
  return Number.isNaN(dt.getTime()) ? new Date().toUTCString() : dt.toUTCString();
}

module.exports = async (req, res) => {
  let posts = [];

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('blogs')
        .select('title, slug, category, excerpt, post_kind, tags, digest_date, created_at, updated_at')
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!error && Array.isArray(data)) {
        posts = data.filter((p) => p && p.slug && p.title);
      }
    } catch (err) {
      console.error('[api/rss] Supabase error:', err.message);
    }
  }

  const lastBuildDate = posts.length > 0 ? toRfc822(posts[0].updated_at || posts[0].created_at) : new Date().toUTCString();

  const itemsXml = posts
    .map((post) => {
      const link = `${SITE_ORIGIN}/blogs/${encodeURIComponent(post.slug)}`;
      const pubDate = toRfc822(post.created_at);
      const description = (post.excerpt || post.title || '').replace(/\s+/g, ' ').trim();
      const categories = [post.category || 'Tech Updates', ...(Array.isArray(post.tags) ? post.tags.slice(0, 4) : [])]
        .filter(Boolean)
        .map((c) => `      <category>${escapeXml(c)}</category>`)
        .join('\n');

      return [
        '    <item>',
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <description>${escapeXml(description)}</description>`,
        categories,
        '    </item>'
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Saroj Parajuli — Tech Updates, Research &amp; Daily AI Top 10</title>
    <link>${SITE_ORIGIN}/blogs/archive</link>
    <description>Daily end-of-day AI, Tech &amp; Innovation Top 10 briefings alongside deep technical guides and statistical research from Kathmandu, Nepal.</description>
    <language>en-us</language>
    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>
    <atom:link href="${SITE_ORIGIN}/rss.xml" rel="self" type="application/rss+xml"/>
${itemsXml}
  </channel>
</rss>
`;

  res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
  res.setHeader('Link', `<${SITE_ORIGIN}/rss.xml>; rel="canonical"`);
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400');
  if (req.method === 'HEAD') return res.status(200).end();
  return res.status(200).send(rssXml);
};
