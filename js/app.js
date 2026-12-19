// UI: renders the screens and handles taps. Data lives in data.js, calculations in stats.js.
import * as A from "./data.js";
import { countStatuses, attendanceRate, longestAbsentStreak, recordedDays, rangeStart, needsAttention, ymd } from "./stats.js";

const $ = i => document.getElementById(i);
const esc = t => { const d = document.createElement("div"); d.textContent = t; return d.innerHTML.replace(/"/g, "&quot;"); };
const byName = (a, b) => a.name.localeCompare(b.name);
const LABEL = { P: "Present", A: "Absent", L: "Late", E: "Excused" };
const RANGES = [["week", "This week"], ["month", "This month"], ["term", "Term (90 days)"], ["all", "All time"]];

let S = { classes: [], students: [], records: {}, notes: {} };
let user = null, tab = "today", back = "today", sid = null, mode = "in", recovering = false;
let cur = null, armed = null, loading = false, loadErr = "", authMsg = "", range = "all", pending = 0, used = false;
let date = ymd(new Date());

/* ---------- helpers ---------- */
function toast(m, label, fn) {
  const t = $("toast"); t.textContent = m;
  if (label) { const b = document.createElement("button"); b.className = "tact"; b.textContent = label; b.onclick = () => { t.style.display = "none"; fn(); }; t.appendChild(b); }
  t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = "none", label ? 8000 : 3500);
}
function sync() { $("sync").textContent = pending ? "Saving…" : used ? "Saved" : ""; }
async function ok(p) {
  pending++; used = true; sync();
  try { await p; return true; }
  catch (e) { toast(e.message); await load(); return false; }
  finally { pending--; sync(); }
}
const klass = () => S.classes.find(c => c.id === cur);
const list = () => S.students.filter(s => s.class_id === cur);
const rec = () => S.records[date] || (S.records[date] = {});
function arm(key, btn, fn) {
  if (armed === key) { armed = null; fn(); return; }
  armed = key; btn.textContent = "Tap to confirm"; btn.classList.add("arm");
  setTimeout(() => { if (armed === key) { armed = null; render(); } }, 3000);
}
function shift(n) { const p = date.split("-"); date = ymd(new Date(+p[0], +p[1] - 1, +p[2] + n)); render(); }
function openStudent(id) { back = tab; sid = id; tab = "student"; render(); window.scrollTo(0, 0); }

async function load() {
  loading = true; loadErr = ""; render();
  try {
    S = await A.loadAll();
    if (!S.classes.some(c => c.id === cur)) cur = S.classes[0] ? S.classes[0].id : null;
  } catch (e) { loadErr = e.message; }
  loading = false; render();
}

/* ---------- render ---------- */
function render() {
  document.body.classList.toggle("out", !user || recovering);
  if (!A.configured) return setup();
  if (recovering) return recoverView();
  if (!user) return authView();
  if (loading) { $("view").innerHTML = '<div class="empty">Loading…</div>'; return; }
  $("cls").innerHTML = S.classes.map(c => '<option value="' + c.id + '"' + (c.id === cur ? " selected" : "") + ">" + esc(c.name) + "</option>").join("") || "<option>No classes yet</option>";
  const p = date.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
  $("dl").textContent = date === ymd(new Date()) ? "Today" : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  $("dn").style.display = tab === "today" ? "" : "none";
  const shown = tab === "student" ? back : tab;
  document.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-selected", b.dataset.t === shown));
  if (loadErr) {
    $("view").innerHTML = '<div class="empty"><b>Could not load your data</b>' + esc(loadErr) + '<p><button class="btn pri" id="retry">Try again</button></p></div>';
    $("retry").onclick = load; return;
  }
  ({ today, students, report, student: studentView })[tab]();
}
function setup() {
  $("view").innerHTML = '<div class="auth"><h1>Setup needed</h1><p class="mute">Open js/config.js and replace SUPABASE_URL and SUPABASE_ANON_KEY with the values from your Supabase project (Project Settings, then API). See README.md.</p></div>';
}

/* ---------- sign in, sign up, reset ---------- */
const pw = (id, ph, ac) => '<div class="pw"><input type="password" id="' + id + '" placeholder="' + ph + '" autocomplete="' + ac + '" aria-label="' + ph + '"><button type="button" class="eye" data-for="' + id + '" aria-label="Show password">Show</button></div>';
function wirePw() {
  document.querySelectorAll(".eye").forEach(b => b.onclick = () => {
    const i = $(b.dataset.for), hide = i.type === "password";
    i.type = hide ? "text" : "password"; b.textContent = hide ? "Hide" : "Show";
    b.setAttribute("aria-label", (hide ? "Hide" : "Show") + " password");
  });
}
function authView() {
  const up = mode === "up", fg = mode === "forgot";
  let h = '<div class="auth"><h1>Class register</h1><p class="mute">' + (fg ? "Enter your email and we will send you a reset link" : up ? "Create a teacher account" : "Sign in to your classes") + '</p>' +
    '<input type="email" id="em" placeholder="Email" autocomplete="email" aria-label="Email">';
  if (!fg) h += pw("pw", up ? "Password (6+ characters)" : "Password", up ? "new-password" : "current-password");
  h += '<button class="btn pri" id="go">' + (fg ? "Send reset link" : up ? "Create account" : "Sign in") + "</button>";
  if (mode === "in") h += '<button class="link" id="fp">Forgot password?</button>';
  h += '<button class="link" id="sw">' + (mode === "in" ? "Create a new account" : up ? "I already have an account" : "Back to sign in") + '</button><p class="mute" id="am" role="alert">' + esc(authMsg) + "</p></div>";
  $("view").innerHTML = h; wirePw();
  const fpb = $("fp"); if (fpb) fpb.onclick = () => { mode = "forgot"; authMsg = ""; render(); };
  $("sw").onclick = () => { mode = mode === "in" ? "up" : "in"; authMsg = ""; render(); };
  if (!fg) $("pw").onkeydown = e => { if (e.key === "Enter") $("go").click(); };
  $("em").onkeydown = e => { if (e.key === "Enter") $("go").click(); };
  $("go").onclick = async () => {
    const email = $("em").value.trim(), password = fg ? "" : $("pw").value, am = $("am"), b = $("go"), label = b.textContent;
    if (!email || (!fg && password.length < 6)) { am.textContent = fg ? "Enter your email address." : "Enter an email and a password of at least 6 characters."; return; }
    b.disabled = true; b.textContent = fg ? "Sending…" : up ? "Creating account…" : "Signing in…"; am.textContent = "";
    try {
      if (fg) { await A.auth.reset(email); authMsg = "If that email has an account, a reset link is on its way. Check your inbox and spam folder."; mode = "in"; render(); return; }
      const r = up ? await A.auth.signUp(email, password) : await A.auth.signIn(email, password);
      if (up && !r.data.session) { authMsg = "Check your email to confirm your account, then sign in."; mode = "in"; render(); }
    } catch (e) { b.disabled = false; b.textContent = label; am.textContent = e.message; }
  };
}
function recoverView() {
  $("view").innerHTML = '<div class="auth"><h1>Set a new password</h1><p class="mute">Choose a password for your account</p>' +
    pw("np", "New password (6+ characters)", "new-password") + pw("np2", "Confirm new password", "new-password") +
    '<button class="btn pri" id="go">Save new password</button><p class="mute" id="am" role="alert"></p></div>';
  wirePw();
  $("go").onclick = async () => {
    const a = $("np").value, b = $("np2").value, am = $("am"), btn = $("go");
    if (a.length < 6) { am.textContent = "Use at least 6 characters."; return; }
    if (a !== b) { am.textContent = "The two passwords do not match."; return; }
    btn.disabled = true; btn.textContent = "Saving…";
    try {
      await A.auth.setPassword(a); recovering = false; authMsg = "";
      history.replaceState(null, "", location.pathname); toast("Password updated"); await load();
    } catch (e) { btn.disabled = false; btn.textContent = "Save new password"; am.textContent = e.message; }
  };
}

/* ---------- today ---------- */
function guide(step) {
  const st = [["Create a class", "Give it a name, for example Grade 5A."], ["Add your students", "Paste your class list, one name per line."], ["Mark attendance", "Tap P, A, L or E next to each name. Late counts as attended."]];
  return '<div class="card pad guide"><h2>Welcome! Get set up in 3 steps</h2><ol>' +
    st.map((s, i) => '<li class="' + (i < step ? "done" : i === step ? "now" : "") + '"><b>' + (i + 1) + ". " + s[0] + "</b><span>" + s[1] + "</span></li>").join("") +
    '</ol><button class="btn pri" id="gs">' + (step === 0 ? "Create your first class" : "Add students") + "</button></div>";
}
function today() {
  const v = $("view"), L = list();
  if (!klass() || !L.length) {
    v.innerHTML = guide(klass() ? 1 : 0);
    $("gs").onclick = () => { tab = "students"; render(); }; return;
  }
  const r = rec(), c = { P: 0, A: 0, L: 0, E: 0 }; let un = 0;
  L.forEach(s => r[s.id] ? c[r[s.id]]++ : un++);
  let h = '<div class="tally"><div class="chip" style="color:var(--p)"><b>' + c.P + '</b>Present</div><div class="chip" style="color:var(--a)"><b>' + c.A + '</b>Absent</div><div class="chip" style="color:var(--l)"><b>' + c.L + '</b>Late</div><div class="chip" style="color:var(--e)"><b>' + c.E + '</b>Excused</div><div class="chip"><b>' + un + '</b>Unmarked</div></div><div class="card">';
  L.forEach(s => {
    h += '<div class="row"><span class="name">' + esc(s.name) + '</span><div class="seg" role="group" aria-label="Attendance for ' + esc(s.name) + '">';
    ["P", "A", "L", "E"].forEach(k => h += '<button data-id="' + s.id + '" data-s="' + k + '" aria-pressed="' + (r[s.id] === k) + '" aria-label="' + LABEL[k] + '">' + k + "</button>");
    h += "</div></div>";
  });
  v.innerHTML = h + '</div><button class="btn pri" id="allp" style="width:100%">Mark everyone present</button>';
  v.querySelectorAll("[data-s]").forEach(b => b.onclick = () => {
    const r = rec(), id = b.dataset.id, k = b.dataset.s, d = date;
    if (r[id] === k) { delete r[id]; render(); ok(A.clearStatus(id, d)); }
    else { r[id] = k; render(); ok(A.setStatuses([{ student_id: id, date: d, status: k }])); }
  });
  $("allp").onclick = () => {
    const r = rec(), d = date, ls = list(), prev = {};
    if (ls.every(s => r[s.id] === "P")) { toast("Everyone is already marked present."); return; }
    ls.forEach(s => { prev[s.id] = r[s.id]; r[s.id] = "P"; });
    render(); ok(A.setStatuses(ls.map(s => ({ student_id: s.id, date: d, status: "P" }))));
    toast("Marked " + ls.length + " students present", "Undo", () => undoAll(d, prev));
  };
}
async function undoAll(d, prev) {
  const r = S.records[d] || (S.records[d] = {}), up = [], del = [];
  Object.keys(prev).forEach(id => {
    if (prev[id]) { r[id] = prev[id]; up.push({ student_id: id, date: d, status: prev[id] }); } else { delete r[id]; del.push(id); }
  });
  render();
  if (up.length) await ok(A.setStatuses(up));
  if (del.length) await ok(A.clearStatuses(del, d));
}

/* ---------- students ---------- */
function students() {
  const v = $("view"), L = list();
  let h = '<div class="card pad"><h2>Classes</h2><div class="pills">';
  S.classes.forEach(c => h += '<button class="pill" data-c="' + c.id + '" aria-pressed="' + (c.id === cur) + '">' + esc(c.name) + "</button>");
  h += '</div><div class="add"><input type="text" id="cn" placeholder="New class name" aria-label="New class name"><button class="btn" id="cadd">Add class</button></div>';
  if (klass()) h += '<p style="margin:10px 0 0"><button class="btn bad" id="cdel">Delete ' + esc(klass().name) + "</button></p>";
  h += "</div>";
  if (klass()) {
    h += '<div class="card pad"><h2>Add students to ' + esc(klass().name) + '</h2><textarea id="bulk" placeholder="One name per line" aria-label="Student names"></textarea><button class="btn pri" id="sadd">Add students</button></div>';
    if (L.length) { h += '<div class="card">'; L.forEach(s => h += '<div class="row"><span class="name">' + esc(s.name) + '</span><button class="x" data-open="' + s.id + '">Edit</button><button class="x" data-del="' + s.id + '">Remove</button></div>'); h += "</div>"; }
  }
  h += '<div class="card pad"><div class="mute">Signed in as ' + esc(user.email || "") + '</div><p style="margin:10px 0 0"><button class="btn" id="out">Sign out</button></p></div>';
  v.innerHTML = h;
  v.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { cur = b.dataset.c; render(); });
  v.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openStudent(b.dataset.open));
  $("cadd").onclick = async () => {
    const n = $("cn").value.trim(); if (!n) return;
    $("cadd").disabled = true; $("cadd").textContent = "Adding…";
    try { const c = await A.addClass(n); S.classes.push(c); cur = c.id; render(); }
    catch (e) { toast(e.message); render(); }
  };
  $("cn").onkeydown = e => { if (e.key === "Enter") $("cadd").click(); };
  const cd = $("cdel"); if (cd) cd.onclick = () => arm("cls", cd, async () => {
    if (await ok(A.deleteClass(cur))) { cur = null; await load(); }
  });
  const sa = $("sadd"); if (sa) sa.onclick = async () => {
    const n = $("bulk").value.split(/\n/).map(x => x.trim()).filter(Boolean); if (!n.length) return;
    sa.disabled = true; sa.textContent = "Adding…";
    try { const rows = await A.addStudents(cur, n); S.students = S.students.concat(rows).sort(byName); render(); }
    catch (e) { toast(e.message); render(); }
  };
  v.querySelectorAll("[data-del]").forEach(b => b.onclick = () => arm(b.dataset.del, b, async () => {
    const id = b.dataset.del;
    if (await ok(A.deleteStudent(id))) {
      S.students = S.students.filter(s => s.id !== id);
      Object.keys(S.records).forEach(d => delete S.records[d][id]); render();
    }
  }));
  $("out").onclick = () => A.auth.signOut();
}

/* ---------- one student: history, notes, rename ---------- */
function studentView() {
  const s = S.students.find(x => x.id === sid);
  if (!s) { tab = back; render(); return; }
  const days = Object.keys(S.records).filter(d => S.records[d][s.id]).sort();
  const c = countStatuses(days, S.records, s.id), rate = attendanceRate(c);
  let h = '<p style="margin:6px 0"><button class="link" id="bk" style="text-align:left">‹ Back</button></p>' +
    '<div class="card pad"><h2>Student name</h2><div class="add"><input type="text" id="rn" value="' + esc(s.name) + '" maxlength="100" aria-label="Student name"><button class="btn" id="rs">Save name</button></div></div>' +
    '<div class="tally"><div class="chip"><b>' + (rate === null ? "–" : rate + "%") + '</b>Attendance</div><div class="chip" style="color:var(--p)"><b>' + c.P + '</b>Present</div><div class="chip" style="color:var(--l)"><b>' + c.L + '</b>Late</div><div class="chip" style="color:var(--a)"><b>' + c.A + '</b>Absent</div><div class="chip" style="color:var(--e)"><b>' + c.E + "</b>Excused</div></div>";
  if (!days.length) h += '<div class="empty"><b>No attendance yet</b>Days you mark for ' + esc(s.name) + " will appear here, with room for a note on each.</div>";
  else {
    h += '<div class="card">';
    days.slice().reverse().forEach(d => {
      const p = d.split("-"), lab = new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
      const st = S.records[d][s.id], note = (S.notes[d] && S.notes[d][s.id]) || "";
      h += '<div class="hist"><div class="top"><span>' + lab + '</span><span class="badge s-' + st + '">' + LABEL[st] + '</span></div><input type="text" class="note" data-d="' + d + '" value="' + esc(note) + '" maxlength="200" placeholder="Add a note, e.g. sick or family emergency" aria-label="Note for ' + lab + '"></div>';
    });
    h += "</div>";
  }
  $("view").innerHTML = h;
  $("bk").onclick = () => { tab = back; render(); window.scrollTo(0, 0); };
  $("rn").onkeydown = e => { if (e.key === "Enter") $("rs").click(); };
  $("rs").onclick = async () => {
    const n = $("rn").value.trim();
    if (!n) { toast("Name cannot be empty."); return; }
    if (n === s.name) return;
    s.name = n; S.students.sort(byName); render(); await ok(A.renameStudent(s.id, n));
  };
  document.querySelectorAll(".note").forEach(i => i.onchange = () => {
    const d = i.dataset.d, v = i.value.trim();
    (S.notes[d] || (S.notes[d] = {}))[s.id] = v;
    ok(A.saveNote(s.id, d, v));
  });
}

/* ---------- report ---------- */
function report() {
  const v = $("view"), L = list();
  if (!L.length) { v.innerHTML = '<div class="empty"><b>Nothing to report yet</b>Add students and mark a day first.</div>'; return; }
  const days = recordedDays(S.records, L.map(s => s.id), rangeStart(range));
  let h = '<div class="pills">' + RANGES.map(r => '<button class="pill" data-r="' + r[0] + '" aria-pressed="' + (range === r[0]) + '">' + r[1] + "</button>").join("") + "</div>" +
    '<p class="mute" style="margin:6px 0 10px">' + days.length + " day" + (days.length === 1 ? "" : "s") + " recorded. Late counts as attended; excused days are left out. Under 80% is flagged.</p>";
  const need = needsAttention(days, S.records, L);
  if (need.length) h += '<div class="card pad attn"><h2>Needs attention</h2>' + need.map(x => '<div class="arow"><button class="nm" data-open="' + x.student.id + '">' + esc(x.student.name) + '</button><span class="mute">' + esc(x.reasons.join(" · ")) + "</span></div>").join("") + "</div>";
  else if (days.length) h += '<div class="card pad"><span class="mute">No one needs attention in this period.</span></div>';
  h += '<div class="card">';
  L.forEach(s => {
    const c = countStatuses(days, S.records, s.id), rate = attendanceRate(c), low = rate !== null && rate < 80;
    h += '<div class="rep"><div style="flex:1;min-width:0"><div class="name"><button class="nm" data-open="' + s.id + '">' + esc(s.name) + '</button></div><div class="mute">' + c.P + " present · " + c.L + " late · " + c.A + " absent · " + c.E + ' excused</div><div class="bar"><i class="' + (low ? "low" : "") + '" style="width:' + (rate || 0) + '%"></i></div></div><div class="rate ' + (low ? "low" : "") + '">' + (rate === null ? "–" : rate + "%") + "</div></div>";
  });
  v.innerHTML = h + '</div><button class="btn" id="csv" style="width:100%">Download CSV</button>';
  v.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { range = b.dataset.r; render(); });
  v.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openStudent(b.dataset.open));
  $("csv").onclick = () => {
    const q = x => '"' + String(x).replace(/"/g, '""') + '"';
    const rows = [["Student"].concat(days).map(q).join(",")];
    L.forEach(s => rows.push([s.name].concat(days.map(d => S.records[d][s.id] || "")).map(q).join(",")));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
    a.download = klass().name.replace(/\W+/g, "-") + "-attendance.csv"; a.click(); URL.revokeObjectURL(a.href);
  };
}

/* ---------- wiring ---------- */
$("cls").onchange = function () { cur = this.value; render(); };
$("prev").onclick = () => shift(-1);
$("next").onclick = () => shift(1);
document.querySelectorAll("nav button").forEach(b => b.onclick = () => { tab = b.dataset.t; armed = null; render(); window.scrollTo(0, 0); });

if (!A.configured) render();
else {
  A.auth.onChange((ev, session) => {
    if (ev === "PASSWORD_RECOVERY") { recovering = true; user = session && session.user; render(); }
    else if (ev === "SIGNED_IN" && session && (!user || user.id !== session.user.id)) { user = session.user; if (!recovering) setTimeout(load, 0); }
    else if (ev === "SIGNED_OUT") { user = null; recovering = false; S = { classes: [], students: [], records: {}, notes: {} }; cur = null; render(); }
    else if (ev === "INITIAL_SESSION") { if (session) { user = session.user; if (!recovering) setTimeout(load, 0); } else render(); }
  });
}
