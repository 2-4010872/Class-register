import test from "node:test";
import assert from "node:assert/strict";
import { countStatuses, attendanceRate, longestAbsentStreak, recordedDays, rangeStart, needsAttention } from "../js/stats.js";

const records = {
  "2026-12-14": { a: "P", b: "A", c: "E" },
  "2026-12-15": { a: "L", b: "A", c: "P" },
  "2026-12-16": { a: "A", b: "A", c: "P" },
  "2026-12-17": { a: "P", b: "P" }
};
const days = Object.keys(records);

test("counts each status for a student", () => {
  assert.deepEqual(countStatuses(days, records, "a"), { P: 2, A: 1, L: 1, E: 0 });
});

test("rate counts present and late as attended", () => {
  assert.equal(attendanceRate({ P: 2, A: 1, L: 1, E: 0 }), 75);
});

test("excused days are left out of the rate", () => {
  assert.equal(attendanceRate({ P: 3, A: 0, L: 0, E: 5 }), 100);
});

test("rate is null when nothing counts, and rounds to a whole number", () => {
  assert.equal(attendanceRate({ P: 0, A: 0, L: 0, E: 2 }), null);
  assert.equal(attendanceRate({ P: 2, A: 1, L: 0, E: 0 }), 67);
});

test("longest absent streak", () => {
  assert.equal(longestAbsentStreak(days, records, "b"), 3);
  assert.equal(longestAbsentStreak(days, records, "a"), 1);
});

test("an unmarked day ends an absence streak", () => {
  const r = { "2026-12-01": { a: "A" }, "2026-12-02": { b: "P" }, "2026-12-03": { a: "A" } };
  assert.equal(longestAbsentStreak(Object.keys(r), r, "a"), 1);
});

test("recordedDays filters by start date and student", () => {
  assert.deepEqual(recordedDays(records, ["a"], "2026-12-16"), ["2026-12-16", "2026-12-17"]);
  assert.deepEqual(recordedDays(records, ["zzz"]), []);
});

test("range start dates", () => {
  const sat = new Date(2026, 11, 19);
  assert.equal(rangeStart("week", sat), "2026-12-14");
  assert.equal(rangeStart("month", sat), "2026-12-01");
  assert.equal(rangeStart("term", sat), "2026-09-21");
  assert.equal(rangeStart("all", sat), null);
});

test("needs attention flags low rate and absence runs", () => {
  const students = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const out = needsAttention(days, records, students);
  assert.deepEqual(out.map(x => x.student.id), ["a", "b"]);
  assert.deepEqual(out[0].reasons, ["75% attendance"]);
  assert.deepEqual(out[1].reasons, ["25% attendance", "3 absences in a row"]);
});

test("a student at or above the threshold with no streak is not flagged", () => {
  assert.equal(needsAttention(days, records, [{ id: "c" }]).length, 0);
});
