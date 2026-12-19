-- Run this in the Supabase dashboard: SQL Editor > New query > paste > Run

create table classes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table students (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  date date not null,
  status text not null check (status in ('P','A','L','E')),
  note text,
  unique (student_id, date)
);

create index on students (class_id);
create index on attendance (user_id, date);

-- Row-level security: each teacher can only see and change their own rows.
alter table classes enable row level security;
alter table students enable row level security;
alter table attendance enable row level security;

create policy "own classes" on classes for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The extra checks stop a user from attaching rows to someone else's class or student.
create policy "own students" on students for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid()
    and exists (select 1 from classes c where c.id = class_id and c.user_id = auth.uid()));

create policy "own attendance" on attendance for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid()
    and exists (select 1 from students s where s.id = student_id and s.user_id = auth.uid()));

-- Access rights for signed-in users (needed in addition to the policies above).
grant usage on schema public to authenticated;
grant select, insert, update, delete on classes, students, attendance to authenticated;
