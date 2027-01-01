-- For a project that already ran an older schema.sql: adds stock. Run it in
-- the Supabase SQL editor BEFORE deploying the version of the app with the
-- stock page. Safe to run more than once, and it touches no existing table.

create table if not exists cake_stock (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  quantity numeric(10, 2) not null check (quantity >= 0),
  unit text not null check (unit in ('unit', 'pack', 'kg', 'g', 'l', 'ml')),
  low_at numeric(10, 2) check (low_at >= 0),
  created_at timestamptz not null default now()
);

create index if not exists cake_stock_user_id_idx on cake_stock (user_id);

alter table cake_stock enable row level security;

do $$
begin
  if not exists (
    select from pg_policies
    where schemaname = 'public'
      and tablename = 'cake_stock'
      and policyname = 'Users manage their own stock'
  ) then
    create policy "Users manage their own stock"
      on cake_stock for all
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end
$$;
