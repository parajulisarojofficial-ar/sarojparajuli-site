# On-Demand Gemini Web Blog Publishing Runbook

This runbook documents the repeatable, human-triggered workflow for researching, authoring, publishing, SEO-verifying, and emailing notifications for new blog posts on **sarojparajuli.com.np** using Antigravity's built-in `browser` subagent and **Gemini Web** (`https://gemini.google.com`) — replacing the retired Gemini API key nightly cron pipeline.

---

## Architecture Overview

```text
User Prompt ("post today's blog" / "post a blog about X")
  │
  ▼
1. Browser Subagent ──► https://gemini.google.com (user-signed-in session)
   │  • Pastes scripts/prompts/gemini-blog-prompt.md
   │  • Extracts clean JSON + Markdown bundle (no PDF corruption)
   │  • Optionally generates/downloads figures into blogs/assets/<slug>/
  ▼
2. Bundle Validation & Asset Staging
   │  • Save bundle JSON locally (e.g. .tmp/<slug>.json — do not commit temp JSON)
   │  • Stage custom images in blogs/assets/<slug>/ (if used; otherwise auto /og/<slug>.png)
   │  • If new static files were added under blogs/assets/<slug>/, deploy/push so Vercel serves them
  ▼
3. Publish to Supabase (`scripts/publish-blog.js`)
   │  • Dry run: node scripts/publish-blog.js <bundle.json> --dry-run
   │  • Live upsert: node scripts/publish-blog.js <bundle.json>
   │  • Emits JSON: { ok, id, slug, url, og_image, word_count, charts_count, ... }
  ▼
4. Dedicated Post-Upload SEO & GEO Manager (`scripts/post-upload-seo.js`)
   │  • node scripts/post-upload-seo.js <slug>
   │  • Audits metadata, live page, JSON-LD @graph, /og/<slug>.png, sitemaps, /llms.txt
   │  • Pings IndexNow automatically
  ▼
5. Operator Completion Email (`POST /api/digest-admin`)
      • action: "send_notification" -> contact@sarojparajuli.com.np
      • Includes live URL, OG preview link, and SEO audit score/summary
```

---

## Prerequisites

- Local `.env` (or environment variables) with:
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `ADMIN_SECRET_KEY` (for `POST /api/digest-admin`)
- Node.js 18+ with project dependencies installed (`npm install`).
- User signed into Google / Gemini Web (`https://gemini.google.com`) in the Antigravity browser profile.

---

## Step-by-Step Operator & Agent Runbook

### Step 1: Trigger Prompt

The user starts a session with a prompt such as:
- *"Post today's blog"* (defaults to `Today's Top AI & Tech Updates`, `post_kind: "daily_digest"` or `"article"`)
- *"Post a blog about \<topic\>"* (defaults to `post_kind: "article"`, `category: "AI & Tech Deep Dive"`)

Prepare the template placeholders from [`scripts/prompts/gemini-blog-prompt.md`](../scripts/prompts/gemini-blog-prompt.md):
- `{{TOPIC}}`
- `{{TODAY_DATE}}` (Nepal / ISO date `YYYY-MM-DD`)
- `{{POST_KIND}}` (`article` or `daily_digest`)
- `{{TARGET_SLUG_HINT}}` (clean lowercase kebab-case slug)
- `{{EXTRA_ANGLE}}` (optional user instructions)

---

### Step 2: Research & Draft in Gemini Web via `browser` Subagent

Invoke Antigravity's built-in `browser` subagent to open `https://gemini.google.com`:

1. **Auth & Security Gate (Mandatory)**:
   - Check whether the browser session is already signed in to Gemini Web.
   - If a Google Sign-In screen, 2FA prompt, or CAPTCHA / anti-bot challenge appears, **STOP immediately and pause for the user to sign in manually** in the visible browser window.
   - **NEVER** bypass authentication, solve CAPTCHAs, or automate credential entry.
2. **Submit the Prompt**:
   - Start a fresh Gemini chat (select Deep Research or the best available Gemini model in the UI if appropriate for the topic).
   - Paste the filled prompt from [`scripts/prompts/gemini-blog-prompt.md`](../scripts/prompts/gemini-blog-prompt.md).
   - Wait for Gemini to finish generating the complete response.
3. **Clean Output Extraction (Prefer JSON+Markdown over PDF)**:
   - Use Gemini Web's **Copy code** button on the single ` ```json ` code block (or extract the code block's text directly from the DOM).
   - **Why NOT PDF?** PDF exports frequently break Markdown tables, corrupt JSON quotes/escapes, split URLs across line wraps, and drop Chart.js JSON blocks. Always prefer the direct JSON + Markdown bundle.
   - **Fallback Conversion Notes** (only if Gemini exported HTML or a PDF/Docs attachment instead of a clean JSON code block):
     - *HTML fallback*: You may place sanitized article HTML in `safe_html` instead of `content_markdown`; `scripts/publish-blog.js` sanitizes and converts `safe_html` to clean Markdown automatically (stripping any `<script>`, `on*`, and `javascript:` URLs).
     - *PDF fallback*: Convert PDF text into clean Markdown manually, re-verify every URL (fixing line-break splits), reconstruct any tables and ` ```chartjs ` blocks as strict JSON, and run `node scripts/publish-blog.js <bundle.json> --dry-run` before publishing.
4. **Visuals & Illustrations (Optional)**:
   - If the article includes custom figures (`images[]` in the bundle), either:
     - Ask Gemini Web to generate the illustration using `images[i].generation_prompt` and download it, **or**
     - Generate the figure using Antigravity's built-in image generator tool.
   - If no custom hero image is needed, leave `"cover_image": null` so the site automatically serves the bespoke 1200x630 `/og/<slug>.png` card.

---

### Step 3: Stage Assets & Publish to Supabase

1. **Stage Static Visuals** (only if custom images were created):
   - Save images to `blogs/assets/<slug>/` (e.g., `blogs/assets/<slug>/figure-1.png`).
   - Confirm every Markdown image path (`![Alt](/blogs/assets/<slug>/figure-1.png "Caption")`) and `images[].url` matches an actual file on disk.
   - If new static image files were added to `blogs/assets/<slug>/`, commit & deploy (e.g. `git add blogs/assets/<slug> && git commit && git push` / Vercel deploy) so `https://sarojparajuli.com.np/blogs/assets/<slug>/...` returns `200 OK` before SEO verification.
2. **Save & Dry-Run the Bundle**:
   - Write the extracted JSON bundle to a temporary scratch path (never commit temporary scratch JSON to git).
   - Validate schema, slug, chart JSON, XSS sanitization, and word count without writing to Supabase:
     ```powershell
     node scripts/publish-blog.js path\to\bundle.json --dry-run
     ```
   - Fix any validation warnings (e.g., `seo_title` outside 50–65 chars, `excerpt` outside 120–165 chars, malformed `chartjs` JSON, or broken image paths).
3. **Publish Live to Supabase**:
   ```powershell
   node scripts/publish-blog.js path\to\bundle.json
   ```
   - Use `--draft` if the user asked to save as a draft first (`is_published: false`).
   - Capture the structured JSON output printed to `stdout`:
     ```json
     {
       "ok": true,
       "dry_run": false,
       "id": "...",
       "slug": "<slug>",
       "url": "https://sarojparajuli.com.np/blogs/<slug>",
       "og_image": "https://sarojparajuli.com.np/og/<slug>.png",
       "post_kind": "article",
       "is_published": true,
       "word_count": 1450,
       "charts_count": 2,
       "images_count": 1,
       "sources_count": 6
     }
     ```
   - Because `is_automated` defaults to `false` and `preferred_section` defaults to `1`, the post cleanly appends to the **Technology** section with zero duplicate spotlight cards.

---

### Step 4: Run the Dedicated Post-Upload SEO & GEO Manager

Immediately after publishing live, run the SEO verification & IndexNow CLI:

```powershell
node scripts/post-upload-seo.js <slug>
```

What this automatically verifies and executes:
- Audits metadata quality (`seo_title` 50–65 chars, `excerpt` 120–165 chars, `tags` >= 3, `faqs` >= 2, `tldr`, `cover_image` or `/og/<slug>.png`, internal links).
- Checks live production endpoints:
  - `https://sarojparajuli.com.np/blogs/<slug>` (200 OK + JSON-LD `@graph` containing `Article`/`BlogPosting`/`NewsArticle` + `BreadcrumbList` + `FAQPage`)
  - `https://sarojparajuli.com.np/og/<slug>.png` (valid PNG magic bytes + `cross-origin` header)
  - `https://sarojparajuli.com.np/sitemap.xml` (no deprecated `<image:title>`)
  - `https://sarojparajuli.com.np/news-sitemap.xml` (no deprecated `<news:keywords>`)
  - `https://sarojparajuli.com.np/llms.txt` and `https://sarojparajuli.com.np/blogs/archive`
- Dispatches an **IndexNow** ping for the new post and discovery endpoints.
- Outputs a structured **SEO Audit Summary** (pass/warn/fail score) to include in Step 5's email.

*(For local pre-flight checks before publishing live, run `node scripts/post-upload-seo.js <slug> --dry-run` or `--skip-live`.)*

---

### Step 5: Send Operator Email Notification

Notify `contact@sarojparajuli.com.np` via `POST https://sarojparajuli.com.np/api/digest-admin` with `action: "send_notification"`:

> **Note:** `api/digest-admin.js` enforces `verifyMutationOrigin` and `x-admin-key`. Always pass both the `Origin: https://sarojparajuli.com.np` header and `x-admin-key: $env:ADMIN_SECRET_KEY`.

```powershell
$payload = @{
  action = "send_notification"
  subject = "Published: <Article Title> — sarojparajuli.com.np"
  intro = "Your on-demand blog post is live, SEO-verified, and submitted to IndexNow."
  items = @(
    "Live URL: https://sarojparajuli.com.np/blogs/<slug>",
    "OG Card: https://sarojparajuli.com.np/og/<slug>.png",
    "Category / Kind: <category> (<post_kind>) • <word_count> words • <charts_count> chart(s)",
    "SEO Audit: <PASS/WARN summary and score from post-upload-seo.js>",
    "IndexNow: Submitted"
  )
  next_steps = @(
    "Review the live article and interactive charts on desktop & mobile.",
    "Share the article link on LinkedIn / X if desired."
  )
} | ConvertTo-Json -Depth 5

Invoke-RestMethod `
  -Method Post `
  -Uri "https://sarojparajuli.com.np/api/digest-admin" `
  -Headers @{
    "Origin"       = "https://sarojparajuli.com.np"
    "x-admin-key"  = $env:ADMIN_SECRET_KEY
    "Content-Type" = "application/json"
  } `
  -Body $payload
```

---

## Troubleshooting Quick Reference

| Issue | Fix |
| --- | --- |
| Gemini Web asks to sign in or shows a CAPTCHA | Pause and ask the user to complete login/verification in the browser; resume once signed in. |
| Gemini outputs prose around the JSON block | Extract only the content inside the ` ```json ... ``` ` fence and validate with `JSON.parse` / `--dry-run`. |
| Chart fails validation in `--dry-run` | Ensure ` ```chartjs ` block is strict JSON (no trailing commas, no JS functions/callbacks) and `type` is one of `bar`, `line`, `doughnut`, `pie`, `radar`, `polarArea`, `scatter`. |
| `post-upload-seo.js` flags missing image | Ensure `blogs/assets/<slug>/...` is committed and deployed to Vercel, or set `cover_image: null` to use `/og/<slug>.png`. |
| `digest-admin` returns `403 Cross-site request blocked` | Include `-Headers @{ Origin = "https://sarojparajuli.com.np"; "x-admin-key" = $env:ADMIN_SECRET_KEY }`. |
