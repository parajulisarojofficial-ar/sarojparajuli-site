---
name: publish-on-demand-blog
description: On-demand Gemini Web browser -> Supabase publish -> SEO/GEO verification -> email notification workflow for publishing new blogs to sarojparajuli.com.np. Use whenever the user asks to write, research, or post a blog ("post today's blog", "post a blog about X").
---

# Publish On-Demand Blog (`sarojparajuli.com.np`)

Follow this exact 5-step pipeline whenever the user asks to write or publish a blog post. Do NOT use the retired Gemini API key cron pipeline.

## Key References
- Prompt template: `scripts/prompts/gemini-blog-prompt.md`
- Full runbook & fallback notes: `docs/on-demand-gemini-blog-workflow.md`
- Uploader CLI: `scripts/publish-blog.js`
- Post-upload SEO manager CLI: `scripts/post-upload-seo.js`

---

## Step 1: Resolve Topic & Metadata Inputs
Determine:
- `TOPIC`: User's requested topic, or `"Today's Top AI & Tech Updates"` if the user says `"post today's blog"`.
- `TODAY_DATE`: Current date in `YYYY-MM-DD` (Nepal time).
- `POST_KIND`: `"daily_digest"` for a numbered Top 10 daily briefing, otherwise `"article"`.
- `TARGET_SLUG_HINT`: Clean lowercase kebab-case slug (`a-z0-9-`).

Fill the placeholders in `scripts/prompts/gemini-blog-prompt.md`.

---

## Step 2: Research & Author via `browser` Subagent on Gemini Web
1. Invoke Antigravity's built-in `browser` subagent to open `https://gemini.google.com`.
2. **Auth / CAPTCHA Rule (Strict)**: If Gemini Web is not signed in or presents a login/2FA/CAPTCHA gate, **pause and ask the user to sign in manually** in the visible browser window. Never bypass auth or anti-bot checks.
3. Paste the filled prompt from `scripts/prompts/gemini-blog-prompt.md` into a fresh Gemini chat and wait for completion.
4. Extract the single ` ```json ` bundle cleanly via copy-code or DOM text (prefer JSON+Markdown over PDF to avoid table/escape corruption).
5. Save the extracted bundle to a temporary scratch JSON file (never commit scratch JSON to git).

### Bundle Schema Quick Check
- Required: `title`, `content_markdown` (or `safe_html`).
- Recommended for full SEO/GEO score:
  - `seo_title` (52–64 chars), `excerpt` (140–158 chars), `tags` (>= 4), `tldr` (3 bullets), `faqs` (3 grounded Q&As), `sources` (verified `https://` URLs).
  - 1–2 fenced ` ```chartjs ` blocks (strict pure JSON, Chart.js v4, allowed `type`: `bar|line|doughnut|pie|radar|polarArea|scatter`; zero JS functions/callbacks).
  - `post_kind`: `"article"` (default) or `"daily_digest"`, `preferred_section: 1`, `is_automated: false`.
  - Never include raw `<script>`, `javascript:` URLs, or `on*` handlers.

---

## Step 3: Stage Visuals & Publish via `scripts/publish-blog.js`
1. **Optional visuals**: If the bundle specifies custom figures in `images[]`, generate/download them via Gemini Web or Antigravity's image generator into `blogs/assets/<slug>/` and reference them as `![Alt](/blogs/assets/<slug>/figure-1.png "Caption")`. If no custom hero image is staged, set `"cover_image": null` to use `/og/<slug>.png`.
2. If new static files were added under `blogs/assets/<slug>/`, commit & deploy them so Vercel serves them before live SEO checks.
3. Dry-run first:
   ```powershell
   node scripts/publish-blog.js <path-to-bundle.json> --dry-run
   ```
4. Publish live (or pass `--draft` if requested):
   ```powershell
   node scripts/publish-blog.js <path-to-bundle.json>
   ```
   Capture the JSON output (`slug`, `url`, `og_image`, `word_count`, `charts_count`, `images_count`, `sources_count`).

---

## Step 4: Run Dedicated Post-Upload SEO & GEO Audit
Run:
```powershell
node scripts/post-upload-seo.js <slug>
```
Verify:
- Metadata quality (`seo_title`, `excerpt`, `tags`, `faqs`, `tldr`, internal links).
- Live URL (`https://sarojparajuli.com.np/blogs/<slug>`), JSON-LD `@graph`, `/og/<slug>.png`, `/sitemap.xml`, `/news-sitemap.xml`, `/llms.txt`, `/blogs/archive`.
- IndexNow ping dispatched.

---

## Step 5: Email Notification to `contact@sarojparajuli.com.np`
Dispatch a completion email via `POST https://sarojparajuli.com.np/api/digest-admin` with headers `Origin: https://sarojparajuli.com.np` and `x-admin-key: $env:ADMIN_SECRET_KEY`:
- `action`: `"send_notification"`
- `subject`: `"Published: <Title> — sarojparajuli.com.np"`
- `intro`: Concise summary of the published post.
- `items`: Live URL, OG card URL, word/chart/source counts, SEO audit score/status, and IndexNow status.
- `next_steps`: Optional review/social-share actions.

Report the live URL, SEO audit summary, and email confirmation back to the user.
