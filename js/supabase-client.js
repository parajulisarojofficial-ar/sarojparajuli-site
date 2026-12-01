/**
 * ============================================================================
 * sarojparajuli.com.np — Supabase Client & Cloud Sync Engine
 * ============================================================================
 */
(function() {
  const cfg = window.SAROJ_CONFIG;
  let sbClient = null;
  let realtimeChannel = null;
  const blogContentCache = new Map();

  const BLOG_LIST_COLUMNS = [
    "id",
    "title",
    "slug",
    "category",
    "cover_image",
    "excerpt",
    "blog_type",
    "preferred_section",
    "post_kind",
    "read_time",
    "tags",
    "digest_date",
    "is_automated",
    "editorial_meta",
    "created_at",
    "updated_at"
  ].join(", ");

  function formatDisplayDate(rawDate) {
    if (!rawDate) return "Recent";
    // Handle YYYY-MM-DD digest_date cleanly without timezone off-by-one shift
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(rawDate))) {
      const [y, m, d] = String(rawDate).split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    }
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return String(rawDate);
    return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function safeCachePayload(payload) {
    if (!payload) return;
    try {
      // Strip heavy article bodies before writing to localStorage (prevents 5MB QuotaExceededError at 365+ posts)
      const lightPayload = {
        ...payload,
        posts: Array.isArray(payload.posts)
          ? payload.posts.slice(0, 60).map((p) => {
              const copy = { ...p };
              delete copy.content;
              delete copy.body;
              copy._metadata_only = true;
              return copy;
            })
          : []
      };
      localStorage.setItem(cfg.STORAGE_KEY_CONTENT, JSON.stringify(lightPayload));
    } catch (e) {
      // Ignore storage quota errors gracefully
    }
  }

  window.SarojSupabase = {
    client: null,
    isConnected: false,

    /**
     * Initialize Supabase client
     */
    init: async function() {
      if (!window.supabase) {
        console.warn("Supabase SDK not loaded; using local fallback.");
        this.updateStatusBadge(false, "Local Offline");
        return null;
      }

      const activeUrl = cfg.SUPABASE_URL;
      const activeKey = cfg.SUPABASE_KEY;

      try {
        sbClient = window.supabase.createClient(activeUrl.trim(), activeKey.trim());
        this.client = sbClient;

        // Test connectivity
        const { error } = await sbClient.from("site_content").select("id").limit(1);
        if (!error) {
          this.isConnected = true;
          this.updateStatusBadge(true, "Live Connected");
          this.subscribeToGuestbook();
        } else {
          console.warn("Supabase check error:", error.message);
          this.updateStatusBadge(false, "RLS Restricted / Check SQL");
        }
      } catch (err) {
        console.warn("Could not connect to Supabase:", err.message);
        this.updateStatusBadge(false, "Local Mode");
      }

      return sbClient;
    },

    /**
     * Update UI status badge if present on page
     */
    updateStatusBadge: function(isLive, labelText) {
      const dot = document.getElementById("sbStatusDot") || document.getElementById("sbLiveIndicator");
      const label = document.getElementById("sbStatusText");
      if (dot) {
        dot.className = isLive
          ? "w-2 h-2 rounded-full bg-emerald-400 animate-pulse"
          : "w-2 h-2 rounded-full bg-amber-400";
      }
      if (label) {
        label.textContent = labelText;
      }
    },

    /**
     * Fetch site content from Supabase, or fallback to local
     */
    fetchContent: async function() {
      let payload = null;

      // 1. Query Supabase
      if (sbClient) {
        try {
          const { data, error } = await sbClient
            .from("site_content")
            .select("payload")
            .eq("id", "main")
            .maybeSingle();

          if (!error && data && data.payload) {
            payload = data.payload;
          }
        } catch (e) {
          console.warn("Error querying Supabase site_content:", e);
        }

        // Check dedicated 'homepage_content' table
        try {
          const { data: homeData, error: homeErr } = await sbClient
            .from("homepage_content")
            .select("*")
            .eq("id", "main")
            .maybeSingle();

          if (!homeErr && homeData) {
            if (!payload) payload = {};
            payload.homepage = homeData;
          }
        } catch (e) {
          console.warn("Error querying Supabase homepage_content:", e);
        }

        // Check dedicated 'blogs' table (metadata-only for fast load & safe localStorage sizing)
        try {
          const { data: blogsData, error: blogsErr } = await sbClient
            .from("blogs")
            .select(BLOG_LIST_COLUMNS)
            .eq("is_published", true)
            .order("created_at", { ascending: false })
            .limit(180);

          if (!blogsErr && blogsData && blogsData.length > 0) {
            const knownStaticSlugs = [
              "nepal-vs-india-a-cricket-diagnostic-report",
              "history-of-gta-evolution-gta6-launch-analysis",
              "optogenetics-retinitis-pigmentosa",
              "how-to-claim-free-com-np-domain-nepal"
            ];
            const readTimeBySlug = {
              "nepal-vs-india-a-cricket-diagnostic-report": "14 min read",
              "history-of-gta-evolution-gta6-launch-analysis": "11 min read",
              "optogenetics-retinitis-pigmentosa": "12 min read",
              "how-to-claim-free-com-np-domain-nepal": "4 min read"
            };
            const mappedBlogs = blogsData.map((b, idx) => {
              // preferred_section: 1 = Tech Updates, 0 = Personal Blog
              const prefSec = typeof b.preferred_section === "number" ? b.preferred_section : (b.blog_type === "personal" || (b.category && b.category.toLowerCase() === "personal") ? 0 : 1);
              const isPersonal = prefSec === 0;
              const postKind = b.post_kind || (b.is_automated ? "daily_digest" : "article");
              const isDailyDigest = postKind === "daily_digest";
              const hasStaticHtml = Boolean(b.slug && knownStaticSlugs.includes(b.slug));
              const hasStandalonePage = Boolean(hasStaticHtml || (isDailyDigest && b.slug));
              const displayDate = b.digest_date
                ? formatDisplayDate(b.digest_date)
                : formatDisplayDate(b.created_at);

              return {
                id: b.id,
                sn: String(blogsData.length - idx).padStart(2, "0"),
                title: b.title,
                slug: b.slug,
                category: b.category || (isDailyDigest ? "Daily AI & Tech Top 10" : (isPersonal ? "Personal" : "Tech Updates")),
                blog_type: isPersonal ? "personal" : "tech",
                preferred_section: prefSec,
                post_kind: postKind,
                is_automated: Boolean(b.is_automated),
                digest_date: b.digest_date || null,
                tags: Array.isArray(b.tags) ? b.tags : [],
                editorial_meta: b.editorial_meta || {},
                created_at: b.created_at || null,
                date: displayDate,
                read_time: b.read_time || readTimeBySlug[b.slug] || (isDailyDigest ? "6 min read" : "4 min read"),
                image: b.cover_image,
                excerpt: b.excerpt,
                summary: b.excerpt || "",
                url: hasStandalonePage ? `/blogs/${b.slug}` : "",
                has_static_html: hasStaticHtml,
                has_standalone_page: hasStandalonePage,
                _metadata_only: true
              };
            });

            if (!payload) payload = {};
            // Preserve any extra non-automated posts from site_content that are not in blogs table
            const blogsSlugs = new Set(mappedBlogs.map(p => p.slug).filter(Boolean));
            const existingExtraPosts = Array.isArray(payload.posts)
              ? payload.posts.filter(p => !p.slug || !blogsSlugs.has(p.slug))
              : [];
            payload.posts = [...mappedBlogs, ...existingExtraPosts];
          }
        } catch (e) {}

        // Merge any newly published static/local posts from default_content.json not yet synced to Supabase
        try {
          const localRes = await fetch("/data/default_content.json");
          if (localRes.ok) {
            const localJson = await localRes.json();
            if (localJson && Array.isArray(localJson.posts)) {
              if (!payload) payload = {};
              if (!Array.isArray(payload.posts)) payload.posts = [];
              const existingSlugs = new Set(payload.posts.map(p => p.slug).filter(Boolean));
              const missingLocalPosts = localJson.posts.filter(p => p.slug && !existingSlugs.has(p.slug));
              if (missingLocalPosts.length > 0) {
                payload.posts = [...payload.posts, ...missingLocalPosts];
              }
            }
          }
        } catch (e) {}

        // Check dedicated 'music_gallery' table
        try {
          const { data: musicData, error: musicErr } = await sbClient
            .from("music_gallery")
            .select("*")
            .eq("is_published", true)
            .order("display_order", { ascending: true });

          if (!musicErr && musicData && musicData.length > 0) {
            if (!payload) payload = {};
            payload.musicGallery = musicData;
          }
        } catch (e) {}

        // Check dedicated 'social_links' table
        try {
          const { data: socialData, error: socialErr } = await sbClient
            .from("social_links")
            .select("*")
            .eq("is_active", true)
            .order("display_order", { ascending: true });

          if (!socialErr && socialData && socialData.length > 0) {
            if (!payload) payload = {};
            payload.socialLinksList = socialData;
            if (!payload.socials) payload.socials = {};
            socialData.forEach(row => {
              if (row.url && row.url.trim()) {
                if (row.platform === "email" && row.url.includes("outlook.com")) {
                  payload.socials[row.platform] = "contact@sarojparajuli.com.np";
                } else {
                  payload.socials[row.platform] = row.url.trim();
                }
              }
            });
          }
        } catch (e) {}

        if (payload && payload.socials) {
          payload.socials.email = payload.socials.email && !payload.socials.email.includes("outlook.com") ? payload.socials.email : "contact@sarojparajuli.com.np";
          payload.socials.email_info = payload.socials.email_info || "info@sarojparajuli.com.np";
          payload.socials.email_contact = payload.socials.email_contact || "contact@sarojparajuli.com.np";
          payload.socials.email_career = payload.socials.email_career || "career@sarojparajuli.com.np";
        }

        if (payload) {
          safeCachePayload(payload);
          return { source: "supabase", payload };
        }
      }

      // 2. Try localStorage cache
      try {
        const cached = localStorage.getItem(cfg.STORAGE_KEY_CONTENT);
        if (cached) {
          return { source: "cache", payload: JSON.parse(cached) };
        }
      } catch (e) {}

      // 3. Try fetching static fallback JSON
      try {
        const res = await fetch("/data/default_content.json");
        if (res.ok) {
          const defaultData = await res.json();
          safeCachePayload(defaultData);
          return { source: "local_file", payload: defaultData };
        }
      } catch (e) {}

      return { source: "none", payload: null };
    },

    /**
     * Lazy-load full Markdown content & sources for a single blog by slug or UUID
     */
    fetchBlogBySlug: async function(slugOrId) {
      if (!slugOrId) return null;
      const cacheKey = String(slugOrId).toLowerCase();
      if (blogContentCache.has(cacheKey)) {
        return blogContentCache.get(cacheKey);
      }
      if (!sbClient) return null;

      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(slugOrId));
      try {
        const query = sbClient
          .from("blogs")
          .select("id, title, slug, category, cover_image, excerpt, content, read_time, post_kind, tags, sources, digest_date, is_automated, editorial_meta, created_at, updated_at")
          .eq("is_published", true);

        const { data, error } = isUuid
          ? await query.eq("id", slugOrId).maybeSingle()
          : await query.eq("slug", slugOrId).maybeSingle();

        if (!error && data) {
          blogContentCache.set(cacheKey, data);
          if (data.slug) blogContentCache.set(String(data.slug).toLowerCase(), data);
          if (data.id) blogContentCache.set(String(data.id).toLowerCase(), data);
          return data;
        }
      } catch (e) {
        console.warn("Lazy blog fetch notice:", e);
      }
      return null;
    },

    /**
     * Save/Upsert site content to Supabase (Admin only via secure backend)
     */
    saveContent: async function(payload, adminKey) {
      // 1. Always update lightweight local storage cache
      safeCachePayload(payload);

      if (!adminKey) {
        return { success: false, message: "Saved locally only. Admin key required for Supabase sync." };
      }

      // 2. Route via secure server backend endpoint (secret sent via header only)
      try {
        const response = await fetch(cfg.API_ENDPOINTS.content, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-key": adminKey
          },
          body: JSON.stringify({ payload })
        });
        if (response.ok) {
          return { success: true, message: "Saved to Supabase via secure backend." };
        } else {
          const errData = await response.json().catch(() => ({}));
          return { success: false, message: errData.error || "Server rejected update (Unauthorized)." };
        }
      } catch (e) {
        return { success: false, message: "Network error contacting save endpoint." };
      }
    },

    /**
     * Mask private email/phone patterns in public guestbook display
     */
    sanitizePublicContact: function(contact) {
      if (!contact || typeof contact !== "string") return null;
      const trimmed = contact.trim();
      if (!trimmed) return null;
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
      if (/^\+?\d[\d\s().-]{6,}$/.test(trimmed)) return null;
      return trimmed;
    },

    /**
     * Fetch approved guestbook messages
     */
    fetchGuestbook: async function(adminKey) {
      // 1. Prefer server API (handles PII masking for public & full view for admin)
      try {
        const headers = {};
        if (adminKey) headers["x-admin-key"] = adminKey;
        const res = await fetch(cfg.API_ENDPOINTS.guestbook, { headers });
        if (res.ok) {
          const body = await res.json();
          if (Array.isArray(body.messages)) return body.messages;
        }
      } catch (e) {}

      // 2. Fallback: direct Supabase read (still masks email/phone on public display)
      if (sbClient) {
        try {
          const { data, error } = await sbClient
            .from("guestbook_messages")
            .select("id, sender_name, sender_contact, message, created_at")
            .order("created_at", { ascending: false })
            .limit(50);

          if (!error && Array.isArray(data)) {
            return data.map(row => ({
              ...row,
              sender_contact: adminKey ? row.sender_contact : this.sanitizePublicContact(row.sender_contact)
            }));
          }
        } catch (e) {
          console.warn("Guestbook fetch error:", e);
        }
      }

      return [];
    },

    /**
     * Submit new guestbook message
     */
    submitGuestbook: async function(senderName, senderContact, message) {
      const cleanName = (senderName || "").trim();
      const cleanContact = (senderContact || "").trim();
      const cleanMessage = (message || "").trim();

      if (!cleanName || !cleanMessage) {
        throw new Error("Please enter both your name and a message.");
      }
      if (cleanName.length > 100) {
        throw new Error("Name must not exceed 100 characters.");
      }
      if (cleanContact.length > 100) {
        throw new Error("Contact detail must not exceed 100 characters.");
      }
      if (cleanMessage.length < 2 || cleanMessage.length > 2000) {
        throw new Error("Message must be between 2 and 2000 characters.");
      }

      // Rate limit: 15-second cooldown
      const lastSubmitKey = "saroj_gb_last_submit";
      const lastSubmit = parseInt(localStorage.getItem(lastSubmitKey) || "0", 10);
      const now = Date.now();
      if (now - lastSubmit < 15000) {
        const remaining = Math.ceil((15000 - (now - lastSubmit)) / 1000);
        throw new Error(`Please wait ${remaining}s before posting another note.`);
      }

      const newEntry = {
        sender_name: cleanName,
        sender_contact: cleanContact || null,
        message: cleanMessage,
        created_at: new Date().toISOString()
      };

      // 1. Try serverless backend route first
      try {
        const res = await fetch(cfg.API_ENDPOINTS.guestbook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newEntry)
        });
        if (res.ok) {
          const body = await res.json();
          localStorage.setItem(lastSubmitKey, String(Date.now()));
          return body.entry || newEntry;
        }
      } catch (e) {}

      // 2. Direct Supabase insert (validated by Postgres RLS check)
      if (sbClient) {
        const { data, error } = await sbClient
          .from("guestbook_messages")
          .insert([newEntry])
          .select()
          .single();

        if (error) throw error;
        localStorage.setItem(lastSubmitKey, String(Date.now()));
        return data || newEntry;
      }

      localStorage.setItem(lastSubmitKey, String(Date.now()));
      return newEntry;
    },

    /**
     * Delete guestbook message (Admin only via secure backend)
     */
    deleteGuestbookMessage: async function(id, adminKey) {
      if (!adminKey) {
        throw new Error("Admin authentication required to delete messages.");
      }

      try {
        const res = await fetch(cfg.API_ENDPOINTS.guestbook + "?id=" + encodeURIComponent(id), {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "x-admin-key": adminKey
          },
          body: JSON.stringify({ id })
        });
        return res.ok;
      } catch (e) {
        return false;
      }
    },

    /**
     * Real-time subscription for guestbook messages
     */
    subscribeToGuestbook: function() {
      if (!sbClient || realtimeChannel) return;

      try {
        realtimeChannel = sbClient
          .channel("public:guestbook_messages")
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "guestbook_messages" }, (payload) => {
            if (payload && payload.new) {
              const event = new CustomEvent("saroj:new_message", { detail: payload.new });
              window.dispatchEvent(event);
            }
          })
          .subscribe();
      } catch (e) {
        console.warn("Could not set up Supabase realtime channel:", e);
      }
    }
  };
})();
