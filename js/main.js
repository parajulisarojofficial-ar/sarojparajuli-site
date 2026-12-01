/**
 * ============================================================================
 * sarojparajuli.com.np — Front-End Application Controller
 * Theme sync, navigation, Supabase data pipeline, blog reader & guestbook
 * ============================================================================
 */

document.addEventListener("DOMContentLoaded", async () => {

  // --------------------------------------------------------------------------
  // 1. THEME CONTROLLER (Dark / Light Mode) & HEADER SCROLL ELEVATION
  // --------------------------------------------------------------------------
  const THEME_STORAGE_KEY = "saroj_theme_mode";
  const LEGACY_THEME_KEY = "saroj_theme";
  const themeToggleBtn = document.getElementById("themeToggleBtn");
  const sunIcon = document.getElementById("themeSunIcon");
  const moonIcon = document.getElementById("themeMoonIcon");
  const siteHeader = document.getElementById("siteHeader");
  const backToTopBtn = document.getElementById("backToTopBtn");

  function getPreferredTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) || localStorage.getItem(LEGACY_THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }

  function applyTheme(theme, animateIcon = false) {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    localStorage.setItem(LEGACY_THEME_KEY, theme);

    if (sunIcon && moonIcon) {
      if (theme === "light") {
        sunIcon.classList.add("hidden");
        moonIcon.classList.remove("hidden");
        if (animateIcon) {
          moonIcon.classList.remove("theme-icon-spin");
          void moonIcon.offsetWidth;
          moonIcon.classList.add("theme-icon-spin");
        }
      } else {
        sunIcon.classList.remove("hidden");
        moonIcon.classList.add("hidden");
        if (animateIcon) {
          sunIcon.classList.remove("theme-icon-spin");
          void sunIcon.offsetWidth;
          sunIcon.classList.add("theme-icon-spin");
        }
      }
    }

    if (window.SarojAnalytics && typeof window.SarojAnalytics.refreshTheme === "function") {
      window.SarojAnalytics.refreshTheme();
    }
  }

  applyTheme(getPreferredTheme(), false);

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "dark";
      const nextTheme = current === "dark" ? "light" : "dark";
      applyTheme(nextTheme, true);
      showToast(nextTheme === "light" ? "Switched to Light Mode" : "Switched to Dark Mode");
    });
  }

  if (siteHeader) {
    const syncHeaderElevation = () => {
      siteHeader.classList.toggle("scrolled", window.scrollY > 12);
    };
    syncHeaderElevation();
    window.addEventListener("scroll", syncHeaderElevation, { passive: true });
  }

  if (backToTopBtn) {
    backToTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // --------------------------------------------------------------------------
  // 2. MAIN NAVIGATION (7 Core Tabs + Clean History API URLs + Mobile Drawer)
  // --------------------------------------------------------------------------
  const VALID_TABS = ["home", "about", "blogs", "music", "career", "extras", "contact"];
  const TAB_TITLES = {
    home: "Saroj Parajuli — Statistics, Blogs, Music & Free Typing Tutor",
    about: "About — Saroj Parajuli",
    blogs: "Blogs & Publications — Saroj Parajuli",
    music: "Music Gallery — Saroj Parajuli",
    career: "Career & Portfolio — Saroj Parajuli",
    extras: "Extras & Tools — Saroj Parajuli",
    contact: "Contact — Saroj Parajuli"
  };

  function getTabPath(tabId) {
    return tabId === "home" ? "/" : "/" + tabId;
  }

  function navigateHistory(path, mode = "push") {
    if (!window.history) return;
    const target = path || "/";
    if (mode === "replace" && typeof window.history.replaceState === "function") {
      if (window.location.pathname !== target || window.location.hash || window.location.search) {
        window.history.replaceState(null, "", target);
      }
    } else if (typeof window.history.pushState === "function") {
      if (window.location.pathname !== target || window.location.hash) {
        window.history.pushState(null, "", target);
      }
    }
  }

  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const mobileDrawer = document.getElementById("mobileMenuDrawer");
  const mobileMenuOpenIcon = document.getElementById("mobileMenuOpenIcon");
  const mobileMenuCloseIcon = document.getElementById("mobileMenuCloseIcon");

  function setMobileDrawerOpen(isOpen) {
    if (!mobileDrawer) return;
    mobileDrawer.classList.toggle("hidden", !isOpen);
    if (mobileMenuBtn) mobileMenuBtn.setAttribute("aria-expanded", String(isOpen));
    if (mobileMenuOpenIcon) mobileMenuOpenIcon.classList.toggle("hidden", isOpen);
    if (mobileMenuCloseIcon) mobileMenuCloseIcon.classList.toggle("hidden", !isOpen);
  }

  if (mobileMenuBtn && mobileDrawer) {
    mobileMenuBtn.addEventListener("click", () => {
      const currentlyHidden = mobileDrawer.classList.contains("hidden");
      setMobileDrawerOpen(currentlyHidden);
    });
  }

  function extractTabFromEl(el) {
    const attr = el.getAttribute("data-nav") || el.getAttribute("data-nav-target");
    if (attr) return attr.replace(/^section-/, "").toLowerCase();
    const href = (el.getAttribute("href") || "").trim();
    if (href === "/") return "home";
    return href.replace(/^[#/]+/, "").replace(/\/$/, "").replace(/^section-/, "").toLowerCase();
  }

  function switchTab(tabId, updateUrl = true, historyMode = "push") {
    const cleanTab = (tabId || "home").replace(/^section-/, "").toLowerCase();
    const targetTab = VALID_TABS.includes(cleanTab) ? cleanTab : "home";

    // 1. Toggle active section visibility
    document.querySelectorAll(".site-section").forEach(sec => sec.classList.add("hidden"));
    const activeSection = document.getElementById("section-" + targetTab);
    if (activeSection) {
      activeSection.classList.remove("hidden");
    }

    // 2. Update desktop navigation tabs
    document.querySelectorAll(".nav-tab-btn").forEach(btn => {
      const btnTab = extractTabFromEl(btn);
      if (btnTab === targetTab) {
        btn.classList.add("active");
        btn.setAttribute("aria-current", "page");
      } else {
        btn.classList.remove("active");
        btn.removeAttribute("aria-current");
      }
    });

    // 3. Update mobile/tablet drawer buttons
    document.querySelectorAll(".mobile-nav-btn").forEach(btn => {
      const btnTab = extractTabFromEl(btn);
      if (btnTab === targetTab) {
        btn.className = "mobile-nav-btn btn-anim text-left px-4 py-2.5 rounded-lg text-sm font-semibold bg-sky-600 text-white";
        btn.setAttribute("aria-current", "page");
      } else {
        btn.className = "mobile-nav-btn btn-anim text-left px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800";
        btn.removeAttribute("aria-current");
      }
    });

    setMobileDrawerOpen(false);

    // 4. Update clean URL path & page title (no # hash)
    document.title = TAB_TITLES[targetTab] || TAB_TITLES.home;
    if (updateUrl) {
      navigateHistory(getTabPath(targetTab), historyMode);
    }

    // 5. Smooth scroll to top
    window.scrollTo({ top: 0, behavior: "smooth" });

    // 6. Initialize Chart.js if opening career tab
    if (targetTab === "career" && window.SarojAnalytics) {
      setTimeout(() => {
        window.SarojAnalytics.init();
      }, 100);
    }

    // 7. Exit Typing Tutor Focus Mode when leaving Extras tab; clicking Extras tab returns to Hub
    if (window.SuperTypistApp) {
      if (targetTab !== "extras" && typeof window.SuperTypistApp.exitFocus === "function") {
        window.SuperTypistApp.exitFocus();
      } else if (targetTab === "extras" && updateUrl && typeof window.SuperTypistApp.isOpen === "function" && window.SuperTypistApp.isOpen()) {
        window.SuperTypistApp.close(false);
      }
    }
  }

  window.switchTab = switchTab;

  // Global event delegation for navigation triggers (preserves Ctrl/Cmd/middle-click for new tabs)
  document.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const navEl = e.target.closest("[data-nav], [data-nav-target], .nav-tab-btn, .mobile-nav-btn, a[href^='#']");
    if (navEl) {
      const cleanTarget = extractTabFromEl(navEl);
      if (VALID_TABS.includes(cleanTarget)) {
        e.preventDefault();
        switchTab(cleanTarget, true, "push");
      }
    }
  });

  // Deep Linking & Shared Blog Detection (/blogs/slug, legacy #blog=slug or ?blog=slug)
  function checkAndOpenSharedBlog() {
    const hash = window.location.hash || "";
    const pathname = window.location.pathname || "";
    const searchParams = new URLSearchParams(window.location.search);
    let blogTarget = searchParams.get("blog") || searchParams.get("story");
    let cameFromLegacy = Boolean(blogTarget);

    if (!blogTarget) {
      const pathMatch = pathname.match(/^\/blogs\/([^\/]+)\/?$/i);
      if (pathMatch) {
        try {
          blogTarget = decodeURIComponent(pathMatch[1]).replace(/\.html$/i, "");
        } catch (e) {
          blogTarget = pathMatch[1].replace(/\.html$/i, "");
        }
      }
    }

    if (!blogTarget && hash) {
      const match = hash.match(/#(?:blog|story)=([^&]+)/i) || hash.match(/^#blogs\/([^\/&]+)/i);
      if (match) {
        cameFromLegacy = true;
        try {
          blogTarget = decodeURIComponent(match[1]);
        } catch (e) {
          blogTarget = match[1];
        }
      }
    }

    if (!blogTarget) return;

    switchTab("blogs", false);

    const allPosts = (siteContent && Array.isArray(siteContent.posts) && siteContent.posts.length > 0)
      ? siteContent.posts
      : Object.values(currentStoriesMap);

    if (!allPosts || allPosts.length === 0) return;

    const targetLower = blogTarget.toLowerCase();
    const found = allPosts.find(p =>
      (p.id && String(p.id).toLowerCase() === targetLower) ||
      (p.slug && String(p.slug).toLowerCase() === targetLower) ||
      (p.title && p.title.toLowerCase() === targetLower)
    );

    if (found) {
      const prefSec = typeof found.preferred_section === "number"
        ? found.preferred_section
        : (found.blog_type === "personal" || (found.category && found.category.toLowerCase() === "personal") ? 0 : 1);

      switchBlogTab(prefSec === 0 ? "personal" : "tech");

      if (found.has_static_html && found.url) {
        const cleanUrl = sanitizeUrl(found.url).replace(/\.html$/i, "");
        const card = document.querySelector(`a[href*="${CSS.escape(cleanUrl)}"]`);
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      } else {
        openStoryModal(found, false);
        const slugOrId = found.slug || found.id;
        if (cameFromLegacy && slugOrId) {
          navigateHistory("/blogs/" + encodeURIComponent(slugOrId), "replace");
        }
      }
    }
  }

  function handleRoute() {
    let target = "";
    const rawHash = (window.location.hash || "").replace(/^#/, "").trim();
    const rawPath = (window.location.pathname || "").replace(/^\/+|\/+$/g, "").trim().toLowerCase();
    const cleanHash = rawHash.toLowerCase();

    const isBlogDetailRoute = /^blogs\/[^\/]+$/i.test(rawPath) ||
      cleanHash.startsWith("blog=") ||
      cleanHash.startsWith("story=") ||
      cleanHash.startsWith("blogs/");

    // Close story modal cleanly when browser Back navigates away from /blogs/<slug>
    const modal = document.getElementById("personalStoryModal");
    if (!isBlogDetailRoute && modal && !modal.classList.contains("hidden")) {
      closeStoryModal(false);
    }

    if (isBlogDetailRoute) {
      switchTab("blogs", false);
      checkAndOpenSharedBlog();
      return;
    }

    if (cleanHash === "extras/typing-tutor" || rawPath === "extras/typing-tutor") {
      switchTab("extras", false);
      if (cleanHash === "extras/typing-tutor") {
        navigateHistory("/extras/typing-tutor", "replace");
      }
      if (window.SuperTypistApp && typeof window.SuperTypistApp.open === "function") {
        window.SuperTypistApp.open(false);
      }
      return;
    }

    // Upgrade legacy #tab or /home links silently to clean slash paths
    if (cleanHash === "home" || rawPath === "home") {
      switchTab("home", true, "replace");
      return;
    }

    if (cleanHash && VALID_TABS.includes(cleanHash)) {
      switchTab(cleanHash, true, "replace");
      return;
    }

    if (rawPath && VALID_TABS.includes(rawPath)) {
      target = rawPath;
    } else {
      target = "home";
    }

    switchTab(target, false);
    if (target === "extras" && window.SuperTypistApp && typeof window.SuperTypistApp.isOpen === "function" && window.SuperTypistApp.isOpen()) {
      window.SuperTypistApp.close(false);
    }
  }

  handleRoute();
  window.addEventListener("popstate", handleRoute);
  window.addEventListener("hashchange", handleRoute);

  // --------------------------------------------------------------------------
  // 3. SUB-TAB CONTROLLERS (Career & Blogs)
  // --------------------------------------------------------------------------
  const subtabButtons = document.querySelectorAll("[data-subtab]");
  const subtabPanes = document.querySelectorAll(".career-subtab-pane");

  function switchSubtab(subtabId) {
    subtabPanes.forEach(pane => pane.classList.add("hidden"));
    const activePane = document.getElementById("subtab-content-" + subtabId);
    if (activePane) activePane.classList.remove("hidden");

    subtabButtons.forEach(btn => {
      const active = btn.getAttribute("data-subtab") === subtabId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (subtabId === "projects" && window.SarojAnalytics) {
      setTimeout(() => {
        window.SarojAnalytics.init();
      }, 100);
    }
  }

  subtabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      switchSubtab(btn.getAttribute("data-subtab"));
    });
  });

  const blogTabButtons = document.querySelectorAll("[data-blog-tab]");
  const blogPanes = document.querySelectorAll(".blog-subtab-pane");

  function switchBlogTab(tabId) {
    blogPanes.forEach(pane => pane.classList.add("hidden"));
    const activePane = document.getElementById("blogPane-" + tabId);
    if (activePane) activePane.classList.remove("hidden");

    blogTabButtons.forEach(btn => {
      const active = btn.getAttribute("data-blog-tab") === tabId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  blogTabButtons.forEach(btn => {
    btn.addEventListener("click", () => {
      switchBlogTab(btn.getAttribute("data-blog-tab"));
    });
  });

  // --------------------------------------------------------------------------
  // 4. SUPABASE DATA PIPELINE & RENDERING
  // --------------------------------------------------------------------------
  let siteContent = null;

  async function loadDataAndRender() {
    if (window.SarojSupabase) {
      try {
        await window.SarojSupabase.init();
        const res = await window.SarojSupabase.fetchContent();
        if (res && res.payload) {
          siteContent = res.payload;
        }
      } catch (e) {
        console.warn("Supabase fetch notice:", e);
      }
    }

    if (!siteContent) {
      siteContent = {
        socials: {
          linkedin: "",
          github: "https://github.com/parajulisarojofficial-ar",
          facebook: "https://www.facebook.com/sarojparajuli1321?mibextid=ZbWKwL",
          instagram: "https://www.instagram.com/sarojparajuli.1321",
          youtube: "https://youtube.com/@sarojparajuli",
          tiktok: "https://www.tiktok.com/@sarojparajuli.1321",
          whatsapp: "https://wa.me/parajulisaroj",
          email: "contact@sarojparajuli.com.np",
          email_info: "info@sarojparajuli.com.np",
          email_contact: "contact@sarojparajuli.com.np",
          email_career: "career@sarojparajuli.com.np"
        },
        posts: [],
        musicGallery: [],
        musicTracks: []
      };
    }

    renderHomepage(siteContent.homepage);
    renderSocials(siteContent.socials);
    renderBlogs(siteContent.posts);
    renderMusicGallery(siteContent.musicGallery || siteContent.musicTracks);
    loadGuestbookMessages();
    checkAndOpenSharedBlog();
  }

  // --------------------------------------------------------------------------
  // 5. HOMEPAGE CONTENT RENDERER (Driven by Supabase 'homepage_content' table)
  // --------------------------------------------------------------------------
  function renderHomepage(home) {
    if (!home) return;

    // 1. Status Eyebrow
    const badgeContainer = document.getElementById("homeBadgeContainer");
    const badgeText = document.getElementById("homeBadgeText");
    if (badgeContainer) {
      if (home.show_badge === false) {
        badgeContainer.classList.add("hidden");
      } else {
        badgeContainer.classList.remove("hidden");
        if (badgeText && home.badge_text) badgeText.textContent = home.badge_text;
      }
    }

    // 2. Identity, Subheadline, Bio & Authentic Profile Portrait
    const nameEl = document.getElementById("homeName");
    const profileNameEl = document.getElementById("heroProfileName");
    const profileImgEl = document.getElementById("heroProfileImg");
    const subheadlineEl = document.getElementById("homeSubheadline");
    const bioEl = document.getElementById("homeBio");

    if (nameEl && home.name) nameEl.textContent = home.name;
    if (profileNameEl && home.name) profileNameEl.textContent = home.name;
    if (profileImgEl && home.profile_image_url) {
      const safeImg = sanitizeUrl(home.profile_image_url);
      if (safeImg !== "#") profileImgEl.src = safeImg;
    }
    if (subheadlineEl && home.subheadline) subheadlineEl.textContent = home.subheadline;
    if (bioEl && home.bio) bioEl.textContent = home.bio;

    // 3. CTA Buttons
    const ctaContainer = document.getElementById("homeCtaContainer");
    const ctaPrimary = document.getElementById("homeCtaPrimaryText");
    const ctaSecondary = document.getElementById("homeCtaSecondaryText");
    const ctaCv = document.getElementById("homeCtaCvText");
    if (ctaContainer) {
      if (home.show_cta_buttons === false) {
        ctaContainer.classList.add("hidden");
      } else {
        ctaContainer.classList.remove("hidden");
        if (ctaPrimary && home.cta_primary_text) ctaPrimary.textContent = home.cta_primary_text;
        if (ctaSecondary && home.cta_secondary_text) ctaSecondary.textContent = home.cta_secondary_text;
        if (ctaCv && home.cta_cv_text) ctaCv.textContent = home.cta_cv_text;
      }
    }

    // 4. Credentials Row
    const statsRow = document.getElementById("homeStatsRow");
    if (statsRow) {
      if (home.show_stats === false) {
        statsRow.classList.add("hidden");
      } else {
        statsRow.classList.remove("hidden");
        const setTxt = (id, val) => {
          const el = document.getElementById(id);
          if (el && val) el.textContent = val;
        };
        setTxt("homeStat1Val", home.stat_1_val);
        setTxt("homeStat1Label", home.stat_1_label);
        setTxt("homeStat2Val", home.stat_2_val);
        setTxt("homeStat2Label", home.stat_2_label);
        setTxt("homeStat3Val", home.stat_3_val);
        setTxt("homeStat3Label", home.stat_3_label);
        setTxt("homeStat4Val", home.stat_4_val);
        setTxt("homeStat4Label", home.stat_4_label);
      }
    }

    // 5. 3-Pillar Capability Cards
    const pillarsRow = document.getElementById("homePillarsRow");
    if (pillarsRow) {
      if (home.show_pillars === false) {
        pillarsRow.classList.add("hidden");
      } else {
        pillarsRow.classList.remove("hidden");
        const setTxt = (id, val) => {
          const el = document.getElementById(id);
          if (el && val) el.textContent = val;
        };
        setTxt("homePillar1Title", home.pillar_1_title);
        setTxt("homePillar1Desc", home.pillar_1_desc);
        setTxt("homePillar2Title", home.pillar_2_title);
        setTxt("homePillar2Desc", home.pillar_2_desc);
        setTxt("homePillar3Title", home.pillar_3_title);
        setTxt("homePillar3Desc", home.pillar_3_desc);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 6. SOCIAL MEDIA & PROFILES RENDERER (Theme-Aware Crisp Inline SVGs)
  // --------------------------------------------------------------------------
  const SOCIAL_ICON_SVGS = {
    github: `<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/></svg>`,
    linkedin: `<svg class="w-5 h-5 text-[#0A66C2] dark:text-sky-400" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>`,
    facebook: `<svg class="w-5 h-5 text-[#1877F2]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z"/></svg>`,
    instagram: `<svg class="w-5 h-5 text-[#E4405F]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>`,
    youtube: `<svg class="w-5 h-5 text-[#FF0000]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`,
    tiktok: `<svg class="w-5 h-5 text-slate-900 dark:text-slate-100" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>`,
    whatsapp: `<svg class="w-5 h-5 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0012.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.225 8.225 0 012.41 5.83c0 4.54-3.7 8.24-8.24 8.24-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.196 8.196 0 01-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24m4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.03-1.25-.75-.67-1.26-1.5-1.41-1.75-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.44.13-.14.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.44 1.03 2.61.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.6.19 1.15.16 1.59.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.15-1.18-.06-.12-.22-.19-.47-.32z"/></svg>`,
    email_info: `<svg class="w-5 h-5 text-sky-700 dark:text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
    email_contact: `<svg class="w-5 h-5 text-sky-700 dark:text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>`,
    email_career: `<svg class="w-5 h-5 text-sky-700 dark:text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>`
  };
  SOCIAL_ICON_SVGS.email = SOCIAL_ICON_SVGS.email_contact;

  function renderSocials(socials) {
    const s = socials || {};
    const container = document.getElementById("socialLinksGrid");
    if (!container) return;

    function buildSocialCard(item, index) {
      const card = document.createElement("div");
      card.className = "p-4 rounded-xl glass-card interactive-card stagger-item group flex items-center justify-between gap-3";
      card.style.setProperty("--stagger-delay", `${Math.min(index, 9) * 30}ms`);

      const platformKey = (item.platform || item.key || "").toLowerCase();
      let iconHtml = SOCIAL_ICON_SVGS[platformKey] || "";
      if (!iconHtml && item.icon && item.icon.startsWith("https://")) {
        iconHtml = `<img src="${escapeHTML(sanitizeUrl(item.icon))}" alt="${escapeHTML(item.display_name || item.name || platformKey)}" class="w-5 h-5 object-contain">`;
      } else if (!iconHtml) {
        iconHtml = `<svg class="w-5 h-5 text-sky-700 dark:text-sky-400" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/></svg>`;
      }

      const rawHref = item.url.startsWith("mailto:") || item.url.startsWith("http")
        ? item.url
        : (platformKey.includes("email") ? `mailto:${item.url}` : item.url);
      const href = sanitizeUrl(rawHref);

      card.innerHTML = `
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-9 h-9 rounded-lg bg-slate-100 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 flex items-center justify-center shrink-0">
            ${iconHtml}
          </div>
          <div class="min-w-0">
            <div class="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight">${escapeHTML(item.display_name || item.name || item.platform)}</div>
            <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-all">${escapeHTML(item.desc || item.url)}</div>
          </div>
        </div>
        <a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer" class="btn-anim btn-secondary px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-600 dark:bg-midnight-900 dark:hover:bg-sky-600 text-slate-700 dark:text-slate-200 hover:text-white border border-slate-200 dark:border-slate-700/80 hover:border-sky-600 text-xs font-semibold shrink-0">Open</a>
      `;
      return card;
    }

    const list = siteContent && siteContent.socialLinksList;
    if (list && Array.isArray(list) && list.length > 0) {
      container.innerHTML = "";
      const descByPlatform = {
        github: "Code & data scripts",
        linkedin: "Professional profile",
        facebook: "Personal updates",
        instagram: "Photos & clips",
        youtube: "Acoustic guitar covers",
        tiktok: "Short acoustic clips",
        whatsapp: "@parajulisaroj",
        email_info: "info@sarojparajuli.com.np",
        email: "contact@sarojparajuli.com.np",
        email_contact: "contact@sarojparajuli.com.np",
        email_career: "career@sarojparajuli.com.np"
      };
      let idx = 0;
      list.forEach(item => {
        if (!item.is_active || !item.url) return;
        const enriched = {
          ...item,
          desc: descByPlatform[item.platform] || item.url
        };
        container.appendChild(buildSocialCard(enriched, idx++));
      });
      return;
    }

    const platforms = [
      { name: "GitHub", key: "github", url: s.github || "", desc: "Code & data scripts" },
      { name: "LinkedIn", key: "linkedin", url: s.linkedin || "", desc: "Professional profile" },
      { name: "Facebook", key: "facebook", url: s.facebook || "", desc: "Personal updates" },
      { name: "Instagram", key: "instagram", url: s.instagram || "", desc: "Photos & clips" },
      { name: "YouTube", key: "youtube", url: s.youtube || "", desc: "Acoustic guitar covers" },
      { name: "TikTok", key: "tiktok", url: s.tiktok || "", desc: "Short acoustic clips" },
      { name: "WhatsApp", key: "whatsapp", url: s.whatsapp || "https://wa.me/parajulisaroj", desc: "@parajulisaroj" },
      { name: "Email (Info)", key: "email_info", url: `mailto:${s.email_info || "info@sarojparajuli.com.np"}`, desc: "info@sarojparajuli.com.np" },
      { name: "Email (Contact)", key: "email_contact", url: `mailto:${s.email_contact || s.email || "contact@sarojparajuli.com.np"}`, desc: "contact@sarojparajuli.com.np" },
      { name: "Email (Career)", key: "email_career", url: `mailto:${s.email_career || "career@sarojparajuli.com.np"}`, desc: "career@sarojparajuli.com.np" }
    ];

    container.innerHTML = "";
    let idx = 0;
    platforms.forEach(p => {
      if (!p.url || p.url === "#") return;
      container.appendChild(buildSocialCard(p, idx++));
    });
  }

  // --------------------------------------------------------------------------
  // 7. BLOGS SECTION (Dual Categories + Daily Top 10 Spotlight + Lazy Reader)
  // --------------------------------------------------------------------------
  const currentStoriesMap = {};
  let lastFocusedBeforeModal = null;
  let allTechPostsCache = [];
  let activeTechFilter = "all";
  let activeTechQuery = "";
  let techVisibleLimit = 10;
  let techControlsBound = false;

  function getBlogShareUrl(post) {
    const base = window.location.origin;
    if (post && (post.has_static_html || post.has_standalone_page) && post.url) {
      const cleanPath = post.url.replace(/^\/?/, "").replace(/\.html$/i, "");
      return `${base}/${cleanPath}`;
    }
    const key = (post && (post.slug || post.id)) || "";
    return `${base}/blogs/${encodeURIComponent(key)}`;
  }

  function sanitizeRenderedMarkdown(html) {
    if (!window.DOMPurify) return escapeHTML(html);
    return DOMPurify.sanitize(html, {
      FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form", "input", "button"],
      FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover"],
      ALLOW_DATA_ATTR: false
    });
  }

  function renderMarkdownIntoElement(contentEl, rawContent) {
    if (!contentEl) return;
    if (window.marked && typeof window.marked.parse === "function") {
      const parsedHtml = window.marked.parse(rawContent);
      contentEl.innerHTML = sanitizeRenderedMarkdown(parsedHtml);
      contentEl.querySelectorAll("a[href]").forEach(link => {
        const safe = sanitizeUrl(link.getAttribute("href"));
        link.setAttribute("href", safe);
        if (safe.startsWith("http://") || safe.startsWith("https://")) {
          link.setAttribute("target", "_blank");
          link.setAttribute("rel", "noopener noreferrer");
        }
      });
    } else {
      contentEl.innerHTML = `<p class="whitespace-pre-wrap">${escapeHTML(rawContent)}</p>`;
    }
  }

  async function openStoryModal(story, updateUrl = true) {
    const modal = document.getElementById("personalStoryModal");
    if (!modal || !story) return;

    lastFocusedBeforeModal = document.activeElement;
    const shareUrl = getBlogShareUrl(story);
    const storyTitle = story.title || "Blog Article";

    const modalShareBtn = document.getElementById("shareStoryModalBtn");
    if (modalShareBtn) {
      modalShareBtn.setAttribute("data-blog-title", storyTitle);
      modalShareBtn.setAttribute("data-blog-url", shareUrl);
    }

    const titleEl = document.getElementById("modalStoryTitle");
    const dateEl = document.getElementById("modalStoryDate");
    const catEl = document.getElementById("modalStoryCategory");
    const readEl = document.getElementById("modalStoryReadTime");
    const contentEl = document.getElementById("modalStoryContent");
    const subTitleEl = document.getElementById("modalStoryAuthorSubtitle");

    const isPersonal = story.preferred_section === 0 || story.blog_type === "personal";
    const isDailyDigest = story.post_kind === "daily_digest" || story.is_automated;

    if (titleEl) titleEl.textContent = storyTitle;
    if (dateEl) dateEl.textContent = story.date || "Recent";
    if (catEl) catEl.textContent = story.category || (isPersonal ? "Personal" : "Tech Updates");
    if (readEl) readEl.textContent = story.read_time || (isDailyDigest ? "6 min read" : "4 min read");

    if (subTitleEl) {
      subTitleEl.textContent = isPersonal
        ? "Personal Essay · Saroj Parajuli"
        : (isDailyDigest ? "Daily Tech & AI Briefing · Automated Intelligence Desk" : "Technical Article · Saroj Parajuli");
    }

    document.title = `${storyTitle} — Saroj Parajuli`;
    if (updateUrl) {
      const slugOrId = story.slug || story.id;
      if (slugOrId) {
        navigateHistory("/blogs/" + encodeURIComponent(slugOrId), "push");
      }
    }

    modal.classList.remove("hidden");
    document.body.classList.add("overflow-hidden");

    const closeBtn = document.getElementById("closeStoryModalBtn");
    if (closeBtn) closeBtn.focus();

    let rawContent = story.content || story.body || "";
    if (!rawContent && (story.slug || story.id) && window.SarojSupabase && typeof window.SarojSupabase.fetchBlogBySlug === "function") {
      if (contentEl) {
        contentEl.innerHTML = `<div class="py-8 text-center text-xs font-mono text-slate-500 dark:text-slate-400">Loading full article...</div>`;
      }
      const fullRow = await window.SarojSupabase.fetchBlogBySlug(story.slug || story.id);
      if (fullRow && fullRow.content) {
        rawContent = fullRow.content;
        story.content = fullRow.content;
        story.body = fullRow.content;
        if (fullRow.read_time && readEl) readEl.textContent = fullRow.read_time;
      }
    }

    renderMarkdownIntoElement(contentEl, rawContent || story.summary || story.excerpt || "");
  }

  function closeStoryModal(updateUrl = true) {
    const modal = document.getElementById("personalStoryModal");
    if (!modal) return;
    modal.classList.add("hidden");
    document.body.classList.remove("overflow-hidden");
    document.title = TAB_TITLES.blogs;
    if (updateUrl) {
      navigateHistory("/blogs", "push");
    }
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") {
      lastFocusedBeforeModal.focus();
      lastFocusedBeforeModal = null;
    }
  }

  const closeStoryBtn = document.getElementById("closeStoryModalBtn");
  const closeStoryBottomBtn = document.getElementById("closeStoryModalBottomBtn");
  const storyModalEl = document.getElementById("personalStoryModal");

  // Note: #shareStoryModalBtn is handled cleanly once via js/blog-share.js global delegation
  if (closeStoryBtn) closeStoryBtn.addEventListener("click", () => closeStoryModal(true));
  if (closeStoryBottomBtn) closeStoryBottomBtn.addEventListener("click", () => closeStoryModal(true));
  if (storyModalEl) {
    storyModalEl.addEventListener("click", (e) => {
      if (e.target === storyModalEl) closeStoryModal(true);
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && storyModalEl && !storyModalEl.classList.contains("hidden")) {
      closeStoryModal(true);
    }
  });

  function getPostTimestamp(post) {
    if (post.digest_date && /^\d{4}-\d{2}-\d{2}$/.test(String(post.digest_date))) {
      const ts = Date.parse(post.digest_date + "T23:30:00+05:45");
      if (!Number.isNaN(ts)) return ts;
    }
    if (post.created_at) {
      const ts = Date.parse(post.created_at);
      if (!Number.isNaN(ts)) return ts;
    }
    if (post.date) {
      const ts = Date.parse(post.date);
      if (!Number.isNaN(ts)) return ts;
    }
    return 0;
  }

  function renderLatestDailyDigestSpotlight(techPosts) {
    const banner = document.getElementById("latestDailyDigestBanner");
    if (!banner) return;

    const latestDigest = techPosts.find(p => p.post_kind === "daily_digest" || p.is_automated);
    if (!latestDigest) {
      banner.classList.add("hidden");
      banner.innerHTML = "";
      return;
    }

    const shareUrl = getBlogShareUrl(latestDigest);
    const postUrl = escapeHTML(sanitizeUrl(latestDigest.url || `/blogs/${latestDigest.slug}`).replace(/\.html$/i, ""));
    const meta = latestDigest.editorial_meta || {};
    const tldr = Array.isArray(meta.tldr) ? meta.tldr.slice(0, 3) : [];
    const sourceCount = Number(meta.verified_sources_count || meta.source_count || 0);

    const tldrHtml = tldr.length > 0
      ? `<ul class="space-y-1.5 pt-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
          ${tldr.map(b => `<li class="flex items-start gap-2"><span class="mt-1.5 w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0"></span><span>${escapeHTML(b)}</span></li>`).join("")}
        </ul>`
      : `<p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-1">${escapeHTML(latestDigest.summary || latestDigest.excerpt || "")}</p>`;

    banner.innerHTML = `
      <div class="relative overflow-hidden p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-sky-500/10 via-white to-cyan-500/5 dark:from-sky-500/15 dark:via-midnight-800 dark:to-cyan-500/10 border border-sky-500/30 shadow-lg space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-600 text-white font-bold uppercase tracking-wider">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse"></span>
              Latest Daily AI &amp; Tech Top 10
            </span>
            <span class="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-midnight-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold">${escapeHTML(latestDigest.date || "Today")}</span>
            ${sourceCount > 0 ? `<span class="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold">${sourceCount} Verified Sources</span>` : ""}
          </div>
          <span class="text-[11px] font-mono text-slate-500 dark:text-slate-400">${escapeHTML(latestDigest.read_time || "6 min read")}</span>
        </div>

        <div class="space-y-1.5">
          <h3 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">
            <a href="${postUrl}" class="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">${escapeHTML(latestDigest.title)}</a>
          </h3>
          ${tldrHtml}
        </div>

        <div class="flex flex-wrap items-center gap-2.5 pt-1">
          <a href="${postUrl}" class="btn-anim btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs">
            <span>Read Full Top 10 Briefing</span>
            <svg class="w-4 h-4 btn-icon-right" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
          </a>
          <button type="button" data-share-blog data-blog-title="${escapeHTML(latestDigest.title)}" data-blog-url="${escapeHTML(shareUrl)}" class="share-blog-btn btn-anim btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/90 hover:bg-slate-100 dark:bg-midnight-900 dark:hover:bg-midnight-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs">
            <svg class="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg>
            <span>Share Briefing</span>
          </button>
        </div>
      </div>
    `;
    banner.classList.remove("hidden");
  }

  function buildBlogCard(post, index, totalCount, isPersonalPane) {
    const sn = String(totalCount - index).padStart(2, "0");
    const isDailyDigest = post.post_kind === "daily_digest" || post.is_automated;
    const defaultCategory = isPersonalPane ? "Personal" : (isDailyDigest ? "Daily AI & Tech Top 10" : "Tech Updates");
    const defaultTitle = isPersonalPane ? "Untitled Essay" : "Untitled Article";
    const title = post.title || defaultTitle;
    const excerpt = post.summary || post.excerpt || (post.content ? (post.content.slice(0, 160) + "...") : (post.body || ""));
    const category = post.category || defaultCategory;
    const date = post.date || "Recent";
    const readTime = post.read_time || (isPersonalPane ? "3 min read" : (isDailyDigest ? "6 min read" : "4 min read"));
    const storyId = post.id || `${isPersonalPane ? "story" : "tech"}-${index}`;
    currentStoriesMap[storyId] = post;

    const shareUrl = getBlogShareUrl(post);
    const hasDirectPage = Boolean((post.has_static_html || post.has_standalone_page) && post.url);

    const card = document.createElement("article");
    card.className = "p-5 sm:p-6 rounded-2xl glass-card interactive-card stagger-item group flex flex-col md:flex-row items-start md:items-center gap-5";
    card.style.setProperty("--stagger-delay", `${Math.min(index, 8) * 35}ms`);

    const primaryLabel = isPersonalPane
      ? "Read Story"
      : (isDailyDigest ? "Read Top 10" : (hasDirectPage ? "Read Full Article" : "Read Article"));
    const primaryIcon = isPersonalPane
      ? `<svg class="w-4 h-4 btn-icon-scale" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>`
      : `<svg class="w-4 h-4 btn-icon-right" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>`;

    let titleHtml = "";
    let primaryActionHtml = "";

    if (hasDirectPage) {
      const safePostUrl = escapeHTML(sanitizeUrl(post.url).replace(/\.html$/i, ""));
      titleHtml = `
        <h3 class="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors leading-snug">
          <a href="${safePostUrl}" class="focus:outline-none hover:underline" title="Read: ${escapeHTML(title)}">
            ${escapeHTML(title)}
          </a>
        </h3>
      `;
      primaryActionHtml = `
        <a href="${safePostUrl}"
           class="btn-anim btn-primary flex-1 md:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs whitespace-nowrap">
          ${isPersonalPane ? primaryIcon : ""}
          <span>${primaryLabel}</span>
          ${isPersonalPane ? "" : primaryIcon}
        </a>
      `;
    } else {
      const triggerClass = isPersonalPane ? "read-story" : "read-tech";
      titleHtml = `
        <h3 class="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors leading-snug cursor-pointer ${triggerClass}-title" data-story-id="${escapeHTML(storyId)}">
          ${escapeHTML(title)}
        </h3>
      `;
      primaryActionHtml = `
        <button type="button"
                data-story-id="${escapeHTML(storyId)}"
                class="${triggerClass}-btn btn-anim btn-primary flex-1 md:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs whitespace-nowrap">
          ${isPersonalPane ? primaryIcon : ""}
          <span>${primaryLabel}</span>
          ${isPersonalPane ? "" : primaryIcon}
        </button>
      `;
    }

    const dateLabel = isPersonalPane ? "Written" : (isDailyDigest ? "Briefing" : "Posted");
    const autoBadgeHtml = isDailyDigest
      ? `<span class="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 uppercase font-mono font-semibold text-[10px] tracking-wider">Daily Top 10</span>`
      : "";

    card.innerHTML = `
      <div class="flex-shrink-0 flex items-center gap-3">
        <div class="flex items-center justify-center w-12 h-12 rounded-xl bg-slate-100 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 text-sky-700 dark:text-sky-400 font-mono font-bold text-sm" title="Article Number">
          ${sn}
        </div>
        <div class="hidden sm:flex flex-col items-center justify-center px-3 py-2 rounded-xl bg-slate-50 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 text-center min-w-[96px]">
          <span class="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">${dateLabel}</span>
          <span class="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">${escapeHTML(date)}</span>
        </div>
      </div>

      <div class="flex-grow space-y-2 min-w-0">
        <div class="flex flex-wrap items-center gap-2 text-xs">
          ${autoBadgeHtml}
          <span class="badge-sky px-2.5 py-0.5 rounded-md uppercase font-mono font-semibold text-[10px] tracking-wider">${escapeHTML(category)}</span>
          <span class="sm:hidden text-slate-600 dark:text-slate-400 font-mono text-[11px]">${escapeHTML(date)}</span>
          <span class="text-slate-400 dark:text-slate-600 font-mono text-[11px]">&middot;</span>
          <span class="text-slate-500 dark:text-slate-400 font-mono text-[11px]">${escapeHTML(readTime)}</span>
        </div>

        ${titleHtml}

        <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
          ${escapeHTML(excerpt)}
        </p>
      </div>

      <div class="flex-shrink-0 w-full md:w-auto pt-3 md:pt-0 border-t border-slate-200 dark:border-slate-800 md:border-t-0 flex md:flex-col justify-end">
        <div class="flex flex-row md:flex-col items-stretch gap-2 w-full md:w-auto">
          ${primaryActionHtml}
          <button type="button"
                  data-share-blog
                  data-blog-title="${escapeHTML(title)}"
                  data-blog-url="${escapeHTML(shareUrl)}"
                  class="share-blog-btn btn-anim btn-secondary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-midnight-900 dark:hover:bg-midnight-600 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 font-semibold text-xs"
                  title="Share this article">
            <svg class="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 btn-icon-scale" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg>
            <span>Share</span>
          </button>
        </div>
      </div>
    `;

    return card;
  }

  function renderFilteredTechPosts() {
    const techContainer = document.getElementById("techBlogsContainer");
    const techEmpty = document.getElementById("techBlogsEmptyState");
    const emptyTitle = document.getElementById("techEmptyTitle");
    const emptySub = document.getElementById("techEmptySubtitle");
    const loadMoreWrap = document.getElementById("techBlogsLoadMoreWrap");
    const loadMoreBtn = document.getElementById("techBlogsLoadMoreBtn");
    const showingStatus = document.getElementById("techBlogsShowingStatus");
    if (!techContainer) return;

    const queryLower = activeTechQuery.trim().toLowerCase();
    const filtered = allTechPostsCache.filter(post => {
      const isDigest = post.post_kind === "daily_digest" || post.is_automated;
      if (activeTechFilter === "daily_digest" && !isDigest) return false;
      if (activeTechFilter === "article" && isDigest) return false;
      if (!queryLower) return true;
      const haystack = [
        post.title || "",
        post.summary || "",
        post.excerpt || "",
        post.category || "",
        post.date || "",
        post.digest_date || "",
        Array.isArray(post.tags) ? post.tags.join(" ") : ""
      ].join(" ").toLowerCase();
      return haystack.includes(queryLower);
    });

    techContainer.innerHTML = "";
    if (filtered.length === 0) {
      if (techEmpty) techEmpty.classList.remove("hidden");
      if (loadMoreWrap) loadMoreWrap.classList.add("hidden");
      if (emptyTitle) {
        emptyTitle.textContent = queryLower
          ? "No matching tech publications found"
          : (activeTechFilter === "daily_digest" ? "First Daily AI & Tech Top 10 coming tonight" : "No technical articles published yet");
      }
      if (emptySub) {
        emptySub.textContent = queryLower
          ? "Try clearing your search filter or switching between Deep Dives and Daily Briefings."
          : "Automated nightly AI, tech, and innovation roundups publish every evening at 11:30 PM NPT.";
      }
      return;
    }

    if (techEmpty) techEmpty.classList.add("hidden");
    const visibleSlice = filtered.slice(0, techVisibleLimit);
    visibleSlice.forEach((post, index) => {
      techContainer.appendChild(buildBlogCard(post, index, filtered.length, false));
    });

    techContainer.querySelectorAll(".read-tech-btn, .read-tech-title").forEach(btn => {
      btn.addEventListener("click", () => {
        const sId = btn.getAttribute("data-story-id");
        if (sId && currentStoriesMap[sId]) {
          openStoryModal(currentStoriesMap[sId]);
        }
      });
    });

    if (loadMoreWrap) {
      if (filtered.length > visibleSlice.length) {
        loadMoreWrap.classList.remove("hidden");
        if (showingStatus) showingStatus.textContent = `Showing ${visibleSlice.length} of ${filtered.length} publications`;
        if (loadMoreBtn) loadMoreBtn.textContent = `Load More (${filtered.length - visibleSlice.length} older)`;
      } else {
        loadMoreWrap.classList.add("hidden");
      }
    }
  }

  function bindTechBlogControls() {
    if (techControlsBound) return;
    techControlsBound = true;

    const filterBtns = document.querySelectorAll("[data-tech-filter]");
    filterBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        activeTechFilter = btn.getAttribute("data-tech-filter") || "all";
        techVisibleLimit = 10;
        filterBtns.forEach(b => {
          const isActive = b === btn;
          b.setAttribute("aria-pressed", String(isActive));
          if (isActive) {
            b.className = "tech-filter-pill btn-anim px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 text-white flex items-center gap-1.5";
            const badge = b.querySelector("span:last-child");
            if (badge) badge.className = "px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-mono";
          } else {
            b.className = "tech-filter-pill btn-anim px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-midnight-700 flex items-center gap-1.5";
            const badge = b.querySelector("span:last-child");
            if (badge) badge.className = "px-1.5 py-0.5 rounded bg-slate-200 dark:bg-midnight-900 text-[10px] font-mono";
          }
        });
        renderFilteredTechPosts();
      });
    });

    const searchInput = document.getElementById("techBlogsSearchInput");
    if (searchInput) {
      let debounceTimer = null;
      searchInput.addEventListener("input", () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          activeTechQuery = searchInput.value || "";
          techVisibleLimit = 10;
          renderFilteredTechPosts();
        }, 140);
      });
    }

    const loadMoreBtn = document.getElementById("techBlogsLoadMoreBtn");
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener("click", () => {
        techVisibleLimit += 10;
        renderFilteredTechPosts();
      });
    }
  }

  function renderBlogs(posts) {
    const personalContainer = document.getElementById("personalBlogsContainer");
    const personalEmpty = document.getElementById("personalBlogsEmptyState");
    const techBadge = document.getElementById("techBlogsBadge");
    const personalBadge = document.getElementById("personalBlogsBadge");

    if (!posts || !Array.isArray(posts)) posts = [];

    const seenKeys = new Set();
    const personalPosts = [];
    const techPosts = [];

    posts.forEach(post => {
      const dedupeKey = (post.slug || post.id || post.title || "").toLowerCase();
      if (dedupeKey && seenKeys.has(dedupeKey)) return;
      if (dedupeKey) seenKeys.add(dedupeKey);

      const prefSec = typeof post.preferred_section === "number"
        ? post.preferred_section
        : (post.blog_type === "personal" || (post.category && post.category.toLowerCase() === "personal") ? 0 : 1);

      if (prefSec === 0) {
        personalPosts.push(post);
      } else {
        techPosts.push(post);
      }
    });

    const sortByDateDesc = (a, b) => getPostTimestamp(b) - getPostTimestamp(a);
    techPosts.sort(sortByDateDesc);
    personalPosts.sort(sortByDateDesc);

    allTechPostsCache = techPosts;

    const digestCount = techPosts.filter(p => p.post_kind === "daily_digest" || p.is_automated).length;
    const articleCount = techPosts.length - digestCount;

    if (techBadge) techBadge.textContent = String(techPosts.length);
    if (personalBadge) personalBadge.textContent = String(personalPosts.length);

    const countAll = document.getElementById("techCountAll");
    const countArticles = document.getElementById("techCountArticles");
    const countDigests = document.getElementById("techCountDigests");
    if (countAll) countAll.textContent = String(techPosts.length);
    if (countArticles) countArticles.textContent = String(articleCount);
    if (countDigests) countDigests.textContent = String(digestCount);

    bindTechBlogControls();
    renderLatestDailyDigestSpotlight(techPosts);
    renderFilteredTechPosts();

    if (personalContainer) {
      personalContainer.innerHTML = "";
      if (personalPosts.length === 0) {
        if (personalEmpty) personalEmpty.classList.remove("hidden");
      } else {
        if (personalEmpty) personalEmpty.classList.add("hidden");
        personalPosts.forEach((story, index) => {
          personalContainer.appendChild(buildBlogCard(story, index, personalPosts.length, true));
        });

        personalContainer.querySelectorAll(".read-story-btn, .read-story-title").forEach(btn => {
          btn.addEventListener("click", () => {
            const sId = btn.getAttribute("data-story-id");
            if (sId && currentStoriesMap[sId]) {
              openStoryModal(currentStoriesMap[sId]);
            }
          });
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 8. MUSIC GALLERY (Privacy-Enhanced YouTube Embeds)
  // --------------------------------------------------------------------------
  function extractYouTubeId(url) {
    if (!url) return null;
    const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/i);
    return match ? match[1] : null;
  }

  function renderMusicGallery(items) {
    const container = document.getElementById("musicGalleryContainer");
    const emptyState = document.getElementById("musicEmptyState");
    if (!container || !emptyState) return;

    if (!items || items.length === 0) {
      container.innerHTML = "";
      emptyState.classList.remove("hidden");
      return;
    }

    emptyState.classList.add("hidden");
    container.innerHTML = "";

    items.forEach((track, index) => {
      const card = document.createElement("div");
      card.className = "p-6 rounded-2xl glass-card interactive-card stagger-item space-y-5 flex flex-col justify-between group";
      card.style.setProperty("--stagger-delay", `${Math.min(index, 8) * 40}ms`);

      const rawYtId = track.youtube_id || extractYouTubeId(track.youtube_url || track.url);
      const ytId = rawYtId && /^[\w-]{11}$/.test(rawYtId) ? rawYtId : null;

      let mediaHtml = "";
      if (ytId) {
        mediaHtml = `
          <div class="video-responsive-container">
            <iframe
              src="https://www.youtube-nocookie.com/embed/${ytId}"
              title="${escapeHTML(track.title)}"
              referrerpolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
              loading="lazy">
            </iframe>
          </div>
        `;
      } else if (track.cover_image || track.image) {
        const safeImgUrl = escapeHTML(sanitizeUrl(track.cover_image || track.image));
        mediaHtml = `
          <div class="aspect-video rounded-xl overflow-hidden bg-midnight-950 border border-slate-800">
            <img src="${safeImgUrl}" alt="${escapeHTML(track.title)}" class="w-full h-full object-cover">
          </div>
        `;
      }

      const rawWatchUrl = track.youtube_url || (ytId ? `https://youtube.com/shorts/${ytId}` : null);
      const watchUrl = rawWatchUrl ? sanitizeUrl(rawWatchUrl) : null;

      card.innerHTML = `
        <div class="space-y-3.5">
          ${mediaHtml}
          <div class="flex items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 pt-1">
            <span class="badge-sky px-2.5 py-0.5 rounded-md text-[10px] uppercase font-semibold tracking-wider">${escapeHTML(track.type || "Acoustic Cover")}</span>
            ${track.chords ? `<span class="text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-midnight-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">${escapeHTML(track.chords)}</span>` : ""}
          </div>
          <h3 class="music-card-title text-lg font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors">${escapeHTML(track.title)}</h3>
          <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHTML(track.description || track.lyric || track.subtitle || "")}</p>
        </div>
        ${
          watchUrl
            ? `
            <div class="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <a href="${escapeHTML(watchUrl)}" target="_blank" rel="noopener noreferrer" class="btn-anim btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-midnight-900 dark:hover:bg-midnight-600 border border-slate-200 dark:border-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <svg class="w-4 h-4 text-red-500" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                <span>Watch on YouTube</span>
                <svg class="w-3.5 h-3.5 btn-icon-diag" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
              </a>
            </div>
            `
            : ""
        }
      `;
      container.appendChild(card);
    });
  }

  // --------------------------------------------------------------------------
  // 9. PUBLIC GUESTBOOK (Privacy-Safe Display + Validation)
  // --------------------------------------------------------------------------
  const guestbookForm = document.getElementById("contactGuestbookForm");
  const guestbookContainer = document.getElementById("guestbookMessagesContainer");
  const senderMessageInput = document.getElementById("senderMessageInput");
  const guestbookCharCount = document.getElementById("guestbookCharCount");

  if (senderMessageInput && guestbookCharCount) {
    const syncCharCount = () => {
      guestbookCharCount.textContent = `${senderMessageInput.value.length} / 1500`;
    };
    syncCharCount();
    senderMessageInput.addEventListener("input", syncCharCount);
  }

  async function loadGuestbookMessages() {
    if (!guestbookContainer || !window.SarojSupabase) return;

    try {
      const messages = await window.SarojSupabase.fetchGuestbook();
      if (!messages || messages.length === 0) {
        guestbookContainer.innerHTML = `<div class="text-center py-6 text-xs text-slate-500">No notes yet. Feel free to leave the first note.</div>`;
        return;
      }

      guestbookContainer.innerHTML = "";
      messages.forEach((msg, index) => {
        const item = document.createElement("div");
        item.className = "p-3.5 rounded-xl bg-slate-50 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 stagger-item space-y-1.5";
        item.style.setProperty("--stagger-delay", `${Math.min(index, 8) * 30}ms`);

        const dateStr = msg.created_at ? new Date(msg.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Recent";
        const safeContact = window.SarojSupabase && typeof window.SarojSupabase.sanitizePublicContact === "function"
          ? window.SarojSupabase.sanitizePublicContact(msg.sender_contact)
          : null;

        item.innerHTML = `
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-semibold text-slate-900 dark:text-slate-100">${escapeHTML(msg.sender_name)}</span>
            <span class="text-[11px] font-mono text-slate-500 shrink-0">${escapeHTML(dateStr)}</span>
          </div>
          ${safeContact ? `<div class="text-[11px] font-mono text-sky-700 dark:text-sky-400">${escapeHTML(safeContact)}</div>` : ""}
          <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">${escapeHTML(msg.message)}</p>
        `;
        guestbookContainer.appendChild(item);
      });
    } catch (err) {
      guestbookContainer.innerHTML = `<div class="text-center py-4 text-xs text-slate-500">Unable to load guestbook notes.</div>`;
    }
  }

  window.addEventListener("saroj:new_message", () => {
    loadGuestbookMessages();
  });

  if (guestbookForm) {
    guestbookForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const hp = guestbookForm.querySelector('[name="website_hp"]').value;
      if (hp) return;

      const name = document.getElementById("senderNameInput").value.trim();
      const contact = document.getElementById("senderContactInput").value.trim();
      const message = document.getElementById("senderMessageInput").value.trim();
      const submitBtn = document.getElementById("guestbookSubmitBtn");
      const submitText = document.getElementById("guestbookSubmitText");

      if (!name || !message) {
        showToast("Please provide your name and a message.");
        return;
      }

      submitBtn.disabled = true;
      if (submitText) submitText.textContent = "Publishing...";

      try {
        await window.SarojSupabase.submitGuestbook(name, contact, message);
        showToast("Thank you. Your note has been published.");
        guestbookForm.reset();
        if (guestbookCharCount) guestbookCharCount.textContent = "0 / 1500";
        await loadGuestbookMessages();
      } catch (err) {
        showToast("Could not publish note: " + err.message);
      } finally {
        submitBtn.disabled = false;
        if (submitText) submitText.textContent = "Publish Note";
      }
    });
  }

  // --------------------------------------------------------------------------
  // 10. COPY EMAIL BUTTON
  // --------------------------------------------------------------------------
  const copyEmailBtn = document.getElementById("copyEmailBtn");
  const copyEmailBtnText = document.getElementById("copyEmailBtnText");
  if (copyEmailBtn) {
    copyEmailBtn.addEventListener("click", () => {
      navigator.clipboard.writeText("contact@sarojparajuli.com.np").then(() => {
        showToast("Copied contact@sarojparajuli.com.np to clipboard.");
        if (copyEmailBtnText) copyEmailBtnText.textContent = "Email Copied";
        copyEmailBtn.classList.add("ring-2", "ring-emerald-500/40", "border-emerald-500/40");
        setTimeout(() => {
          if (copyEmailBtnText) copyEmailBtnText.textContent = "Copy Contact Email";
          copyEmailBtn.classList.remove("ring-2", "ring-emerald-500/40", "border-emerald-500/40");
        }, 2200);
      }).catch(() => {
        showToast("contact@sarojparajuli.com.np");
      });
    });
  }

  // --------------------------------------------------------------------------
  // 11. TOAST NOTIFICATION UTILITY (Overlap-Safe)
  // --------------------------------------------------------------------------
  let activeToastTimer = null;

  function showToast(msg) {
    const toast = document.getElementById("toastNotification");
    const text = document.getElementById("toastMessage");
    if (!toast || !text) return;

    if (activeToastTimer) clearTimeout(activeToastTimer);
    text.textContent = msg;
    toast.classList.remove("translate-y-24", "opacity-0");
    toast.classList.add("translate-y-0", "opacity-100");

    activeToastTimer = setTimeout(() => {
      toast.classList.remove("translate-y-0", "opacity-100");
      toast.classList.add("translate-y-24", "opacity-0");
      activeToastTimer = null;
    }, 3200);
  }
  window.showSiteToast = showToast;

  function escapeHTML(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function sanitizeUrl(url) {
    if (!url || typeof url !== "string") return "#";
    const trimmed = url.trim();
    if (/^(javascript|vbscript|data):/i.test(trimmed)) {
      return "#";
    }
    if (/^(https?:|mailto:|tel:|\/|#)/i.test(trimmed)) {
      return trimmed;
    }
    if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
      return "/" + trimmed.replace(/^\.?\//, "");
    }
    return "#";
  }

  loadDataAndRender();
});
