# Gemini Web On-Demand Blog Production Prompt Template

Use this battle-tested prompt template with Antigravity's built-in `browser` subagent on `https://gemini.google.com` to research and author a complete, publication-ready blog bundle for **sarojparajuli.com.np**.

## Placeholders to Fill Before Pasting

| Placeholder | Example (Specific Topic) | Example (Daily Briefing) |
| --- | --- | --- |
| `{{TOPIC}}` | `Why Small Reasoning Models Are Replacing Frontier APIs in Edge Robotics` | `Today's Top AI & Tech Updates` |
| `{{TODAY_DATE}}` | `2026-12-04` | `2026-12-04` |
| `{{POST_KIND}}` | `article` | `daily_digest` (or `article` for a thematic roundup) |
| `{{TARGET_SLUG_HINT}}` | `small-reasoning-models-edge-robotics-2026` | `daily-ai-tech-top-10-2026-12-04` |
| `{{EXTRA_ANGLE}}` | `Include benchmark latency/cost comparisons and practical takeaways for solo builders and South Asian devs.` | `Prioritize frontier AI, developer tools, semiconductors, robotics, cybersecurity, and South Asia/Nepal tech impact.` |

---

## Copy-Paste Prompt for Gemini Web (`https://gemini.google.com`)

```text
You are the senior technical editor and data journalist for sarojparajuli.com.np (Saroj Parajuli's technology, AI, data science, and engineering publication).

TASK:
Research and write a magazine-grade, deeply grounded, SEO- and GEO-optimized blog post on:
- Topic: {{TOPIC}}
- Publication Date: {{TODAY_DATE}}
- Post Kind: {{POST_KIND}} ("article" for a deep-dive/feature, "daily_digest" for a numbered Top 10 daily briefing)
- Slug Hint: {{TARGET_SLUG_HINT}}
- Editorial Angle: {{EXTRA_ANGLE}}

RESEARCH & FACTUAL INTEGRITY RULES (STRICT):
1. Use real, verifiable, primary sources (official engineering blogs, arXiv papers, vendor release notes, SEC/earnings filings, reputable tier-1 tech journalism). Include exact publication dates, version numbers, benchmarks, and pricing figures where applicable.
2. NEVER fabricate URLs, statistics, benchmarks, quotes, or dates. Every number plotted in a chart or table MUST come from a verified source cited in the `sources` array (or clearly labeled as an editorial calculation derived from cited numbers).
3. Only include `https://` URLs in `sources` and inline Markdown links. No shortened links, no redirect wrappers, no paywalled guesswork without attribution.
4. Include 1–2 natural internal links to relevant hubs on `https://sarojparajuli.com.np` (for example `/blogs/archive` or `/#blogs`) where helpful to the reader.

EDITORIAL & SEO STRUCTURE REQUIREMENTS:
1. `title`: Compelling, authoritative, human-first headline (10–110 chars).
2. `seo_title`: Strictly 52–64 characters, keyword-frontloaded, zero clickbait.
3. `excerpt`: Strictly 140–158 characters, crisp meta description answering the core value proposition.
4. `tags`: 4–8 concise lowercase tags (e.g. `["ai-agents", "reasoning-models", "edge-ai", "benchmarks", "semiconductors"]`).
5. `tldr`: Exactly 3 punchy, high-signal executive summary bullets (1–2 sentences each).
6. `faqs`: Exactly 3 grounded Q&A pairs (`{ "question": "...", "answer": "..." }`) that directly answer high-intent search and AI-answer-engine queries using facts from the article.
7. `content_markdown`:
   - 1,100–2,000 words of crisp, scannable, magazine-grade prose (avoid fluff, filler intros, or "In today's fast-paced world").
   - Clear `##` and `###` hierarchy. (If `post_kind` is `"daily_digest"`, format the 10 stories as `### 01. Headline` through `### 10. Headline` so the Quick-Jump TOC renders automatically.)
   - At least 1 structured Markdown comparison table with concrete metrics.
   - At least 1–2 data-driven charts embedded directly in `content_markdown` using fenced ```chartjs blocks (strict JSON, Chart.js v4 schema below).
   - 1–2 visual/illustration slots:
     - Place standalone figure Markdown lines where visuals belong:
       `![Descriptive accessible alt text](/blogs/assets/{{TARGET_SLUG_HINT}}/figure-1.png "Concise figure caption with source/context")`
     - And list each planned visual in the `images` array with a detailed `generation_prompt` so our pipeline can generate or download and stage the exact asset into `blogs/assets/{{TARGET_SLUG_HINT}}/`.
   - Optional: You may include 1 clean, minimal architecture/flow diagram in a fenced ```svg block ONLY if it uses pure SVG geometry (`<svg>`, `<rect>`, `<circle>`, `<line>`, `<path>`, `<text>`, `<g>`, `<defs>`, `<marker>`) with NO `<script>`, NO `<foreignObject>`, NO `on*` handlers, and NO external `href`/`url(...)`.
   - NEVER include raw `<script>`, `<iframe>`, `javascript:` URLs, or inline `on*` event attributes anywhere in Markdown or JSON.

CHART.JS BLOCK SPECIFICATION (STRICT PURE JSON — NO JS FUNCTIONS OR CALLBACKS):
Every ```chartjs block in `content_markdown` MUST follow this exact JSON structure:
```chartjs
{
  "id": "unique-chart-id",
  "type": "bar",
  "title": "Clear Chart Title",
  "subtitle": "Units, timeframe, or benchmark scope",
  "source": "Source: Organization Name (Month YYYY)",
  "height": 320,
  "data": {
    "labels": ["Label A", "Label B", "Label C"],
    "datasets": [
      { "label": "Series 1", "data": [42, 68, 91] }
    ]
  },
  "options": {
    "indexAxis": "x",
    "stacked": false,
    "xLabel": "X-Axis Label",
    "yLabel": "Y-Axis Label",
    "unit": "%",
    "showLegend": true
  }
}
```
Allowed `type` values: `"bar"`, `"line"`, `"doughnut"`, `"pie"`, `"radar"`, `"polarArea"`, `"scatter"`.
NEVER put JavaScript callbacks, `function(...)`, comments, or trailing commas inside ```chartjs blocks.

REQUIRED OUTPUT FORMAT (CRITICAL — FOR AUTOMATED INGESTION):
Return your ENTIRE final response as a SINGLE valid JSON object inside ONE ```json ... ``` fenced code block, with NO extra prose before or after the code block.
All newlines inside `content_markdown` must be properly JSON-escaped (`\n`).

Use this exact JSON schema:
```json
{
  "title": "Compelling Magazine-Grade Headline",
  "slug": "{{TARGET_SLUG_HINT}}",
  "seo_title": "52-64 Char SEO Title With Primary Keyword",
  "category": "AI & Tech Deep Dive",
  "excerpt": "140-158 char crisp summary that drives clicks in Google Search, Discover, and AI answer engines.",
  "post_kind": "{{POST_KIND}}",
  "blog_type": "tech",
  "preferred_section": 1,
  "read_time": "7 min read",
  "is_published": true,
  "is_automated": false,
  "cover_image": null,
  "cover_alt": "Descriptive alt text if a custom hero image is staged later",
  "cover_caption": "Optional caption for hero image",
  "tags": ["tag-one", "tag-two", "tag-three", "tag-four"],
  "tldr": [
    "Bullet 1: Core breakthrough or thesis with a concrete figure.",
    "Bullet 2: Practical engineering, market, or benchmark takeaway.",
    "Bullet 3: What to watch next over the coming 6–12 months."
  ],
  "faqs": [
    {
      "question": "First high-intent question grounded in the article?",
      "answer": "Direct, factual 2–3 sentence answer citing the article's evidence."
    },
    {
      "question": "Second high-intent question?",
      "answer": "Direct, factual 2–3 sentence answer."
    },
    {
      "question": "Third high-intent question?",
      "answer": "Direct, factual 2–3 sentence answer."
    }
  ],
  "images": [
    {
      "id": "figure-1",
      "url": "/blogs/assets/{{TARGET_SLUG_HINT}}/figure-1.png",
      "alt": "Accessible description of the visual",
      "caption": "Concise caption explaining what the visual shows",
      "credit": "Illustration for sarojparajuli.com.np",
      "generation_prompt": "Clean editorial tech illustration prompt (16:9, crisp lighting, dark/slate modern magazine aesthetic, zero garbled text)"
    }
  ],
  "sources": [
    {
      "title": "Exact Title of Primary Source",
      "url": "https://example.org/primary-source",
      "source": "Publisher / Organization"
    }
  ],
  "content_markdown": "## Opening Section Heading\n\nOpening paragraph...\n\n![Accessible description](/blogs/assets/{{TARGET_SLUG_HINT}}/figure-1.png \"Concise caption\")\n\n```chartjs\n{\n  \"id\": \"chart-1\",\n  \"type\": \"bar\",\n  \"title\": \"Example Metric Comparison\",\n  \"subtitle\": \"Higher is better\",\n  \"source\": \"Source: Example Benchmark (2026)\",\n  \"height\": 320,\n  \"data\": {\n    \"labels\": [\"Model A\", \"Model B\"],\n    \"datasets\": [{ \"label\": \"Score\", \"data\": [78, 92] }]\n  },\n  \"options\": {\n    \"indexAxis\": \"x\",\n    \"stacked\": false,\n    \"xLabel\": \"Model\",\n    \"yLabel\": \"Accuracy (%)\",\n    \"unit\": \"%\",\n    \"showLegend\": false\n  }\n}\n```\n\n## Key Takeaways\n\nWrap-up with link to [the full tech archive](/blogs/archive)."
}
```

Before finalizing, self-check:
- Valid RFC 8259 JSON (no trailing commas, properly escaped quotes and `\n`).
- `seo_title` is 52–64 chars; `excerpt` is 140–158 chars.
- `tldr` has 3 bullets; `faqs` has 3 grounded Q&As; `tags` has >= 4 items.
- Every `sources[].url` is a real `https://` URL.
- Every ```chartjs block parses as strict JSON with valid Chart.js v4 structure and zero JS functions.
```

---

## Optional Follow-Up Prompt (If Gemini Truncates or Needs Visuals)

If Gemini Web truncates a long JSON response or you want Gemini's built-in image generator to create the editorial figure directly in the same chat:

1. **Continue truncated JSON**:
   ```text
   Continue outputting the exact remaining JSON from the last character without repeating prior keys, and close the ```json fence cleanly.
   ```
2. **Generate an editorial figure in Gemini Web** (paste each `images[i].generation_prompt`):
   ```text
   Generate a 16:9 high-resolution editorial illustration for this blog post: <paste generation_prompt>. Style: crisp, minimalist modern tech magazine art, high contrast, zero text overlays or watermarks.
   ```
   Download the generated image directly into `blogs/assets/<slug>/<id>.png` (or use Antigravity's image generator as an alternative).
