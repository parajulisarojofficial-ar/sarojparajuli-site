/**
 * ============================================================================
 * Super Typist — Authenticated Progress & Telemetry API
 * Endpoint: /api/typing-progress
 * Strictly gated by HttpOnly session cookie (typing_sessions).
 * ============================================================================
 */

const {
  DAY_KEY_REGEX,
  getServiceSupabase,
  getHmacSecret,
  applySecurityHeaders,
  verifyMutationOrigin,
  sanitizeText,
  getAuthenticatedUser,
  checkRateLimit,
  parseJsonBody
} = require('./_lib/typing-security');

const VALID_SOUND_MODES = new Set(['soft', 'mechanical', 'off']);

function clampInt(val, min, max, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeHabits(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  return {
    eyes: Boolean(obj.eyes),
    home: Boolean(obj.home),
    steady: Boolean(obj.steady)
  };
}

function sanitizeStations(raw) {
  if (!Array.isArray(raw)) return [];
  const valid = new Set();
  raw.forEach((s) => {
    const n = Number(s);
    if (n === 1 || n === 2 || n === 3) valid.add(n);
  });
  return Array.from(valid).sort((a, b) => a - b);
}

function sanitizePreferences(raw, existing = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = { ...(existing && typeof existing === 'object' ? existing : {}) };
  if (typeof src.soundMode === 'string' && VALID_SOUND_MODES.has(src.soundMode)) {
    merged.soundMode = src.soundMode;
  }
  if (typeof src.strictMode === 'boolean') merged.strictMode = src.strictMode;
  if (typeof src.showKeyboard === 'boolean') merged.showKeyboard = src.showKeyboard;
  if (typeof src.showFingerHints === 'boolean') merged.showFingerHints = src.showFingerHints;
  if (typeof src.showTip === 'boolean') merged.showTip = src.showTip;
  return merged;
}

function mergeKeyStats(existing, delta) {
  const out = {};
  if (existing && typeof existing === 'object') {
    for (const [k, v] of Object.entries(existing)) {
      if (typeof k === 'string' && k.length === 1 && v && typeof v === 'object') {
        out[k] = {
          h: clampInt(v.h, 0, 1000000, 0),
          m: clampInt(v.m, 0, 1000000, 0)
        };
      }
    }
  }
  if (delta && typeof delta === 'object') {
    let addedKeys = 0;
    for (const [k, v] of Object.entries(delta)) {
      if (addedKeys >= 80) break;
      if (typeof k !== 'string' || k.length !== 1 || !v || typeof v !== 'object') continue;
      // Only allow printable ASCII characters
      const code = k.charCodeAt(0);
      if (code < 32 || code > 126) continue;
      addedKeys += 1;
      const hits = clampInt(v.h, 0, 5000, 0);
      const misses = clampInt(v.m, 0, 5000, 0);
      if (!out[k]) {
        out[k] = { h: hits, m: misses };
      } else {
        out[k] = {
          h: Math.min(1000000, out[k].h + hits),
          m: Math.min(1000000, out[k].m + misses)
        };
      }
    }
  }
  return out;
}

function computeNextStreak(lastDateStr, currentStreak) {
  const today = new Date().toISOString().slice(0, 10);
  if (!lastDateStr) {
    return { streakDays: 1, lastPracticeDate: today };
  }
  if (lastDateStr === today) {
    return { streakDays: Math.max(1, currentStreak || 1), lastPracticeDate: today };
  }
  const prevMs = Date.parse(lastDateStr + 'T00:00:00Z');
  const todayMs = Date.parse(today + 'T00:00:00Z');
  const diffDays = Math.round((todayMs - prevMs) / (24 * 60 * 60 * 1000));
  if (diffDays === 1) {
    return { streakDays: (currentStreak || 0) + 1, lastPracticeDate: today };
  }
  return { streakDays: 1, lastPracticeDate: today };
}

function formatDayRow(row) {
  return {
    dayKey: row.day_key,
    weekNum: row.week_num,
    dayNum: row.day_num,
    bestWpm: row.best_wpm,
    bestAccuracy: row.best_accuracy,
    lastWpm: row.last_wpm,
    lastAccuracy: row.last_accuracy,
    mistakes: row.mistakes,
    minutes: row.minutes_practiced,
    stars: row.stars,
    habits: row.habits || { eyes: false, home: false, steady: false },
    stationsCompleted: Array.isArray(row.stations_completed) ? row.stations_completed : [],
    attemptsCount: row.attempts_count || 1,
    completedAt: row.completed_at,
    updatedAt: row.updated_at
  };
}

async function fetchFullProgress(supabase, user) {
  const { data: rows, error } = await supabase
    .from('typing_progress')
    .select('*')
    .eq('user_id', user.id)
    .order('week_num', { ascending: true })
    .order('day_num', { ascending: true });

  if (error) throw error;

  const daysMap = {};
  (rows || []).forEach((row) => {
    daysMap[row.day_key] = formatDayRow(row);
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      preferences: user.preferences || {},
      totalMinutes: user.total_minutes || 0,
      streakDays: user.streak_days || 0,
      lastPracticeDate: user.last_practice_date || null,
      createdAt: user.created_at
    },
    days: daysMap,
    keyStats: user.key_stats || {}
  };
}

async function upsertDayEntry(supabase, userId, entry) {
  const dayKey = String(entry.dayKey || '').trim().toUpperCase();
  const match = DAY_KEY_REGEX.exec(dayKey);
  if (!match) {
    throw new Error('Invalid lesson dayKey format (expected W1-D1 through W5-D6).');
  }

  const weekNum = Number(match[1]);
  const dayNum = Number(match[2]);
  const wpm = clampInt(entry.wpm ?? entry.bestWpm, 0, 300, 0);
  const accuracy = clampInt(entry.accuracy ?? entry.bestAccuracy, 0, 100, 0);
  const mistakes = clampInt(entry.mistakes, 0, 10000, 0);
  const minutesAdded = clampInt(entry.minutes ?? entry.minutesAdded, 0, 120, 0);
  const stars = clampInt(entry.stars, 0, 5, 0);
  const habits = sanitizeHabits(entry.habits);
  const stations = sanitizeStations(entry.stationsCompleted);
  const isCompleted = Boolean(entry.completed) || stations.length >= 3;

  const { data: existing } = await supabase
    .from('typing_progress')
    .select('*')
    .eq('user_id', userId)
    .eq('day_key', dayKey)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  const mergedStations = sanitizeStations([
    ...(existing && Array.isArray(existing.stations_completed) ? existing.stations_completed : []),
    ...stations
  ]);

  const mergedHabits = {
    eyes: Boolean((existing && existing.habits && existing.habits.eyes) || habits.eyes),
    home: Boolean((existing && existing.habits && existing.habits.home) || habits.home),
    steady: Boolean((existing && existing.habits && existing.habits.steady) || habits.steady)
  };

  const payload = {
    user_id: userId,
    day_key: dayKey,
    week_num: weekNum,
    day_num: dayNum,
    best_wpm: existing ? Math.max(existing.best_wpm, wpm) : wpm,
    best_accuracy: existing ? Math.max(existing.best_accuracy, accuracy) : accuracy,
    last_wpm: wpm,
    last_accuracy: accuracy,
    mistakes: existing ? Math.min(existing.mistakes, mistakes) : mistakes,
    minutes_practiced: existing
      ? Math.min(10000, existing.minutes_practiced + minutesAdded)
      : minutesAdded,
    stars: existing ? Math.max(existing.stars, stars) : stars,
    habits: mergedHabits,
    stations_completed: mergedStations,
    attempts_count: existing ? existing.attempts_count + 1 : 1,
    completed_at:
      (existing && existing.completed_at) ||
      (isCompleted || mergedStations.length >= 3 ? nowIso : null),
    updated_at: nowIso
  };

  const { data: saved, error } = await supabase
    .from('typing_progress')
    .upsert(payload, { onConflict: 'user_id,day_key' })
    .select('*')
    .single();

  if (error) throw error;
  return { saved, minutesAdded };
}

module.exports = async (req, res) => {
  applySecurityHeaders(req, res, 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const supabase = getServiceSupabase();
  if (!supabase || !getHmacSecret()) {
    return res.status(503).json({ error: 'Progress sync service unavailable.' });
  }

  const auth = await getAuthenticatedUser(supabase, req);
  if (!auth) {
    return res.status(401).json({ error: 'Please sign in to access cloud typing progress.' });
  }

  if (req.method === 'GET') {
    try {
      const data = await fetchFullProgress(supabase, auth.user);
      return res.status(200).json({ success: true, ...data });
    } catch (err) {
      console.error('[api/typing-progress GET]', err.message);
      return res.status(500).json({ error: 'Unable to load typing progress.' });
    }
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (!verifyMutationOrigin(req)) {
    return res.status(403).json({ error: 'Forbidden origin.' });
  }

  const limit = await checkRateLimit(supabase, `progress:user:${auth.user.id}`, 120, 900);
  if (!limit.allowed) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please pause briefly before saving again.' });
  }

  const body = parseJsonBody(req);
  const action = String(body.action || 'save_day').trim().toLowerCase();

  try {
    // 1. Save single day/station result
    if (action === 'save_day') {
      const { saved, minutesAdded } = await upsertDayEntry(supabase, auth.user.id, body);
      const mergedKeys = mergeKeyStats(auth.user.key_stats, body.keyStatsDelta);
      const streak = computeNextStreak(auth.user.last_practice_date, auth.user.streak_days);

      const { data: updatedUser, error: uErr } = await supabase
        .from('typing_users')
        .update({
          key_stats: mergedKeys,
          total_minutes: (auth.user.total_minutes || 0) + minutesAdded,
          streak_days: streak.streakDays,
          last_practice_date: streak.lastPracticeDate,
          updated_at: new Date().toISOString()
        })
        .eq('id', auth.user.id)
        .select('id, email, display_name, preferences, key_stats, total_minutes, streak_days, last_practice_date, created_at')
        .single();

      if (uErr) throw uErr;

      return res.status(200).json({
        success: true,
        day: formatDayRow(saved),
        keyStats: updatedUser.key_stats || {},
        totalMinutes: updatedUser.total_minutes || 0,
        streakDays: updatedUser.streak_days || 0
      });
    }

    // 2. Sync guest localStorage progress into verified account
    if (action === 'sync_guest') {
      const guestDays = body.days && typeof body.days === 'object' ? Object.values(body.days) : [];
      const capped = guestDays.slice(0, 30);
      let totalMinutesAdded = 0;

      for (const entry of capped) {
        if (!entry || !DAY_KEY_REGEX.test(String(entry.dayKey || '').toUpperCase())) continue;
        const { minutesAdded } = await upsertDayEntry(supabase, auth.user.id, {
          ...entry,
          minutes: clampInt(entry.minutes, 0, 60, 0)
        });
        totalMinutesAdded += minutesAdded;
      }

      const mergedKeys = mergeKeyStats(auth.user.key_stats, body.keyStats);
      const mergedPrefs = sanitizePreferences(body.preferences, auth.user.preferences);
      const streak = capped.length > 0
        ? computeNextStreak(auth.user.last_practice_date, auth.user.streak_days)
        : { streakDays: auth.user.streak_days || 0, lastPracticeDate: auth.user.last_practice_date };

      const { data: updatedUser, error: uErr } = await supabase
        .from('typing_users')
        .update({
          key_stats: mergedKeys,
          preferences: mergedPrefs,
          total_minutes: (auth.user.total_minutes || 0) + totalMinutesAdded,
          streak_days: streak.streakDays,
          last_practice_date: streak.lastPracticeDate,
          updated_at: new Date().toISOString()
        })
        .eq('id', auth.user.id)
        .select('id, email, display_name, preferences, key_stats, total_minutes, streak_days, last_practice_date, created_at')
        .single();

      if (uErr) throw uErr;
      const full = await fetchFullProgress(supabase, updatedUser);
      return res.status(200).json({ success: true, syncedCount: capped.length, ...full });
    }

    // 3. Update display name or preferences
    if (action === 'update_profile') {
      const patch = { updated_at: new Date().toISOString() };
      if (typeof body.displayName === 'string') {
        const cleanName = sanitizeText(body.displayName, 80);
        if (cleanName.length < 1) {
          return res.status(400).json({ error: 'Name cannot be empty.' });
        }
        patch.display_name = cleanName;
      }
      if (body.preferences && typeof body.preferences === 'object') {
        patch.preferences = sanitizePreferences(body.preferences, auth.user.preferences);
      }

      const { data: updatedUser, error: uErr } = await supabase
        .from('typing_users')
        .update(patch)
        .eq('id', auth.user.id)
        .select('id, email, display_name, preferences, key_stats, total_minutes, streak_days, last_practice_date, created_at')
        .single();

      if (uErr) throw uErr;
      return res.status(200).json({
        success: true,
        user: {
          id: updatedUser.id,
          email: updatedUser.email,
          displayName: updatedUser.display_name,
          preferences: updatedUser.preferences || {},
          totalMinutes: updatedUser.total_minutes || 0,
          streakDays: updatedUser.streak_days || 0
        }
      });
    }

    // 4. Confirmed progress reset
    if (action === 'reset_progress') {
      if (body.confirm !== 'RESET') {
        return res.status(400).json({ error: 'Confirmation required to reset progress.' });
      }
      await supabase.from('typing_progress').delete().eq('user_id', auth.user.id);
      await supabase
        .from('typing_users')
        .update({
          key_stats: {},
          total_minutes: 0,
          streak_days: 0,
          last_practice_date: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', auth.user.id);

      return res.status(200).json({ success: true, days: {}, keyStats: {} });
    }

    return res.status(400).json({ error: 'Unknown progress action.' });
  } catch (err) {
    console.error('[api/typing-progress POST]', err.message);
    return res.status(500).json({ error: 'Unable to save progress right now.' });
  }
};
