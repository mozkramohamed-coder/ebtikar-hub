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

