if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}
const { createClient } = require('@supabase/supabase-js');
const { SITE_ORIGIN, escapeHtml, formatHumanDate } = require('../blog-renderer');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_I3_EYP6XFV1gqUC1x4r55w_q4aeYwgn';

const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const STATIC_FLAGSHIP = [
  {
    slug: 'how-to-claim-free-com-np-domain-nepal',
    title: 'How Nepali Citizens Can Claim a Free .com.np Domain',
    category: 'Web & Digital Identity',
    excerpt: 'Step-by-step official guide to claiming a lifetime free .com.np domain via Mercantile Communication with DNS setup and cover letter templates.',
    read_time: '4 min read',
    date_raw: '2026-11-07',
    post_kind: 'article',
    preferred_section: 1
  },
  {
    slug: 'optogenetics-retinitis-pigmentosa',
    title: 'Turning Light Into Sight: How the 2026 Nobel Prize in Optogenetics Is Transforming Treatment for Retinitis Pigmentosa and Beyond',
    category: 'Neuroscience & Ophthalmology',
    excerpt: 'How a microscopic green alga gave scientists a molecular light switch for living nerve cells and opened new frontiers in vision restoration.',
    read_time: '12 min read',
    date_raw: '2026-11-06',
    post_kind: 'article',
    preferred_section: 1
  },
  {
    slug: 'history-of-gta-evolution-gta6-launch-analysis',
    title: 'GTA Evolution (GTA 1 to 6): The 13-Year Hype, Day-One Launch Review, $1.5B Sales & The Future of Gaming',
    category: 'Gaming Architecture & Economics',
    excerpt: 'Complete technical breakdown from 1997 2D top-down chaos to GTA 6 record-shattering launch and gaming industry shift.',
    read_time: '11 min read',
    date_raw: '2026-11-19',
    post_kind: 'article',
    preferred_section: 1
  },
  {
    slug: 'nepal-vs-india-a-cricket-diagnostic-report',
    title: 'Nepal vs. India A: Diagnostic Report Card & The ODI Batting Mystery',
    category: 'Cricket Tactical Diagnostic',
    excerpt: 'Forensic statistical diagnostic of Nepal cricket batting structure, player report cards, and root tactical deficiencies.',
    read_time: '14 min read',
    date_raw: '2026-11-20',
    post_kind: 'article',
    preferred_section: 0
  }
];

function renderListItems(posts) {
  if (!posts.length) {
    return '<p class="text-sm text-slate-400">No publications in this section yet.</p>';
  }
  return posts
    .map((p) => {
      const href = `/blogs/${encodeURIComponent(p.slug)}`;
      const dateStr = formatHumanDate(p.digest_date || p.date_raw || p.created_at);
      return `
        <article class="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-sky-500/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="space-y-1.5 min-w-0">
            <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span class="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 uppercase font-semibold">${escapeHtml(p.category || 'Tech Updates')}</span>
              <time class="text-slate-400">${escapeHtml(dateStr)}</time>
              <span class="text-slate-600">&middot;</span>
              <span class="text-slate-400">${escapeHtml(p.read_time || '5 min read')}</span>
            </div>
            <h3 class="text-base sm:text-lg font-bold text-white leading-snug">
              <a href="${href}" class="hover:text-sky-400 hover:underline">${escapeHtml(p.title)}</a>
            </h3>
            <p class="text-xs sm:text-sm text-slate-400 line-clamp-2">${escapeHtml(p.excerpt || '')}</p>
          </div>
          <a href="${href}" class="shrink-0 inline-flex items-center justify-center px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold">Read &rarr;</a>
        </article>`;
    })
    .join('\n');
}

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method not allowed');
  }

  const bySlug = new Map();
  for (const s of STATIC_FLAGSHIP) bySlug.set(s.slug, s);

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('blogs')
        .select('title, slug, category, excerpt, read_time, post_kind, preferred_section, digest_date, created_at')
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(200);

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (row && row.slug) bySlug.set(row.slug, row);
        }
      }
    } catch (e) {}
  }

  const allPosts = Array.from(bySlug.values()).sort((a, b) => {
    const da = new Date(a.created_at || a.digest_date || a.date_raw || 0).getTime() || 0;
    const db = new Date(b.created_at || b.digest_date || b.date_raw || 0).getTime() || 0;
    return db - da;
  });
  const digests = allPosts.filter((p) => p.post_kind === 'daily_digest');
  const techArticles = allPosts.filter((p) => p.post_kind !== 'daily_digest' && p.preferred_section !== 0);
  const personalEssays = allPosts.filter((p) => p.post_kind !== 'daily_digest' && p.preferred_section === 0);

  const canonicalUrl = `${SITE_ORIGIN}/blogs/archive`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#page`,
        url: canonicalUrl,
        name: 'Tech Updates, Daily AI Top 10 & Research Archive — Saroj Parajuli',
        description: 'Complete server-rendered archive of daily AI, Tech & Innovation Top 10 briefings, statistical research guides, and essays by Saroj Parajuli.',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Blogs Archive', item: canonicalUrl }
        ]
      },
      {
        '@type': 'ItemList',
        name: 'All Published Articles & Daily Briefings',
        numberOfItems: allPosts.length,
        itemListElement: allPosts.slice(0, 50).map((p, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: p.title,
          url: `${SITE_ORIGIN}/blogs/${encodeURIComponent(p.slug)}`
        }))
      }
    ]
  };
  const safeJsonLd = JSON.stringify(jsonLd).replace(/[<>&\u2028\u2029]/g, (c) => ({
    '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029'
  }[c]));

  const html = `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AI, Tech Top 10 &amp; Research Archive | Saroj Parajuli</title>
  <meta name="description" content="Complete archive of daily AI, Tech &amp; Innovation Top 10 briefings, statistical research analyses, Nepal domain guides, and essays by Saroj Parajuli.">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <link rel="canonical" href="${canonicalUrl}">
  <link rel="alternate" type="application/rss+xml" title="Saroj Parajuli — Tech Updates &amp; Daily AI Top 10" href="${SITE_ORIGIN}/rss.xml">
  <meta property="og:type" content="website">
  <meta property="og:title" content="AI, Tech Top 10 &amp; Research Archive | Saroj Parajuli">
  <meta property="og:description" content="Daily verified AI, Tech &amp; Innovation Top 10 briefings alongside deep technical guides and statistical research.">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:image" content="${SITE_ORIGIN}/og/default.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${safeJsonLd}</script>
  <script src="https://cdn.tailwindcss.com/3.4.17"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen font-sans antialiased">
  <header class="sticky top-0 z-40 bg-slate-900/95 backdrop-blur border-b border-slate-800">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
      <a href="/" class="flex items-center gap-2.5 font-bold text-sm text-white hover:text-sky-400">
        <img src="/assets/passport_photo.jpg" alt="Saroj Parajuli" class="w-8 h-8 rounded-full border border-sky-500/50 object-cover">
        <span>Saroj Parajuli</span>
      </a>
      <nav aria-label="Primary" class="flex items-center gap-3 text-xs font-semibold">
        <a href="/blogs" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white">Interactive Blogs View</a>
        <a href="/typing-tutor" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200">Typing Tutor</a>
      </nav>
    </div>
  </header>

  <main class="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-12">
    <header class="border-b border-slate-800 pb-6 space-y-2">
      <p class="font-mono text-xs uppercase tracking-widest text-sky-400 font-semibold">Full Index &bull; ${allPosts.length} Publications</p>
      <h1 class="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">AI, Tech Top 10 &amp; Research Archive</h1>
      <p class="text-sm text-slate-400 max-w-2xl">Every daily AI, tech &amp; innovation briefing, technical deep dive, and personal essay published on sarojparajuli.com.np.</p>
    </header>

    <section class="space-y-4">
      <h2 class="text-xl font-bold text-white flex items-center gap-2">
        <span>Daily AI &amp; Tech Top 10 Briefings</span>
        <span class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-xs">${digests.length}</span>
      </h2>
      <div class="space-y-3">${renderListItems(digests)}</div>
    </section>

    <section class="space-y-4">
      <h2 class="text-xl font-bold text-white flex items-center gap-2">
        <span>Flagship Guides &amp; Technical Research</span>
        <span class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-xs">${techArticles.length}</span>
      </h2>
      <div class="space-y-3">${renderListItems(techArticles)}</div>
    </section>

    <section class="space-y-4">
      <h2 class="text-xl font-bold text-white flex items-center gap-2">
        <span>Personal Essays &amp; Reports</span>
        <span class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-xs">${personalEssays.length}</span>
      </h2>
      <div class="space-y-3">${renderListItems(personalEssays)}</div>
    </section>
  </main>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Link', `<${canonicalUrl}>; rel="canonical"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=1800, stale-while-revalidate=86400');
  if (req.method === 'HEAD') return res.status(200).end();
  return res.status(200).send(html);
};
