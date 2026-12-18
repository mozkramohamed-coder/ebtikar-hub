-- Ebtikar Hub — مخطط قاعدة البيانات (Supabase / Postgres)
-- شغّله مرة واحدة من SQL Editor في مشروع Supabase الجديد.
-- كل صف مملوك لمستخدم (owner_id) والوصول محكوم بـ Row Level Security.

create extension if not exists pgcrypto;

-- ---------- الملف الشخصي ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  business_name text check (char_length(business_name) <= 80),
  monthly_goal numeric(12,2) check (monthly_goal >= 0),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'display_name', ''), 80))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- العملاء ----------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  phone text check (char_length(phone) <= 20),
  field text check (char_length(field) <= 80),
  billing_type text not null default 'piece' check (billing_type in ('piece','monthly')),
  monthly_fee numeric(12,2) check (monthly_fee >= 0),
  notes text check (char_length(notes) <= 2000),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists clients_owner_idx on public.clients (owner_id);

-- ---------- الباقات ----------
create table if not exists public.packages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  client_id uuid not null references public.clients on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  price numeric(12,2) not null default 0 check (price >= 0),
  status text not null default 'active' check (status in ('active','done')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- ---------- المهام ----------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  client_id uuid not null references public.clients on delete cascade,
  package_id uuid references public.packages on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  type text not null default 'design' check (char_length(type) between 1 and 40),
  status text not null default 'todo' check (status in ('todo','doing','review','done')),
  price numeric(12,2) not null default 0 check (price >= 0),
  hours numeric(6,2) not null default 0 check (hours >= 0),
  due_date date,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- ---------- الدفعات ----------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  client_id uuid not null references public.clients on delete cascade,
  task_id uuid references public.tasks on delete set null,
  package_id uuid references public.packages on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'cash' check (method in ('cash','vodafone','instapay','bank')),
  paid_at date not null default current_date,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

-- ---------- المصروفات ----------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  category text check (char_length(category) <= 60),
  amount numeric(12,2) not null check (amount > 0),
  monthly boolean not null default false,
  spent_at date not null default current_date,
  created_at timestamptz not null default now()
);

-- ---------- المواعيد ----------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  client_id uuid references public.clients on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  starts_at timestamptz not null,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);

-- ---------- حدّ استخدام المساعد الذكي ----------
create table if not exists public.ai_usage (
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null default current_date,
  count int not null default 0,
  primary key (owner_id, day)
);

-- يزيد العداد ويرجّع القيمة الجديدة (لا يستطيع المستخدم تعديل عداد غيره)
create or replace function public.bump_ai_usage() returns int
language sql security invoker set search_path = public as $$
  insert into public.ai_usage (owner_id, day, count) values (auth.uid(), current_date, 1)
  on conflict (owner_id, day) do update set count = ai_usage.count + 1
  returning count;
$$;

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.packages enable row level security;
alter table public.tasks enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.appointments enable row level security;
alter table public.ai_usage enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['clients','packages','tasks','payments','expenses','appointments','ai_usage'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
  end loop;
end $$;

-- الربط بعميل/مهمة/باقة لا يصح إلا لو كانت ملك نفس المستخدم
create or replace function public.check_same_owner() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if tg_table_name in ('tasks','payments','packages','appointments') and new.client_id is not null
     and not exists (select 1 from clients where id = new.client_id and owner_id = new.owner_id) then
    raise exception 'client_not_found';
  end if;
  if tg_table_name in ('tasks','payments') and new.package_id is not null
     and not exists (select 1 from packages where id = new.package_id and owner_id = new.owner_id) then
    raise exception 'package_not_found';
  end if;
  if tg_table_name = 'payments' and new.task_id is not null
     and not exists (select 1 from tasks where id = new.task_id and owner_id = new.owner_id) then
    raise exception 'task_not_found';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['tasks','payments','packages','appointments'] loop
    execute format('drop trigger if exists same_owner on public.%I', t);
    execute format('create trigger same_owner before insert or update on public.%I for each row execute function public.check_same_owner()', t);
  end loop;
end $$;

-- ================= الإشعارات =================
alter table public.profiles add column if not exists notify_email boolean not null default true;
alter table public.profiles add column if not exists notify_push boolean not null default true;
alter table public.profiles add column if not exists daily_digest_hour int not null default 9 check (daily_digest_hour between 0 and 23);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  kind text not null check (char_length(kind) <= 40),
  title text not null check (char_length(title) <= 160),
  body text check (char_length(body) <= 600),
  url text check (url like '/%' and char_length(url) <= 300),
  -- يمنع تكرار نفس التذكير (مثلًا: مهمة واحدة متأخرة في نفس اليوم)
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, dedupe_key)
);
create index if not exists notifications_owner_idx on public.notifications (owner_id, created_at desc);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  device text check (char_length(device) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists push_owner_idx on public.push_subscriptions (owner_id);

alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

-- المستخدم يقرأ إشعاراته ويعلّمها مقروءة؛ الإنشاء من الخادم فقط (service role)
drop policy if exists "read own" on public.notifications;
create policy "read own" on public.notifications for select using (owner_id = (select auth.uid()));
drop policy if exists "mark own" on public.notifications;
create policy "mark own" on public.notifications for update using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "delete own" on public.notifications;
create policy "delete own" on public.notifications for delete using (owner_id = (select auth.uid()));

drop policy if exists "own rows" on public.push_subscriptions;
create policy "own rows" on public.push_subscriptions for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- لتحديث العداد في الواجهة فورًا
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when others then null; end $$;
