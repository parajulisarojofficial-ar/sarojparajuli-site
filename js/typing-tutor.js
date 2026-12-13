/**
 * ============================================================================
 * SUPER TYPIST — Embedded Interactive Typing Tutor Controller
 * Features:
 * - Complete 5-Week x 6-Day (30 Lessons) Curriculum Engine
 * - Interactive Finger-Map Keyboard (Bright=New, Soft=Learned, Grey=Upcoming)
 * - Web Audio API Typing Sound Effects (Soft / Mechanical / Muted)
 * - Guest Mode (localStorage) + Email/Password/OTP Cloud Sync (Supabase + Zoho)
 * - Retry Station, Skip/Jump Difficulty, 1-Minute Speed Tests, Weak Keys Drill
 * - Progress Tracker Matrix, Printable Progress Report & Certificate
 * ============================================================================
 */

(function (global) {
  "use strict";

  const GUEST_STORAGE_KEY = "super_typist_guest_v1";
  const DEFAULT_PREFS = {
    soundMode: "soft",
    strictMode: true, // true = Guided Accuracy First; false = Backspace Fix Flow
    showKeyboard: true,
    showFingerHints: true,
    showTip: true
  };

  function createEmptyStore() {
    return {
      modeChosen: false,
      guestName: "Super Typist",
      days: {},
      keyStats: {},
      preferences: { ...DEFAULT_PREFS },
      totalMinutes: 0,
      streakDays: 0,
      lastPracticeDate: null
    };
  }

  function loadGuestStore() {
    try {
      const raw = localStorage.getItem(GUEST_STORAGE_KEY);
      if (!raw) return createEmptyStore();
      const parsed = JSON.parse(raw);
      return {
        ...createEmptyStore(),
        ...parsed,
        days: parsed.days && typeof parsed.days === "object" ? parsed.days : {},
        keyStats: parsed.keyStats && typeof parsed.keyStats === "object" ? parsed.keyStats : {},
        preferences: { ...DEFAULT_PREFS, ...(parsed.preferences || {}) }
      };
    } catch (e) {
      return createEmptyStore();
    }
  }

  function saveGuestStore(store) {
    try {
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(store));
    } catch (e) {}
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function renderStarsSvg(count, max = 5) {
    const wrap = el("span", "tt-stars");
    wrap.setAttribute("aria-label", `${count} out of ${max} stars`);
    for (let i = 1; i <= max; i += 1) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 20 20");
      svg.setAttribute("fill", "currentColor");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("class", `w-4 h-4 ${i <= count ? "tt-star-filled" : "tt-star-empty"}`);
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute(
        "d",
        "M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
      );
      svg.appendChild(path);
      wrap.appendChild(svg);
    }
    return wrap;
  }

  function computeStars(accuracy, wpm, goalWpm) {
    if (accuracy >= 97 && wpm >= goalWpm) return 5;
    if (accuracy >= 94) return 4;
    if (accuracy >= 88) return 3;
    if (accuracy >= 78) return 2;
    return 1;
  }

  function showToast(msg) {
    if (typeof global.showSiteToast === "function") {
      global.showSiteToast(msg);
      return;
    }
    const toast = document.getElementById("toastNotification");
    const toastMsg = document.getElementById("toastMessage");
    if (toast && toastMsg) {
      toastMsg.textContent = msg;
      toast.classList.remove("translate-y-24", "opacity-0");
      clearTimeout(global.__ttToastTimer);
      global.__ttToastTimer = setTimeout(() => {
        toast.classList.add("translate-y-24", "opacity-0");
      }, 3200);
    }
  }

  // --------------------------------------------------------------------------
  // MAIN CONTROLLER
  // --------------------------------------------------------------------------
  const state = {
    initialized: false,
    isOpen: false,
    activeView: "practice", // 'practice' | 'curriculum' | 'report' | 'guide'
    focusMode: false,

    // Auth & persistence
    authChecked: false,
    authGeneration: 0,
    authenticated: false,
    user: null,
    mailConfigured: true,
    fromEmail: "alert@sarojparajuli.com.np",
    guestStore: loadGuestStore(),
    cloudDays: {},
    cloudKeyStats: {},
    pendingVerifyEmail: "",
    pendingAuthTab: "signin", // 'signin' | 'signup' | 'verify' | 'reset'
    resendTimer: null,

    // Active typing session
    lesson: null,
    userSelectedLesson: false,
    stationIndex: 0,
    targetText: "",
    typedChars: [], // used in backspace-flow mode
    cursor: 0,
    startedAt: null,
    finishedAt: null,
    totalKeystrokes: 0,
    correctKeystrokes: 0,
    mistakes: 0,
    sessionKeyDelta: {},
    dayStationResults: {},
    timerInterval: null,
    remainingSeconds: 60,
    isComplete: false
  };

  function getCurriculum() {
    return global.SuperTypistCurriculum;
  }

  function getAudio() {
    return global.SuperTypistAudio;
  }

  function getActiveDays() {
    return state.authenticated ? state.cloudDays : state.guestStore.days;
  }

  function getActiveKeyStats() {
    return state.authenticated ? state.cloudKeyStats : state.guestStore.keyStats;
  }

  function getActivePrefs() {
    if (state.authenticated && state.user && state.user.preferences) {
      return { ...DEFAULT_PREFS, ...state.user.preferences };
    }
    return { ...DEFAULT_PREFS, ...state.guestStore.preferences };
  }

  function getDisplayName() {
    if (state.authenticated && state.user && state.user.displayName) {
      return state.user.displayName;
    }
    return state.guestStore.guestName || "Super Typist";
  }

  function getTotalMinutes() {
    return state.authenticated && state.user
      ? state.user.totalMinutes || 0
      : state.guestStore.totalMinutes || 0;
  }

  function getStreakDays() {
    return state.authenticated && state.user
      ? state.user.streakDays || 0
      : state.guestStore.streakDays || 0;
  }

  // --------------------------------------------------------------------------
  // API CALLS (Credentials Included for HttpOnly Session Cookie)
  // --------------------------------------------------------------------------
  async function apiRequest(url, options = {}) {
    try {
      const resp = await fetch(url, {
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {})
        },
        ...options
      });
      const data = await resp.json().catch(() => ({}));
      return { ok: resp.ok, status: resp.status, data };
    } catch (e) {
      return {
        ok: false,
        status: 0,
        data: { error: "Network error. Please check your connection." }
      };
    }
  }

  async function applyAuthenticatedSession({ user, days, keyStats, syncGuest = false, forceResume = false }) {
    state.authGeneration += 1;
    state.authenticated = true;
    state.user = user;

    if (days && typeof days === "object") {
      state.cloudDays = days;
      state.cloudKeyStats = keyStats && typeof keyStats === "object" ? keyStats : {};
    } else {
      await loadCloudProgress();
    }

    if (syncGuest) {
      await syncGuestProgressToCloud();
    }

    applyPreferencesToUI();
    renderAccountBar();
    renderEntryGateIfNeeded();
    const pos = resumeToRecommendedLesson({ force: forceResume });
    renderActiveView();
    return pos;
  }

  async function checkSession() {
    const gen = state.authGeneration;
    const res = await apiRequest("/api/typing-auth", { method: "GET" });
    if (gen !== state.authGeneration) return;

    state.authChecked = true;
    if (res.ok && res.data) {
      state.mailConfigured = Boolean(res.data.mailConfigured);
      if (res.data.fromEmail) state.fromEmail = res.data.fromEmail;
      if (res.data.authenticated && res.data.user) {
        await applyAuthenticatedSession({
          user: res.data.user,
          days: res.data.days,
          keyStats: res.data.keyStats,
          syncGuest: false,
          forceResume: false
        });
        return;
      }
      state.authenticated = false;
      state.user = null;
    }
    applyPreferencesToUI();
    renderAccountBar();
    renderEntryGateIfNeeded();
    if (state.lesson) {
      populateLessonSelectors();
      renderStationTabs();
    }
    renderActiveView();
  }

  async function loadCloudProgress() {
    const res = await apiRequest("/api/typing-progress", { method: "GET" });
    if (res.ok && res.data) {
      state.cloudDays = res.data.days || {};
      state.cloudKeyStats = res.data.keyStats || {};
      if (res.data.user) {
        state.user = res.data.user;
      }
    }
  }

  async function syncGuestProgressToCloud() {
    const guestDaysCount = Object.keys(state.guestStore.days || {}).length;
    const guestKeyCount = Object.keys(state.guestStore.keyStats || {}).length;
    if (guestDaysCount === 0 && guestKeyCount === 0) return;

    const res = await apiRequest("/api/typing-progress", {
      method: "POST",
      body: JSON.stringify({
        action: "sync_guest",
        days: state.guestStore.days,
        keyStats: state.guestStore.keyStats,
        preferences: state.guestStore.preferences
      })
    });
    if (res.ok && res.data) {
      state.cloudDays = res.data.days || state.cloudDays;
      state.cloudKeyStats = res.data.keyStats || state.cloudKeyStats;
      if (res.data.user) state.user = res.data.user;

      state.guestStore.days = {};
      state.guestStore.keyStats = {};
      state.guestStore.totalMinutes = 0;
      state.guestStore.streakDays = 0;
      state.guestStore.lastPracticeDate = null;
      saveGuestStore(state.guestStore);

      if (guestDaysCount > 0) {
        showToast(`Synced ${guestDaysCount} local lesson(s) to your cloud account.`);
      }
    }
  }

  function updateLocalStreak() {
    const today = new Date().toISOString().slice(0, 10);
    const last = state.guestStore.lastPracticeDate;
    if (!last) {
      state.guestStore.streakDays = 1;
    } else if (last !== today) {
      const diff = Math.round((Date.parse(today + "T00:00:00Z") - Date.parse(last + "T00:00:00Z")) / 86400000);
      state.guestStore.streakDays = diff === 1 ? (state.guestStore.streakDays || 0) + 1 : 1;
    }
    state.guestStore.lastPracticeDate = today;
  }

  async function persistProgress({ dayKey, wpm, accuracy, mistakes, minutes, stars, habits, stationsCompleted, completed, keyStatsDelta }) {
    if (!dayKey || dayKey.startsWith("CUSTOM-")) {
      // Custom weak-keys drill still updates keyStats locally/cloud
      if (keyStatsDelta && Object.keys(keyStatsDelta).length > 0 && !state.authenticated) {
        mergeClientKeyStats(state.guestStore.keyStats, keyStatsDelta);
        saveGuestStore(state.guestStore);
      }
      return;
    }

    if (state.authenticated) {
      const res = await apiRequest("/api/typing-progress", {
        method: "POST",
        body: JSON.stringify({
          action: "save_day",
          dayKey,
          wpm,
          accuracy,
          mistakes,
          minutes,
          stars,
          habits,
          stationsCompleted,
          completed,
          keyStatsDelta
        })
      });
      if (res.ok && res.data) {
        if (res.data.day) {
          state.cloudDays[dayKey] = res.data.day;
        }
        if (res.data.keyStats) state.cloudKeyStats = res.data.keyStats;
        if (state.user) {
          state.user.totalMinutes = res.data.totalMinutes ?? state.user.totalMinutes;
          state.user.streakDays = res.data.streakDays ?? state.user.streakDays;
        }
        return;
      }

      if (res.status === 401) {
        state.authGeneration += 1;
        state.authenticated = false;
        state.user = null;
        renderAccountBar();
        showToast("Your session expired — progress saved locally. Sign in again to sync.");
      } else {
        showToast("Could not reach cloud sync — progress saved locally for now.");
      }
    }

    // Guest / offline fallback persistence in localStorage
    const cloudFallbackExisting = state.authenticated ? state.cloudDays[dayKey] : null;
    const existing = state.guestStore.days[dayKey] || cloudFallbackExisting || null;
    const mergedStations = Array.from(
      new Set([...(existing ? existing.stationsCompleted || [] : []), ...(stationsCompleted || [])])
    ).sort((a, b) => a - b);

    const existingHabits = (existing && existing.habits) || { eyes: false, home: false, steady: false };
    const nextHabits = habits
      ? {
          eyes: Boolean(existingHabits.eyes || habits.eyes),
          home: Boolean(existingHabits.home || habits.home),
          steady: Boolean(existingHabits.steady || habits.steady)
        }
      : existingHabits;

    const lesson = getCurriculum().getLessonByKey(dayKey);
    const mergedRecord = {
      dayKey,
      weekNum: lesson.week,
      dayNum: lesson.day,
      bestWpm: existing ? Math.max(existing.bestWpm || 0, wpm) : wpm,
      bestAccuracy: existing ? Math.max(existing.bestAccuracy || 0, accuracy) : accuracy,
      lastWpm: wpm,
      lastAccuracy: accuracy,
      mistakes: existing ? Math.min(existing.mistakes ?? mistakes, mistakes) : mistakes,
      minutes: (existing ? existing.minutes || 0 : 0) + (minutes || 0),
      stars: existing ? Math.max(existing.stars || 0, stars || 0) : stars || 0,
      habits: nextHabits,
      stationsCompleted: mergedStations,
      completedAt: (existing && existing.completedAt) || (completed || mergedStations.length >= 3 ? new Date().toISOString() : null),
      updatedAt: new Date().toISOString()
    };

    if (state.authenticated) {
      state.cloudDays[dayKey] = mergedRecord;
      if (keyStatsDelta) {
        mergeClientKeyStats(state.cloudKeyStats, keyStatsDelta);
      }
    }

    state.guestStore.days[dayKey] = mergedRecord;

    if (keyStatsDelta) {
      mergeClientKeyStats(state.guestStore.keyStats, keyStatsDelta);
    }
    state.guestStore.totalMinutes = (state.guestStore.totalMinutes || 0) + (minutes || 0);
    updateLocalStreak();
    saveGuestStore(state.guestStore);
  }

  function mergeClientKeyStats(target, delta) {
    Object.entries(delta || {}).forEach(([ch, counts]) => {
      if (!target[ch]) target[ch] = { h: 0, m: 0 };
      target[ch].h += counts.h || 0;
      target[ch].m += counts.m || 0;
    });
  }

  async function savePreferences(patch) {
    const merged = { ...getActivePrefs(), ...patch };
    state.guestStore.preferences = merged;
    saveGuestStore(state.guestStore);
    if (state.authenticated && state.user) {
      state.user.preferences = merged;
      await apiRequest("/api/typing-progress", {
        method: "POST",
        body: JSON.stringify({ action: "update_profile", preferences: merged })
      });
    }
    applyPreferencesToUI();
  }

  // --------------------------------------------------------------------------
  // ACCOUNT BAR & PREFERENCES UI
  // --------------------------------------------------------------------------
  function renderEntryGateIfNeeded() {
    // Entry gate merged cleanly into top bar (single Sign In button; Guest starts immediately)
  }

  function renderAccountBar() {
    const badge = document.getElementById("ttAccountStatusBadge");
    const authBtn = document.getElementById("ttOpenAuthBtn");
    const logoutBtn = document.getElementById("ttLogoutBtn");
    if (!badge) return;

    if (state.authenticated && state.user) {
      badge.textContent = `${state.user.displayName}`;
      badge.title = `Synced · ${state.user.email}`;
      badge.className = "hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400";
      if (authBtn) authBtn.classList.add("hidden");
      if (logoutBtn) logoutBtn.classList.remove("hidden");
    } else {
      badge.textContent = "Guest";
      badge.title = "Saved on this browser · Sign in to sync across devices";
      badge.className = "hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-300";
      if (authBtn) authBtn.classList.remove("hidden");
      if (logoutBtn) logoutBtn.classList.add("hidden");
    }
  }

  function applyPreferencesToUI() {
    const prefs = getActivePrefs();
    getAudio().setMode(prefs.soundMode);

    const soundSel = document.getElementById("ttSoundModeSelect");
    if (soundSel) soundSel.value = prefs.soundMode;

    const strictToggle = document.getElementById("ttStrictModeBtn");
    if (strictToggle) {
      strictToggle.textContent = prefs.strictMode ? "Mode: Accuracy First" : "Mode: Backspace Flow";
      strictToggle.setAttribute("aria-pressed", String(prefs.strictMode));
    }

    const kbToggle = document.getElementById("ttToggleKeyboardBtn");
    const kbPanel = document.getElementById("ttKeyboardPanel");
    if (kbToggle) {
      kbToggle.textContent = prefs.showKeyboard ? "Keyboard: Shown" : "Keyboard: Hidden";
      kbToggle.setAttribute("aria-pressed", String(prefs.showKeyboard));
    }
    if (kbPanel) {
      kbPanel.classList.toggle("hidden", !prefs.showKeyboard);
    }

    const hintToggle = document.getElementById("ttToggleHintsBtn");
    const hintBar = document.getElementById("ttFingerCalloutBar");
    if (hintToggle) {
      hintToggle.textContent = prefs.showFingerHints ? "Finger Guide: On" : "Finger Guide: Off";
      hintToggle.setAttribute("aria-pressed", String(prefs.showFingerHints));
    }
    if (hintBar) {
      hintBar.classList.toggle("hidden", !prefs.showFingerHints);
    }

    const tipToggle = document.getElementById("ttToggleTipBtn");
    const tipWrap = document.getElementById("ttTipLineWrap");
    const showTip = prefs.showTip !== false;
    if (tipToggle) {
      tipToggle.textContent = showTip ? "Daily Tip: Shown" : "Daily Tip: Hidden";
      tipToggle.setAttribute("aria-pressed", String(showTip));
    }
    if (tipWrap) {
      tipWrap.classList.toggle("hidden", !showTip);
    }
  }

  // --------------------------------------------------------------------------
  // LESSON LOADING & TYPING ENGINE
  // --------------------------------------------------------------------------
  function isDayCompleted(rec) {
    return Boolean(
      rec &&
        (rec.completedAt || (Array.isArray(rec.stationsCompleted) && rec.stationsCompleted.length >= 3))
    );
  }

  function getResumeStationIndex(dayKey) {
    const cur = getCurriculum();
    const rec = getActiveDays()[dayKey];
    if (!rec || isDayCompleted(rec)) return 0;
    const doneSet = new Set(Array.isArray(rec.stationsCompleted) ? rec.stationsCompleted : []);
    if (doneSet.size === 0) return 0;
    const lesson = cur.getLessonByKey(dayKey);
    const idx = lesson.stations.findIndex((st) => !doneSet.has(st.id));
    return idx >= 0 ? idx : 0;
  }

  function getNextRecommendedPosition() {
    const cur = getCurriculum();
    const days = getActiveDays();
    for (let i = 0; i < cur.LESSONS.length; i += 1) {
      const l = cur.LESSONS[i];
      if (!isDayCompleted(days[l.dayKey])) {
        return {
          dayKey: l.dayKey,
          stationIdx: getResumeStationIndex(l.dayKey)
        };
      }
    }
    const lastLesson = cur.LESSONS[cur.LESSONS.length - 1];
    return { dayKey: lastLesson ? lastLesson.dayKey : "W1-D1", stationIdx: 0 };
  }

  function getNextRecommendedDayKey() {
    return getNextRecommendedPosition().dayKey;
  }

  function resumeToRecommendedLesson({ force = false } = {}) {
    const pos = getNextRecommendedPosition();
    const canAutoSwitch =
      force || !state.lesson || (!state.userSelectedLesson && !state.startedAt && state.cursor === 0);

    if (canAutoSwitch) {
      state.userSelectedLesson = false;
      const alreadyThere =
        state.lesson &&
        !state.lesson.isCustom &&
        state.lesson.dayKey === pos.dayKey &&
        state.stationIndex === pos.stationIdx;
      if (!alreadyThere) {
        loadLesson(pos.dayKey, pos.stationIdx);
        return pos;
      }
    }

    if (state.lesson) {
      populateLessonSelectors();
      renderStationTabs();
    }
    return pos;
  }

  function loadLesson(dayKeyOrObj, stationIdx = 0) {
    const cur = getCurriculum();
    const lesson = typeof dayKeyOrObj === "string" ? cur.getLessonByKey(dayKeyOrObj) : dayKeyOrObj;
    state.lesson = lesson;
    state.stationIndex = Math.max(0, Math.min(lesson.stations.length - 1, stationIdx));
    state.dayStationResults = {};

    populateLessonSelectors();
    loadStation(state.stationIndex);
  }

  function loadStation(stationIdx) {
    clearTimer();
    const lesson = state.lesson;
    const station = lesson.stations[stationIdx] || lesson.stations[0];
    state.stationIndex = stationIdx;

    // Join lines cleanly with single space for uninterrupted typing flow, while preserving visual line breaks
    state.targetText = station.lines.join(" ");
    state.typedChars = [];
    state.cursor = 0;
    state.startedAt = null;
    state.finishedAt = null;
    state.totalKeystrokes = 0;
    state.correctKeystrokes = 0;
    state.mistakes = 0;
    state.sessionKeyDelta = {};
    state.isComplete = false;
    state.remainingSeconds = station.isTimedTest ? station.durationSec || 60 : 0;

    renderLessonHeader();
    renderStationTabs();
    renderTypingStage();
    renderKeyboard();
    updateLiveHud();

    const completePanel = document.getElementById("ttCompletionPanel");
    if (completePanel) completePanel.classList.add("hidden");

    const stage = document.getElementById("ttStage");
    if (stage) stage.classList.remove("hidden");
  }

  function clearTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function startTimerIfNeeded() {
    if (state.startedAt) return;
    state.startedAt = Date.now();
    const station = state.lesson.stations[state.stationIndex];

    state.timerInterval = setInterval(() => {
      if (state.isComplete) {
        clearTimer();
        return;
      }
      if (station && station.isTimedTest) {
        const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
        const rem = Math.max(0, (station.durationSec || 60) - elapsed);
        if (rem !== state.remainingSeconds) {
          state.remainingSeconds = rem;
          if (rem > 0 && rem <= 5) {
            getAudio().playTick();
          }
          if (rem <= 0) {
            finishStation(true);
            return;
          }
        }
      }
      updateLiveHud();
    }, 250);
  }

  function populateLessonSelectors() {
    const cur = getCurriculum();
    const weekSel = document.getElementById("ttWeekSelect");
    const daySel = document.getElementById("ttDaySelect");
    if (!weekSel || !daySel) return;

    const currentWeek = state.lesson.isCustom ? 1 : state.lesson.week;
    if (weekSel.options.length === 0) {
      cur.WEEKS.forEach((w) => {
        const opt = document.createElement("option");
        opt.value = String(w.week);
        opt.textContent = `Week ${w.week}: ${w.title} (${w.difficulty} · ${w.goalWpm}+ WPM)`;
        weekSel.appendChild(opt);
      });
    }
    weekSel.value = String(currentWeek);

    daySel.innerHTML = "";
    const weekLessons = cur.LESSONS.filter((l) => l.week === currentWeek);
    const days = getActiveDays();
    weekLessons.forEach((l) => {
      const opt = document.createElement("option");
      opt.value = l.dayKey;
      const rec = days[l.dayKey];
      const done = isDayCompleted(rec)
        ? " ✓"
        : rec && Array.isArray(rec.stationsCompleted) && rec.stationsCompleted.length > 0
          ? " …"
          : "";
      opt.textContent = `Day ${l.day}: ${l.title}${done}`;
      daySel.appendChild(opt);
    });
    if (!state.lesson.isCustom) {
      daySel.value = state.lesson.dayKey;
    }
  }

  function renderLessonHeader() {
    const lesson = state.lesson;
    const station = lesson.stations[state.stationIndex] || lesson.stations[0];
    const cur = getCurriculum();
    const weekInfo = lesson.isCustom ? null : cur.getWeekInfo(lesson.week);

    const badgeEl = document.getElementById("ttLessonBadge");
    const titleEl = document.getElementById("ttLessonTitle");
    const stationPill = document.getElementById("ttStationLabelPill");
    const focusEl = document.getElementById("ttLessonFocusKeys");
    const goalEl = document.getElementById("ttLessonGoalWpm");
    const tipEl = document.getElementById("ttLessonTipText");

    if (badgeEl) {
      badgeEl.textContent = lesson.isCustom ? "Booster" : `W${lesson.week} · D${lesson.day}`;
    }
    if (titleEl) titleEl.textContent = lesson.title;
    if (stationPill && station) {
      stationPill.textContent = station.label;
    }
    if (focusEl) focusEl.textContent = `Keys: ${lesson.focusKeys}`;
    if (goalEl) goalEl.textContent = weekInfo ? `Goal: ${weekInfo.goalWpm}+ WPM` : "Goal: 95%+ Acc";
    if (tipEl) tipEl.textContent = lesson.tip;
  }

  function renderStationTabs() {
    const container = document.getElementById("ttStationTabs");
    if (!container) return;
    container.innerHTML = "";

    const savedDay = !state.lesson.isCustom ? getActiveDays()[state.lesson.dayKey] : null;
    const completedSet = new Set(savedDay && Array.isArray(savedDay.stationsCompleted) ? savedDay.stationsCompleted : []);

    state.lesson.stations.forEach((st, idx) => {
      const isDone = completedSet.has(st.id) || Boolean(state.dayStationResults[st.id]);
      const isActive = idx === state.stationIndex;

      const btn = el(
        "button",
        `btn-anim px-3 py-1.5 rounded-lg text-xs font-semibold border transition inline-flex items-center gap-1.5 ${
          isActive
            ? "bg-sky-600 text-white border-sky-600"
            : isDone
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
              : "bg-slate-100 dark:bg-midnight-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-sky-500/50"
        }`
      );
      btn.type = "button";
      btn.textContent = st.label + (isDone ? " ✓" : "");
      btn.addEventListener("click", () => {
        state.userSelectedLesson = true;
        loadStation(idx);
        closeOptionsModal();
      });
      container.appendChild(btn);
    });
  }

  function renderTypingStage() {
    const linesContainer = document.getElementById("ttTypingLines");
    if (!linesContainer) return;
    linesContainer.innerHTML = "";

    const station = state.lesson.stations[state.stationIndex];
    const lines = station.lines;
    let globalIdx = 0;

    lines.forEach((lineStr, lineNo) => {
      const lineDiv = el("div", "tt-line");
      for (let i = 0; i < lineStr.length; i += 1) {
        const ch = lineStr[i];
        const span = el("span", "tt-char" + (ch === " " ? " is-space" : ""));
        span.dataset.idx = String(globalIdx);
        span.textContent = ch === " " ? "\u00A0" : ch;
        lineDiv.appendChild(span);
        globalIdx += 1;
      }
      // Space joiner between wrapped journal lines (except final line)
      if (lineNo < lines.length - 1) {
        const joinSpan = el("span", "tt-char is-space");
        joinSpan.dataset.idx = String(globalIdx);
        joinSpan.textContent = "\u00A0";
        lineDiv.appendChild(joinSpan);
        globalIdx += 1;
      }
      linesContainer.appendChild(lineDiv);
    });

    refreshStageClasses();
  }

  function refreshStageClasses() {
    const chars = document.querySelectorAll("#ttTypingLines .tt-char");
    const prefs = getActivePrefs();
    const station = state.lesson.stations[state.stationIndex];
    const flowMode = !prefs.strictMode || Boolean(station && station.isTimedTest);

    chars.forEach((span, idx) => {
      span.classList.remove("is-done", "is-current", "is-error", "is-wrong-flash");
      if (idx < state.cursor) {
        if (flowMode && state.typedChars[idx] !== undefined && state.typedChars[idx] !== state.targetText[idx]) {
          span.classList.add("is-error");
        } else {
          span.classList.add("is-done");
        }
      } else if (idx === state.cursor && !state.isComplete) {
        span.classList.add("is-current");
      }
    });

    highlightTargetKeyOnKeyboard();
  }

  function renderKeyboard() {
    const kb = document.getElementById("ttKeyboardGrid");
    if (!kb) return;
    kb.innerHTML = "";

    const cur = getCurriculum();
    const masteryMap = state.lesson.isCustom
      ? Object.fromEntries(
          cur.KEYBOARD_ROWS.flat().map((k) => [
            k.code,
            (state.lesson.newKeyCodes || []).includes(k.code) ? "new" : "learned"
          ])
        )
      : cur.getKeyMasteryMap(state.lesson.dayKey);

    cur.KEYBOARD_ROWS.forEach((row) => {
      const rowEl = el("div", "tt-kb-row");
      row.forEach((k) => {
        const mastery = masteryMap[k.code] || "upcoming";
        const keyEl = el(
          "div",
          `tt-key finger-${k.finger} state-${mastery}${k.wide ? " " + k.wide : ""}${k.bump ? " has-bump" : ""}`
        );
        keyEl.dataset.code = k.code;
        keyEl.title = `${k.display || k.label.toUpperCase()} — ${k.fingerLabel}`;

        if (k.shift && !k.special && k.label !== k.shift.toLowerCase()) {
          keyEl.appendChild(el("span", "tt-key-shift", k.shift));
        }
        keyEl.appendChild(el("span", "", k.display || k.label.toUpperCase()));
        rowEl.appendChild(keyEl);
      });
      kb.appendChild(rowEl);
    });

    highlightTargetKeyOnKeyboard();
  }

  function highlightTargetKeyOnKeyboard() {
    document.querySelectorAll("#ttKeyboardGrid .tt-key").forEach((k) => {
      k.classList.remove("is-target", "is-shift-target");
    });

    const calloutBar = document.getElementById("ttFingerCalloutBar");
    const callout = document.getElementById("ttFingerCalloutText");
    const showHints = getActivePrefs().showFingerHints;

    if (state.isComplete || state.cursor >= state.targetText.length) {
      if (calloutBar) calloutBar.classList.toggle("invisible", true);
      return;
    }

    const nextChar = state.targetText[state.cursor];
    const info = getCurriculum().CHAR_KEY_MAP[nextChar];
    if (!info) return;

    const mainKey = document.querySelector(`#ttKeyboardGrid .tt-key[data-code="${info.code}"]`);
    if (mainKey) mainKey.classList.add("is-target");

    if (info.needsShift && info.shiftCode) {
      const shiftKey = document.querySelector(`#ttKeyboardGrid .tt-key[data-code="${info.shiftCode}"]`);
      if (shiftKey) shiftKey.classList.add("is-shift-target");
    }

    // Do not display any popup/text prompt for Space — space is obvious to the typer
    if (nextChar === " ") {
      if (calloutBar) calloutBar.classList.add("invisible");
      return;
    }

    if (calloutBar && showHints) {
      calloutBar.classList.remove("invisible");
    }
    if (callout) {
      if (info.needsShift) {
        callout.textContent = `${info.shiftLabel} + ${info.fingerLabel} → ${nextChar}`;
      } else {
        callout.textContent = `${info.fingerLabel} → ${nextChar}`;
      }
    }
  }

  function flashKeyOnKeyboard(code, isWrong) {
    if (!code) return;
    const keyEl = document.querySelector(`#ttKeyboardGrid .tt-key[data-code="${code}"]`);
    if (!keyEl) return;
    keyEl.classList.add("is-pressed");
    if (isWrong) keyEl.classList.add("is-wrong");
    setTimeout(() => {
      keyEl.classList.remove("is-pressed", "is-wrong");
    }, 150);
  }

  function computeCurrentMetrics() {
    const now = state.finishedAt || Date.now();
    const elapsedSec = state.startedAt ? Math.max(1, (now - state.startedAt) / 1000) : 0;
    const elapsedMin = elapsedSec / 60;
    const grossChars = state.correctKeystrokes;
    const wpm = elapsedMin > 0 ? Math.max(0, Math.round(grossChars / 5 / elapsedMin)) : 0;
    const accuracy =
      state.totalKeystrokes > 0
        ? Math.max(0, Math.min(100, Math.round((state.correctKeystrokes / state.totalKeystrokes) * 100)))
        : 100;
    const progressPct =
      state.targetText.length > 0 ? Math.min(100, Math.round((state.cursor / state.targetText.length) * 100)) : 0;
    return { wpm, accuracy, mistakes: state.mistakes, elapsedSec, progressPct };
  }

  function updateLiveHud() {
    const m = computeCurrentMetrics();
    const station = state.lesson.stations[state.stationIndex];

    const wpmEl = document.getElementById("ttHudWpm");
    const accEl = document.getElementById("ttHudAccuracy");
    const errEl = document.getElementById("ttHudMistakes");
    const timerWrap = document.getElementById("ttHudTimerWrap");
    const timerEl = document.getElementById("ttHudTimer");
    const barEl = document.getElementById("ttProgressBarFill");

    if (wpmEl) wpmEl.textContent = `${m.wpm} WPM`;
    if (accEl) accEl.textContent = `${m.accuracy}%`;
    if (errEl) errEl.textContent = String(m.mistakes);
    if (barEl) barEl.style.width = `${m.progressPct}%`;

    if (timerWrap && timerEl) {
      if (station && station.isTimedTest) {
        timerWrap.classList.remove("hidden");
        const mins = Math.floor(state.remainingSeconds / 60);
        const secs = state.remainingSeconds % 60;
        timerEl.textContent = `${mins}:${String(secs).padStart(2, "0")}`;
      } else {
        timerWrap.classList.add("hidden");
      }
    }
  }

  function recordKeyTelemetry(expectedChar, isCorrect) {
    if (!expectedChar || expectedChar.length !== 1) return;
    const k = expectedChar;
    if (!state.sessionKeyDelta[k]) state.sessionKeyDelta[k] = { h: 0, m: 0 };
    if (isCorrect) state.sessionKeyDelta[k].h += 1;
    else state.sessionKeyDelta[k].m += 1;
  }

  function handleTypedInput(char, physicalCode) {
    if (state.isComplete || !state.lesson) return;
    if (state.cursor >= state.targetText.length) return;

    startTimerIfNeeded();
    const expected = state.targetText[state.cursor];
    const prefs = getActivePrefs();
    const station = state.lesson.stations[state.stationIndex];
    const flowMode = !prefs.strictMode || Boolean(station && station.isTimedTest);

    state.totalKeystrokes += 1;

    if (char === expected) {
      state.correctKeystrokes += 1;
      recordKeyTelemetry(expected, true);
      state.typedChars[state.cursor] = char;
      state.cursor += 1;
      getAudio().playKey(char);
      flashKeyOnKeyboard(physicalCode || (getCurriculum().CHAR_KEY_MAP[char] || {}).code, false);

      refreshStageClasses();
      updateLiveHud();

      if (state.cursor >= state.targetText.length) {
        finishStation(false);
      }
    } else {
      state.mistakes += 1;
      recordKeyTelemetry(expected, false);
      getAudio().playError();
      flashKeyOnKeyboard(physicalCode || (getCurriculum().CHAR_KEY_MAP[char] || {}).code, true);

      const stage = document.getElementById("ttStage");
      if (stage) {
        stage.classList.remove("is-shaking");
        void stage.offsetWidth;
        stage.classList.add("is-shaking");
      }

      if (flowMode) {
        // Backspace-fix mode (also used in 1-Minute Test as specified in journal)
        state.typedChars[state.cursor] = char;
        state.cursor += 1;
        refreshStageClasses();
        if (state.cursor >= state.targetText.length) {
          finishStation(false);
        }
      } else {
        // Guided Accuracy-First mode: hold cursor on target char & flash red briefly
        const curSpan = document.querySelector(`#ttTypingLines .tt-char[data-idx="${state.cursor}"]`);
        if (curSpan) {
          curSpan.classList.add("is-wrong-flash");
          setTimeout(() => curSpan.classList.remove("is-wrong-flash"), 260);
        }
      }
      updateLiveHud();
    }
  }

  function handleBackspace() {
    if (state.isComplete || state.cursor <= 0) return;
    state.cursor -= 1;
    state.typedChars.length = state.cursor;
    getAudio().playBackspace();
    flashKeyOnKeyboard("Backspace", false);
    refreshStageClasses();
    updateLiveHud();
  }

  async function finishStation(timedOut) {
    clearTimer();
    state.isComplete = true;
    state.finishedAt = Date.now();

    const m = computeCurrentMetrics();
    const lesson = state.lesson;
    const station = lesson.stations[state.stationIndex];
    const weekInfo = lesson.isCustom ? { goalWpm: 10 } : getCurriculum().getWeekInfo(lesson.week);
    const stars = computeStars(m.accuracy, m.wpm, weekInfo.goalWpm);
    const minutesSpent = Math.max(1, Math.round(m.elapsedSec / 60));

    state.dayStationResults[station.id] = {
      wpm: m.wpm,
      accuracy: m.accuracy,
      mistakes: m.mistakes,
      stars
    };

    const isLastStation = state.stationIndex >= lesson.stations.length - 1;
    if (isLastStation) {
      getAudio().playDayComplete();
    } else {
      getAudio().playStationComplete();
    }

    await persistProgress({
      dayKey: lesson.dayKey,
      wpm: m.wpm,
      accuracy: m.accuracy,
      mistakes: m.mistakes,
      minutes: minutesSpent,
      stars,
      stationsCompleted: [station.id],
      completed: isLastStation,
      keyStatsDelta: state.sessionKeyDelta
    });

    renderStationTabs();
    populateLessonSelectors();
    showCompletionPanel({ m, stars, isLastStation, timedOut, weekInfo });
  }

  function showCompletionPanel({ m, stars, isLastStation, timedOut, weekInfo }) {
    const panel = document.getElementById("ttCompletionPanel");
    if (!panel) return;
    panel.classList.remove("hidden");

    const titleEl = document.getElementById("ttCompleteTitle");
    const subEl = document.getElementById("ttCompleteSub");
    const wpmEl = document.getElementById("ttCompleteWpm");
    const accEl = document.getElementById("ttCompleteAcc");
    const errEl = document.getElementById("ttCompleteErr");
    const starsSlot = document.getElementById("ttCompleteStars");
    const habitBox = document.getElementById("ttHabitCheckBox");
    const nextBtn = document.getElementById("ttCompleteNextBtn");

    const station = state.lesson.stations[state.stationIndex];
    if (titleEl) {
      titleEl.textContent = isLastStation
        ? `${state.lesson.title} Complete!`
        : `${station.label} Cleared!`;
    }
    if (subEl) {
      if (timedOut) {
        subEl.textContent = "1-Minute Test time is up! Check your accuracy and celebrate your progress.";
      } else if (m.accuracy >= 95) {
        subEl.textContent = `Outstanding accuracy! Goal for Week ${state.lesson.week || 1}: ${weekInfo.goalWpm}+ WPM.`;
      } else {
        subEl.textContent = "Nice work! Remember: accuracy first, speed comes later. Retry anytime to aim for 95%+.";
      }
    }

    if (wpmEl) wpmEl.textContent = `${m.wpm} WPM`;
    if (accEl) accEl.textContent = `${m.accuracy}%`;
    if (errEl) errEl.textContent = String(m.mistakes);
    if (starsSlot) {
      starsSlot.innerHTML = "";
      starsSlot.appendChild(renderStarsSvg(stars, 5));
    }

    // Show Journal Habit Checkboxes on end-of-day completion
    if (habitBox) {
      habitBox.classList.toggle("hidden", !isLastStation || Boolean(state.lesson.isCustom));
      const saved = getActiveDays()[state.lesson.dayKey];
      const h = (saved && saved.habits) || { eyes: false, home: false, steady: false };
      ["eyes", "home", "steady"].forEach((key) => {
        const cb = document.getElementById(`ttHabit_${key}`);
        if (cb) cb.checked = Boolean(h[key]);
      });
    }

    if (nextBtn) {
      if (!isLastStation) {
        nextBtn.textContent = `Continue to ${state.lesson.stations[state.stationIndex + 1].label} →`;
      } else if (state.lesson.isCustom) {
        nextBtn.textContent = "Back to Curriculum →";
      } else {
        const cur = getCurriculum();
        const nextIdx = cur.getLessonIndex(state.lesson.dayKey) + 1;
        nextBtn.textContent =
          nextIdx < cur.LESSONS.length
            ? `Next Lesson: ${cur.LESSONS[nextIdx].dayKey} →`
            : "View Your Certificate! →";
      }
    }
  }

  async function saveHabitCheckboxes() {
    if (!state.lesson || state.lesson.isCustom) return;
    const habits = {
      eyes: Boolean(document.getElementById("ttHabit_eyes")?.checked),
      home: Boolean(document.getElementById("ttHabit_home")?.checked),
      steady: Boolean(document.getElementById("ttHabit_steady")?.checked)
    };
    const saved = getActiveDays()[state.lesson.dayKey];
    await persistProgress({
      dayKey: state.lesson.dayKey,
      wpm: saved ? saved.lastWpm || saved.bestWpm || 0 : 0,
      accuracy: saved ? saved.lastAccuracy || saved.bestAccuracy || 100 : 100,
      mistakes: saved ? saved.mistakes || 0 : 0,
      minutes: 0,
      stars: saved ? saved.stars || 0 : 0,
      habits,
      stationsCompleted: saved ? saved.stationsCompleted || [] : [],
      completed: isDayCompleted(saved)
    });
  }

  // --------------------------------------------------------------------------
  // VIEW 2: CURRICULUM ROADMAP (5 WEEKS x 6 DAYS)
  // --------------------------------------------------------------------------
  function renderCurriculumView() {
    const container = document.getElementById("ttCurriculumGrid");
    if (!container) return;
    container.innerHTML = "";

    const cur = getCurriculum();
    const days = getActiveDays();

    cur.WEEKS.forEach((week) => {
      const weekLessons = cur.LESSONS.filter((l) => l.week === week.week);
      const completedInWeek = weekLessons.filter((l) => isDayCompleted(days[l.dayKey])).length;

      const card = el("div", "p-5 rounded-2xl glass-card space-y-4");
      const header = el("div", "flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3");

      const left = el("div");
      left.appendChild(
        el("span", "badge-sky text-[10px] font-mono px-2 py-0.5 rounded uppercase font-semibold", `Week ${week.week} · ${week.difficulty}`)
      );
      left.appendChild(el("h4", "text-lg font-bold text-slate-900 dark:text-slate-100 mt-1.5", `${week.title} (${week.subtitle})`));
      left.appendChild(el("p", "text-xs text-slate-600 dark:text-slate-400 mt-0.5", week.summary));

      const right = el("div", "flex items-center gap-3 shrink-0");
      right.appendChild(
        el("span", "text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 text-sky-700 dark:text-sky-400", `Goal: ${week.goalWpm}+ WPM`)
      );
      right.appendChild(
        el("span", "text-xs font-mono text-slate-500 dark:text-slate-400", `${completedInWeek}/6 Done`)
      );

      header.append(left, right);
      card.appendChild(header);

      const grid = el("div", "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3");
      weekLessons.forEach((l) => {
        const rec = days[l.dayKey];
        const isDone = isDayCompleted(rec);
        const stationsDoneCount = rec && Array.isArray(rec.stationsCompleted) ? rec.stationsCompleted.length : 0;
        const isInProgress = !isDone && stationsDoneCount > 0;
        const isCurrent = state.lesson && state.lesson.dayKey === l.dayKey;

        const btn = el(
          "button",
          `btn-anim text-left p-3.5 rounded-xl border transition flex flex-col justify-between gap-2.5 ${
            isCurrent
              ? "bg-sky-600/10 border-sky-500"
              : isDone
                ? "bg-emerald-500/5 border-emerald-500/30 hover:border-emerald-500/60"
                : "bg-slate-50 dark:bg-midnight-900/80 border-slate-200 dark:border-slate-800 hover:border-sky-500/50"
          }`
        );
        btn.type = "button";

        const top = el("div", "flex items-center justify-between gap-2 w-full");
        top.appendChild(
          el("span", "text-[11px] font-mono font-semibold text-sky-700 dark:text-sky-400", `Day ${l.day}${l.isChampionDay ? " · Test" : ""}`)
        );
        if (isDone) {
          top.appendChild(renderStarsSvg(rec.stars || 0, 5));
        } else {
          top.appendChild(el("span", "text-[10px] font-mono text-slate-400", "Jump in →"));
        }

        const mid = el("div");
        mid.appendChild(el("div", "text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug", l.title));
        mid.appendChild(el("div", "text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5", l.focusKeys));

        const foot = el("div", "flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-200/70 dark:border-slate-800/80 w-full");
        foot.appendChild(el("span", "", rec ? `${rec.bestWpm} WPM · ${rec.bestAccuracy}%` : "3 stations"));
        foot.appendChild(
          el(
            "span",
            isDone
              ? "text-emerald-600 dark:text-emerald-400 font-semibold"
              : isInProgress
                ? "text-amber-600 dark:text-amber-400 font-semibold"
                : "",
            isDone ? "Completed" : isInProgress ? `${stationsDoneCount}/3 stations` : "Not started"
          )
        );

        btn.append(top, mid, foot);
        btn.addEventListener("click", () => {
          state.userSelectedLesson = true;
          loadLesson(l.dayKey, getResumeStationIndex(l.dayKey));
          switchTutorView("practice");
        });
        grid.appendChild(btn);
      });

      card.appendChild(grid);
      container.appendChild(card);
    });
  }

  // --------------------------------------------------------------------------
  // VIEW 3: PROGRESS REPORT & CERTIFICATE OF ACHIEVEMENT
  // --------------------------------------------------------------------------
  function renderReportView() {
    const cur = getCurriculum();
    const days = getActiveDays();
    const keyStats = getActiveKeyStats();

    const entries = Object.values(days);
    const completedEntries = entries.filter((d) => isDayCompleted(d));
    const completedCount = completedEntries.length;
    const totalStars = entries.reduce((sum, d) => sum + (d.stars || 0), 0);
    const avgWpm =
      entries.length > 0
        ? Math.round(entries.reduce((sum, d) => sum + (d.bestWpm || 0), 0) / entries.length)
        : 0;
    const avgAcc =
      entries.length > 0
        ? Math.round(entries.reduce((sum, d) => sum + (d.bestAccuracy || 0), 0) / entries.length)
        : 0;
    const bestWpm = entries.reduce((max, d) => Math.max(max, d.bestWpm || 0), 0);

    const setText = (id, val) => {
      const node = document.getElementById(id);
      if (node) node.textContent = String(val);
    };

    setText("ttRepCompleted", `${completedCount} / 30`);
    setText("ttRepAvgWpm", `${avgWpm} WPM`);
    setText("ttRepAvgAcc", `${avgAcc}%`);
    setText("ttRepStars", `${totalStars} / 150`);
    setText("ttRepStreak", `${getStreakDays()} day${getStreakDays() === 1 ? "" : "s"}`);
    setText("ttRepMinutes", `${getTotalMinutes()} min`);

    // Build 5-Week x 6-Day Progress Tracker Matrix (Exact Journal Format)
    const tbody = document.getElementById("ttProgressMatrixBody");
    if (tbody) {
      tbody.innerHTML = "";
      cur.WEEKS.forEach((week) => {
        const tr = document.createElement("tr");
        tr.className = "border-b border-slate-200 dark:border-slate-800";

        const weekTd = el("td", "py-3 px-3 font-semibold text-xs text-slate-900 dark:text-slate-100 whitespace-nowrap");
        weekTd.appendChild(el("div", "", `W${week.week} · ${week.title}`));
        weekTd.appendChild(el("div", "text-[10px] font-mono text-slate-500", `Goal: ${week.goalWpm}+ WPM`));
        tr.appendChild(weekTd);

        for (let d = 1; d <= 6; d += 1) {
          const dk = `W${week.week}-D${d}`;
          const rec = days[dk];
          const td = el("td", "py-2.5 px-2 text-center");
          const cellBtn = el(
            "button",
            `w-full px-2 py-1.5 rounded-lg border text-[11px] font-mono transition ${
              isDayCompleted(rec)
                ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                : rec
                  ? "bg-amber-500/10 border-amber-500/35 text-amber-700 dark:text-amber-300"
                  : "bg-slate-50 dark:bg-midnight-900 border-slate-200 dark:border-slate-800 text-slate-400 hover:border-sky-500/50"
            }`
          );
          cellBtn.type = "button";
          cellBtn.textContent = rec ? `${rec.bestWpm}w · ${rec.bestAccuracy}%` : "—";
          cellBtn.title = `Open ${dk}`;
          cellBtn.addEventListener("click", () => {
            state.userSelectedLesson = true;
            loadLesson(dk, getResumeStationIndex(dk));
            switchTutorView("practice");
          });
          td.appendChild(cellBtn);
          tr.appendChild(td);
        }

        const testRec = days[`W${week.week}-D6`];
        const testTd = el("td", "py-2.5 px-3 text-right font-mono text-xs whitespace-nowrap");
        if (testRec && testRec.bestWpm > 0) {
          const hitGoal = testRec.bestWpm >= week.goalWpm && testRec.bestAccuracy >= 90;
          testTd.appendChild(
            el(
              "span",
              hitGoal ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-sky-600 dark:text-sky-400 font-semibold",
              `${testRec.bestWpm} WPM (${testRec.bestAccuracy}%)`
            )
          );
        } else {
          testTd.appendChild(el("span", "text-slate-400", "Pending"));
        }
        tr.appendChild(testTd);
        tbody.appendChild(tr);
      });
    }

    // Weakest Keys Diagnostic
    const weakWrap = document.getElementById("ttWeakKeysContainer");
    const weakDrillBtn = document.getElementById("ttPracticeWeakKeysBtn");
    const weakList = Object.entries(keyStats)
      .filter(([ch, s]) => ch !== " " && s && (s.h + s.m) >= 3 && s.m > 0)
      .map(([ch, s]) => ({
        ch,
        hits: s.h,
        misses: s.m,
        errRate: Math.round((s.m / (s.h + s.m)) * 100)
      }))
      .sort((a, b) => b.errRate - a.errRate || b.misses - a.misses)
      .slice(0, 8);

    if (weakWrap) {
      weakWrap.innerHTML = "";
      if (weakList.length === 0) {
        weakWrap.appendChild(
          el("p", "text-xs text-slate-500 dark:text-slate-400", "Complete a few stations and we will highlight any keys that need extra practice.")
        );
      } else {
        weakList.forEach((item) => {
          const info = cur.CHAR_KEY_MAP[item.ch];
          const pill = el("div", "px-3 py-2 rounded-xl bg-slate-50 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5");
          const swatch = el("span", `tt-swatch tt-swatch-${info ? info.finger : "index"}`);
          const label = el("span", "font-mono font-bold text-sm text-slate-900 dark:text-slate-100", item.ch.toUpperCase());
          const stat = el("span", "text-[11px] font-mono text-rose-600 dark:text-rose-400", `${item.errRate}% miss (${item.misses})`);
          pill.append(swatch, label, stat);
          weakWrap.appendChild(pill);
        });
      }
    }

    if (weakDrillBtn) {
      weakDrillBtn.disabled = weakList.length === 0;
      weakDrillBtn.onclick = null;
      weakDrillBtn.dataset.weakChars = weakList.map((w) => w.ch).join("");
    }

    // Certificate of Achievement
    const nameInput = document.getElementById("ttCertNameInput");
    const certNameDisplay = document.getElementById("ttCertStudentName");
    const certDateDisplay = document.getElementById("ttCertDate");
    const certWpmDisplay = document.getElementById("ttCertWpm");
    const certProgressBadge = document.getElementById("ttCertProgressBadge");

    const studentName = getDisplayName();
    if (nameInput && nameInput.value !== studentName) {
      nameInput.value = studentName;
    }
    if (certNameDisplay) certNameDisplay.textContent = studentName;
    if (certDateDisplay) {
      certDateDisplay.textContent = new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric"
      });
    }
    if (certWpmDisplay) certWpmDisplay.textContent = `${bestWpm || avgWpm} WPM`;
    if (certProgressBadge) {
      certProgressBadge.textContent =
        completedCount >= 30
          ? "5-Week Adventure Completed (30/30)"
          : `In Progress · ${completedCount}/30 Days Completed`;
    }
  }

  // --------------------------------------------------------------------------
  // VIEW 4: GUIDE & GROWN-UP CORNER (All Journal Reference Sections)
  // --------------------------------------------------------------------------
  function renderGuideView() {
    const cur = getCurriculum();
    const postureGrid = document.getElementById("ttGuidePostureGrid");
    const homeRowStrip = document.getElementById("ttGuideHomePosition");
    const rulesList = document.getElementById("ttGuideGoldenRules");
    const routineGrid = document.getElementById("ttGuideRoutine");
    const grownUpList = document.getElementById("ttGuideGrownUp");

    if (postureGrid && postureGrid.children.length === 0) {
      cur.GUIDES.posture.forEach((item) => {
        const card = el("div", "p-4 rounded-xl bg-slate-50 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 space-y-1.5");
        card.appendChild(el("span", "text-[11px] font-mono font-bold text-sky-700 dark:text-sky-400", item.step));
        card.appendChild(el("h5", "text-sm font-bold text-slate-900 dark:text-slate-100", item.title));
        card.appendChild(el("p", "text-xs text-slate-600 dark:text-slate-400 leading-relaxed", item.text));
        postureGrid.appendChild(card);
      });
    }

    if (homeRowStrip && homeRowStrip.children.length === 0) {
      cur.GUIDES.homePosition.forEach((h) => {
        const box = el("div", "px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 text-center space-y-1");
        const kBadge = el("div", "font-mono text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-center gap-1.5");
        kBadge.appendChild(el("span", `tt-swatch tt-swatch-${h.group}`));
        kBadge.appendChild(el("span", "", h.key));
        box.appendChild(kBadge);
        box.appendChild(el("div", "text-[10px] font-mono text-slate-500 dark:text-slate-400", h.finger));
        homeRowStrip.appendChild(box);
      });
    }

    if (rulesList && rulesList.children.length === 0) {
      cur.GUIDES.goldenRules.forEach((rule, idx) => {
        const li = el("li", "flex items-start gap-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300");
        li.appendChild(el("span", "w-6 h-6 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-400 font-mono text-xs font-bold flex items-center justify-center shrink-0", String(idx + 1)));
        li.appendChild(el("span", "pt-0.5", rule));
        rulesList.appendChild(li);
      });
    }

    if (routineGrid && routineGrid.children.length === 0) {
      cur.GUIDES.routine.forEach((r) => {
        const card = el("div", "p-3.5 rounded-xl bg-slate-50 dark:bg-midnight-900 border border-slate-200 dark:border-slate-800 space-y-1");
        card.appendChild(el("span", "text-xs font-mono font-bold text-sky-700 dark:text-sky-400", r.mins));
        card.appendChild(el("div", "text-sm font-bold text-slate-900 dark:text-slate-100", r.label));
        card.appendChild(el("p", "text-xs text-slate-600 dark:text-slate-400", r.detail));
        routineGrid.appendChild(card);
      });
    }

    if (grownUpList && grownUpList.children.length === 0) {
      cur.GUIDES.grownUpCorner.forEach((tip) => {
        const li = el("li", "flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300");
        li.appendChild(el("span", "w-1.5 h-1.5 rounded-full bg-sky-500 mt-2 shrink-0"));
        li.appendChild(el("span", "", tip));
        grownUpList.appendChild(li);
      });
    }
  }

  // --------------------------------------------------------------------------
  // VIEW SWITCHING & EXTRAS HUB TOGGLE
  // --------------------------------------------------------------------------
  function switchTutorView(viewId) {
    state.activeView = viewId;
    document.querySelectorAll(".tt-view-pane").forEach((pane) => pane.classList.add("hidden"));
    const target = document.getElementById(`ttView-${viewId}`);
    if (target) target.classList.remove("hidden");

    document.querySelectorAll("[data-tt-view]").forEach((btn) => {
      const isMatch = btn.getAttribute("data-tt-view") === viewId;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-pressed", String(isMatch));
    });

    renderActiveView();
  }

  function renderActiveView() {
    if (state.activeView === "curriculum") renderCurriculumView();
    if (state.activeView === "report") renderReportView();
    if (state.activeView === "guide") renderGuideView();
  }

  function openTypingTutor(updateUrl = true) {
    const hub = document.getElementById("extrasHubView");
    const app = document.getElementById("typingTutorWorkspace");
    if (hub) hub.classList.add("hidden");
    if (app) app.classList.remove("hidden");
    state.isOpen = true;

    if (!state.initialized) {
      initBindings();
      state.initialized = true;
    }

    if (!state.lesson) {
      const pos = getNextRecommendedPosition();
      loadLesson(pos.dayKey, pos.stationIdx);
    }

    if (!state.authChecked) {
      checkSession();
    } else {
      applyPreferencesToUI();
      renderAccountBar();
      renderEntryGateIfNeeded();
    }

    if (updateUrl && global.history && global.history.pushState) {
      if (global.location.pathname !== "/extras/typing-tutor" || global.location.hash) {
        global.history.pushState(null, "", "/extras/typing-tutor");
      }
    }
    if (!state.baseTitle) state.baseTitle = document.title;
    document.title = "Super Typist – Free Typing Tutor | Saroj Parajuli";
  }

  function closeTypingTutor(updateUrl = true) {
    clearTimer();
    setFocusMode(false);
    const hub = document.getElementById("extrasHubView");
    const app = document.getElementById("typingTutorWorkspace");
    if (app) app.classList.add("hidden");
    if (hub) hub.classList.remove("hidden");
    state.isOpen = false;
    document.title = "Extras & Tools — Saroj Parajuli";
    if (updateUrl && global.history && global.history.pushState) {
      if (global.location.pathname !== "/extras" || global.location.hash) {
        global.history.pushState(null, "", "/extras");
      }
    }
  }

  function setFocusMode(enabled) {
    state.focusMode = Boolean(enabled);
    const app = document.getElementById("typingTutorWorkspace");
    const btn = document.getElementById("ttFocusModeBtn");
    document.body.classList.toggle("tt-body-focus", state.focusMode);
    if (app) app.classList.toggle("tt-focus-active", state.focusMode);
    if (btn) btn.textContent = state.focusMode ? "Focus Mode: On" : "Focus Mode: Off";
    document.body.style.overflow = state.focusMode ? "hidden" : "";
  }

  function openOptionsModal() {
    const modal = document.getElementById("ttOptionsModal");
    if (modal) modal.classList.remove("hidden");
  }

  function closeOptionsModal() {
    const modal = document.getElementById("ttOptionsModal");
    if (modal) modal.classList.add("hidden");
  }

  // --------------------------------------------------------------------------
  // AUTH MODAL (SIGN IN / SIGN UP / 6-DIGIT OTP VERIFY / PASSWORD RESET)
  // --------------------------------------------------------------------------
  function openAuthModal(tab = "signin") {
    const modal = document.getElementById("ttAuthModal");
    if (!modal) return;
    modal.classList.remove("hidden");
    switchAuthTab(tab);
  }

  function closeAuthModal() {
    const modal = document.getElementById("ttAuthModal");
    if (modal) modal.classList.add("hidden");
    setAuthMessage("", "info");
  }

  function switchAuthTab(tab) {
    state.pendingAuthTab = tab;
    setAuthMessage("", "info");

    ["signin", "signup", "verify", "reset"].forEach((t) => {
      const form = document.getElementById(`ttAuthForm-${t}`);
      if (form) form.classList.toggle("hidden", t !== tab);
    });

    document.querySelectorAll("[data-tt-auth-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-tt-auth-tab") === tab;
      btn.classList.toggle("bg-sky-600", active);
      btn.classList.toggle("text-white", active);
      btn.classList.toggle("text-slate-600", !active);
      btn.classList.toggle("dark:text-slate-300", !active);
    });

    const senderNote = document.getElementById("ttAuthSenderEmailNote");
    if (senderNote) {
      senderNote.textContent = state.fromEmail || "alert@sarojparajuli.com.np";
    }

    const verifyEmailInput = document.getElementById("ttVerifyEmailInput");
    if (tab === "verify" && verifyEmailInput && state.pendingVerifyEmail) {
      verifyEmailInput.value = state.pendingVerifyEmail;
    }
  }

  function setAuthMessage(msg, type = "info") {
    const box = document.getElementById("ttAuthStatusMsg");
    if (!box) return;
    if (!msg) {
      box.classList.add("hidden");
      box.textContent = "";
      return;
    }
    box.classList.remove("hidden");
    box.textContent = msg;
    box.className = `p-3 rounded-xl text-xs font-medium border ${
      type === "error"
        ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
        : type === "success"
          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
          : "bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300"
    }`;
  }

  function startResendCooldown(btn, seconds = 60) {
    if (!btn) return;
    clearInterval(state.resendTimer);
    let left = seconds;
    btn.disabled = true;
    btn.textContent = `Resend code (${left}s)`;
    state.resendTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(state.resendTimer);
        btn.disabled = false;
        btn.textContent = "Resend Code";
      } else {
        btn.textContent = `Resend code (${left}s)`;
      }
    }, 1000);
  }

  // --------------------------------------------------------------------------
  // EVENT BINDINGS (100% CSP Safe — Zero Inline Handlers)
  // --------------------------------------------------------------------------
  function isTypingCaptureAllowed(e) {
    if (!state.isOpen || state.activeView !== "practice" || state.isComplete) return false;
    const extrasSec = document.getElementById("section-extras");
    if (!extrasSec || extrasSec.classList.contains("hidden")) return false;
    const authModal = document.getElementById("ttAuthModal");
    if (authModal && !authModal.classList.contains("hidden")) return false;
    const optModal = document.getElementById("ttOptionsModal");
    if (optModal && !optModal.classList.contains("hidden")) return false;

    const active = document.activeElement;
    if (active && active.id !== "ttMobileInput") {
      const tag = active.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active.isContentEditable) {
        return false;
      }
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    return true;
  }

  function initBindings() {
    // Back to Extras, Options Modal & Focus Mode
    document.getElementById("ttBackToExtrasBtn")?.addEventListener("click", () => closeTypingTutor(true));
    document.getElementById("ttOptionsBtn")?.addEventListener("click", (e) => {
      e.currentTarget.blur();
      openOptionsModal();
    });
    document.getElementById("ttOptionsCloseBtn")?.addEventListener("click", closeOptionsModal);
    document.getElementById("ttOptionsDoneBtn")?.addEventListener("click", closeOptionsModal);
    document.getElementById("ttOptionsModal")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "ttOptionsModal") closeOptionsModal();
    });
    document.getElementById("ttFocusModeBtn")?.addEventListener("click", (e) => {
      e.currentTarget.blur();
      setFocusMode(!state.focusMode);
      closeOptionsModal();
    });

    // Continue in Guest Mode link inside Auth Modal
    document.getElementById("ttContinueGuestModalBtn")?.addEventListener("click", () => {
      state.guestStore.modeChosen = true;
      saveGuestStore(state.guestStore);
      closeAuthModal();
      showToast("Practicing in Guest Mode — progress saved on this device.");
    });

    // Account Bar buttons (Single Sign In / Sign Out)
    document.getElementById("ttOpenAuthBtn")?.addEventListener("click", (e) => {
      e.currentTarget.blur();
      openAuthModal("signin");
    });
    document.getElementById("ttLogoutBtn")?.addEventListener("click", async () => {
      await apiRequest("/api/typing-auth", {
        method: "POST",
        body: JSON.stringify({ action: "logout" })
      });
      state.authGeneration += 1;
      state.authenticated = false;
      state.user = null;
      state.cloudDays = {};
      state.cloudKeyStats = {};
      state.userSelectedLesson = false;
      applyPreferencesToUI();
      renderAccountBar();
      resumeToRecommendedLesson({ force: true });
      renderActiveView();
      showToast("Signed out safely. You can continue anytime in Guest Mode.");
    });

    // Sub-view navigation pills
    document.querySelectorAll("[data-tt-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchTutorView(btn.getAttribute("data-tt-view")));
    });

    // Week / Day Jump & Quick Difficulty Skip
    document.getElementById("ttWeekSelect")?.addEventListener("change", (e) => {
      state.userSelectedLesson = true;
      const wk = Number(e.target.value);
      loadLesson(`W${wk}-D1`, 0);
    });
    document.getElementById("ttDaySelect")?.addEventListener("change", (e) => {
      state.userSelectedLesson = true;
      loadLesson(e.target.value, getResumeStationIndex(e.target.value));
    });
    document.getElementById("ttPrevDayBtn")?.addEventListener("click", () => {
      const cur = getCurriculum();
      const idx = cur.getLessonIndex(state.lesson.dayKey);
      if (idx > 0) {
        state.userSelectedLesson = true;
        loadLesson(cur.LESSONS[idx - 1].dayKey, 0);
      }
    });
    document.getElementById("ttNextDayBtn")?.addEventListener("click", () => {
      const cur = getCurriculum();
      const idx = cur.getLessonIndex(state.lesson.dayKey);
      if (idx < cur.LESSONS.length - 1) {
        state.userSelectedLesson = true;
        loadLesson(cur.LESSONS[idx + 1].dayKey, 0);
      }
    });

    // Tutor Controls: Retry, Next Section, Sound, Mode, Keyboard, Hints, Tip
    document.getElementById("ttRetryStationBtn")?.addEventListener("click", (e) => {
      e.currentTarget.blur();
      loadStation(state.stationIndex);
      closeOptionsModal();
      showToast("Section reset — ready when you are!");
    });
    document.getElementById("ttSkipStationBtn")?.addEventListener("click", (e) => {
      e.currentTarget.blur();
      if (state.stationIndex < state.lesson.stations.length - 1) {
        loadStation(state.stationIndex + 1);
      } else {
        const cur = getCurriculum();
        const idx = cur.getLessonIndex(state.lesson.dayKey);
        if (idx < cur.LESSONS.length - 1) {
          loadLesson(cur.LESSONS[idx + 1].dayKey, 0);
        }
      }
    });

    document.getElementById("ttSoundModeSelect")?.addEventListener("change", (e) => {
      savePreferences({ soundMode: e.target.value });
      if (e.target.value !== "off") getAudio().playKey("f");
      e.currentTarget.blur();
    });

    document.getElementById("ttStrictModeBtn")?.addEventListener("click", (e) => {
      e.currentTarget.blur();
      const next = !getActivePrefs().strictMode;
      savePreferences({ strictMode: next });
      loadStation(state.stationIndex);
    });

    document.getElementById("ttToggleKeyboardBtn")?.addEventListener("click", (e) => {
      e.currentTarget.blur();
      savePreferences({ showKeyboard: !getActivePrefs().showKeyboard });
    });

    document.getElementById("ttToggleHintsBtn")?.addEventListener("click", (e) => {
      e.currentTarget.blur();
      savePreferences({ showFingerHints: !getActivePrefs().showFingerHints });
      highlightTargetKeyOnKeyboard();
    });

    document.getElementById("ttToggleTipBtn")?.addEventListener("click", (e) => {
      e.currentTarget.blur();
      const curTip = getActivePrefs().showTip !== false;
      savePreferences({ showTip: !curTip });
    });

    // Completion panel buttons
    document.getElementById("ttCompleteRetryBtn")?.addEventListener("click", () => {
      loadStation(state.stationIndex);
    });
    document.getElementById("ttCompleteNextBtn")?.addEventListener("click", async () => {
      await saveHabitCheckboxes();
      const isLast = state.stationIndex >= state.lesson.stations.length - 1;
      if (!isLast) {
        loadStation(state.stationIndex + 1);
        return;
      }
      if (state.lesson.isCustom) {
        switchTutorView("curriculum");
        return;
      }
      const cur = getCurriculum();
      const nextIdx = cur.getLessonIndex(state.lesson.dayKey) + 1;
      if (nextIdx < cur.LESSONS.length) {
        loadLesson(cur.LESSONS[nextIdx].dayKey, 0);
      } else {
        switchTutorView("report");
      }
    });

    ["eyes", "home", "steady"].forEach((k) => {
      document.getElementById(`ttHabit_${k}`)?.addEventListener("change", saveHabitCheckboxes);
    });

    // Stage click focuses mobile input
    const stage = document.getElementById("ttStage");
    const mobileInput = document.getElementById("ttMobileInput");
    if (stage && mobileInput) {
      stage.addEventListener("click", () => {
        stage.classList.add("is-focused");
        mobileInput.focus({ preventScroll: true });
      });
      mobileInput.addEventListener("blur", () => stage.classList.remove("is-focused"));
      mobileInput.addEventListener("input", (e) => {
        const val = e.target.value;
        if (val) {
          for (let i = 0; i < val.length; i += 1) {
            handleTypedInput(val[i], null);
          }
          e.target.value = "";
        }
      });
    }

    // Global scoped keyboard listener
    document.addEventListener("keydown", (e) => {
      // Escape closes Options or Auth modal cleanly before typing capture
      if (e.key === "Escape") {
        const optModal = document.getElementById("ttOptionsModal");
        if (optModal && !optModal.classList.contains("hidden")) {
          e.preventDefault();
          closeOptionsModal();
          return;
        }
        const authModal = document.getElementById("ttAuthModal");
        if (authModal && !authModal.classList.contains("hidden")) {
          e.preventDefault();
          closeAuthModal();
          return;
        }
      }

      if (!isTypingCaptureAllowed(e)) {
        // Allow Enter to advance when completion panel is open
        if (state.isOpen && state.activeView === "practice" && state.isComplete && e.key === "Enter") {
          const modal = document.getElementById("ttAuthModal");
          if (!modal || modal.classList.contains("hidden")) {
            const active = document.activeElement;
            if (!active || active.tagName !== "INPUT") {
              e.preventDefault();
              document.getElementById("ttCompleteNextBtn")?.click();
            }
          }
        }
        return;
      }

      // Skip handling if mobileInput is capturing characters directly on mobile virtual keyboard
      if (e.key === "Unidentified") return;

      if (e.key === "Escape") {
        e.preventDefault();
        loadStation(state.stationIndex);
        return;
      }

      if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
        return;
      }

      if (e.key.length === 1) {
        e.preventDefault();
        handleTypedInput(e.key, e.code);
      }
    });

    // Weak Keys Practice Launcher
    document.getElementById("ttPracticeWeakKeysBtn")?.addEventListener("click", (e) => {
      const chars = (e.currentTarget.dataset.weakChars || "").split("").filter(Boolean);
      if (chars.length === 0) return;
      state.userSelectedLesson = true;
      const customLesson = getCurriculum().buildWeakKeysLesson(chars);
      loadLesson(customLesson, 0);
      switchTutorView("practice");
      showToast(`Weak Keys Drill ready for: ${chars.join(", ").toUpperCase()}`);
    });

    // Certificate Name live update & Printing
    document.getElementById("ttCertNameSaveBtn")?.addEventListener("click", async () => {
      const input = document.getElementById("ttCertNameInput");
      const cleanName = (input ? input.value : "").trim().slice(0, 80);
      if (!cleanName) return;
      if (state.authenticated) {
        const res = await apiRequest("/api/typing-progress", {
          method: "POST",
          body: JSON.stringify({ action: "update_profile", displayName: cleanName })
        });
        if (res.ok && res.data && res.data.user) {
          state.user = { ...state.user, displayName: res.data.user.displayName };
          renderAccountBar();
        }
      } else {
        state.guestStore.guestName = cleanName;
        saveGuestStore(state.guestStore);
      }
      renderReportView();
      showToast("Certificate name updated.");
    });

    function triggerCleanPrint(target) {
      document.body.setAttribute("data-print-target", target);
      setTimeout(() => {
        global.print();
        setTimeout(() => document.body.removeAttribute("data-print-target"), 400);
      }, 60);
    }

    document.getElementById("ttPrintReportBtn")?.addEventListener("click", () => triggerCleanPrint("report"));
    document.getElementById("ttPrintCertBtn")?.addEventListener("click", () => triggerCleanPrint("certificate"));

    // Auth Modal Close & Tabs
    document.getElementById("ttAuthCloseBtn")?.addEventListener("click", closeAuthModal);
    document.getElementById("ttAuthModal")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "ttAuthModal") closeAuthModal();
    });
    document.querySelectorAll("[data-tt-auth-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchAuthTab(btn.getAttribute("data-tt-auth-tab")));
    });
    document.getElementById("ttForgotPwLink")?.addEventListener("click", () => switchAuthTab("reset"));
    document.getElementById("ttBackToSignInLink")?.addEventListener("click", () => switchAuthTab("signin"));

    // Auth Form 1: Sign In with Email + Password
    document.getElementById("ttAuthForm-signin")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("ttSignInEmail").value.trim();
      const password = document.getElementById("ttSignInPassword").value;
      const btn = document.getElementById("ttSignInSubmitBtn");
      btn.disabled = true;
      setAuthMessage("Signing in...", "info");

      const res = await apiRequest("/api/typing-auth", {
        method: "POST",
        body: JSON.stringify({ action: "login", email, password })
      });
      btn.disabled = false;

      if (res.ok && res.data.authenticated) {
        const pos = await applyAuthenticatedSession({
          user: res.data.user,
          days: res.data.days,
          keyStats: res.data.keyStats,
          syncGuest: true,
          forceResume: true
        });
        closeAuthModal();
        const completedCount = Object.values(getActiveDays()).filter((d) => isDayCompleted(d)).length;
        showToast(
          completedCount > 0
            ? `Welcome back, ${state.user.displayName}! Resuming ${pos.dayKey} · Station ${pos.stationIdx + 1} (${completedCount}/30 completed).`
            : `Welcome back, ${state.user.displayName}!`
        );
        return;
      }

      if (res.data && res.data.needsVerification) {
        state.pendingVerifyEmail = res.data.email || email;
        switchAuthTab("verify");
        setAuthMessage(res.data.error, "info");
        return;
      }

      setAuthMessage((res.data && res.data.error) || "Could not sign in. Please check your credentials.", "error");
    });

    // Auth Form 2: Sign Up (Sends 6-digit verification code from alert@sarojparajuli.com.np)
    document.getElementById("ttAuthForm-signup")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const displayName = document.getElementById("ttSignUpName").value.trim();
      const email = document.getElementById("ttSignUpEmail").value.trim();
      const password = document.getElementById("ttSignUpPassword").value;
      const btn = document.getElementById("ttSignUpSubmitBtn");
      btn.disabled = true;
      setAuthMessage("Sending 6-digit verification code...", "info");

      const res = await apiRequest("/api/typing-auth", {
        method: "POST",
        body: JSON.stringify({ action: "signup", displayName, email, password })
      });
      btn.disabled = false;

      if (res.ok && res.data.needsVerification) {
        state.pendingVerifyEmail = res.data.email || email;
        switchAuthTab("verify");
        setAuthMessage(res.data.message, "success");
        startResendCooldown(document.getElementById("ttResendCodeBtn"), 60);
        return;
      }

      setAuthMessage((res.data && res.data.error) || "Unable to start signup.", "error");
    });

    // Auth Form 3: Verify 6-Digit Email Code
    document.getElementById("ttAuthForm-verify")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("ttVerifyEmailInput").value.trim();
      const code = document.getElementById("ttVerifyCodeInput").value.trim();
      const btn = document.getElementById("ttVerifySubmitBtn");
      btn.disabled = true;
      setAuthMessage("Verifying code...", "info");

      const res = await apiRequest("/api/typing-auth", {
        method: "POST",
        body: JSON.stringify({ action: "verify", email, code })
      });
      btn.disabled = false;

      if (res.ok && res.data.authenticated) {
        await applyAuthenticatedSession({
          user: res.data.user,
          days: res.data.days,
          keyStats: res.data.keyStats,
          syncGuest: true,
          forceResume: true
        });
        closeAuthModal();
        showToast("Email verified! Your progress is now safely synced.");
        return;
      }

      setAuthMessage((res.data && res.data.error) || "Invalid verification code.", "error");
    });

    document.getElementById("ttResendCodeBtn")?.addEventListener("click", async (e) => {
      const email = document.getElementById("ttVerifyEmailInput").value.trim() || state.pendingVerifyEmail;
      if (!email) {
        setAuthMessage("Please enter your email address first.", "error");
        return;
      }
      const btn = e.currentTarget;
      btn.disabled = true;
      const res = await apiRequest("/api/typing-auth", {
        method: "POST",
        body: JSON.stringify({ action: "resend", email, purpose: "signup" })
      });
      if (res.ok) {
        setAuthMessage(res.data.message, "success");
        startResendCooldown(btn, 60);
      } else {
        btn.disabled = false;
        setAuthMessage((res.data && res.data.error) || "Could not resend code.", "error");
      }
    });

    // Auth Form 4: Password Reset via 6-Digit Code
    document.getElementById("ttSendResetCodeBtn")?.addEventListener("click", async (e) => {
      const email = document.getElementById("ttResetEmailInput").value.trim();
      if (!email) {
        setAuthMessage("Enter your account email first.", "error");
        return;
      }
      const btn = e.currentTarget;
      btn.disabled = true;
      const res = await apiRequest("/api/typing-auth", {
        method: "POST",
        body: JSON.stringify({ action: "request_reset", email })
      });
      if (res.ok) {
        setAuthMessage(res.data.message, "success");
        startResendCooldown(btn, 60);
      } else {
        btn.disabled = false;
        setAuthMessage((res.data && res.data.error) || "Could not send reset code.", "error");
      }
    });

    document.getElementById("ttAuthForm-reset")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("ttResetEmailInput").value.trim();
      const code = document.getElementById("ttResetCodeInput").value.trim();
      const newPassword = document.getElementById("ttResetPasswordInput").value;
      const btn = document.getElementById("ttResetSubmitBtn");
      btn.disabled = true;

      const res = await apiRequest("/api/typing-auth", {
        method: "POST",
        body: JSON.stringify({ action: "reset_password", email, code, newPassword })
      });
      btn.disabled = false;

      if (res.ok && res.data.authenticated) {
        const pos = await applyAuthenticatedSession({
          user: res.data.user,
          days: res.data.days,
          keyStats: res.data.keyStats,
          syncGuest: true,
          forceResume: true
        });
        closeAuthModal();
        const completedCount = Object.values(getActiveDays()).filter((d) => isDayCompleted(d)).length;
        showToast(
          completedCount > 0
            ? `Password updated! Resuming ${pos.dayKey} · Station ${pos.stationIdx + 1} (${completedCount}/30 completed).`
            : "Password updated and signed in!"
        );
        return;
      }

      setAuthMessage((res.data && res.data.error) || "Unable to reset password.", "error");
    });
  }

  // Wire Extras Hub "Typing Tutor" launcher button on DOM ready
  document.addEventListener("DOMContentLoaded", () => {
    const launchBtn = document.getElementById("launchTypingTutorBtn");
    if (launchBtn) {
      launchBtn.addEventListener("click", () => openTypingTutor(true));
    }
  });

  global.SuperTypistApp = {
    open: openTypingTutor,
    close: closeTypingTutor,
    exitFocus: () => setFocusMode(false),
    isOpen: () => state.isOpen
  };
})(window);
