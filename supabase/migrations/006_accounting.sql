-- الحسابات: المرتبات والسلف، وطريقة دفع المصروف والفواتير المؤجلة، والدخل الآخر والسحب والتحويل ورصيد الخزنة.
-- شغّله مرة واحدة من Supabase → SQL Editor بعد 005_clients_strategy.sql. آمن للتكرار ولا يغيّر بياناتك الحالية.

do $$ begin
  if to_regclass('public.member_requests') is null then
    raise exception 'شغّل ملف 005_clients_strategy.sql أولًا، ثم أعد تشغيل هذا الملف.';
  end if;
end $$;

-- ---------- المصروفات ----------
-- paid = false: فاتورة عليك لم تُدفع بعد، وspent_at موعد دفعها. لا تُحسب مصروفًا حتى تُدفع.
alter table public.expenses add column if not exists method text not null default 'cash' check (method in ('cash','vodafone','instapay','bank'));
alter table public.expenses add column if not exists paid boolean not null default true;

-- ---------- من يتقاضى مرتبًا ----------
-- قد يكون له حساب في المنصة (member_id) وقد لا يكون.
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  member_id uuid unique references public.members on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  title text check (char_length(title) <= 80),
  salary numeric(12,2) not null check (salary >= 0),
  started_on date not null default current_date,
  active boolean not null default true,
  -- يرى الموظف كشف راتبه في حسابه
  show_slip boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists staff_owner_idx on public.staff (owner_id);

-- ---------- كشوف الرواتب المصروفة ----------
-- صف واحد لكل موظف في الشهر، فلا يُصرف الراتب مرتين.
create table if not exists public.payslips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  staff_id uuid not null references public.staff on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  base numeric(12,2) not null check (base >= 0),
  bonus numeric(12,2) not null default 0 check (bonus >= 0),
  deduction numeric(12,2) not null default 0 check (deduction >= 0),
  -- ما خُصم من السلف السابقة
  advance numeric(12,2) not null default 0 check (advance >= 0),
  method text not null default 'cash' check (method in ('cash','vodafone','instapay','bank')),
  paid_at date not null default current_date,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (staff_id, month),
  check (base + bonus - deduction - advance >= 0)
);
create index if not exists payslips_owner_idx on public.payslips (owner_id, paid_at desc);

-- ---------- السلف والمكافآت والخصومات ----------
-- السلفة مال خرج يوم on_date. المكافأة والخصم يدخلان في راتب month فقط.
create table if not exists public.staff_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  staff_id uuid not null references public.staff on delete cascade,
  request_id uuid unique references public.member_requests on delete set null,
  kind text not null check (kind in ('advance','bonus','deduction')),
  amount numeric(12,2) not null check (amount > 0),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  on_date date not null default current_date,
  method text not null default 'cash' check (method in ('cash','vodafone','instapay','bank')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists staff_entries_owner_idx on public.staff_entries (owner_id, on_date desc);
create index if not exists staff_entries_staff_idx on public.staff_entries (staff_id);

-- ---------- حركات المال الأخرى ----------
-- income: دخل من غير العملاء. draw: سحب لنفسك. deposit: مال أضفته. transfer: تحويل بين حساباتك. adjust: تصحيح الرصيد.
create table if not exists public.cash_moves (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('income','draw','deposit','transfer','adjust')),
  title text check (char_length(title) <= 120),
  amount numeric(12,2) not null,
  method text not null check (method in ('cash','vodafone','instapay','bank')),
  to_method text check (to_method in ('cash','vodafone','instapay','bank')),
  moved_at date not null default current_date,
  created_at timestamptz not null default now(),
  check (kind = 'adjust' or amount > 0),
  check ((kind = 'transfer') = (to_method is not null)),
  check (to_method is distinct from method)
);
create index if not exists cash_moves_owner_idx on public.cash_moves (owner_id, moved_at desc);

-- ---------- الصلاحيات ----------
do $$
declare t text;
begin
  foreach t in array array['staff','payslips','staff_entries','cash_moves'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
end $$;

-- الموظف والطلب المرتبطان لا بد أن يتبعا صاحب النشاط نفسه
create or replace function public.check_staff_owner() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if tg_table_name = 'staff' then
    if new.member_id is not null
       and not exists (select 1 from members where id = new.member_id and owner_id = new.owner_id) then
      raise exception 'member_not_found';
    end if;
    return new;
  end if;
  if not exists (select 1 from staff where id = new.staff_id and owner_id = new.owner_id) then
    raise exception 'staff_not_found';
  end if;
  if tg_table_name = 'staff_entries' then
    if new.request_id is not null
       and not exists (select 1 from member_requests where id = new.request_id and owner_id = new.owner_id) then
      raise exception 'request_not_found';
    end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['staff','payslips','staff_entries'] loop
    execute format('drop trigger if exists same_owner on public.%I', t);
    execute format('create trigger same_owner before insert or update on public.%I for each row execute function public.check_staff_owner()', t);
  end loop;
end $$;

notify pgrst, 'reload schema';
