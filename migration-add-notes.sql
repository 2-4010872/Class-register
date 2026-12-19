-- Run once in the Supabase SQL Editor if your tables already exist.
alter table attendance add column if not exists note text;
