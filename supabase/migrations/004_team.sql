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
