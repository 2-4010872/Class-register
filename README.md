# Class Register

A mobile-first attendance app for teachers. Sign in, create classes, add students and mark each day as Present, Absent, Late or Excused. A report shows every student's attendance rate and flags anyone who is falling behind.

**Live demo:** YOUR-LIVE-LINK

![Today screen](screenshots/today.png)
![Report screen](screenshots/report.png)

## Why I built it

Paper registers are slow to total up and easy to lose. I wanted a simple tool a teacher could use from a phone during roll call, with attendance rates calculated automatically and each teacher's data kept private.

## Features

- Email and password accounts, so each teacher has their own private data
- Multiple classes, with students added in bulk (one name per line)
- One-tap marking: Present, Absent, Late, Excused, plus "Mark everyone present"
- Day-by-day navigation to mark or correct earlier dates
- Report with a percentage bar per student, and a red flag below 80%
- Forgot-password email flow, and a show/hide button on password fields
- Undo after "Mark everyone present", and clear loading, saving and error messages
- Student history page with a note on each day (for example sick or family emergency), and renaming
- Report filters (this week, this month, term, all time) and a "Needs attention" list for students under 80% or with 3 absences in a row
- First-time guide for new teachers
- CSV export of the register for a class
- Mobile-first layout that can be added to a phone home screen, with automatic dark mode

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Plain HTML, CSS and JavaScript (no framework, no build step) |
| Auth | Supabase Auth (email and password) |
| Database | Supabase Postgres |
| Hosting | Vercel, deployed from GitHub |

## How it works

**Data model**

```
classes     (id, user_id, name)
students    (id, user_id, class_id → classes, name)
attendance  (id, user_id, student_id → students, date, status)
            unique (student_id, date)
```

Each student has at most one attendance row per day, so marking a student again updates the existing row instead of creating a duplicate. Deleting a class removes its students and their attendance through cascading foreign keys.

**Security**

The Supabase URL and public key are visible in the page, which is by design. The protection comes from Postgres row-level security: every table has a policy that only allows a signed-in user to read or change rows where `user_id` matches their own account. The policies also check that a new student belongs to one of the user's classes, and that attendance belongs to one of their students, so rows can't be attached to someone else's data.

**Attendance rate**

(present + late) ÷ (present + late + absent). Excused days are left out of the calculation.

## Project structure

```
index.html          page shell
css/styles.css      styles
js/config.js        your Supabase URL and key
js/data.js          all Supabase auth and database calls
js/stats.js         attendance calculations (pure functions)
js/app.js           screens and interactions
tests/stats.test.js unit tests for the calculations
schema.sql          tables, security policies, access rights
```

Run the tests with `npm test` (Node 18 or newer, no packages to install).

## Run it yourself

1. Create a free project at [supabase.com](https://supabase.com).
2. In the SQL Editor, run `schema.sql`. It creates the tables, security policies and access rights.
3. In Project Settings → API, copy your Project URL and anon public key.
4. Paste them into `js/config.js`.
5. Serve the folder, for example with `python3 -m http.server`, and open `http://localhost:8000`.

If you set the project up before notes were added, run `migration-add-notes.sql` once in the SQL Editor.

For quick local testing, turn off "Confirm email" under Authentication → Sign In / Providers → Email.

## Deploy

Push the repository to GitHub, import it into Vercel (Framework Preset: Other, no build command), then add the deployed address under Supabase → Authentication → URL Configuration (Site URL and Redirect URLs).

## What I learned

- Designing a relational schema and enforcing privacy with row-level security rather than trusting the frontend
- Handling auth state, loading states and errors in plain JavaScript
- Building touch-friendly mobile layouts and deploying a static site with a hosted backend

*(Add a line or two about what you personally changed, tested or found difficult.)*

## Roadmap

- Weekly summary emails for students under the attendance threshold
- Offline support for poor connections
- Tests for the screens, not just the calculations

## Author

YOUR NAME · [GitHub](https://github.com/YOUR-USERNAME) · [LinkedIn](YOUR-LINKEDIN-LINK)
