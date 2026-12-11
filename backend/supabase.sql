-- Run once in the Supabase SQL editor. The backend uses the service key, so keep row-level security ON
-- and add no public policies: the table is then unreachable from the browser.
create table if not exists threads (
  id text primary key,
  owner_key text not null,
  title text,
  source text,
  questions jsonb not null default '[]',
  answers jsonb not null default '{}',
  created_at double precision not null,
  updated_at double precision not null,
  expires_at double precision not null
);
alter table threads enable row level security;
