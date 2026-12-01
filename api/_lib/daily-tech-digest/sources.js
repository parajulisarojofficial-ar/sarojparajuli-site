/**
 * ============================================================================
 * Stage 1: Multi-Source Live Tech, AI & Innovation Ingestion Engine
 * Pulls timestamped items from free, high-signal primary AI labs, research
 * papers, developer velocity feeds (Hacker News), and tech/science press.
 * Strictly filters to the trailing recency window (default 30h).
 * ============================================================================
 */

const USER_AGENT = 'SarojParajuliTechDesk/1.0 (+https://sarojparajuli.com.np/blogs)';

const RSS_FEEDS = [
  // Tier 1: Primary AI Labs & Research
  { name: 'OpenAI News', url: 'https://openai.com/news/rss.xml', tier: 1, bucket: 'AI Models' },
  { name: 'Google AI Blog', url: 'https://blog.google/technology/ai/rss/', tier: 1, bucket: 'AI Models' },
  { name: 'Google DeepMind', url: 'https://deepmind.google/blog/rss.xml', tier: 1, bucket: 'AI Research' },
  { name: 'Hugging Face Blog', url: 'https://huggingface.co/blog/feed.xml', tier: 1, bucket: 'Open Source AI' },
  { name: 'NVIDIA Blog', url: 'https://blogs.nvidia.com/feed/', tier: 1, bucket: 'Chips & Hardware' },
  { name: 'GitHub Blog', url: 'https://github.blog/feed/', tier: 1, bucket: 'DevTools' },
  { name: 'Cloudflare Blog', url: 'https://blog.cloudflare.com/rss/', tier: 1, bucket: 'Cloud & Security' },

  // Tier 3: Broad Tech, Science, Robotics & Innovation Press
  { name: 'TechCrunch AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', tier: 3, bucket: 'AI Industry' },
  { name: 'TechCrunch', url: 'https://techcrunch.com/feed/', tier: 3, bucket: 'Startups & Tech' },
  { name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/technology-lab', tier: 3, bucket: 'Deep Tech' },
  { name: 'MIT Technology Review', url: 'https://www.technologyreview.com/feed/', tier: 3, bucket: 'Emerging Tech' },
  { name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', tier: 3, bucket: 'Big Tech' },
  { name: 'IEEE Spectrum', url: 'https://spectrum.ieee.org/feeds/feed.rss', tier: 3, bucket: 'Robotics & Engineering' },
  { name: 'Wired Science & Tech', url: 'https://www.wired.com/feed/rss', tier: 3, bucket: 'Science & Tech' },
  { name: 'The Register AI & ML', url: 'https://www.theregister.com/software/ai_ml/headlines.atom', tier: 3, bucket: 'Enterprise AI' },
  { name: 'ScienceDaily AI', url: 'https://www.sciencedaily.com/rss/computers_math/artificial_intelligence.xml', tier: 3, bucket: 'AI Research' },
  { name: 'Nature News', url: 'https://www.nature.com/nature.rss', tier: 3, bucket: 'Science & Biotech' }
];

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripHtmlTags(raw) {
  return decodeXmlEntities(String(raw || ''))
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? m[1].trim() : '';
}

function extractAtomLink(block) {
  // Prefer rel="alternate" link, else first href
  const altMatch = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i)
    || block.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["'][^>]*\/?>/i);
  if (altMatch) return decodeXmlEntities(altMatch[1]).trim();
  const anyMatch = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (anyMatch) return decodeXmlEntities(anyMatch[1]).trim();
  const inner = extractTag(block, 'link');
  return decodeXmlEntities(inner).trim();
}

function parseRssOrAtom(xml, feedMeta) {
  const items = [];
  const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  const entryMatches = itemMatches.length === 0 ? (xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || []) : [];
  const blocks = itemMatches.length > 0 ? itemMatches : entryMatches;

  for (const block of blocks) {
    const title = stripHtmlTags(extractTag(block, 'title')).slice(0, 260);
    const link = itemMatches.length > 0
      ? decodeXmlEntities(extractTag(block, 'link') || extractAtomLink(block)).trim()
      : extractAtomLink(block);

    if (!title || !link || !/^https?:\/\//i.test(link)) continue;

    const rawDate =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated') ||
      extractTag(block, 'dc:date') ||
      '';

    const parsedTs = rawDate ? Date.parse(decodeXmlEntities(rawDate).trim()) : NaN;
    const rawDesc =
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content') ||
      '';

    const summary = stripHtmlTags(rawDesc).slice(0, 1200);

    items.push({
      title,
      url: link,
      source: feedMeta.name,
      tier: feedMeta.tier,
      bucket: feedMeta.bucket,
      published_at: Number.isNaN(parsedTs) ? null : new Date(parsedTs).toISOString(),
      published_ts: Number.isNaN(parsedTs) ? null : parsedTs,
      summary,
      hn_score: 0,
      hn_comments: 0
    });
  }

  return items;
}

function isPrivateOrBlockedHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost')) {
    return true;
  }
  // Block IPv6 loopback, link-local, unique-local, and IPv4-mapped IPv6
  if (h.includes(':')) {
    if (h === '::1' || h === '::' || /^fe[89ab][0-9a-f]:/i.test(h) || /^f[cd][0-9a-f]{2}:/i.test(h) || h.startsWith('::ffff:')) {
      return true;
    }
  }
  // Block raw IPv4 private, loopback, link-local (169.254.169.254 cloud metadata), CGNAT, and 0.0.0.0/8
  const ipv4Match = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  // Block pure decimal / hex / octal IP tricks (e.g. http://2130706433 or 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(h)) return true;
  return false;
}

function isSafeExternalUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    if (u.username || u.password) return false;
    if (u.port && u.port !== '80' && u.port !== '443') return false;
    if (isPrivateOrBlockedHost(u.hostname)) return false;
    return true;
  } catch (e) {
    return false;
  }
}

async function readTextCapped(resp, maxBytes = 512 * 1024) {
  if (!resp.body || typeof resp.body.getReader !== 'function') {
    const txt = await resp.text();
    return txt.slice(0, maxBytes);
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let total = 0;
  let out = '';
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        const remaining = maxBytes - total;
        const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
        total += slice.byteLength;
        out += decoder.decode(slice, { stream: true });
      }
    }
    out += decoder.decode();
  } finally {
    try { await reader.cancel(); } catch (e) {}
  }
  return out;
}

async function fetchWithTimeout(url, timeoutMs = 10000, headers = {}) {
  let currentUrl = String(url || '').trim();
  if (!isSafeExternalUrl(currentUrl)) {
    throw new Error('Blocked unsafe external URL (SSRF guard)');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    for (let hop = 0; hop < 4; hop++) {
      const resp = await fetch(currentUrl, {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/rss+xml, application/atom+xml, application/xml, application/json, text/xml, */*',
          ...headers
        }
      });

      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) return resp;
        const nextUrl = new URL(loc, currentUrl).href;
        if (!isSafeExternalUrl(nextUrl)) {
          throw new Error('Blocked unsafe redirect target (SSRF guard)');
        }
        currentUrl = nextUrl;
        continue;
      }

      return resp;
    }
    throw new Error('Too many redirects');
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRssFeed(feedMeta) {
  try {
    const resp = await fetchWithTimeout(feedMeta.url, 10000);
    if (!resp.ok) {
      return { feed: feedMeta.name, ok: false, error: `HTTP ${resp.status}`, items: [] };
    }
    const xml = await resp.text();
    const items = parseRssOrAtom(xml, feedMeta);
    return { feed: feedMeta.name, ok: true, items };
  } catch (err) {
    return { feed: feedMeta.name, ok: false, error: err.message, items: [] };
  }
}

async function fetchHackerNewsTop(maxAgeMs) {
  try {
    const topResp = await fetchWithTimeout('https://hacker-news.firebaseio.com/v0/topstories.json', 8000);
    if (!topResp.ok) return { feed: 'Hacker News', ok: false, error: `HTTP ${topResp.status}`, items: [] };
    const ids = (await topResp.json()).slice(0, 45);
    const cutoffMs = Date.now() - maxAgeMs;

    const settled = await Promise.allSettled(
      ids.map(async (id) => {
        const r = await fetchWithTimeout(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, 6000);
        if (!r.ok) return null;
        return r.json();
      })
    );

    const items = [];
    for (const res of settled) {
      if (res.status !== 'fulfilled' || !res.value) continue;
      const story = res.value;
      if (story.type !== 'story' || !story.title || !story.url || !/^https?:\/\//i.test(story.url)) continue;
      const tsMs = Number(story.time || 0) * 1000;
      const score = Number(story.score || 0);
      if (tsMs < cutoffMs || score < 70) continue;

      items.push({
        title: stripHtmlTags(story.title).slice(0, 260),
        url: story.url,
        source: 'Hacker News',
        tier: 2,
        bucket: 'Engineering & Builder',
        published_at: new Date(tsMs).toISOString(),
        published_ts: tsMs,
        summary: `Trending on Hacker News with ${score} points and ${Number(story.descendants || 0)} comments.`,
        hn_score: score,
        hn_comments: Number(story.descendants || 0)
      });
    }

    return { feed: 'Hacker News', ok: true, items };
  } catch (err) {
    return { feed: 'Hacker News', ok: false, error: err.message, items: [] };
  }
}

async function fetchHuggingFaceDailyPapers() {
  try {
    const resp = await fetchWithTimeout('https://huggingface.co/api/daily_papers?limit=15', 10000);
    if (!resp.ok) return { feed: 'Hugging Face Daily Papers', ok: false, error: `HTTP ${resp.status}`, items: [] };
    const data = await resp.json();
    if (!Array.isArray(data)) return { feed: 'Hugging Face Daily Papers', ok: true, items: [] };

    const items = [];
    for (const entry of data.slice(0, 12)) {
      const paper = entry.paper || entry;
      const id = paper.id;
      const title = stripHtmlTags(paper.title || entry.title || '').slice(0, 260);
      if (!id || !title) continue;
      const upvotes = Number(paper.upvotes || entry.upvotes || 0);
      const publishedAt = entry.publishedAt || paper.publishedAt || new Date().toISOString();
      const parsedTs = Date.parse(publishedAt);

      items.push({
        title: `[Paper] ${title}`,
        url: `https://huggingface.co/papers/${encodeURIComponent(id)}`,
        source: 'Hugging Face Daily Papers',
        tier: 1,
        bucket: 'AI Research',
        published_at: Number.isNaN(parsedTs) ? new Date().toISOString() : new Date(parsedTs).toISOString(),
        published_ts: Number.isNaN(parsedTs) ? Date.now() : parsedTs,
        summary: stripHtmlTags(paper.summary || entry.summary || '').slice(0, 1100),
        hn_score: upvotes * 3,
        hn_comments: 0
      });
    }
    return { feed: 'Hugging Face Daily Papers', ok: true, items };
  } catch (err) {
    return { feed: 'Hugging Face Daily Papers', ok: false, error: err.message, items: [] };
  }
}

async function ingestAllSources({ windowHours = 30, excludedKeywords = [] } = {}) {
  const maxAgeMs = windowHours * 60 * 60 * 1000;
  const cutoffMs = Date.now() - maxAgeMs;
  const lowerExcluded = (excludedKeywords || []).map((k) => String(k).toLowerCase().trim()).filter(Boolean);

  const tasks = [
    ...RSS_FEEDS.map((f) => fetchRssFeed(f)),
    fetchHackerNewsTop(maxAgeMs),
    fetchHuggingFaceDailyPapers()
  ];

  const results = await Promise.all(tasks);
  const feedReport = [];
  const rawItems = [];

  for (const r of results) {
    feedReport.push({
      feed: r.feed,
      ok: r.ok,
      count: r.items.length,
      error: r.error || null
    });
    for (const item of r.items) {
      // Strictly keep recent stories within trailing windowHours
      if (item.published_ts && item.published_ts < cutoffMs) continue;
      // Exclude spam/blocked keywords
      const textLower = `${item.title} ${item.summary}`.toLowerCase();
      if (lowerExcluded.some((kw) => textLower.includes(kw))) continue;
      rawItems.push(item);
    }
  }

  return {
    items: rawItems,
    feedReport,
    feedsSucceeded: feedReport.filter((f) => f.ok).length,
    feedsTotal: feedReport.length
  };
}

module.exports = {
  RSS_FEEDS,
  USER_AGENT,
  stripHtmlTags,
  isSafeExternalUrl,
  readTextCapped,
  fetchWithTimeout,
  ingestAllSources
};
