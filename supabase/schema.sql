-- Dealka schema for stage 2: manual feed products and search logs.
-- Run in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.

create table if not exists products (
  id text primary key,
  title text not null,
  brand text not null,
  seller text not null,
  store text not null,
  price integer not null,
  old_price integer,
  rating numeric(2, 1) not null,
  reviews integer not null default 0,
  url text not null,
  image text,
  delivery text not null,
  specs jsonb not null default '[]'::jsonb,
  description text not null default '',
  partner boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists products_store_idx on products (store);

create table if not exists search_logs (
  id bigint generated always as identity primary key,
  query text not null,
  normalized_query text not null,
  keywords jsonb not null default '[]'::jsonb,
  must_have jsonb not null default '[]'::jsonb,
  max_price_kzt integer,
  currency text,
  lang text,
  results_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists search_logs_created_at_idx on search_logs (created_at desc);

-- Stage 3.7: AI service errors without secrets (provider, event, reason).
create table if not exists ai_error_logs (
  id bigint generated always as identity primary key,
  stage text not null,
  event text not null,
  provider text,
  reason text not null,
  query text,
  created_at timestamptz not null default now()
);

create index if not exists ai_error_logs_created_at_idx on ai_error_logs (created_at desc);

-- Only the server (service role key) reads and writes these tables.
alter table products enable row level security;
alter table search_logs enable row level security;
alter table ai_error_logs enable row level security;
