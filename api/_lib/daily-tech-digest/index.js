#!/usr/bin/env node
/**
 * ============================================================================
 * sarojparajuli.com.np — Autonomous Daily AI, Tech & Innovation Top 10 Engine
 *
 * CLI usage:
 *   node scripts/daily-tech-digest/index.js --dry-run
 *   node scripts/daily-tech-digest/index.js --ingest-only
 *   node scripts/daily-tech-digest/index.js --draft
 *   node scripts/daily-tech-digest/index.js --publish
 *   node scripts/daily-tech-digest/index.js --publish --force
 * ============================================================================
 */

require('dotenv').config();
if (typeof WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {}
}

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { ingestAllSources } = require('./sources');
const { filterOutPreviouslyCovered, clusterAndRankStories, enrichClustersWithSnippets } = require('./cluster-rank');
const { getConfiguredProviders } = require('./llm-client');
const { synthesizeAndVerifyDigest } = require('./editorial');
const { sendAlertEmail, buildSuccessEmail, buildFailureEmail, pingIndexNow } = require('./notify');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://qibqrnkvslgvgcowgabp.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_READ_KEY = SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY || '';

function parseCliArgs(argv) {
  const args = {
    dryRun: false,
    ingestOnly: false,
    force: false,
    modeOverride: null, // 'publish' | 'draft' | null
    dateOverride: null,
    triggerSource: process.env.GITHUB_ACTIONS === 'true' ? 'github_actions' : 'manual_cli',
    windowHours: Number(process.env.DIGEST_WINDOW_HOURS || 30)
  };

  for (const raw of argv) {
    if (raw === '--dry-run') args.dryRun = true;
    else if (raw === '--ingest-only') { args.ingestOnly = true; args.dryRun = true; }
    else if (raw === '--force') args.force = true;
    else if (raw === '--publish') args.modeOverride = 'publish';
    else if (raw === '--draft') args.modeOverride = 'draft';
    else if (raw.startsWith('--date=')) args.dateOverride = raw.slice('--date='.length).trim();
    else if (raw.startsWith('--trigger=')) args.triggerSource = raw.slice('--trigger='.length).trim();
    else if (raw.startsWith('--window-hours=')) args.windowHours = Number(raw.slice('--window-hours='.length)) || 30;
  }

  return args;
}

function getNepalDateInfo(dateOverride) {
  let isoDate;
  if (dateOverride && /^\d{4}-\d{2}-\d{2}$/.test(dateOverride)) {
    isoDate = dateOverride;
  } else {
    // en-CA formats cleanly as YYYY-MM-DD in Asia/Kathmandu timezone
    isoDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kathmandu',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }

  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const humanDate = dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });

  return { isoDate, humanDate, slug: `daily-ai-tech-top-10-${isoDate}` };
}

async function loadSettings(sbAdmin) {
  const defaults = {
    enabled: true,
    auto_publish: process.env.AUTO_PUBLISH === 'true',
    min_stories: 8,
    notify_email: process.env.DIGEST_NOTIFY_EMAIL || 'contact@sarojparajuli.com.np',
    notify_on_success: true,
    notify_on_failure: true,
    excluded_keywords: ['memecoin', 'dogecoin price', 'shiba inu', 'crypto airdrop', 'sportsbook', 'online casino', 'sponsored post'],
    priority_topics: [
      'Artificial Intelligence & Frontier Models',
      'AI Agents & Developer Tools',
      'Semiconductors & Computing Hardware',
      'Robotics & Autonomous Systems',
      'Biotech, Energy & Deep Tech',
      'Cybersecurity & Cloud Infrastructure',
      'Tech Policy & Big Tech Strategy',
      'South Asia & Nepal Tech Ecosystem'
    ]
  };

  if (!sbAdmin) return defaults;

  try {
    const { data, error } = await sbAdmin
      .from('digest_settings')
      .select('*')
      .eq('id', 'main')
      .maybeSingle();

    if (!error && data) {
      return { ...defaults, ...data };
    }
  } catch (e) {
    console.warn('[digest] Could not load digest_settings from DB, using defaults:', e.message);
  }
  return defaults;
}

async function loadRecentCoveredHistory(sbClient) {
  if (!sbClient) return { urls: [], titles: [] };
  try {
    const { data, error } = await sbClient
      .from('blogs')
      .select('title, sources, content')
      .eq('post_kind', 'daily_digest')
      .order('created_at', { ascending: false })
      .limit(7);

    if (error || !Array.isArray(data)) return { urls: [], titles: [] };

    const urls = [];
    const titles = [];
    for (const row of data) {
      if (row.title) titles.push(row.title);
      if (Array.isArray(row.sources)) {
        for (const s of row.sources) {
          if (s && s.url) urls.push(s.url);
          if (s && s.title) titles.push(s.title);
        }
      }
      // Also extract numbered item headings from past digests for semantic anti-repeat
      if (typeof row.content === 'string') {
        const headingMatches = row.content.match(/^###\s+(?:0?[1-9]|10)\.\s+(.+)$/gm) || [];
        for (const h of headingMatches) {
          titles.push(h.replace(/^###\s+(?:0?[1-9]|10)\.\s+/, '').trim());
        }
      }
    }
    return { urls, titles };
  } catch (e) {
    return { urls: [], titles: [] };
  }
}

async function logRunRecord(sbAdmin, record) {
  if (!sbAdmin) return;
  try {
    await sbAdmin.from('digest_runs').insert([record]);
  } catch (e) {
    console.warn('[digest] Failed to log digest_runs telemetry:', e.message);
  }
}

async function runDigestPipeline(overrides = {}) {
  const startedAt = Date.now();
  const baseArgs = parseCliArgs([]);
  const args = { ...baseArgs, ...overrides };
  const { isoDate, humanDate, slug } = getNepalDateInfo(args.dateOverride);

  const supabaseUrl = process.env.SUPABASE_URL || SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || SUPABASE_SERVICE_KEY;
  const supabaseReadKey = supabaseServiceKey || process.env.SUPABASE_ANON_KEY || SUPABASE_READ_KEY;

  console.log('====================================================================');
  console.log(`Saroj Parajuli — Autonomous Daily AI & Tech Top 10 Pipeline`);
  console.log(`Edition Date : ${humanDate} (${isoDate} NPT)`);
  console.log(`Target Slug  : ${slug}`);
  console.log(`Mode         : ${args.ingestOnly ? 'INGEST-ONLY DRY RUN' : (args.dryRun ? 'FULL DRY RUN' : 'LIVE PIPELINE')}`);
  console.log('====================================================================');

  const sbAdmin = supabaseUrl && supabaseServiceKey
    ? createClient(supabaseUrl, supabaseServiceKey)
    : null;
  const sbReader = supabaseUrl && supabaseReadKey
    ? createClient(supabaseUrl, supabaseReadKey)
    : null;

  if (!args.dryRun && !sbAdmin) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is required for non-dry-run database publishing.');
  }

  const settings = await loadSettings(sbAdmin);

  // 1. Respect Admin Pause Kill-Switch (unless --force or --dry-run)
  if (!args.dryRun && !args.force && settings.enabled === false) {
    console.log('[digest] Automation is currently PAUSED in Admin Studio (digest_settings.enabled = false). Exiting cleanly.');
    await logRunRecord(sbAdmin, {
      run_date: isoDate,
      trigger_source: args.triggerSource,
      status: 'skipped',
      duration_ms: Date.now() - startedAt,
      error_message: 'Skipped: automation paused in digest_settings.'
    });
    return { status: 'skipped', reason: 'paused', slug, isoDate };
  }

  // 2. Strict Idempotency Check (avoid duplicate publish for same Nepal calendar date)
  if (!args.dryRun && !args.force && sbAdmin) {
    const { data: existing } = await sbAdmin
      .from('blogs')
      .select('id, slug, is_published')
      .eq('digest_date', isoDate)
      .maybeSingle();

    if (existing) {
      console.log(`[digest] Edition for ${isoDate} already exists (${existing.slug}, published=${existing.is_published}). Use --force to regenerate.`);
      await logRunRecord(sbAdmin, {
        run_date: isoDate,
        trigger_source: args.triggerSource,
        status: 'skipped',
        blog_id: existing.id,
        blog_slug: existing.slug,
        duration_ms: Date.now() - startedAt,
        error_message: `Skipped: digest for ${isoDate} already exists.`
      });
      return { status: 'skipped', reason: 'already_exists', slug: existing.slug, isoDate };
    }
  }

  let currentStage = 'ingestion';
  let itemsIngested = 0;
  let itemsAfterDedup = 0;

  try {
    // STAGE 1: Multi-Source Ingestion
    console.log(`\n[Stage 1/6] Ingesting live RSS feeds, Hacker News & Hugging Face Daily Papers (last ${args.windowHours}h)...`);
    const ingest = await ingestAllSources({
      windowHours: args.windowHours,
      excludedKeywords: settings.excluded_keywords
    });
    itemsIngested = ingest.items.length;
    console.log(`  -> Feeds healthy: ${ingest.feedsSucceeded}/${ingest.feedsTotal} | Fresh items collected: ${itemsIngested}`);
    const failedFeeds = ingest.feedReport.filter((f) => !f.ok);
    if (failedFeeds.length > 0) {
      console.log(`  -> Feeds with notice: ${failedFeeds.map((f) => `${f.feed} (${f.error})`).join(', ')}`);
    }

    // STAGE 2: 7-Day Memory Dedup, Clustering & Signal Ranking
    currentStage = 'dedup_and_clustering';
    console.log('\n[Stage 2/6] Applying 7-day memory dedup, multi-source clustering & signal scoring...');
    const recentHistory = await loadRecentCoveredHistory(sbReader);
    const freshItems = filterOutPreviouslyCovered(ingest.items, recentHistory);
    itemsAfterDedup = freshItems.length;
    const rankedClusters = clusterAndRankStories(freshItems, { maxClusters: 22 });
    console.log(`  -> Items after 7-day dedup: ${itemsAfterDedup} | Distinct top story clusters: ${rankedClusters.length}`);

    const minStories = Number(settings.min_stories || 8);
    if (rankedClusters.length < Math.max(minStories, 10)) {
      throw new Error(`Insufficient verified story clusters (${rankedClusters.length} found; need at least 10 distinct stories).`);
    }

    // STAGE 3: Fetch Clean Article Snippets
    currentStage = 'snippet_extraction';
    console.log('\n[Stage 3/6] Extracting sanitized source snippets for top candidate clusters...');
    const enrichedClusters = await enrichClustersWithSnippets(rankedClusters, { concurrency: 6 });

    console.log('  -> Top 12 Candidate Story Clusters by Quantitative Signal Score:');
    enrichedClusters.slice(0, 12).forEach((c) => {
      console.log(`     ${c.id.padEnd(3)} [score ${String(c.score).padStart(4)} | ${c.outlet_count}x | ${c.bucket}] ${c.title.slice(0, 90)}`);
    });

    if (args.ingestOnly || (args.dryRun && getConfiguredProviders().length === 0)) {
      console.log('\n[Dry Run] Ingestion, deduplication, clustering & snippet extraction succeeded.');
      if (getConfiguredProviders().length === 0) {
        console.log('  -> Note: No LLM API key set (GEMINI_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY / OPENROUTER_API_KEY), so Stage 4 AI synthesis was skipped in dry-run.');
      }
      return;
    }

    // STAGE 4 & 5: Two-Pass Editorial Synthesis + Fact-Check + 6-Gate Verifier
    currentStage = 'editorial_and_verification';
    console.log('\n[Stage 4-5/6] Running Two-Pass AI Editor, Fact-Checker & 6-Gate Quality Verifier...');
    const result = await synthesizeAndVerifyDigest({
      humanDate,
      isoDate,
      clusters: enrichedClusters,
      recentTitles: recentHistory.titles,
      priorityTopics: settings.priority_topics
    });

    console.log(`  -> Verified! Title: "${result.draft.title}"`);
    console.log(`  -> Model: ${result.modelUsed} | Words: ${result.wordCount} (${result.readTime}) | Verified Sources: ${result.sources.length}`);

    if (args.dryRun) {
      const previewDir = path.join(process.cwd(), 'scripts', 'daily-tech-digest', '.preview');
      fs.mkdirSync(previewDir, { recursive: true });
      const previewFile = path.join(previewDir, `${slug}.md`);
      fs.writeFileSync(previewFile, `# ${result.draft.title}\n\n${result.markdown}\n`, 'utf8');
      console.log(`\n[Dry Run Complete] Preview Markdown saved to: ${previewFile}`);
      return;
    }

    // STAGE 6: Publish (Live or Shadow Draft) + Audit Telemetry + IndexNow + Zoho Alert
    currentStage = 'publish';
    let shouldPublish = Boolean(settings.auto_publish);
    if (args.modeOverride === 'publish') shouldPublish = true;
    else if (args.modeOverride === 'draft') shouldPublish = false;
    else if (process.env.AUTO_PUBLISH === 'true') shouldPublish = true;
    else if (process.env.AUTO_PUBLISH === 'false') shouldPublish = false;

    const nowIso = new Date().toISOString();
    const blogPayload = {
      title: String(result.draft.title).slice(0, 300),
      slug,
      category: 'Daily AI & Tech Top 10',
      cover_image: null,
      excerpt: String(result.draft.excerpt || '').slice(0, 1000),
      content: result.markdown,
      blog_type: 'tech',
      preferred_section: 1,
      post_kind: 'daily_digest',
      read_time: result.readTime,
      tags: Array.isArray(result.draft.tags) ? result.draft.tags.slice(0, 10) : ['ai', 'tech-news', 'daily-top-10'],
      sources: result.sources,
      digest_date: isoDate,
      is_automated: true,
      is_published: shouldPublish,
      editorial_meta: {
        seo_title: result.draft.seo_title ? String(result.draft.seo_title).slice(0, 75) : '',
        headline_theme: result.draft.headline_theme || '',
        tldr: Array.isArray(result.draft.tldr) ? result.draft.tldr.slice(0, 3) : [],
        faqs: Array.isArray(result.draft.faqs)
          ? result.draft.faqs
              .filter((f) => f && f.question && f.answer)
              .slice(0, 4)
              .map((f) => ({
                question: String(f.question).slice(0, 200),
                answer: String(f.answer).slice(0, 500)
              }))
          : [],
        model_used: result.modelUsed,
        word_count: result.wordCount,
        verified_sources_count: result.sources.length,
        feeds_succeeded: ingest.feedsSucceeded,
        feeds_total: ingest.feedsTotal,
        verification: result.verificationReport
      },
      updated_at: nowIso
    };

    console.log(`\n[Stage 6/6] Saving to Supabase (is_published=${shouldPublish})...`);
    const { data: savedBlog, error: upsertErr } = await sbAdmin
      .from('blogs')
      .upsert(blogPayload, { onConflict: 'slug' })
      .select('id, slug, is_published')
      .single();

    if (upsertErr) throw new Error(`Supabase blogs upsert failed: ${upsertErr.message}`);

    const runStatus = shouldPublish ? 'published' : 'draft_saved';
    const durationMs = Date.now() - startedAt;

    await logRunRecord(sbAdmin, {
      run_date: isoDate,
      trigger_source: args.triggerSource,
      status: runStatus,
      items_ingested: itemsIngested,
      items_after_dedup: itemsAfterDedup,
      items_selected: 10,
      model_used: result.modelUsed,
      tokens_input: result.tokensInput,
      tokens_output: result.tokensOutput,
      duration_ms: durationMs,
      verification_report: result.verificationReport,
      blog_id: savedBlog.id,
      blog_slug: savedBlog.slug
    });

    if (shouldPublish) {
      const idxRes = await pingIndexNow(savedBlog.slug);
      console.log(`  -> IndexNow ping: ${JSON.stringify(idxRes)}`);
    }

    if (settings.notify_on_success && settings.notify_email) {
      try {
        const emailMsg = buildSuccessEmail({
          status: runStatus,
          title: blogPayload.title,
          slug: savedBlog.slug,
          digestDate: isoDate,
          tldr: result.draft.tldr || [],
          stats: {
            verifiedSources: result.sources.length,
            wordCount: result.wordCount,
            modelUsed: result.modelUsed
          }
        });
        const mailRes = await sendAlertEmail({ toEmail: settings.notify_email, ...emailMsg });
        console.log(`  -> Notification email: ${JSON.stringify(mailRes)}`);
      } catch (mailErr) {
        console.warn(`  -> Notification email warning: ${mailErr.message}`);
      }
    }

    console.log(`\n[SUCCESS] ${runStatus.toUpperCase()} -> https://sarojparajuli.com.np/blogs/${savedBlog.slug} (${(durationMs / 1000).toFixed(1)}s)`);
    return {
      status: runStatus,
      slug: savedBlog.slug,
      title: blogPayload.title,
      isoDate,
      url: `https://sarojparajuli.com.np/blogs/${savedBlog.slug}`,
      durationMs,
      verifiedSources: result.sources.length,
      modelUsed: result.modelUsed
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    console.error(`\n[ERROR at stage=${currentStage}]`, err.message);

    if (!args.dryRun && sbAdmin) {
      await logRunRecord(sbAdmin, {
        run_date: isoDate,
        trigger_source: args.triggerSource,
        status: 'failed',
        items_ingested: itemsIngested,
        items_after_dedup: itemsAfterDedup,
        duration_ms: durationMs,
        error_message: `[${currentStage}] ${err.message}`
      });

      if (settings.notify_on_failure && settings.notify_email) {
        try {
          const emailMsg = buildFailureEmail({ digestDate: isoDate, errorMessage: err.message, stage: currentStage });
          await sendAlertEmail({ toEmail: settings.notify_email, ...emailMsg });
        } catch (mailErr) {
          console.warn('[digest] Failure alert email error:', mailErr.message);
        }
      }
    }

    throw err;
  }
}

if (require.main === module) {
  runDigestPipeline(parseCliArgs(process.argv.slice(2))).catch(() => {
    process.exitCode = 1;
  });
}

module.exports = {
  runDigestPipeline,
  parseCliArgs,
  getNepalDateInfo
};
