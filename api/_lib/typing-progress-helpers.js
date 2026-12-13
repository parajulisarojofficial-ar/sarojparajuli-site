/**
 * ============================================================================
 * Super Typist — Shared Progress Formatting & Query Helpers
 * ============================================================================
 */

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

module.exports = {
  formatDayRow,
  fetchFullProgress
};
