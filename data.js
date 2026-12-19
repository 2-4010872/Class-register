// Everything that talks to Supabase: auth and database.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const configured = SUPABASE_URL.indexOf("YOUR_") !== 0 && !!window.supabase;
const sb = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const friendly = m => /failed to fetch|networkerror|load failed/i.test(m || "")
  ? "Cannot reach the server. Check your internet connection and try again."
  : (m || "Something went wrong.");

// Resolves with the result, or throws an Error with a readable message.
async function run(q) {
  try {
    const r = await q;
    if (r.error) throw new Error(r.error.message);
    return r;
  } catch (e) { throw new Error(friendly(e.message)); }
}

export const auth = {
  onChange: cb => sb.auth.onAuthStateChange(cb),
  signIn: (email, password) => run(sb.auth.signInWithPassword({ email, password })),
  signUp: (email, password) => run(sb.auth.signUp({ email, password })),
  reset: email => run(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })),
  setPassword: password => run(sb.auth.updateUser({ password })),
  signOut: () => sb.auth.signOut()
};

export async function loadAll() {
  const c = await run(sb.from("classes").select("*").order("created_at"));
  const s = await run(sb.from("students").select("*").order("name"));
  const records = {}, notes = {};
  const page = 1000;
  for (let from = 0; ; from += page) {
    const a = await run(sb.from("attendance").select("student_id,date,status,note").range(from, from + page - 1));
    a.data.forEach(r => {
      (records[r.date] || (records[r.date] = {}))[r.student_id] = r.status;
      if (r.note) (notes[r.date] || (notes[r.date] = {}))[r.student_id] = r.note;
    });
    if (a.data.length < page) break;
  }
  return { classes: c.data, students: s.data, records, notes };
}

export const addClass = name => run(sb.from("classes").insert({ name }).select().single()).then(r => r.data);
export const deleteClass = id => run(sb.from("classes").delete().eq("id", id));
export const addStudents = (class_id, names) => run(sb.from("students").insert(names.map(name => ({ class_id, name }))).select()).then(r => r.data);
export const deleteStudent = id => run(sb.from("students").delete().eq("id", id));
export const renameStudent = (id, name) => run(sb.from("students").update({ name }).eq("id", id));
export const setStatuses = rows => run(sb.from("attendance").upsert(rows, { onConflict: "student_id,date" }));
export const clearStatus = (student_id, date) => run(sb.from("attendance").delete().eq("student_id", student_id).eq("date", date));
export const clearStatuses = (ids, date) => run(sb.from("attendance").delete().in("student_id", ids).eq("date", date));
export const saveNote = (student_id, date, note) => run(sb.from("attendance").update({ note: note || null }).eq("student_id", student_id).eq("date", date));
