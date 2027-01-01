-- For a project that already ran an older schema.sql: adds customers, and
-- links sales to them. Run it in the Supabase SQL editor BEFORE deploying the
-- version of the app with the customers page. Safe to run more than once, and
-- it doesn't change any existing sale.

create table if not exists cake_customers (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  phone text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists cake_customers_user_id_idx on cake_customers (user_id);

-- Deleting a customer keeps their sales, just without the link.
alter table cake_sales
  add column if not exists customer_id uuid
  references cake_customers (id) on delete set null;

create index if not exists cake_sales_customer_id_idx on cake_sales (customer_id);

alter table cake_customers enable row level security;

drop policy if exists "Users manage their own customers" on cake_customers;
create policy "Users manage their own customers"
  on cake_customers for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
