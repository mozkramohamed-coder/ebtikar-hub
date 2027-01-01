-- تحديث واحد يجمع كل الملفات المطلوبة لقاعدة قائمة: 003 ثم 004 ثم 005.
-- انسخه كاملًا إلى Supabase → SQL Editor واضغط Run. آمن للتكرار حتى لو شغّلت بعضها من قبل، ولا يحذف أي بيانات.

-- ============ 003_fix_save.sql ============
-- إصلاح مهم: بدون هذا الملف يفشل حفظ أي مهمة أو باقة أو موعد (وكذلك الاستيراد من إكسل).
-- شغّله مرة واحدة من Supabase → SQL Editor. آمن للتكرار ولا يغيّر أي بيانات.

-- الربط بعميل/مهمة/باقة لا يصح إلا لو كانت ملك نفس المستخدم.
-- الشروط متداخلة عمدًا: قراءة new.package_id في جدول ليس فيه هذا العمود خطأ يوقف الحفظ.
create or replace function public.check_same_owner() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if new.client_id is not null
     and not exists (select 1 from clients where id = new.client_id and owner_id = new.owner_id) then
    raise exception 'client_not_found';
  end if;
  if tg_table_name in ('tasks','payments') then
    if new.package_id is not null
       and not exists (select 1 from packages where id = new.package_id and owner_id = new.owner_id) then
      raise exception 'package_not_found';
    end if;
  end if;
  if tg_table_name = 'payments' then
    if new.task_id is not null
       and not exists (select 1 from tasks where id = new.task_id and owner_id = new.owner_id) then
      raise exception 'task_not_found';
    end if;
  end if;
  return new;
end $$;

-- ============ 004_team.sql ============
-- حسابات الموظفين: لكل موظف حساب يرى منه المهام المسندة إليه فقط ويسلّمها من داخل المنصة.
-- شغّله مرة واحدة من Supabase → SQL Editor. آمن للتكرار ولا يغيّر بياناتك الحالية.

-- ---------- الموظفون ----------
-- المعرّف هو معرّف حساب الدخول نفسه. الإنشاء والتعديل من الخادم فقط.
create table if not exists public.members (
  id uuid primary key references auth.users on delete cascade,
  owner_id uuid not null references auth.users on delete cascade check (owner_id <> id),
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) <= 254),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists members_owner_idx on public.members (owner_id);

-- ---------- إسناد المهام ----------
create table if not exists public.task_assignments (
  task_id uuid primary key references public.tasks on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  member_id uuid not null references public.members on delete cascade,
  brief text check (char_length(brief) <= 4000),
  show_client boolean not null default false,
  assigned_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists task_assignments_member_idx on public.task_assignments (member_id, assigned_at desc);
create index if not exists task_assignments_owner_idx on public.task_assignments (owner_id);

-- ---------- التسليمات ----------
create table if not exists public.task_deliveries (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  member_id uuid references public.members on delete set null,
  note text check (char_length(note) <= 2000),
  url text check (char_length(url) <= 2000 and url ~* '^https?://'),
  files jsonb not null default '[]' check (jsonb_typeof(files) = 'array'),
  feedback text check (char_length(feedback) <= 2000),
  feedback_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists task_deliveries_task_idx on public.task_deliveries (task_id, created_at desc);
create index if not exists task_deliveries_owner_idx on public.task_deliveries (owner_id);
create index if not exists task_deliveries_member_idx on public.task_deliveries (member_id);

-- المهمة والموظف لا بد أن يتبعا صاحب النشاط نفسه
create or replace function public.check_assignment() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if not exists (select 1 from tasks where id = new.task_id and owner_id = new.owner_id) then
    raise exception 'task_not_found';
  end if;
  if not exists (select 1 from members where id = new.member_id and owner_id = new.owner_id) then
    raise exception 'member_not_found';
  end if;
  return new;
end $$;
drop trigger if exists same_owner on public.task_assignments;
create trigger same_owner before insert or update of task_id, member_id, owner_id on public.task_assignments
  for each row execute function public.check_assignment();
drop trigger if exists same_owner on public.task_deliveries;
create trigger same_owner before insert on public.task_deliveries
  for each row execute function public.check_assignment();

-- ---------- الصلاحيات ----------
-- الموظف لا يقرأ أي جدول مباشرة: الخادم يعطيه الأعمدة المسموحة فقط (بلا أسعار ولا ملاحظات داخلية).
alter table public.members enable row level security;
alter table public.task_assignments enable row level security;
alter table public.task_deliveries enable row level security;

drop policy if exists "read own" on public.members;
create policy "read own" on public.members for select using (owner_id = (select auth.uid()));
drop policy if exists "own rows" on public.task_assignments;
create policy "own rows" on public.task_assignments for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "read own" on public.task_deliveries;
create policy "read own" on public.task_deliveries for select using (owner_id = (select auth.uid()));
drop policy if exists "review own" on public.task_deliveries;
create policy "review own" on public.task_deliveries for update
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.members, public.task_assignments, public.task_deliveries from anon, authenticated;
grant select on public.members to authenticated;
grant select, insert, update, delete on public.task_assignments to authenticated;
grant select, update (feedback, feedback_at) on public.task_deliveries to authenticated;
grant select, insert, update, delete on public.members, public.task_assignments, public.task_deliveries to service_role;

-- ---------- ملفات التسليم ----------
-- مخزن خاص: لا يُفتح أي ملف منه إلا برابط مؤقت يصدره الخادم. الحد ٥٠ ميجابايت للملف
insert into storage.buckets (id, name, public, file_size_limit)
values ('task-files', 'task-files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

notify pgrst, 'reload schema';

-- ============ 005_clients_strategy.sql ============
-- ملف العميل (الشعار والتفاصيل)، والاستراتيجية ومن يراها، وصفحة العميل، والوصف الوظيفي، وطلبات الموظفين.
-- شغّله مرة واحدة من Supabase → SQL Editor بعد 004_team.sql. آمن للتكرار ولا يغيّر بياناتك الحالية.

do $$ begin
  if to_regclass('public.members') is null then
    raise exception 'شغّل ملف 004_team.sql أولًا، ثم أعد تشغيل هذا الملف.';
  end if;
end $$;

-- ---------- تفاصيل العميل ----------
alter table public.clients add column if not exists kind text check (kind in ('company','person'));
alter table public.clients add column if not exists contact_name text check (char_length(contact_name) <= 80);
alter table public.clients add column if not exists email text check (char_length(email) <= 254);
alter table public.clients add column if not exists website text check (char_length(website) <= 2000 and website ~* '^https?://');
alter table public.clients add column if not exists address text check (char_length(address) <= 200);
alter table public.clients add column if not exists about text check (char_length(about) <= 2000);
alter table public.clients add column if not exists pay_day smallint check (pay_day between 1 and 31);
alter table public.clients add column if not exists logo_path text check (logo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|png)$');

-- ---------- الموظف ----------
alter table public.members add column if not exists title text check (char_length(title) <= 80);
alter table public.members add column if not exists job_description text check (char_length(job_description) <= 4000);

create table if not exists public.member_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  member_id uuid not null references public.members on delete cascade,
  type text not null check (type in ('leave','advance','tools','deadline','other')),
  details text not null check (char_length(details) between 1 and 2000),
  date_from date,
  date_to date check (date_to >= date_from),
  amount numeric(12,2) check (amount > 0),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reply text check (char_length(reply) <= 1000),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists member_requests_owner_idx on public.member_requests (owner_id, status, created_at desc);
create index if not exists member_requests_member_idx on public.member_requests (member_id, created_at desc);

-- ---------- استراتيجية العميل ----------
create table if not exists public.client_strategies (
  client_id uuid primary key references public.clients on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  sections jsonb not null default '[]' check (jsonb_typeof(sections) = 'array'),
  files jsonb not null default '[]' check (jsonb_typeof(files) = 'array'),
  updated_at timestamptz not null default now()
);
create index if not exists client_strategies_owner_idx on public.client_strategies (owner_id);

-- من يرى الاستراتيجية من الموظفين. لا صف = لا يراها.
create table if not exists public.strategy_viewers (
  client_id uuid not null references public.clients on delete cascade,
  member_id uuid not null references public.members on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, member_id)
);
create index if not exists strategy_viewers_member_idx on public.strategy_viewers (member_id);
create index if not exists strategy_viewers_owner_idx on public.strategy_viewers (owner_id);

-- ---------- صفحة العميل ----------
-- رابط خاص يرسله صاحب النشاط للعميل، ويتحكم فيما يظهر فيه ويوقفه متى شاء.
create table if not exists public.client_shares (
  client_id uuid primary key references public.clients on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{32,64}$'),
  active boolean not null default false,
  show_strategy boolean not null default false,
  show_tasks boolean not null default true,
  show_dues boolean not null default false,
  message text check (char_length(message) <= 2000),
  viewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists client_shares_owner_idx on public.client_shares (owner_id);

-- ---------- الصلاحيات ----------
-- صاحب النشاط يقرأ صفوفه فقط، والكتابة من الخادم بعد التحقق من الملكية.
-- الموظف والعميل لا يقرآن أي جدول مباشرة.
do $$
declare t text;
begin
  foreach t in array array['member_requests','client_strategies','strategy_viewers','client_shares'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "read own" on public.%I', t);
    execute format('create policy "read own" on public.%I for select using (owner_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- ---------- شعارات العملاء ----------
-- المخزن عام للقراءة لأن الشعار يظهر في صفحة العميل، وأسماء الملفات عشوائية. الرفع من الخادم فقط.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('client-logos', 'client-logos', true, 1048576, array['image/webp','image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';
