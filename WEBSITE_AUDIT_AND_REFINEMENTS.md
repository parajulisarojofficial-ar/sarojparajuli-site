# Website Deep Audit & Refinement Checklist — `sarojparajuli.com.np`

**Audit Date:** 2026-11-29  
**Baseline Commit:** `d328083` (`main`)  
**Rollback Restore Point:** Git tag `backup-pre-audit-20261129` & local branch `backup/pre-audit-20261129`  
**Status:** All identified security, UI alignment, anti-AI visual/copy, and animation refinements implemented and verified.

This document consolidates the deep security, UI/UX alignment, button micro-interaction, anti-AI visual/copy refinement, and deployment hygiene audit of `sarojparajuli.com.np`. Every item below was resolved sequentially with atomic Conventional Commits so any individual phase or the entire release can be reverted cleanly.

---

## 1. Security Standards Audit & Hardening

### Critical & High Severity
- [x] **SEC-01 — Remove Hardcoded Admin Credentials (CWE-798):** Removed leaked default passphrase from `server.js`, `scripts/google-drive-blog-sync.js`, `scripts/google-drive-blog-sync.gs`, `.env.example`, and `README.md`. Enforced fail-closed auth in `server.js` when `ADMIN_SECRET_KEY` is unset and replaced string equality with `crypto.timingSafeEqual`.
- [x] **SEC-02 — Fix Fail-Open Admin Auth Bypass (CWE-287):** Fixed `verifySession()` in `js/admin.js` to fail closed (clearing session state and showing the auth barrier) whenever verification fails or the server is unreachable.
- [x] **SEC-03 — Stop Sending Admin Secrets in Query Strings & Request Bodies (CWE-598):** Restricted admin authentication strictly to the `x-admin-key` HTTP header across `api/content.js`, `api/guestbook.js`, `server.js`, `js/admin.js`, and `js/supabase-client.js`.
- [x] **SEC-04 — Fix CORS Subdomain Prefix Takeover & Wildcard Origins (CWE-942):** Replaced the prefix regex in `api/content.js` and `api/guestbook.js` and wildcard CORS in `api/health.js` and `server.js` with an exact origin allowlist (`https://sarojparajuli.com.np`, `https://www.sarojparajuli.com.np`, `https://sarojparajuli-site.vercel.app`, `process.env.VERCEL_URL`, and localhost only outside production).
- [x] **SEC-05 — Lock Down Express Static Root Exposure (CWE-552):** Replaced `express.static(__dirname)` in `server.js` with explicit allowlisted public asset routes and pages (verified HTTP 404 for `/server.js`, `/package.json`, `/.env`, `/supabase/schema_and_seed.sql`, `/scripts/*`, `/api/*.js`).
- [x] **SEC-06 — Harden `.vercelignore` Against Source & SQL Exposure:** Excluded `supabase/`, `scripts/`, `README*.md`, `WEBSITE_AUDIT_AND_REFINEMENTS.md`, `blogs/README.md`, `blogs/BLOG_TEMPLATE.html`, `Passport sized photo.jpg`, and unused AI gallery images from Vercel production deployments.

### Medium & Defense-in-Depth Severity
- [x] **SEC-07 — Tighten HTTP Security Headers & CSP (`vercel.json` & `server.js`):**
  - Narrowed `default-src 'self'`, locked `connect-src` to the exact Supabase project host (`qibqrnkvslgvgcowgabp.supabase.co`), added `frame-ancestors 'self'`, `upgrade-insecure-requests` (production), and added `frame-src` YouTube allowances in `server.js` Helmet CSP (fixing blocked Music Gallery embeds).
  - Updated `X-XSS-Protection: 0` (OWASP recommendation), added `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Cross-Origin-Resource-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, and expanded `Permissions-Policy`.
  - Added `Cache-Control: no-store, no-cache, must-revalidate, private` and `X-Robots-Tag: noindex, nofollow, noarchive` on `/admin` and `/api/*`.
- [x] **SEC-08 — Add Admin Brute-Force Rate Limiting & Hardened IP Extraction (CWE-307):** Added per-IP auth failure lockout in `api/content.js`, `api/guestbook.js`, and `server.js` (`adminLimiter`), plus rolling post caps and clean client IP extraction (`x-vercel-forwarded-for` / `x-real-ip` / first `x-forwarded-for`).
- [x] **SEC-09 — Prevent Internal Error Leakage & Enforce Strict Input Validation (CWE-209):** Replaced raw database `details: err.message` responses with generic user-facing errors + server-side logging, enforced UUID validation on guestbook deletes, added control-character sanitization and `sender_contact` length validation, and fixed broken SQL lines 71–73 in `supabase/schema_and_seed.sql`.
- [x] **SEC-10 — Frontend XSS, Supply-Chain SRI & Privacy Hardening:**
  - Added verified SHA-384 `integrity` + `crossorigin="anonymous"` attributes to pinned `cdn.jsdelivr.net` scripts (`supabase-js`, `chart.js`, `marked`, `dompurify`) across `index.html`, `admin.html`, and `blogs/nepal-vs-india-a-cricket-diagnostic-report.html`.
  - Replaced unescaped `innerHTML` in `js/accessibility.js` (`showToast`) with safe DOM `textContent`, sanitized `goal.progress` in `js/admin.js`, added `rel="noopener noreferrer"` in `admin.html`, and tightened `DOMPurify.sanitize()` + external Markdown link `rel` handling in `js/main.js`.
  - Removed arbitrary `localStorage` Supabase URL/key override (`STORAGE_KEY_SB_CONFIG`) in `js/supabase-client.js` and `js/config.js`.
  - Switched YouTube embeds to privacy-enhanced `youtube-nocookie.com` with `referrerpolicy="strict-origin-when-cross-origin"`.
  - Protected guestbook PII: clarified public visibility on the optional handle/affiliation field and masked email/phone patterns on public GET responses while retaining full moderation detail for authenticated admin requests.
  - Replaced personal Outlook email in `package.json` and `README.md` with `contact@sarojparajuli.com.np`.

---

## 2. Removing AI-ish Elements & Elevating Visual Professionalism

- [x] **PRO-01 — Replace AI-Slop 10-Slide Hero Image Carousel with Authentic Executive Portrait Card:**
  - Removed the 9 AI-generated stock slides with garbled text/labels and replaced them with an authentic **Editorial Profile Card** showcasing Saroj's real photograph (`assets/passport_photo.jpg`), structured academic/technical dossier, and direct profile links.
- [x] **PRO-02 — Remove Generic AI-Template Visual Clichés:**
  - Removed blurred neon halos behind hero cards, 3-blob glowing mesh backdrops, cyan-to-white gradient text on the hero H1, pulsing green `animate-ping` status dots, garish multi-stop pill gradients, diagonal shimmer streaks, and UI emojis across toasts, share dialogs, blog headers, and Admin Studio.
- [x] **PRO-03 — Humanize AI-Style Copy & Buzzwords:**
  - Rewrote LLM-style phrasing across `index.html`, `data/default_content.json`, and `admin.html` into concise, direct, professional first-person writing.
- [x] **PRO-04 — Unify Admin Studio (`admin.html`) Design System & Fix Contrast Failure:**
  - Migrated `admin.html` and `js/admin.js` from the legacy Espresso/Terracotta palette to the unified Midnight Slate & Sky design system, added `class="dark"` on `<html>` (resolving the illegible dark-navy heading bug), and replaced emojis with crisp SVG icons.

---

## 3. UI Alignment, Responsive Layout & Bug Fixes

- [x] **UI-01 — Fix Broken Tablet Navigation Drawer (768px–819px Breakpoint Mismatch):** Removed conflicting Tailwind `md:hidden` classes on `#mobileMenuBtn` and `#mobileMenuDrawer` so navigation toggles and opens cleanly at every viewport width (verified at `800×900`).
- [x] **UI-02 — Fix Double Share Trigger Bug in Blog Reader Modal:** Removed duplicate click binding on `#shareStoryModalBtn` in `js/main.js` and added click-safe original-HTML restoration in `js/blog-share.js` / `blogs/assets/blog-share.js`.
- [x] **UI-03 — Eliminate Dark/Light Theme Flash (FOUC) on Page Load:** Added synchronous pre-paint theme bootstrap script in `<head>` of `index.html`.
- [x] **UI-04 — Clean Up Navigation, Header & Footer Alignment:** Removed redundant passport avatar inside the desktop `"Home"` nav tab, removed `pb-16 md:pb-0` on `<body>` (eliminating the 64px mobile footer gap), and added the missing `About` link to the footer navigation bar.
- [x] **UI-05 — Balance Section Cards, Columns & Sub-Tab Bars:** Normalized all 6 Contact Information rows, unified Contact action button typography, balanced the 3 Homepage pillar cards with uniform footer tags, fitted Blog & Career sub-tab bars (`sm:w-auto`), shortened Social card descriptions so none truncate awkwardly, and aligned the About section headings consistently on mobile.
- [x] **UI-06 — Fix Semantic Headings, Accessibility & Toast Overlap:** Standardized heading hierarchy (single `<h1>` on main hero, `<h2>`/`<h3>` on secondary panels and modals), added skip-to-content link, modal focus restoration, `aria-live="polite"` on toast notifications, and overlap-safe toast timeout clearing.

---

## 4. Subtle, Refined Button Animations & Micro-Interactions

- [x] **ANIM-01 — Refined Tactile Button Motion:** Replaced flashy shimmer streaks with restrained, hardware-accelerated tactile interactions (`.btn-anim`, `.btn-primary`, `.btn-secondary`, `.btn-icon-right`, `.btn-icon-down`, `.btn-icon-diag`, `.btn-icon-scale`, `.link-subtle`) across `css/main.css`, `index.html`, `admin.html`, `js/main.js`, `js/blog-share.js`, `blogs/assets/blog-share.js`, and standalone blog pages — with full `@media (prefers-reduced-motion: reduce)` compliance.

---

## 5. Version Control & Rollback Readiness

- [x] **VCS-01 — Pre-Audit Restore Point Created:** Tag `backup-pre-audit-20261129` and branch `backup/pre-audit-20261129` anchored on baseline commit `d328083`.
- [x] **VCS-02 — Atomic Conventional Commits:** Changes split cleanly into logical commits (`docs(audit)`, `fix(security)`, `refactor(ui)`), allowing single-phase or full rollback.
- [x] **VCS-03 — Push Backup Tag, Main Branch & Deploy Production:** Pushed `main` and `backup-pre-audit-20261129` to GitHub (`origin`) and deployed production build to Vercel.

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

### Important Operational Note
Because the previous default passphrase existed in earlier Git commits, rotate `ADMIN_SECRET_KEY` in your **Vercel Project Settings -> Environment Variables** and local `.env` file (as well as Apps Script `Script Properties` if using Drive sync) to a new strong random secret.
