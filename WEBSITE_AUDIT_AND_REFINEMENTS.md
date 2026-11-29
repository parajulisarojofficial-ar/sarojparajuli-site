# Website Deep Audit & Refinement Checklist — `sarojparajuli.com.np`

**Audit Date:** 2026-11-29  
**Baseline Commit:** `d328083` (`main`)  
**Rollback Restore Point:** Git tag `backup-pre-audit-20261129` & branch `backup/pre-audit-20261129`

This document consolidates the deep security, UI/UX alignment, button micro-interaction, anti-AI visual/copy refinement, and deployment hygiene audit of `sarojparajuli.com.np`. Every item below is tracked and resolved sequentially with atomic Git commits so any individual change or the full release can be reverted cleanly.

---

## 1. Security Standards Audit & Hardening

### Critical & High Severity
- [ ] **SEC-01 — Remove Hardcoded Admin Credentials (CWE-798):** Remove leaked default passphrase (`saroj_cms_pass_2026`) from `server.js`, `scripts/google-drive-blog-sync.js`, `scripts/google-drive-blog-sync.gs`, `.env.example`, and `README.md`. Enforce fail-closed behavior in `server.js` when `ADMIN_SECRET_KEY` is not set in environment variables and use `crypto.timingSafeEqual` for key comparison.
- [ ] **SEC-02 — Fix Fail-Open Admin Auth Bypass (CWE-287):** In `js/admin.js`, `verifySession()` currently calls `unlockAdmin()` inside its `catch (e)` block when the network request fails. Change to fail-closed (`showAuthPrompt()` + clear session token / error notice).
- [ ] **SEC-03 — Stop Sending Admin Secrets in Query Strings & Request Bodies (CWE-598):** Remove `req.query.adminKey` and `req.body.adminKey` acceptance in `api/guestbook.js`, `api/content.js`, and `server.js`; update `js/admin.js` and `js/supabase-client.js` to transmit admin credentials strictly via the `x-admin-key` request header.
- [ ] **SEC-04 — Fix CORS Subdomain Prefix Takeover & Wildcard Origins (CWE-942):** Replace the unsafe prefix regex `/^https:\/\/sarojparajuli-site[a-z0-9-]*\.vercel\.app$/` in `api/content.js` and `api/guestbook.js` (which allows attacker-controlled Vercel project names) with an exact origin allowlist (`https://sarojparajuli.com.np`, `https://www.sarojparajuli.com.np`, `https://sarojparajuli-site.vercel.app`, `process.env.VERCEL_URL`, and localhost only in dev). Restrict CORS in `api/health.js` and `server.js` as well.
- [ ] **SEC-05 — Lock Down Express Static Root Exposure (CWE-552):** `server.js` currently serves the entire project root (`express.static(__dirname)`), exposing `server.js`, `api/*.js`, `supabase/*`, `scripts/*`, `deploy.ps1`, and `package.json`. Replace with explicit allowlisted public files and directories (`/assets`, `/blogs`, `/css`, `/js`, `/data/default_content.json`, `/index.html`, `/admin.html`, `/robots.txt`, `/sitemap.xml`).
- [ ] **SEC-06 — Harden `.vercelignore` Against Source & SQL Exposure:** Exclude `supabase/`, `scripts/`, `README.md`, `WEBSITE_AUDIT_AND_REFINEMENTS.md`, `blogs/README.md`, `blogs/BLOG_TEMPLATE.html`, `Passport sized photo.jpg`, and unused legacy/AI images so internal schemas and sync scripts are never publicly downloadable on Vercel.

### Medium & Defense-in-Depth Severity
- [ ] **SEC-07 — Tighten HTTP Security Headers & CSP (`vercel.json` & `server.js`):**
  - Narrow `default-src 'self'` (remove overly broad `https:`), add `frame-ancestors 'self'` and `upgrade-insecure-requests`.
  - Fix missing `frameSrc` in `server.js` Helmet CSP (which was blocking YouTube embeds on Music Gallery).
  - Replace deprecated `X-XSS-Protection: 1; mode=block` with `X-XSS-Protection: 0` (OWASP recommendation).
  - Add `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Cross-Origin-Resource-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, and expanded `Permissions-Policy`.
  - Add `Cache-Control: no-store, max-age=0` and `X-Robots-Tag: noindex, nofollow, noarchive` on `/admin` and `/api/*`.
- [ ] **SEC-08 — Add Admin Brute-Force Rate Limiting & Hardened IP Extraction (CWE-307):** Rate-limit authentication attempts on `POST /api/content` and `DELETE /api/guestbook` with failure cooldowns; extract trusted client IP cleanly (`x-vercel-forwarded-for` / `x-real-ip` / first `x-forwarded-for` hop).
- [ ] **SEC-09 — Prevent Internal Error Leakage & Enforce Strict Input Validation (CWE-209):** Stop returning raw `details: err.message` from Supabase/Postgres in `api/content.js`, `api/guestbook.js`, and `server.js`. Add strict UUID validation on `DELETE /api/guestbook`, enforce `sender_contact` length validation in `server.js`, and fix broken orphaned SQL syntax on lines 71–73 of `supabase/schema_and_seed.sql`.
- [ ] **SEC-10 — Frontend XSS, Supply-Chain SRI & Privacy Hardening:**
  - Add verified SHA-384 Subresource Integrity (`integrity` + `crossorigin="anonymous"`) to pinned `cdn.jsdelivr.net` scripts (`supabase-js`, `chart.js`, `marked`, `dompurify`).
  - Fix unescaped `innerHTML` in `js/accessibility.js` (`showToast`) and unescaped `${goal.progress}` in `js/admin.js`.
  - Add `rel="noopener noreferrer"` on `admin.html` `target="_blank"` link and enforce safe DOMPurify sanitization rules + external link `rel` in `js/main.js`.
  - Remove `localStorage`-based arbitrary Supabase URL/key override (`STORAGE_KEY_SB_CONFIG`) in `js/supabase-client.js`.
  - Switch YouTube embeds to privacy-enhanced `youtube-nocookie.com` with `referrerpolicy="strict-origin-when-cross-origin"`.
  - Protect guestbook visitor privacy (PII): clarify public visibility on the optional handle field (`Role / Handle (Optional — shown publicly)`) and mask email/phone-like `sender_contact` strings on public GET responses while preserving full moderation view for authenticated admin requests.
  - Replace personal Outlook email in `package.json` and `README.md` with official `contact@sarojparajuli.com.np`.

---

## 2. Removing AI-ish Elements & Elevating Visual Professionalism

- [ ] **PRO-01 — Replace AI-Slop 10-Slide Hero Image Carousel with Authentic Executive Portrait Card:**
  - The current hero carousel cycles through 9 blatantly AI-generated stock images featuring garbled text (`"KoBo Toatbox"`, `"Feature Conelation"`, `"Hermel Clstribution"`, `"MATU COTVOO"`, `"PROJECT: ALPHA OBSIDIAN"`), random AI people who are not Saroj, and impossible AI landscapes.
  - Replace with a dignified, clean **Editorial Profile Card** showcasing Saroj Parajuli's genuine portrait (`assets/passport_photo.jpg`) neatly framed with crisp credentials (Academic Track, Institution, Location, Core Technical Stack, Direct Inquiries, and Quick Links). No stock AI filler, no frantic 3s auto-scrolling progress bar, and no truncated caption colliding with 10 dots.
- [ ] **PRO-02 — Remove Generic AI-Template Visual Clichés:**
  - Remove the glowing blurred neon halo behind the hero card (`filter blur-xl`).
  - Replace the ambient 3-blob glowing SaaS backdrop (`body::before`) with a restrained, clean architectural tonal surface.
  - Replace the cyan-to-white gradient text on the hero H1 (`.text-gradient-sky`) with crisp, high-contrast editorial typography.
  - Replace the pulsing green `animate-ping` status pill badge with a clean, static metadata eyebrow.
  - Replace garish cyan-to-indigo gradient fills and glowing drop shadows on nav tabs/buttons with a refined, disciplined Slate & Deep Sky palette with sharp hairline borders and subtle physical elevation.
  - Remove UI emojis (`📋`, `✦`, `🔒`, `⚙`, `⚡`) across toasts, accessibility helpers, and Admin Studio; replace with crisp inline SVG icons.
- [ ] **PRO-03 — Humanize AI-Style Copy & Buzzwords:**
  - Rewrite generic LLM phrasing across `index.html`, `data/default_content.json`, and `admin.html` (e.g., *"lens for genuine storytelling"*, *"creative sanctuary"*, *"living home for both my technical aspirations and my musical explorations"*, *"catalyzed my passion"*, *"sits at the intersection of"*, *"bedrock of trustworthy statistical inference"*, *"managed directly via database"*, *"Music gallery is tuned and ready"*, *"drive meaningful social impact"*) into concise, direct, authentic first-person prose.
- [ ] **PRO-04 — Unify Admin Studio (`admin.html`) Design System & Fix Contrast Failure:**
  - Migrate `admin.html` and `js/admin.js` from the abandoned Espresso/Terracotta theme to the site's unified Midnight Slate & Sky design system, fix the dark-navy-on-dark-card heading contrast bug (`class="dark"` on `<html>`), replace emojis with SVG icons, and modernize all form controls and buttons.

---

## 3. UI Alignment, Responsive Layout & Bug Fixes

- [ ] **UI-01 — Fix Broken Tablet Navigation Drawer (768px–819px Breakpoint Mismatch):**
  - Remove conflicting Tailwind `md:hidden` classes on `#mobileMenuBtn` and `#mobileMenuDrawer` so the custom `820px` responsive navigation breakpoint works cleanly at every viewport width (including 768px–819px tablets).
- [ ] **UI-02 — Fix Double Share Trigger Bug in Blog Reader Modal:**
  - `#shareStoryModalBtn` currently has both a direct listener in `js/main.js` and global delegation in `js/blog-share.js`, firing twice per click and corrupting the button label to `"Copied! ✓"`. Deduplicate so sharing fires once cleanly.
- [ ] **UI-03 — Eliminate Dark/Light Theme Flash (FOUC) on Page Load:**
  - Add a tiny synchronous theme bootstrap script in `<head>` (plus `class="dark"` default) across `index.html`, `admin.html`, and standalone blogs so the chosen theme paints immediately with zero flash.
- [ ] **UI-04 — Clean Up Navigation, Header & Footer Alignment:**
  - Remove the redundant tiny circular passport avatar inside the desktop `"Home"` nav pill (identical photo sits directly to its left in the header brand block, skewing nav tab visual balance).
  - Remove `pb-16 md:pb-0` on `<body>` that caused a 64px blank gap below the footer on mobile.
  - Add the missing `About` link to the footer navigation bar so all 6 main sections have parity.
- [ ] **UI-05 — Balance Section Cards, Columns & Sub-Tab Bars:**
  - Normalize all 6 rows inside the Contact Information card (currently only row 1 had hover/padding offsets, misaligning rows 2–6).
  - Unify typography across Contact action buttons (fix `Copy Contact Email` using monospace while sibling buttons used sans-serif) and visually balance left/right Contact columns (`items-stretch`).
  - Balance the 3 Homepage pillar cards (`h-full`, `flex-1` body, consistent subtle technical tags footer) so short Supabase descriptions never leave awkward empty space.
  - Fit Blog & Career sub-tab switchers (`w-fit` on desktop) cleanly instead of stretching empty track space to the far right.
  - Prevent premature truncation on Social Media & Profiles subtitles on desktop and mobile (`text-[12px]`, balanced padding, clean `line-clamp-1` / concise subtitles).
  - Align the About section `"Social Media & Profiles"` heading consistently on mobile (`text-center sm:text-left`).
- [ ] **UI-06 — Fix Semantic Headings, Accessibility & Toast Overlap:**
  - Ensure clean semantic heading hierarchy (single primary `<h1>` for main hero, `<h2>` for secondary tab section titles and modal headers), add a keyboard skip-to-content link, add `aria-live="polite"` on the toast container, and clear previous toast timers in `js/main.js` so rapid toasts never prematurely vanish.

---

## 4. Subtle, Refined Button Animations & Micro-Interactions

- [ ] **ANIM-01 — Replace Flashy AI Shimmer Sweeps with Refined Tactile Button Motion:**
  - Replace `.btn-shimmer` diagonal light streaks with crisp, hardware-accelerated tactile interactions (`btn-primary`, `btn-secondary`, `btn-ghost`, `btn-icon`):
    - Micro lift (`translateY(-1px)`) and crisp border/surface shift on hover (`200ms cubic-bezier(0.22, 1, 0.36, 1)`).
    - Natural tactile press feedback (`translateY(0) scale(0.985)` on `:active`).
    - Directional SVG micro-nudge (arrows slide `+3px`, download icons settle `+1.5px`, external link arrows shift diagonally `+1.5px/-1.5px`, subtle rotation on theme toggle).
    - Smooth focus-visible rings for keyboard users and complete `@media (prefers-reduced-motion: reduce)` disablement.
  - Apply consistent subtle button polish across `index.html`, `admin.html`, `js/main.js`, `js/blog-share.js`, `blogs/assets/blog-share.js`, and all standalone blog HTML pages.

---

## 5. Version Control & Rollback Readiness

- [x] **VCS-01 — Pre-Audit Restore Point Created:** Tag `backup-pre-audit-20261129` and branch `backup/pre-audit-20261129` point to clean baseline `d328083`.
- [ ] **VCS-02 — Atomic Conventional Commits:** Commit each phase cleanly (`docs(audit)`, `fix(security)`, `refactor(ui)`, `style(polish)`) so individual phases can be reverted via `git revert <sha>` or full state restored via `git reset --hard backup-pre-audit-20261129`.
- [ ] **VCS-03 — Push Backup Tag, Main Branch & Deploy Production:** Push `main` and `backup-pre-audit-20261129` to `origin` on GitHub and deploy to Vercel production (`vercel --prod --yes`), followed by live verification.

### Quick Rollback Reference
```bash
# Revert a single commit safely (recommended on main):
git revert <commit-hash> && git push origin main

# Or restore the entire repository back to pre-audit state:
git checkout main
git reset --hard backup-pre-audit-20261129
git push --force-with-lease origin main
vercel --prod --yes
```
