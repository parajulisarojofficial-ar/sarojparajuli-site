/**
 * ============================================================================
 * sarojparajuli.com.np — Secure CMS Studio Controller (Admin Panel)
 * Fail-closed authentication, header-only credentials, XSS-safe DOM rendering
 * ============================================================================
 */
document.addEventListener("DOMContentLoaded", async () => {
  const cfg = window.SAROJ_CONFIG;
  let adminData = null;
  let currentAdminKey = sessionStorage.getItem(cfg.STORAGE_KEY_ADMIN_TOKEN) || "";
  let controlsBound = false;

  // 1. Check Authentication (Fail-Closed)
  if (currentAdminKey) {
    verifySession();
  } else {
    showAuthPrompt();
  }

  async function verifySession() {
    try {
      const res = await fetch(cfg.API_ENDPOINTS.content, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": currentAdminKey
        },
        body: JSON.stringify({ action: "verify" })
      });
      if (res.ok) {
        unlockAdmin();
      } else {
        sessionStorage.removeItem(cfg.STORAGE_KEY_ADMIN_TOKEN);
        currentAdminKey = "";
        showAuthPrompt();
      }
    } catch (e) {
      // Fail closed on network/server failure
      sessionStorage.removeItem(cfg.STORAGE_KEY_ADMIN_TOKEN);
      currentAdminKey = "";
      showAuthPrompt();
      showToast("Unable to verify session with server. Please sign in again.");
    }
  }

  // Bind Auth Form
  const authForm = document.getElementById("adminLoginForm");
  if (authForm) {
    authForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const passInput = document.getElementById("adminPassInput");
      const pass = passInput ? passInput.value.trim() : "";
      if (!pass) return;

      const submitBtn = authForm.querySelector("button[type=submit]");
      const origHtml = submitBtn ? submitBtn.innerHTML : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Verifying...";
      }

      try {
        const res = await fetch(cfg.API_ENDPOINTS.content, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-key": pass
          },
          body: JSON.stringify({ action: "verify" })
        });

        if (res.ok) {
          currentAdminKey = pass;
          sessionStorage.setItem(cfg.STORAGE_KEY_ADMIN_TOKEN, pass);
          if (passInput) passInput.value = "";
          unlockAdmin();
          showToast("Access granted. CMS Studio unlocked.");
        } else if (res.status === 429) {
          showToast("Too many failed attempts. Please wait before trying again.");
        } else {
          showToast("Invalid passkey. Access denied.");
        }
      } catch (err) {
        showToast("Authentication server error. Please check your connection.");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = origHtml;
        }
      }
    });
  }

  // Logout button
  const logoutBtn = document.getElementById("adminLogoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      sessionStorage.removeItem(cfg.STORAGE_KEY_ADMIN_TOKEN);
      currentAdminKey = "";
      location.reload();
    });
  }

  // --------------------------------------------------------------------------
  // AUTH UNLOCK PIPELINE
  // --------------------------------------------------------------------------
  async function unlockAdmin() {
    const authBarrier = document.getElementById("authBarrier");
    const adminDashboard = document.getElementById("adminDashboard");

    if (authBarrier) authBarrier.classList.add("hidden");
    if (adminDashboard) adminDashboard.classList.remove("hidden");

    if (window.SarojSupabase) {
      await window.SarojSupabase.init();
    }

    await loadCMSData();

    if (!controlsBound) {
      controlsBound = true;
      bindAdminTabs();
      bindProfileForm();
      bindStoryForms();
      bindMusicForms();
      bindGoalForms();
      bindPortfolioForms();
      bindGuestbookModeration();
      bindDigestControls();
      bindSupabaseSyncControls();
    }
  }

  function showAuthPrompt() {
    const authBarrier = document.getElementById("authBarrier");
    const adminDashboard = document.getElementById("adminDashboard");
    if (authBarrier) authBarrier.classList.remove("hidden");
    if (adminDashboard) adminDashboard.classList.add("hidden");
  }

  // --------------------------------------------------------------------------
  // DATA MANAGEMENT
  // --------------------------------------------------------------------------
  async function loadCMSData() {
    let result = { payload: null };
    if (window.SarojSupabase) {
      result = await window.SarojSupabase.fetchContent();
    }
    adminData = result.payload || {};
    populateAllFields();
  }

  function populateAllFields() {
    if (!adminData) return;

    const p = adminData.profile || {};
    setVal("editProfileBadge", p.badge || "");
    setVal("editProfileHeadline", p.headline || "");
    setVal("editProfileSubhead", p.subheadline || "");
    setVal("editProfileBio1", p.bio1 || "");
    setVal("editProfileBio2", p.bio2 || "");
    setVal("editProfileSkills", p.scopedSkills || "");

    const s = adminData.socials || {};
    setVal("editSocialWhatsApp", s.whatsapp || "");
    setVal("editSocialLinkedIn", s.linkedin || "");
    setVal("editSocialGitHub", s.github || "");
    setVal("editSocialYouTube", s.youtube || "");
    setVal("editSocialInstagram", s.instagram || "");
    setVal("editSocialTikTok", s.tiktok || "");
    setVal("editSocialFacebook", s.facebook || "");

    renderAdminStories();
    renderAdminMusic();
    renderAdminGoals();
    renderAdminPortfolio();
    loadAdminGuestbook();
    loadDigestPanel();
  }

  // --------------------------------------------------------------------------
  // TAB NAVIGATION
  // --------------------------------------------------------------------------
  function bindAdminTabs() {
    document.querySelectorAll("[data-admin-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-admin-tab");
        document.querySelectorAll(".admin-tab-panel").forEach(p => p.classList.add("hidden"));
        const target = document.getElementById("tabPanel-" + targetId);
        if (target) target.classList.remove("hidden");

        document.querySelectorAll("[data-admin-tab]").forEach(b => {
          const isActive = b === btn;
          if (isActive) {
            b.className = "btn-anim px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-600 text-white";
          } else {
            b.className = "btn-anim px-3.5 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800/60";
          }
        });
      });
    });
  }

  // --------------------------------------------------------------------------
  // PROFILE FORM
  // --------------------------------------------------------------------------
  function bindProfileForm() {
    const btn = document.getElementById("saveProfileBtn");
    if (!btn) return;

    btn.addEventListener("click", async () => {
      if (!adminData.profile) adminData.profile = {};
      adminData.profile.badge = getVal("editProfileBadge");
      adminData.profile.headline = getVal("editProfileHeadline");
      adminData.profile.subheadline = getVal("editProfileSubhead");
      adminData.profile.bio1 = getVal("editProfileBio1");
      adminData.profile.bio2 = getVal("editProfileBio2");
      adminData.profile.scopedSkills = getVal("editProfileSkills");

      if (!adminData.socials) adminData.socials = {};
      adminData.socials.whatsapp = getVal("editSocialWhatsApp");
      adminData.socials.linkedin = getVal("editSocialLinkedIn");
      adminData.socials.github = getVal("editSocialGitHub");
      adminData.socials.youtube = getVal("editSocialYouTube");
      adminData.socials.instagram = getVal("editSocialInstagram");
      adminData.socials.tiktok = getVal("editSocialTikTok");
      adminData.socials.facebook = getVal("editSocialFacebook");

      await syncChanges("Profile details and social links updated.");
    });
  }

  // --------------------------------------------------------------------------
  // STORIES CRUD
  // --------------------------------------------------------------------------
  function renderAdminStories() {
    const list = document.getElementById("adminStoriesList");
    if (!list) return;
    list.innerHTML = "";
    const posts = (adminData.posts || []).filter(p => p && !p.is_automated && p.post_kind !== "daily_digest");

    posts.forEach((post) => {
      const realIndex = (adminData.posts || []).indexOf(post);
      const item = document.createElement("div");
      item.className = "p-4 rounded-xl bg-midnight-800 border border-slate-800 flex items-center justify-between gap-4";
      item.innerHTML = `
        <div class="space-y-1 min-w-0">
          <div class="flex items-center gap-2">
            <span class="font-mono text-[10px] uppercase text-sky-400 font-semibold px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/20">${escapeHTML(post.category)}</span>
            <span class="text-xs font-mono text-slate-400">${escapeHTML(post.date || "")}</span>
          </div>
          <h4 class="text-sm sm:text-base text-slate-100 font-semibold truncate">${escapeHTML(post.title)}</h4>
        </div>
        <button type="button" data-del-story="${realIndex}" class="btn-anim px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-red-300 text-xs font-medium shrink-0">Delete</button>
      `;
      list.appendChild(item);
    });

    list.querySelectorAll("[data-del-story]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const idx = parseInt(btn.getAttribute("data-del-story"), 10);
        if (confirm("Delete this post?")) {
          adminData.posts.splice(idx, 1);
          renderAdminStories();
          await syncChanges("Post deleted.");
        }
      });
    });
  }

  function bindStoryForms() {
    const addBtn = document.getElementById("addStoryBtn");
    if (!addBtn) return;

    addBtn.addEventListener("click", async () => {
      const title = getVal("newStoryTitle");
      const category = getVal("newStoryCategory");
      const readTime = getVal("newStoryReadTime") || "4 min read";
      const excerpt = getVal("newStoryExcerpt");
      const body = getVal("newStoryBody");

      if (!title || !body) {
        showToast("Please provide both a post title and content.");
        return;
      }

      const isPersonal = category.toLowerCase() === "personal";
      const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 120) || ("post-" + Date.now());

      const newPost = {
        id: "post-" + Date.now(),
        slug,
        title,
        category,
        blog_type: isPersonal ? "personal" : "tech",
        preferred_section: isPersonal ? 0 : 1,
        date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        read_time: readTime,
        excerpt: excerpt || body.slice(0, 160) + "...",
        summary: excerpt || body.slice(0, 160) + "...",
        body,
        content: body,
        is_published: true
      };

      if (!adminData.posts) adminData.posts = [];
      adminData.posts.unshift(newPost);

      setVal("newStoryTitle", "");
      setVal("newStoryExcerpt", "");
      setVal("newStoryBody", "");

      renderAdminStories();
      await syncChanges("New post published.");
    });
  }

  // --------------------------------------------------------------------------
  // MUSIC CRUD
  // --------------------------------------------------------------------------
  function renderAdminMusic() {
    const list = document.getElementById("adminMusicList");
    if (!list) return;
    list.innerHTML = "";
    const tracks = adminData.musicTracks || [];

    tracks.forEach((track, index) => {
      const item = document.createElement("div");
      item.className = "p-4 rounded-xl bg-midnight-800 border border-slate-800 flex items-center justify-between gap-4";
      item.innerHTML = `
        <div class="space-y-1 min-w-0">
          <span class="font-mono text-xs text-sky-400">${escapeHTML(track.type || "Acoustic")}</span>
          <h4 class="text-sm sm:text-base text-slate-100 font-semibold truncate">${escapeHTML(track.title)}</h4>
          <p class="font-mono text-xs text-slate-400">${escapeHTML(track.chords || "")}</p>
        </div>
        <button type="button" data-del-music="${index}" class="btn-anim px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-red-300 text-xs font-medium shrink-0">Delete</button>
      `;
      list.appendChild(item);
    });

    list.querySelectorAll("[data-del-music]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const idx = parseInt(btn.getAttribute("data-del-music"), 10);
        if (confirm("Delete this track?")) {
          adminData.musicTracks.splice(idx, 1);
          renderAdminMusic();
          await syncChanges("Track removed.");
        }
      });
    });
  }

  function bindMusicForms() {
    const addBtn = document.getElementById("addMusicBtn");
    if (!addBtn) return;

    addBtn.addEventListener("click", async () => {
      const title = getVal("newMusicTitle");
      const subtitle = getVal("newMusicSubtitle") || "Standard Tuning";
      const type = getVal("newMusicType") || "Acoustic Cover";
      const chords = getVal("newMusicChords") || "C • G • Am • F";
      const lyric = getVal("newMusicLyric") || "";

      if (!title) {
        showToast("Please enter a track title.");
        return;
      }

      const newTrack = {
        id: "track-" + Date.now(),
        title,
        subtitle,
        type,
        chords,
        lyric
      };

      if (!adminData.musicTracks) adminData.musicTracks = [];
      adminData.musicTracks.push(newTrack);

      setVal("newMusicTitle", "");
      setVal("newMusicLyric", "");

      renderAdminMusic();
      await syncChanges("Track added.");
    });
  }

  // --------------------------------------------------------------------------
  // GOALS CRUD
  // --------------------------------------------------------------------------
  function renderAdminGoals() {
    const list = document.getElementById("adminGoalsList");
    if (!list) return;
    list.innerHTML = "";
    const goals = adminData.goals || [];

    goals.forEach((goal, index) => {
      const safeProgress = Math.min(100, Math.max(0, parseInt(goal.progress, 10) || 0));
      const item = document.createElement("div");
      item.className = "p-4 rounded-xl bg-midnight-800 border border-slate-800 flex items-center justify-between gap-4";
      item.innerHTML = `
        <div class="space-y-1 min-w-0">
          <div class="flex items-center gap-2">
            <span class="font-mono text-xs text-sky-400 font-semibold">${safeProgress}%</span>
            <span class="text-xs text-slate-400">${escapeHTML(goal.category || "")}</span>
          </div>
          <h4 class="text-sm sm:text-base text-slate-100 font-semibold truncate">${escapeHTML(goal.title)}</h4>
        </div>
        <button type="button" data-del-goal="${index}" class="btn-anim px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-red-300 text-xs font-medium shrink-0">Delete</button>
      `;
      list.appendChild(item);
    });

    list.querySelectorAll("[data-del-goal]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const idx = parseInt(btn.getAttribute("data-del-goal"), 10);
        if (confirm("Delete this milestone?")) {
          adminData.goals.splice(idx, 1);
          renderAdminGoals();
          await syncChanges("Milestone removed.");
        }
      });
    });
  }

  function bindGoalForms() {
    const addBtn = document.getElementById("addGoalBtn");
    if (!addBtn) return;

    addBtn.addEventListener("click", async () => {
      const title = getVal("newGoalTitle");
      const category = getVal("newGoalCategory") || "Academic Milestone";
      const progress = Math.min(100, Math.max(0, parseInt(getVal("newGoalProgress") || "50", 10) || 0));
      const reflection = getVal("newGoalReflection") || "";

      if (!title) {
        showToast("Please enter a milestone title.");
        return;
      }

      const newGoal = {
        id: "goal-" + Date.now(),
        title,
        category,
        progress,
        status: progress === 100 ? "Completed" : "In Progress",
        reflection
      };

      if (!adminData.goals) adminData.goals = [];
      adminData.goals.push(newGoal);

      setVal("newGoalTitle", "");
      setVal("newGoalReflection", "");

      renderAdminGoals();
      await syncChanges("Milestone saved.");
    });
  }

  // --------------------------------------------------------------------------
  // PORTFOLIO CRUD
  // --------------------------------------------------------------------------
  function renderAdminPortfolio() {
    const list = document.getElementById("adminPortfolioList");
    if (!list) return;
    list.innerHTML = "";
    const items = adminData.portfolio || [];

    items.forEach((p, index) => {
      const item = document.createElement("div");
      item.className = "p-4 rounded-xl bg-midnight-800 border border-slate-800 flex items-center justify-between gap-4";
      item.innerHTML = `
        <div class="space-y-1 min-w-0">
          <span class="font-mono text-xs text-sky-400">${escapeHTML(p.tag || "")}</span>
          <h4 class="text-sm sm:text-base text-slate-100 font-semibold truncate">${escapeHTML(p.title)}</h4>
        </div>
        <button type="button" data-del-port="${index}" class="btn-anim px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-red-300 text-xs font-medium shrink-0">Delete</button>
      `;
      list.appendChild(item);
    });

    list.querySelectorAll("[data-del-port]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const idx = parseInt(btn.getAttribute("data-del-port"), 10);
        if (confirm("Delete this portfolio project?")) {
          adminData.portfolio.splice(idx, 1);
          renderAdminPortfolio();
          await syncChanges("Project removed.");
        }
      });
    });
  }

  function bindPortfolioForms() {
    const addBtn = document.getElementById("addPortfolioBtn");
    if (!addBtn) return;

    addBtn.addEventListener("click", async () => {
      const title = getVal("newPortTitle");
      const tag = getVal("newPortTag") || "Statistics & Data";
      const summary = getVal("newPortSummary");

      if (!title || !summary) {
        showToast("Please provide both a project title and summary.");
        return;
      }

      const newPort = {
        id: "port-" + Date.now(),
        title,
        tag,
        summary
      };

      if (!adminData.portfolio) adminData.portfolio = [];
      adminData.portfolio.push(newPort);

      setVal("newPortTitle", "");
      setVal("newPortSummary", "");

      renderAdminPortfolio();
      await syncChanges("Portfolio project added.");
    });
  }

  // --------------------------------------------------------------------------
  // GUESTBOOK MODERATION
  // --------------------------------------------------------------------------
  async function loadAdminGuestbook() {
    const container = document.getElementById("adminGuestbookTableBody");
    if (!container || !window.SarojSupabase) return;
    container.innerHTML = `<tr><td colspan="4" class="p-4 text-center text-xs text-slate-500">Loading messages...</td></tr>`;

    const messages = await window.SarojSupabase.fetchGuestbook(currentAdminKey);
    container.innerHTML = "";

    if (!messages.length) {
      container.innerHTML = `<tr><td colspan="4" class="p-4 text-center text-xs text-slate-500">No guestbook messages found.</td></tr>`;
      return;
    }

    messages.forEach(msg => {
      const tr = document.createElement("tr");
      tr.className = "hover:bg-midnight-900/50 transition-colors";
      tr.innerHTML = `
        <td class="p-3.5 font-semibold text-slate-100">${escapeHTML(msg.sender_name)}</td>
        <td class="p-3.5 font-mono text-xs text-sky-400">${escapeHTML(msg.sender_contact || "—")}</td>
        <td class="p-3.5 text-sm text-slate-300">${escapeHTML(msg.message)}</td>
        <td class="p-3.5 text-right">
          <button type="button" data-del-gb="${escapeHTML(msg.id)}" class="btn-anim px-2.5 py-1 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-red-300 text-xs font-medium">Delete</button>
        </td>
      `;
      container.appendChild(tr);
    });

    container.querySelectorAll("[data-del-gb]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-del-gb");
        if (confirm("Delete this message permanently from Supabase?")) {
          const ok = await window.SarojSupabase.deleteGuestbookMessage(id, currentAdminKey);
          showToast(ok ? "Message deleted." : "Could not delete message.");
          loadAdminGuestbook();
        }
      });
    });
  }

  function bindGuestbookModeration() {
    const refreshBtn = document.getElementById("refreshGuestbookBtn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => loadAdminGuestbook());
    }
  }

  // --------------------------------------------------------------------------
  // AUTONOMOUS DAILY AI & TECH DIGEST CONTROLS
  // --------------------------------------------------------------------------
  async function loadDigestPanel() {
    const listEl = document.getElementById("adminDigestList");
    const runsBody = document.getElementById("adminDigestRunsBody");
    const countLabel = document.getElementById("digestCountLabel");
    if (!listEl || !runsBody || !currentAdminKey) return;

    try {
      const res = await fetch(cfg.API_ENDPOINTS.digestAdmin || "/api/digest-admin", {
        headers: { "x-admin-key": currentAdminKey }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        listEl.innerHTML = `<div class="p-4 rounded-xl bg-midnight-900 border border-slate-800 text-amber-300">${escapeHTML(data.error || "Unable to load digest status. Ensure SUPABASE_SERVICE_ROLE_KEY is set on server.")}</div>`;
        runsBody.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-slate-500">Unavailable</td></tr>`;
        return;
      }

      const s = data.settings || {};
      const setChecked = (id, val) => { const el = document.getElementById(id); if (el) el.checked = Boolean(val); };
      setChecked("digestEnabledToggle", s.enabled !== false);
      setChecked("digestAutoPublishToggle", Boolean(s.auto_publish));
      setChecked("digestNotifySuccessToggle", s.notify_on_success !== false);
      setChecked("digestNotifyFailureToggle", s.notify_on_failure !== false);
      setVal("digestNotifyEmail", s.notify_email || "");
      setVal("digestExcludedKeywords", Array.isArray(s.excluded_keywords) ? s.excluded_keywords.join(", ") : "");

      const digests = Array.isArray(data.digests) ? data.digests : [];
      if (countLabel) countLabel.textContent = `${digests.length} edition${digests.length === 1 ? "" : "s"}`;

      if (digests.length === 0) {
        listEl.innerHTML = `<div class="p-5 rounded-xl bg-midnight-900 border border-slate-800 text-center text-slate-400">No daily AI &amp; Tech briefings generated yet. Trigger a manual run or wait for tonight&rsquo;s 23:30 NPT schedule.</div>`;
      } else {
        listEl.innerHTML = "";
        digests.forEach((d) => {
          const row = document.createElement("div");
          row.className = "p-4 rounded-xl bg-midnight-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3";
          const statusBadge = d.is_published
            ? `<span class="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-[10px] uppercase font-bold">Live</span>`
            : `<span class="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[10px] uppercase font-bold">Shadow Draft</span>`;

          row.innerHTML = `
            <div class="space-y-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                ${statusBadge}
                <span class="font-mono text-[11px] text-sky-400">${escapeHTML(d.digest_date || "")}</span>
                <span class="font-mono text-[11px] text-slate-500">${escapeHTML(d.read_time || "")}</span>
              </div>
              <div class="text-sm font-semibold text-slate-100 truncate">${escapeHTML(d.title)}</div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${d.is_published ? `<a href="/blogs/${encodeURIComponent(d.slug)}" target="_blank" rel="noopener noreferrer" class="btn-anim px-3 py-1.5 rounded-lg bg-midnight-800 hover:bg-midnight-700 border border-slate-700 text-slate-200 text-xs font-medium">Open</a>` : ""}
              <button type="button" data-toggle-digest="${escapeHTML(d.id)}" data-next-pub="${d.is_published ? "false" : "true"}" class="btn-anim px-3 py-1.5 rounded-lg ${d.is_published ? "bg-amber-950/60 hover:bg-amber-900/70 border border-amber-500/30 text-amber-300" : "bg-emerald-600 hover:bg-emerald-500 text-white"} text-xs font-semibold">
                ${d.is_published ? "Unpublish" : "Publish Live"}
              </button>
              <button type="button" data-del-digest="${escapeHTML(d.id)}" class="btn-anim px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/30 text-red-300 text-xs font-medium">Delete</button>
            </div>
          `;
          listEl.appendChild(row);
        });

        listEl.querySelectorAll("[data-toggle-digest]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const id = btn.getAttribute("data-toggle-digest");
            const nextPub = btn.getAttribute("data-next-pub") === "true";
            btn.disabled = true;
            await postDigestAdmin({ action: "toggle_publish", id, is_published: nextPub });
            await loadDigestPanel();
          });
        });

        listEl.querySelectorAll("[data-del-digest]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirm("Delete this daily briefing permanently?")) return;
            const id = btn.getAttribute("data-del-digest");
            btn.disabled = true;
            await postDigestAdmin({ action: "delete_digest", id });
            await loadDigestPanel();
          });
        });
      }

      const runs = Array.isArray(data.runs) ? data.runs : [];
      if (runs.length === 0) {
        runsBody.innerHTML = `<tr><td colspan="7" class="p-4 text-center text-slate-500">No automation runs logged yet.</td></tr>`;
      } else {
        runsBody.innerHTML = runs.map((r) => {
          const color = r.status === "published" ? "text-emerald-400" : (r.status === "draft_saved" ? "text-amber-400" : (r.status === "failed" ? "text-red-400" : "text-slate-400"));
          const dur = r.duration_ms ? `${(r.duration_ms / 1000).toFixed(1)}s` : "-";
          return `
            <tr class="hover:bg-midnight-900/60">
              <td class="p-3 font-mono text-slate-200 whitespace-nowrap">${escapeHTML(r.run_date)}</td>
              <td class="p-3 font-mono font-semibold uppercase ${color}">${escapeHTML(r.status)}</td>
              <td class="p-3 font-mono text-slate-400">${escapeHTML(r.trigger_source)}</td>
              <td class="p-3 font-mono text-slate-300">${Number(r.items_ingested || 0)} &rarr; ${Number(r.items_after_dedup || 0)}</td>
              <td class="p-3 font-mono text-slate-400">${escapeHTML(r.model_used || "-")}</td>
              <td class="p-3 font-mono text-slate-400">${escapeHTML(dur)}</td>
              <td class="p-3 text-slate-400 max-w-xs truncate" title="${escapeHTML(r.error_message || r.blog_slug || "")}">${escapeHTML(r.error_message || r.blog_slug || "OK")}</td>
            </tr>
          `;
        }).join("");
      }
    } catch (e) {
      listEl.innerHTML = `<div class="p-4 rounded-xl bg-midnight-900 border border-slate-800 text-red-300">Error loading digest status.</div>`;
    }
  }

  async function postDigestAdmin(payload) {
    try {
      const res = await fetch(cfg.API_ENDPOINTS.digestAdmin || "/api/digest-admin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": currentAdminKey
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      showToast(res.ok ? (data.message || "Updated.") : (data.error || "Action failed."));
      return { ok: res.ok, data };
    } catch (e) {
      showToast("Network error contacting digest control endpoint.");
      return { ok: false };
    }
  }

  function bindDigestControls() {
    const refreshBtn = document.getElementById("refreshDigestPanelBtn");
    const saveBtn = document.getElementById("saveDigestSettingsBtn");
    const triggerBtn = document.getElementById("triggerDigestRunBtn");

    if (refreshBtn) refreshBtn.addEventListener("click", loadDigestPanel);

    if (saveBtn) {
      saveBtn.addEventListener("click", async () => {
        saveBtn.disabled = true;
        const keywords = getVal("digestExcludedKeywords")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        await postDigestAdmin({
          action: "update_settings",
          enabled: Boolean(document.getElementById("digestEnabledToggle")?.checked),
          auto_publish: Boolean(document.getElementById("digestAutoPublishToggle")?.checked),
          notify_on_success: Boolean(document.getElementById("digestNotifySuccessToggle")?.checked),
          notify_on_failure: Boolean(document.getElementById("digestNotifyFailureToggle")?.checked),
          notify_email: getVal("digestNotifyEmail"),
          excluded_keywords: keywords
        });
        saveBtn.disabled = false;
        await loadDigestPanel();
      });
    }

    if (triggerBtn) {
      triggerBtn.addEventListener("click", async () => {
        if (!confirm("Generate & run today's Daily Tech Top 10 now? (Takes ~30-60 seconds)")) return;
        triggerBtn.disabled = true;
        triggerBtn.textContent = "Running (~45s)...";
        await postDigestAdmin({ action: "trigger_workflow", mode: "default", force: false });
        triggerBtn.disabled = false;
        triggerBtn.textContent = "Run Now";
        await loadDigestPanel();
      });
    }
  }

  // --------------------------------------------------------------------------
  // SUPABASE CLOUD SYNC CONTROLS
  // --------------------------------------------------------------------------
  function bindSupabaseSyncControls() {
    const pushBtn = document.getElementById("manualPushSbBtn");
    const pullBtn = document.getElementById("manualPullSbBtn");
    const copySqlBtn = document.getElementById("copySqlSchemaBtn");

    if (pushBtn) {
      pushBtn.addEventListener("click", async () => {
        pushBtn.disabled = true;
        pushBtn.textContent = "Pushing to Supabase...";
        await syncChanges("Site content synced to Supabase.");
        pushBtn.disabled = false;
        pushBtn.textContent = "Push Local Data to Supabase";
      });
    }

    if (pullBtn) {
      pullBtn.addEventListener("click", async () => {
        pullBtn.disabled = true;
        pullBtn.textContent = "Pulling from Supabase...";
        await loadCMSData();
        showToast("Loaded latest content from Supabase.");
        pullBtn.disabled = false;
        pullBtn.textContent = "Pull Live Data from Supabase";
      });
    }

    if (copySqlBtn) {
      copySqlBtn.addEventListener("click", () => {
        const block = document.getElementById("adminSqlBlock");
        if (!block) return;
        navigator.clipboard.writeText(block.textContent).then(() => {
          showToast("SQL schema copied to clipboard.");
        });
      });
    }
  }

  async function syncChanges(successMsg) {
    if (window.SarojSupabase) {
      const res = await window.SarojSupabase.saveContent(adminData, currentAdminKey);
      showToast(res.success ? successMsg : (res.message || "Sync failed."));
    } else {
      showToast("Saved locally (Supabase unavailable).");
    }
  }

  // --------------------------------------------------------------------------
  // HELPERS
  // --------------------------------------------------------------------------
  function getVal(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : "";
  }

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val;
  }

  function showToast(msg) {
    if (window.SarojA11y) {
      window.SarojA11y.showToast(msg);
    } else {
      alert(msg);
    }
  }

  function escapeHTML(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
});
