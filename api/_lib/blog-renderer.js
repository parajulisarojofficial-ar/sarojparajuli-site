/**
 * ============================================================================
 * sarojparajuli.com.np — XSS-Safe Markdown & SSR Blog Page Renderer
 * Renders Supabase-hosted articles & Daily AI/Tech Top 10 Briefings with
 * full SEO metadata, OpenGraph/Twitter cards, JSON-LD, dark/light sync,
 * reading progress bar, font size controls, verified sources, and Prev/Next Day.
 * ============================================================================
 */

const SITE_ORIGIN = 'https://sarojparajuli.com.np';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/assets/passport_photo.jpg`;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeUrl(url) {
  if (!url || typeof url !== 'string') return '#';
  const trimmed = url.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!trimmed) return '#';
  // Block protocol-relative open redirects (e.g. //evil.com)
  if (trimmed.startsWith('//')) return '#';
  const compact = trimmed.replace(/\s+/g, '');
  if (/^(javascript|vbscript|data):/i.test(compact)) return '#';
  if (/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(trimmed)) return trimmed;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(compact)) {
    return '/' + trimmed.replace(/^\.?\//, '');
  }
  return '#';
}

function formatHumanDate(rawDate) {
  if (!rawDate) return 'Recent';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(rawDate))) {
    const [y, m, d] = String(rawDate).split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return dt.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC'
    });
  }
  const dt = new Date(rawDate);
  if (Number.isNaN(dt.getTime())) return String(rawDate);
  return dt.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Kathmandu'
  });
}

function renderInlineMarkdown(rawText) {
  // Escape ALL raw HTML first — guarantees zero XSS regardless of upstream content
  let s = escapeHtml(rawText);

  // Inline code spans (protect contents from bold/italic/link transforms)
  const codePlaceholders = [];
  s = s.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(
      `<code class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-sky-700 dark:text-sky-300 font-mono text-[0.88em]">${code}</code>`
    );
    return `\u0000CODE${idx}\u0000`;
  });

  // Markdown links: [label](url)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, rawHref) => {
    // Unescape &amp; in URL for sanitization then re-escape safely
    const decodedHref = rawHref.replace(/&amp;/g, '&');
    const safeHref = sanitizeUrl(decodedHref);
    if (safeHref === '#') return label;
    const isExternal = /^https?:\/\//i.test(safeHref);
    const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${escapeHtml(safeHref)}"${attrs} class="text-sky-600 dark:text-sky-400 hover:underline font-medium">${label}</a>`;
  });

  // Bold + italic
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-slate-900 dark:text-white">$1</strong>');
  s = s.replace(/(^|[\s(>])\*([^*\n]+)\*(?=$|[\s.,;:!?<)])/g, '$1<em>$2</em>');

  // Restore inline code
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codePlaceholders[Number(idx)] || '');

  return s;
}

/**
 * Converts Markdown into clean, XSS-safe Tailwind-styled HTML.
 * Recognizes numbered daily Top 10 headings (e.g. "### 01. Headline") for crisp visual styling.
 */
function renderSafeMarkdown(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inCodeBlock = false;
  let codeLines = [];
  let listType = null; // 'ul' | 'ol'
  let paraLines = [];

  const flushPara = () => {
    if (paraLines.length === 0) return;
    html.push(`<p class="leading-relaxed text-slate-700 dark:text-slate-300">${renderInlineMarkdown(paraLines.join(' '))}</p>`);
    paraLines = [];
  };

  const flushList = () => {
    if (!listType) return;
    html.push(listType === 'ol' ? '</ol>' : '</ul>');
    listType = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      flushPara();
      flushList();
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLines = [];
      } else {
        html.push(
          `<pre class="p-4 rounded-xl bg-slate-900 text-slate-100 border border-slate-800 overflow-x-auto text-xs sm:text-sm font-mono leading-relaxed my-4"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`
        );
        inCodeBlock = false;
        codeLines = [];
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    if (!trimmed) {
      flushPara();
      flushList();
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushPara();
      flushList();
      html.push('<hr class="my-6 border-slate-200 dark:border-slate-800">');
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      flushList();
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();

      // Special badge styling & anchor IDs for numbered Top 10 items ("### 01. ...")
      const topTenMatch = level === 3 && text.match(/^(0?[1-9]|10)[.)]\s+(.+)$/);
      if (topTenMatch) {
        const rank = String(topTenMatch[1]).padStart(2, '0');
        const headline = topTenMatch[2];
        html.push(
          `<h3 id="story-${rank}" class="scroll-mt-24 mt-8 mb-3 pt-5 border-t border-slate-200/80 dark:border-slate-800/80 flex items-start gap-3 text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">` +
            `<span class="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300 font-mono text-xs font-extrabold shrink-0 mt-0.5">${rank}</span>` +
            `<span>${renderInlineMarkdown(headline)}</span>` +
          `</h3>`
        );
      } else if (level === 1 || level === 2) {
        html.push(
          `<h2 class="mt-8 mb-3 font-serif text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">${renderInlineMarkdown(text)}</h2>`
        );
      } else if (level === 3) {
        html.push(
          `<h3 class="mt-6 mb-2 text-lg sm:text-xl font-bold text-slate-900 dark:text-white">${renderInlineMarkdown(text)}</h3>`
        );
      } else {
        html.push(
          `<h4 class="mt-5 mb-2 text-base font-bold text-slate-800 dark:text-slate-100">${renderInlineMarkdown(text)}</h4>`
        );
      }
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      flushPara();
      flushList();
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      i--;
      html.push(
        `<blockquote class="my-4 pl-4 border-l-4 border-sky-500 bg-sky-500/5 dark:bg-sky-500/10 py-3 pr-4 rounded-r-xl text-sm sm:text-base text-slate-700 dark:text-slate-200 italic">${renderInlineMarkdown(quoteLines.join(' '))}</blockquote>`
      );
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      flushPara();
      flushList();
      const parseRow = (rowStr) =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(trimmed);
      i += 2; // Skip header + separator row
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      i--;

      const thead = headers
        .map((h) => `<th class="px-3.5 py-2.5 text-left font-mono text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300 font-semibold">${renderInlineMarkdown(h)}</th>`)
        .join('');
      const tbody = rows
        .map(
          (r) =>
            `<tr class="border-t border-slate-200 dark:border-slate-800">${r
              .map((c) => `<td class="px-3.5 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">${renderInlineMarkdown(c)}</td>`)
              .join('')}</tr>`
        )
        .join('');
      html.push(
        `<div class="my-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"><table class="w-full border-collapse bg-slate-50/60 dark:bg-slate-950/60"><thead class="bg-slate-100 dark:bg-slate-800/80"><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table></div>`
      );
      continue;
    }

    // Unordered list item
    const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
        html.push('<ul class="my-3 space-y-2 list-disc pl-6 text-slate-700 dark:text-slate-300">');
      }
      html.push(`<li class="leading-relaxed">${renderInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }

    // Ordered list item
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushPara();
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
        html.push('<ol class="my-3 space-y-2 list-decimal pl-6 text-slate-700 dark:text-slate-300">');
      }
      html.push(`<li class="leading-relaxed">${renderInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }

    // Regular paragraph line
    flushList();
    paraLines.push(trimmed);
  }

  flushPara();
  flushList();
  if (inCodeBlock && codeLines.length > 0) {
    html.push(
      `<pre class="p-4 rounded-xl bg-slate-900 text-slate-100 border border-slate-800 overflow-x-auto text-xs sm:text-sm font-mono leading-relaxed my-4"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`
    );
  }

  return html.join('\n');
}

function resolveOgImage(coverImage) {
  if (!coverImage || typeof coverImage !== 'string') return DEFAULT_OG_IMAGE;
  const trimmed = coverImage.trim();
  if (!trimmed) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${SITE_ORIGIN}/${trimmed.replace(/^\/+/, '')}`;
}

function renderSourcesSection(sources) {
  if (!Array.isArray(sources) || sources.length === 0) return '';
  const valid = sources.filter((s) => s && s.url && /^https?:\/\//i.test(String(s.url)));
  if (valid.length === 0) return '';

  const itemsHtml = valid
    .slice(0, 25)
    .map((src, idx) => {
      const safeUrl = escapeHtml(sanitizeUrl(src.url));
      const label = escapeHtml(src.title || src.source || src.url);
      const outlet = src.source ? `<span class="text-[11px] font-mono text-sky-600 dark:text-sky-400">${escapeHtml(src.source)}</span>` : '';
      return `<li class="flex items-start gap-2.5 text-xs sm:text-sm">
        <span class="font-mono text-[11px] text-slate-400 shrink-0 mt-0.5">[${String(idx + 1).padStart(2, '0')}]</span>
        <div class="min-w-0">
          <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="text-slate-800 dark:text-slate-200 hover:text-sky-600 dark:hover:text-sky-400 hover:underline font-medium break-words">${label}</a>
          ${outlet ? ` <span class="text-slate-400">&middot;</span> ${outlet}` : ''}
        </div>
      </li>`;
    })
    .join('\n');

  return `
    <section class="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h2 class="font-mono text-xs uppercase tracking-widest text-sky-600 dark:text-sky-400 font-bold">Verified Primary Sources (${valid.length})</h2>
        <span class="text-[11px] font-mono text-slate-500">All links checked at publish time</span>
      </div>
      <ul class="space-y-2 bg-slate-50 dark:bg-slate-950/70 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
        ${itemsHtml}
      </ul>
    </section>
  `;
}

function extractTopTenToc(markdown) {
  const items = [];
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  for (const line of lines) {
    const m = line.trim().match(/^###\s+(0?[1-9]|10)[.)]\s+(.+)$/);
    if (m) {
      const rank = String(m[1]).padStart(2, '0');
      const headline = m[2].replace(/\*\*/g, '').replace(/`/g, '').trim();
      items.push({ rank, position: Number(m[1]), id: `story-${rank}`, headline });
    }
  }
  return items;
}

function renderTopTenToc(tocItems) {
  if (!Array.isArray(tocItems) || tocItems.length < 3) return '';
  const links = tocItems
    .map(
      (item) =>
        `<li><a href="#${item.id}" class="flex items-start gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition">` +
          `<span class="font-mono text-[11px] font-bold text-sky-600 dark:text-sky-400 shrink-0 mt-0.5">${item.rank}</span>` +
          `<span class="hover:underline">${escapeHtml(item.headline)}</span>` +
        `</a></li>`
    )
    .join('\n');

  return `
    <nav aria-label="In today's Top 10" class="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
      <div class="font-mono text-[11px] uppercase tracking-widest text-sky-600 dark:text-sky-400 font-bold">Quick Jump &bull; Top ${tocItems.length} Stories</div>
      <ol class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">${links}</ol>
    </nav>`;
}

function renderFaqSection(faqs) {
  if (!Array.isArray(faqs) || faqs.length === 0) return '';
  const valid = faqs.filter((f) => f && f.question && f.answer).slice(0, 5);
  if (valid.length === 0) return '';

  const cards = valid
    .map(
      (f) => `
      <details class="group p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800" open>
        <summary class="cursor-pointer font-semibold text-sm sm:text-base text-slate-900 dark:text-white list-none flex items-center justify-between gap-2">
          <span>${escapeHtml(f.question)}</span>
          <span class="text-sky-500 font-mono text-xs shrink-0">+</span>
        </summary>
        <p class="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(f.answer)}</p>
      </details>`
    )
    .join('\n');

  return `
    <section class="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
      <h2 class="font-mono text-xs uppercase tracking-widest text-sky-600 dark:text-sky-400 font-bold">Key Questions Answered</h2>
      <div class="space-y-2.5">${cards}</div>
    </section>`;
}

function renderRelatedArticles(relatedPosts) {
  if (!Array.isArray(relatedPosts) || relatedPosts.length === 0) return '';
  const cards = relatedPosts
    .slice(0, 4)
    .map((p) => {
      const href = `/blogs/${encodeURIComponent(p.slug)}`;
      const dateStr = formatHumanDate(p.digest_date || p.created_at);
      return `
        <a href="${href}" class="group p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 hover:border-sky-500/40 transition flex flex-col justify-between gap-2">
          <div class="space-y-1">
            <span class="text-[10px] font-mono uppercase tracking-wider text-sky-600 dark:text-sky-400 font-semibold">${escapeHtml(p.category || 'Tech Updates')}</span>
            <h3 class="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 leading-snug line-clamp-2">${escapeHtml(p.title)}</h3>
          </div>
          <span class="text-[11px] font-mono text-slate-500">${escapeHtml(dateStr)} &rarr;</span>
        </a>`;
    })
    .join('\n');

  return `
    <section aria-label="More publications" class="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h2 class="font-mono text-xs uppercase tracking-widest text-sky-600 dark:text-sky-400 font-bold">More From Saroj&rsquo;s Tech Desk</h2>
        <a href="/blogs/archive" class="text-xs font-mono text-slate-500 hover:text-sky-400 hover:underline">Full Archive &rarr;</a>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${cards}</div>
    </section>`;
}

function renderPrevNextNav(prevDigest, nextDigest) {
  if (!prevDigest && !nextDigest) return '';
  const prevHtml = prevDigest
    ? `<a href="/blogs/${encodeURIComponent(prevDigest.slug)}" class="group p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 hover:border-sky-500/40 transition flex flex-col gap-1 text-left">
        <span class="text-[11px] font-mono uppercase tracking-wider text-slate-500">&larr; Previous Day (${escapeHtml(formatHumanDate(prevDigest.digest_date || prevDigest.created_at))})</span>
        <span class="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 line-clamp-2">${escapeHtml(prevDigest.title)}</span>
      </a>`
    : '<div></div>';

  const nextHtml = nextDigest
    ? `<a href="/blogs/${encodeURIComponent(nextDigest.slug)}" class="group p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 hover:border-sky-500/40 transition flex flex-col gap-1 text-right">
        <span class="text-[11px] font-mono uppercase tracking-wider text-slate-500">Next Day (${escapeHtml(formatHumanDate(nextDigest.digest_date || nextDigest.created_at))}) &rarr;</span>
        <span class="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 line-clamp-2">${escapeHtml(nextDigest.title)}</span>
      </a>`
    : '<div></div>';

  return `<nav aria-label="Daily briefing navigation" class="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3">${prevHtml}${nextHtml}</nav>`;
}

function renderBlogHtmlPage(blog, { prevDigest = null, nextDigest = null, relatedPosts = [] } = {}) {
  const isDailyDigest = blog.post_kind === 'daily_digest' || Boolean(blog.is_automated);
  const isPersonal = blog.preferred_section === 0 || blog.blog_type === 'personal';
  const title = blog.title || 'Article';
  const meta = blog.editorial_meta || {};
  const seoTitle = (meta.seo_title && String(meta.seo_title).trim()) || title;
  const description = (blog.excerpt || title).replace(/\s+/g, ' ').trim().slice(0, 260);
  const canonicalUrl = `${SITE_ORIGIN}/blogs/${encodeURIComponent(blog.slug)}`;
  const ogImage = blog.cover_image
    ? resolveOgImage(blog.cover_image)
    : `${SITE_ORIGIN}/og/${encodeURIComponent(blog.slug)}.png`;
  const displayDate = formatHumanDate(blog.digest_date || blog.created_at);
  const readTime = blog.read_time || (isDailyDigest ? '6 min read' : '4 min read');
  const readMinutes = Math.max(1, parseInt(String(readTime), 10) || 5);
  const category = blog.category || (isDailyDigest ? 'Daily AI & Tech Top 10' : (isPersonal ? 'Personal' : 'Tech Updates'));
  const tags = Array.isArray(blog.tags) ? blog.tags.filter(Boolean) : [];
  const rawContent = blog.content || blog.excerpt || '';
  const wordCount = Number(meta.word_count) || rawContent.split(/\s+/).filter(Boolean).length;
  const verifiedSourceCount = Array.isArray(blog.sources) ? blog.sources.length : Number(meta.verified_sources_count || 0);
  const tocItems = isDailyDigest ? extractTopTenToc(rawContent) : [];
  const tocHtml = isDailyDigest ? renderTopTenToc(tocItems) : '';
  const bodyHtml = renderSafeMarkdown(rawContent);
  const faqs = Array.isArray(meta.faqs) ? meta.faqs.filter((f) => f && f.question && f.answer) : [];
  const faqHtml = renderFaqSection(faqs);
  const sourcesHtml = renderSourcesSection(blog.sources);
  const prevNextHtml = isDailyDigest ? renderPrevNextNav(prevDigest, nextDigest) : '';
  const relatedHtml = renderRelatedArticles(relatedPosts);

  const citations = Array.isArray(blog.sources)
    ? blog.sources.filter((s) => s && s.url && /^https?:\/\//i.test(s.url)).slice(0, 20).map((s) => s.url)
    : [];

  const graph = [
    {
      '@type': isDailyDigest ? 'NewsArticle' : 'BlogPosting',
      '@id': `${canonicalUrl}#article`,
      headline: title.slice(0, 110),
      alternativeHeadline: seoTitle !== title ? seoTitle : undefined,
      description,
      inLanguage: 'en',
      isAccessibleForFree: true,
      wordCount,
      timeRequired: `PT${readMinutes}M`,
      image: {
        '@type': 'ImageObject',
        url: ogImage,
        width: 1200,
        height: 630
      },
      datePublished: blog.created_at || new Date().toISOString(),
      dateModified: blog.updated_at || blog.created_at || new Date().toISOString(),
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl
      },
      author: {
        '@type': 'Person',
        '@id': `${SITE_ORIGIN}/#about`,
        name: 'Saroj Parajuli',
        url: SITE_ORIGIN
      },
      publisher: {
        '@type': 'Person',
        '@id': `${SITE_ORIGIN}/#about`,
        name: 'Saroj Parajuli',
        url: SITE_ORIGIN,
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_ORIGIN}/assets/passport_photo.jpg`
        }
      },
      articleSection: category,
      keywords: tags.length > 0 ? tags.join(', ') : category,
      citation: citations.length > 0 ? citations : undefined
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_ORIGIN },
        { '@type': 'ListItem', position: 2, name: 'Blogs & Tech Updates', item: `${SITE_ORIGIN}/blogs/archive` },
        { '@type': 'ListItem', position: 3, name: seoTitle, item: canonicalUrl }
      ]
    }
  ];

  if (tocItems.length >= 5) {
    graph.push({
      '@type': 'ItemList',
      '@id': `${canonicalUrl}#top10`,
      name: title,
      numberOfItems: tocItems.length,
      itemListOrder: 'https://schema.org/ItemListOrderDescending',
      itemListElement: tocItems.map((it) => ({
        '@type': 'ListItem',
        position: it.position,
        name: it.headline,
        url: `${canonicalUrl}#${it.id}`
      }))
    });
  }

  if (faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: faqs.slice(0, 5).map((f) => ({
        '@type': 'Question',
        name: String(f.question),
        acceptedAnswer: {
          '@type': 'Answer',
          text: String(f.answer)
        }
      }))
    });
  }

  const jsonLd = { '@context': 'https://schema.org', '@graph': graph };

  // Safely escape all script-breaking & line-separator characters inside JSON-LD (OWASP)
  const safeJsonLd = JSON.stringify(jsonLd)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  const tagsHtml = tags.length > 0
    ? `<div class="flex flex-wrap items-center gap-1.5 pt-2">
        ${tags.slice(0, 8).map((t) => `<span class="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-600 dark:text-slate-300">#${escapeHtml(t)}</span>`).join('')}
      </div>`
    : '';

  const automatedBannerHtml = isDailyDigest
    ? `<div class="p-4 rounded-2xl bg-gradient-to-r from-sky-500/10 via-cyan-500/10 to-emerald-500/10 border border-sky-500/25 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div class="flex items-center gap-2.5">
          <span class="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-sky-600 text-white font-mono font-bold text-[11px] shrink-0">10</span>
          <div>
            <div class="font-bold text-slate-900 dark:text-white">Autonomous Daily AI &amp; Tech Intelligence Briefing</div>
            <div class="text-slate-600 dark:text-slate-400">Aggregated from live primary labs, research papers &amp; engineering feeds, cross-verified automatically.</div>
          </div>
        </div>
        ${verifiedSourceCount > 0 ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-mono font-semibold">${verifiedSourceCount} Verified Sources</span>` : ''}
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en" class="scroll-smooth dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(seoTitle)} | Saroj Parajuli</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="author" content="Saroj Parajuli">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <link rel="alternate" type="application/rss+xml" title="Saroj Parajuli — Tech Updates & Daily AI Top 10" href="${SITE_ORIGIN}/rss.xml">
  <link rel="icon" type="image/jpeg" href="/assets/passport_photo.jpg">

  <!-- OpenGraph & Twitter Social Preview Cards (1200x630 Google Discover Ready) -->
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Saroj Parajuli">
  <meta property="og:title" content="${escapeHtml(seoTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:alt" content="${escapeHtml(seoTitle)}">
  <meta property="article:published_time" content="${escapeHtml(blog.created_at || '')}">
  <meta property="article:modified_time" content="${escapeHtml(blog.updated_at || blog.created_at || '')}">
  <meta property="article:section" content="${escapeHtml(category)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(seoTitle)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">

  <script type="application/ld+json">${safeJsonLd}</script>

  <script src="https://cdn.tailwindcss.com/3.4.17"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;600;700&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,600&display=swap" rel="stylesheet">
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['Inter', 'sans-serif'],
            serif: ['Playfair Display', 'serif'],
            mono: ['JetBrains Mono', 'monospace']
          }
        }
      }
    };
  </script>
  <style>
    .reading-progress { transition: width 0.15s ease-out; }
    .prose-article p { margin-bottom: 1.15rem; line-height: 1.8; }
    .glass-card { backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
    button, a[class*="px-"] {
      transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease, background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease;
    }
    button:hover:not(:disabled), a[class*="px-"]:hover { transform: translateY(-1.5px); }
    button:active:not(:disabled), a[class*="px-"]:active { transform: translateY(0) scale(0.97); }
    @media (prefers-reduced-motion: reduce) {
      button:hover, a[class*="px-"]:hover { transform: none !important; }
    }
  </style>
</head>
<body class="bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100 font-sans antialiased transition-colors duration-300">

  <!-- Top Reading Progress Bar -->
  <div class="fixed top-0 left-0 w-full h-1.5 bg-slate-200 dark:bg-slate-800 z-50">
    <div id="progressBar" class="h-full bg-gradient-to-r from-sky-500 via-cyan-400 to-emerald-400 reading-progress" style="width: 0%"></div>
  </div>

  <!-- Sticky Navigation Header -->
  <header class="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 glass-card border-b border-slate-200/80 dark:border-slate-800/80 shadow-sm transition-colors">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
      <div class="flex items-center gap-3 min-w-0">
        <a href="/blogs" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-400 border border-sky-500/30 text-xs font-semibold transition shrink-0" title="Back to Saroj's Blogs">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"/>
          </svg>
          <span>All Blogs</span>
        </a>
        <div class="h-5 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block"></div>
        <div class="hidden sm:flex items-center gap-2.5 min-w-0">
          <img src="/assets/passport_photo.jpg" alt="Saroj Parajuli" class="w-9 h-9 rounded-full border-2 border-sky-500/60 object-cover shadow-sm shrink-0">
          <div class="min-w-0">
            <span class="text-xs font-bold uppercase tracking-widest text-sky-600 dark:text-sky-400 block leading-tight truncate">Saroj Parajuli &bull; ${isDailyDigest ? 'Tech Desk' : 'Publication'}</span>
            <span class="text-xs text-slate-500 dark:text-slate-400 block truncate">${escapeHtml(category)}</span>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <button id="fontDecreaseBtn" type="button" title="Decrease font size" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition">A-</button>
        <button id="fontIncreaseBtn" type="button" title="Increase font size" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition">A+</button>
        <button id="themeToggleBtn" type="button" title="Toggle Dark/Light Mode" class="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-slate-700 dark:text-amber-300">
          <svg id="sunIcon" class="w-4 h-4 hidden dark:block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"/>
          </svg>
          <svg id="moonIcon" class="w-4 h-4 block dark:hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/>
          </svg>
        </button>
        <button id="shareBlogBtn" type="button" data-share-blog data-blog-title="${escapeHtml(title)}" data-blog-url="${escapeHtml(canonicalUrl)}" title="Share this article" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg>
          <span>Share</span>
        </button>
      </div>
    </div>
  </header>

  <!-- Main Article Container -->
  <main class="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
    <article id="articleBody" class="text-base sm:text-lg bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-10 border border-slate-200/80 dark:border-slate-800 shadow-xl space-y-6">

      <header class="border-b border-slate-200 dark:border-slate-800 pb-6 space-y-4">
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/10 border border-sky-400/30 text-sky-600 dark:text-sky-400 text-xs font-semibold uppercase tracking-wider">
            <span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
            ${escapeHtml(category)}
          </div>
          ${isDailyDigest ? '<span class="px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-mono font-semibold uppercase tracking-wider">End-of-Day Edition</span>' : ''}
        </div>

        <h1 class="font-serif text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-white leading-tight">
          ${escapeHtml(title)}
        </h1>

        <div class="flex flex-wrap items-center gap-3 pt-1 text-xs">
          <div class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300 font-mono font-bold">
            <svg class="w-3.5 h-3.5 text-sky-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
            </svg>
            <span>${escapeHtml(displayDate)}</span>
          </div>
          <span class="text-slate-400 dark:text-slate-600 font-mono">&bull;</span>
          <span class="text-slate-600 dark:text-slate-400 font-mono text-xs">${escapeHtml(readTime)}</span>
          <span class="text-slate-400 dark:text-slate-500 font-mono">&bull;</span>
          <div class="inline-flex items-center gap-1.5">
            <img src="/assets/passport_photo.jpg" alt="Saroj Parajuli" class="w-5 h-5 rounded-full object-cover border border-sky-500/50">
            <span class="text-slate-700 dark:text-slate-300 font-mono text-xs font-medium">${isDailyDigest ? 'Curated by <strong>Saroj Parajuli AI Desk</strong>' : 'Author: <strong>Saroj Parajuli</strong>'}</span>
          </div>
        </div>

        ${tagsHtml}
      </header>

      ${automatedBannerHtml}
      ${tocHtml}

      <section class="prose-article space-y-4 leading-relaxed text-slate-700 dark:text-slate-300">
        ${bodyHtml}
      </section>

      ${faqHtml}
      ${sourcesHtml}
      ${prevNextHtml}
      ${relatedHtml}

      <footer class="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800 text-center space-y-4">
        <div class="flex items-center justify-center gap-3">
          <img src="/assets/passport_photo.jpg" alt="Saroj Parajuli" class="w-12 h-12 rounded-full border-2 border-sky-500/60 object-cover shadow-md">
          <div class="text-left">
            <span class="block text-sm font-bold text-slate-900 dark:text-white">Saroj Parajuli</span>
            <span class="block text-xs text-slate-500 dark:text-slate-400">B.Sc. Statistics &bull; Tri-Chandra Campus (TU), Kathmandu</span>
          </div>
        </div>
        <div class="pt-2 flex flex-wrap items-center justify-center gap-3">
          <a href="/blogs" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs tracking-wider uppercase transition shadow-lg shadow-sky-600/20">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"/></svg>
            <span>All Blogs &amp; Briefings</span>
          </a>
          <button type="button" data-share-blog data-blog-title="${escapeHtml(title)}" data-blog-url="${escapeHtml(canonicalUrl)}" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-semibold text-xs tracking-wider uppercase transition shadow-sm">
            <span>Share This Article</span>
          </button>
        </div>
      </footer>

    </article>
  </main>

  <script>
    (function () {
      const progressBar = document.getElementById('progressBar');
      window.addEventListener('scroll', function() {
        const scrollTop = window.scrollY || document.documentElement.scrollTop;
        const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
        const scrolled = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
        if (progressBar) progressBar.style.width = scrolled + '%';
      }, { passive: true });

      const savedTheme = localStorage.getItem('saroj_theme_mode') || localStorage.getItem('saroj_theme') || 'dark';
      document.documentElement.classList.toggle('dark', savedTheme === 'dark');

      const themeToggleBtn = document.getElementById('themeToggleBtn');
      if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', function() {
          const isDark = document.documentElement.classList.toggle('dark');
          const mode = isDark ? 'dark' : 'light';
          localStorage.setItem('saroj_theme', mode);
          localStorage.setItem('saroj_theme_mode', mode);
        });
      }

      const articleBody = document.getElementById('articleBody');
      const fontIncreaseBtn = document.getElementById('fontIncreaseBtn');
      const fontDecreaseBtn = document.getElementById('fontDecreaseBtn');
      const sizes = ['text-sm', 'text-base', 'text-lg', 'text-xl'];
      let currentSizeIndex = 1;
      function updateFontSize() {
        if (!articleBody) return;
        sizes.forEach(cls => articleBody.classList.remove(cls));
        articleBody.classList.add(sizes[currentSizeIndex]);
      }
      if (fontIncreaseBtn) fontIncreaseBtn.addEventListener('click', () => { if (currentSizeIndex < sizes.length - 1) { currentSizeIndex++; updateFontSize(); } });
      if (fontDecreaseBtn) fontDecreaseBtn.addEventListener('click', () => { if (currentSizeIndex > 0) { currentSizeIndex--; updateFontSize(); } });
    })();
  </script>
  <script src="/js/blog-share.js?v=20261202_seo1" defer></script>
</body>
</html>`;
}

function renderNotFoundPage(slug) {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Article Not Found | Saroj Parajuli</title>
  <meta name="robots" content="noindex">
  <script src="https://cdn.tailwindcss.com/3.4.17"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen flex items-center justify-center p-6 font-sans">
  <div class="max-w-md w-full p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4 shadow-2xl">
    <div class="text-xs font-mono uppercase tracking-widest text-sky-400">404 &middot; Article Not Found</div>
    <h1 class="text-2xl font-extrabold text-white">We couldn&rsquo;t find that publication</h1>
    <p class="text-sm text-slate-400">The article <code class="font-mono text-slate-300">${escapeHtml(slug || '')}</code> may have been moved, unpublished, or the link has a typo.</p>
    <div class="pt-2">
      <a href="/blogs" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold uppercase tracking-wider transition">Browse All Blogs</a>
    </div>
  </div>
</body>
</html>`;
}

module.exports = {
  SITE_ORIGIN,
  escapeHtml,
  escapeXml,
  sanitizeUrl,
  formatHumanDate,
  renderSafeMarkdown,
  renderBlogHtmlPage,
  renderNotFoundPage
};
