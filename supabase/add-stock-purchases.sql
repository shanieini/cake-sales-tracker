-- For a project that already ran add-stock.sql: lets an expense say which
-- stock item it bought, and how much of it. Run it in the Supabase SQL editor
-- BEFORE deploying the version of the app that links the two. Safe to run
-- more than once, and it doesn't change any existing expense.

alter table cake_expenses
  add column if not exists stock_item_id uuid
  references cake_stock (id) on delete set null;

alter table cake_expenses
  add column if not exists stock_quantity numeric(10, 2)
  check (stock_quantity > 0);

create index if not exists cake_expenses_stock_item_id_idx
  on cake_expenses (stock_item_id);
