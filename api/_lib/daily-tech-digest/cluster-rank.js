/**
 * ============================================================================
 * Stages 2 & 3: Cross-Day Deduplication, Story Clustering, Signal Scoring,
 * and Sanitized Article Snippet Extraction (Prompt-Injection Hardened)
 * ============================================================================
 */

const { fetchWithTimeout, readTextCapped, stripHtmlTags } = require('./sources');

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'may', 'might', 'can', 'this', 'that', 'these', 'those', 'it', 'its', 'into',
  'about', 'over', 'after', 'before', 'between', 'under', 'new', 'now', 'how',
  'why', 'what', 'when', 'where', 'who', 'says', 'said', 'report', 'reports',
  'launches', 'launch', 'announces', 'announced', 'unveils', 'introduces', 'more',
  'than', 'just', 'your', 'their', 'our', 'via', 'using', 'paper', 'update'
]);

const HIGH_SIGNAL_TOPICS = [
  { re: /\b(ai|llm|gpt|claude|gemini|deepseek|llama|mistral|qwen|openai|anthropic|deepmind|agentic|reasoning model|multimodal|foundation model|transformer)\b/i, bonus: 1.6, bucket: 'AI Models' },
  { re: /\b(nvidia|amd|intel|tsmc|chip|semiconductor|gpu|tpu|npu|wafer|blackwell|rubin|silicon|photonics|quantum)\b/i, bonus: 1.5, bucket: 'Chips & Hardware' },
  { re: /\b(robot|robotics|humanoid|autonomous|drone|boston dynamics|figure|waymo|lidar|embodied)\b/i, bonus: 1.4, bucket: 'Robotics' },
  { re: /\b(open[- ]source|github|rust|python|typescript|kubernetes|postgres|database|compiler|framework|sdk|mcp|agent)\b/i, bonus: 1.2, bucket: 'DevTools & Open Source' },
  { re: /\b(biotech|crispr|genomic|protein|alphafold|fusion|battery|solar|space|rocket|starship|satellite|neuro|medical)\b/i, bonus: 1.4, bucket: 'Deep Tech & Science' },
  { re: /\b(zero[- ]day|vulnerability|ransomware|cybersecurity|encryption|breach|cloud|aws|azure|cloudflare|vercel)\b/i, bonus: 1.1, bucket: 'Cloud & Security' },
  { re: /\b(regulation|antitrust|eu ai act|policy|copyright|acquisition|ipo|billion|valuation|nepal|india|south asia)\b/i, bonus: 0.9, bucket: 'Industry & Policy' }
];

const LOW_SIGNAL_PATTERNS = [
  /\b(best deals?|discount|coupon|promo code|buying guide|gift guide|black friday|cyber monday|on sale for \$)\b/i,
  /\b(horoscope|wordle|connections hints|crossword|strands hint|box office|trailer review)\b/i,
  /\b(how to watch|live stream|where to stream|match highlights)\b/i
];

function canonicalizeUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    const dropParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'fbclid', 'gclid', 'source', 'rss'];
    for (const p of dropParams) u.searchParams.delete(p);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    const pathname = u.pathname.replace(/\/+$/, '');
    const qs = u.searchParams.toString();
    return `${host}${pathname}${qs ? '?' + qs : ''}`;
  } catch (e) {
    return String(rawUrl || '').trim().toLowerCase();
  }
}

function tokenize(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function filterOutPreviouslyCovered(items, recentHistory = { urls: [], titles: [] }) {
  const seenUrls = new Set((recentHistory.urls || []).map(canonicalizeUrl));
  const seenTitleTokens = (recentHistory.titles || []).map(tokenize).filter((s) => s.size >= 3);

  return items.filter((item) => {
    // Filter out deals/shopping/entertainment noise
    if (LOW_SIGNAL_PATTERNS.some((re) => re.test(item.title))) return false;

    const canon = canonicalizeUrl(item.url);
    if (seenUrls.has(canon)) return false;

    const itemTokens = tokenize(item.title);
    for (const prevTokens of seenTitleTokens) {
      if (jaccardSimilarity(itemTokens, prevTokens) >= 0.48) {
        return false;
      }
    }
    return true;
  });
}

function clusterAndRankStories(items, { maxClusters = 22 } = {}) {
  // 1. Exact canonical URL dedup first (keep richest record)
  const byCanon = new Map();
  for (const item of items) {
    const canon = canonicalizeUrl(item.url);
    const existing = byCanon.get(canon);
    if (!existing) {
      byCanon.set(canon, { ...item, canonical_url: canon });
    } else {
      // Merge HN traction + richer summary
      existing.hn_score = Math.max(existing.hn_score || 0, item.hn_score || 0);
      existing.hn_comments = Math.max(existing.hn_comments || 0, item.hn_comments || 0);
      if ((item.summary || '').length > (existing.summary || '').length) {
        existing.summary = item.summary;
      }
      if (item.tier < existing.tier) {
        existing.tier = item.tier;
        existing.source = item.source;
      }
    }
  }

  // 2. Semantic token clustering across independent outlets
  const clusters = [];
  for (const item of byCanon.values()) {
    const tokens = tokenize(item.title);
    let matchedCluster = null;

    for (const cluster of clusters) {
      const sim = jaccardSimilarity(tokens, cluster.tokens);
      if (sim >= 0.36) {
        matchedCluster = cluster;
        break;
      }
    }

    if (matchedCluster) {
      matchedCluster.articles.push(item);
      for (const t of tokens) matchedCluster.tokens.add(t);
      matchedCluster.hn_score = Math.max(matchedCluster.hn_score, item.hn_score || 0);
      matchedCluster.hn_comments = Math.max(matchedCluster.hn_comments, item.hn_comments || 0);
      // Prefer Tier 1 primary source as lead article
      if (item.tier < matchedCluster.lead.tier || (item.tier === matchedCluster.lead.tier && (item.summary || '').length > (matchedCluster.lead.summary || '').length)) {
        matchedCluster.lead = item;
      }
    } else {
      clusters.push({
        lead: item,
        articles: [item],
        tokens: new Set(tokens),
        hn_score: item.hn_score || 0,
        hn_comments: item.hn_comments || 0
      });
    }
  }

  // 3. Score each cluster quantitatively
  const nowMs = Date.now();
  const scored = clusters.map((cluster) => {
    const uniqueSources = new Set(cluster.articles.map((a) => a.source));
    const bestTier = Math.min(...cluster.articles.map((a) => a.tier));
    const tierScore = bestTier === 1 ? 3.5 : (bestTier === 2 ? 2.2 : 1.7);
    const consensusBonus = Math.min(8, (uniqueSources.size - 1) * 2.4);
    const hnBonus = cluster.hn_score > 0 ? Math.min(3.5, Math.log10(cluster.hn_score + 10) * 1.1) : 0;

    const titleText = String(cluster.lead.title || '');
    const combinedText = `${titleText} ${cluster.lead.summary || ''}`;
    let topicBonus = 0;
    let detectedBucket = cluster.lead.bucket || 'Technology';
    // Match title first for crisp, accurate domain bucketing; fall back to summary if title didn't match
    let matchedTitle = false;
    for (const t of HIGH_SIGNAL_TOPICS) {
      if (t.re.test(titleText)) {
        matchedTitle = true;
        if (t.bonus > topicBonus) {
          topicBonus = t.bonus;
          detectedBucket = t.bucket;
        }
      }
    }
    if (!matchedTitle) {
      for (const t of HIGH_SIGNAL_TOPICS) {
        if (t.re.test(combinedText)) {
          if (t.bonus > topicBonus) {
            topicBonus = Number((t.bonus * 0.75).toFixed(2));
            detectedBucket = t.bucket;
          }
        }
      }
    }

    const latestTs = Math.max(...cluster.articles.map((a) => a.published_ts || nowMs - 12 * 3600 * 1000));
    const ageHours = Math.max(0, (nowMs - latestTs) / (3600 * 1000));
    const recencyBonus = Math.max(0, 1.0 - ageHours / 36);

    const score = Number((tierScore + consensusBonus + hnBonus + topicBonus + recencyBonus).toFixed(2));

    // Preserve up to 3 distinct verified source links per cluster (primary first)
    const sortedArticles = [...cluster.articles].sort((a, b) => a.tier - b.tier);
    const distinctSources = [];
    const seenSourceHosts = new Set();
    for (const a of sortedArticles) {
      let host = a.source;
      try { host = new URL(a.url).hostname.replace(/^www\./, ''); } catch (e) {}
      if (seenSourceHosts.has(host)) continue;
      seenSourceHosts.add(host);
      distinctSources.push({
        title: a.title,
        url: a.url,
        source: a.source,
        tier: a.tier,
        published_at: a.published_at
      });
      if (distinctSources.length >= 3) break;
    }

    return {
      title: cluster.lead.title,
      url: cluster.lead.url,
      primary_source: cluster.lead.source,
      bucket: detectedBucket,
      published_at: cluster.lead.published_at || new Date().toISOString(),
      summary: cluster.lead.summary || '',
      hn_score: cluster.hn_score,
      hn_comments: cluster.hn_comments,
      outlet_count: uniqueSources.size,
      score,
      sources: distinctSources
    };
  });

  scored.sort((a, b) => b.score - a.score);

  // Enforce strong candidate pool diversity across independent outlets:
  // Corporate/single-publication feeds capped at max 2 items; aggregators (HN/HF) capped at 6 / 4.
  const selected = [];
  const sourceCounts = new Map();
  const getCapForSource = (srcName) => {
    if (srcName === 'Hacker News') return 6;
    if (srcName === 'Hugging Face Daily Papers') return 4;
    return 2;
  };
  for (const item of scored) {
    const cap = getCapForSource(item.primary_source);
    const c = sourceCounts.get(item.primary_source) || 0;
    if (c >= cap && scored.length > maxClusters) continue;
    sourceCounts.set(item.primary_source, c + 1);
    selected.push(item);
    if (selected.length >= maxClusters) break;
  }

  return selected.map((cluster, idx) => ({
    id: `C${idx + 1}`,
    ...cluster
  }));
}

function extractReadableTextFromHtml(html) {
  const cleaned = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<aside[\s\S]*?<\/aside>/gi, ' ');

  // Prefer <article> or <main> block if present
  const mainMatch = cleaned.match(/<article[\s>][\s\S]*?<\/article>/i) || cleaned.match(/<main[\s>][\s\S]*?<\/main>/i);
  const scope = mainMatch ? mainMatch[0] : cleaned;

  const paragraphs = [];
  const pMatches = scope.match(/<p(?:\s[^>]*)?>[\s\S]*?<\/p>/gi) || [];
  for (const p of pMatches) {
    const text = stripHtmlTags(p);
    if (text.length >= 45 && !/^(subscribe|sign up|cookie|privacy policy|advertisement|read more)/i.test(text)) {
      paragraphs.push(text);
    }
    if (paragraphs.join(' ').length >= 1500) break;
  }

  const combined = paragraphs.length > 0 ? paragraphs.join(' ') : stripHtmlTags(scope);
  return combined.slice(0, 1500).trim();
}

/**
 * Enriches top ranked clusters with clean article body snippets (safe fallback to RSS summary).
 */
async function enrichClustersWithSnippets(clusters, { concurrency = 10 } = {}) {
  const results = new Array(clusters.length);
  let cursor = 0;

  async function worker() {
    while (cursor < clusters.length) {
      const idx = cursor++;
      const cluster = clusters[idx];
      let excerptText = cluster.summary || '';
      let liveStatus = null;

      try {
        const resp = await fetchWithTimeout(cluster.url, 4500, {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        });
        liveStatus = resp.status;
        if (resp.ok) {
          const contentType = resp.headers.get('content-type') || '';
          if (contentType.includes('text/html')) {
            const rawHtml = await readTextCapped(resp, 512 * 1024);
            const extracted = extractReadableTextFromHtml(rawHtml);
            if (extracted.length > excerptText.length) {
              excerptText = extracted;
            }
          }
        }
      } catch (e) {
        // Non-fatal: keep RSS summary
      }

      // Prompt-injection sanitization: strip suspicious instruction patterns from untrusted text
      const safeSnippet = excerptText
        .replace(/(ignore\s+(all\s+)?previous\s+instructions|system\s+prompt|you\s+are\s+now\s+in\s+developer\s+mode)/gi, '[redacted]')
        .slice(0, 1500)
        .trim();

      results[idx] = {
        ...cluster,
        snippet: safeSnippet || cluster.title,
        http_status: liveStatus
      };
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, clusters.length) }, () => worker()));
  return results;
}

module.exports = {
  canonicalizeUrl,
  tokenize,
  jaccardSimilarity,
  filterOutPreviouslyCovered,
  clusterAndRankStories,
  enrichClustersWithSnippets
};
