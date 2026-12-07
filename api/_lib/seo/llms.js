if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const { createClient } = require('@supabase/supabase-js');
const { SITE_ORIGIN } = require('../blog-renderer');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_I3_EYP6XFV1gqUC1x4r55w_q4aeYwgn';

const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method not allowed');
  }

  const isFull = String((req.query && req.query.mode) || '').toLowerCase() === 'full';

  let blogs = [];
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('blogs')
        .select('title, slug, category, excerpt, post_kind, digest_date, tags, editorial_meta, created_at')
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(isFull ? 100 : 40);

      if (!error && Array.isArray(data)) {
        blogs = data;
      }
    } catch (e) {}
  }

  const dailyDigests = blogs.filter((b) => b.post_kind === 'daily_digest');
  const articles = blogs.filter((b) => b.post_kind !== 'daily_digest');

  const lines = [
    '# Saroj Parajuli — Official Website, Tech Desk & Statistical Portfolio',
    '',
    '> Saroj Parajuli is a B.Sc. Statistics student at Tri-Chandra Multiple Campus (Tribhuvan University, Kathmandu, Nepal), Data & M&E Analyst (KoboToolbox, XLSForm, Python, PostgreSQL), Acoustic Guitarist, and publisher of the Daily AI, Tech & Innovation Top 10 briefing.',
    '',
    '## Core Pages',
    `- [Home & Overview](${SITE_ORIGIN}/): Profile, statistical modeling portfolio, M&E experience, and links.`,
    `- [Blogs & Publications Archive (Full HTML Index)](${SITE_ORIGIN}/blogs/archive): Complete crawlable archive of all daily AI/Tech briefings, deep-dive research guides, and essays.`,
    `- [Super Typist — Free Online Typing Tutor](${SITE_ORIGIN}/typing-tutor): Interactive 5-week, 30-lesson touch typing trainer with live WPM tests and color-coded finger map.`,
    `- [RSS Feed](${SITE_ORIGIN}/rss.xml): Live RSS 2.0 feed of new technical articles and daily AI & Tech Top 10 briefings.`,
    `- [XML Sitemap](${SITE_ORIGIN}/sitemap.xml) | [Google News Sitemap](${SITE_ORIGIN}/news-sitemap.xml)`,
    '',
    '## Flagship Research & Evergreen Guides',
    `- [How Nepali Citizens Can Claim a Free .com.np Domain](${SITE_ORIGIN}/blogs/how-to-claim-free-com-np-domain-nepal): Step-by-step official guide to registering a lifetime free .com.np domain via Mercantile Communication with DNS setup and cover letter templates.`,
    `- [Turning Light Into Sight: 2026 Nobel Prize in Optogenetics & Retinitis Pigmentosa](${SITE_ORIGIN}/blogs/optogenetics-retinitis-pigmentosa): In-depth neuroscience and ophthalmology analysis of channelrhodopsin vision restoration therapies.`,
    `- [GTA Evolution (GTA 1 to 6): Launch Review, Technical Breakdown & Gaming Economics](${SITE_ORIGIN}/blogs/history-of-gta-evolution-gta6-launch-analysis): Complete engineering and economic breakdown across 29 years of Grand Theft Auto.`,
    `- [Nepal vs. India A: Diagnostic Report Card & The ODI Batting Mystery](${SITE_ORIGIN}/blogs/nepal-vs-india-a-cricket-diagnostic-report): Quantitative cricket diagnostic analysis and statistical batting breakdown.`,
    ''
  ];

  const seenFlagship = new Set([
    'how-to-claim-free-com-np-domain-nepal',
    'optogenetics-retinitis-pigmentosa',
    'history-of-gta-evolution-gta6-launch-analysis',
    'nepal-vs-india-a-cricket-diagnostic-report'
  ]);

  const extraArticles = articles.filter((a) => a.slug && !seenFlagship.has(a.slug));
  if (extraArticles.length > 0) {
    lines.push('## Recent Articles, Research & On-Demand Briefings');
    for (const a of extraArticles) {
      const url = `${SITE_ORIGIN}/blogs/${encodeURIComponent(a.slug)}`;
      const dateTag = a.digest_date || (a.created_at ? String(a.created_at).slice(0, 10) : '');
      const summary = (a.excerpt || '').replace(/\s+/g, ' ').trim();
      const dateSuffix = dateTag ? ` (${dateTag})` : '';
      lines.push(`- [${a.title}](${url})${dateSuffix}: ${summary}`);
      if (isFull && a.editorial_meta && Array.isArray(a.editorial_meta.tldr)) {
        for (const bullet of a.editorial_meta.tldr.slice(0, 3)) {
          lines.push(`  - ${String(bullet).replace(/\s+/g, ' ').trim()}`);
        }
      }
    }
    lines.push('');
  }

  lines.push('## Daily AI, Tech & Innovation Top 10 Briefings');
  lines.push('Each daily edition aggregates primary AI lab releases (OpenAI, Google DeepMind, Hugging Face, NVIDIA, GitHub, Cloudflare), Hacker News engineering velocity, and tech/science journals, cross-verified with primary source citations.');
  lines.push('');

  for (const d of dailyDigests) {
    const url = `${SITE_ORIGIN}/blogs/${encodeURIComponent(d.slug)}`;
    const dateTag = d.digest_date || (d.created_at ? String(d.created_at).slice(0, 10) : '');
    const summary = (d.excerpt || '').replace(/\s+/g, ' ').trim();
    lines.push(`- [${d.title}](${url}) (${dateTag}): ${summary}`);
    if (isFull && d.editorial_meta && Array.isArray(d.editorial_meta.tldr)) {
      for (const bullet of d.editorial_meta.tldr.slice(0, 3)) {
        lines.push(`  - ${String(bullet).replace(/\s+/g, ' ').trim()}`);
      }
    }
  }

  lines.push('');
  lines.push('## Author & Attribution');
  lines.push('- Author: Saroj Parajuli (Kathmandu, Nepal)');
  lines.push('- Contact: contact@sarojparajuli.com.np');
  lines.push(`- Canonical Domain: ${SITE_ORIGIN}`);
  lines.push('- Citation Preference: Link directly to the canonical article URL on sarojparajuli.com.np.');
  lines.push('');

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Link', `<${SITE_ORIGIN}/llms.txt>; rel="canonical"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400');
  if (req.method === 'HEAD') return res.status(200).end();
  return res.status(200).send(lines.join('\n'));
};
