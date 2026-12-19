// Pure attendance calculations. No browser or database code, so they can be unit tested.
export const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

export function countStatuses(days, records, studentId) {
  const c = { P: 0, A: 0, L: 0, E: 0 };
  for (const d of days) { const k = records[d] && records[d][studentId]; if (k) c[k]++; }
  return c;
}

// (present + late) / (present + late + absent). Excused days are left out. null when nothing counts.
export function attendanceRate(c) {
  const t = c.P + c.L + c.A;
  return t ? Math.round((c.P + c.L) / t * 100) : null;
}

// Longest run of consecutive recorded days marked absent. Any other status, or no mark, ends the run.
export function longestAbsentStreak(days, records, studentId) {
  let best = 0, run = 0;
  for (const d of [...days].sort()) {
    if (records[d] && records[d][studentId] === "A") { run++; best = Math.max(best, run); } else run = 0;
  }
  return best;
}

// Dates (oldest first) with at least one mark for these students, on or after `from` (YYYY-MM-DD, optional).
export function recordedDays(records, studentIds, from) {
  return Object.keys(records)
    .filter(d => (!from || d >= from) && studentIds.some(id => records[d][id]))
    .sort();
}

// Start date for a report range: week (Monday), month, term (last 90 days) or all (null).
export function rangeStart(range, today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (range === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  else if (range === "month") d.setDate(1);
  else if (range === "term") d.setDate(d.getDate() - 89);
  else return null;
  return ymd(d);
}

// Students under the threshold rate, or with a run of absences, in the given days.
export function needsAttention(days, records, students, threshold = 80, streak = 3) {
  return students.map(s => {
    const rate = attendanceRate(countStatuses(days, records, s.id));
    const run = longestAbsentStreak(days, records, s.id);
    const reasons = [];
    if (rate !== null && rate < threshold) reasons.push(rate + "% attendance");
    if (run >= streak) reasons.push(run + " absences in a row");
    return { student: s, rate, streak: run, reasons };
  }).filter(x => x.reasons.length);
}
