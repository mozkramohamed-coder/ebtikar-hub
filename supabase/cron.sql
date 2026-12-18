-- =====================================================================
-- جدولة التذكيرات من Supabase (اختياري لكنه مُوصى به)
-- خطة Vercel المجانية تسمح بمهمة مجدولة واحدة يوميًا فقط، لذلك نستخدم
-- pg_cron + pg_net داخل Supabase لاستدعاء مسارات التذكير بانتظام.
--
-- قبل التشغيل:
--   1) فعّل الامتدادين pg_cron و pg_net من Database → Extensions.
--   2) استبدل YOUR-APP و YOUR-CRON-SECRET بالقيم الحقيقية
--      (نفس CRON_SECRET الموجود في متغيرات Vercel).
--   الأفضل حفظ السر في Vault بدل كتابته هنا:
--      select vault.create_secret('YOUR-CRON-SECRET', 'cron_secret');
-- =====================================================================

-- تذكير المواعيد قبل ساعة: كل ١٥ دقيقة
select cron.schedule(
  'ebtikar-reminders',
  '*/15 * * * *',
  $$
  select net.http_get(
    url := 'https://YOUR-APP.vercel.app/api/cron/reminders',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    timeout_milliseconds := 20000
  );
  $$
);

-- الملخص اليومي: كل ساعة (يصل لكل مستخدم في الساعة التي اختارها، مرة واحدة يوميًا)
select cron.schedule(
  'ebtikar-daily',
  '7 * * * *',
  $$
  select net.http_get(
    url := 'https://YOUR-APP.vercel.app/api/cron/daily',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    timeout_milliseconds := 30000
  );
  $$
);

-- للمراجعة:   select * from cron.job;   select * from cron.job_run_details order by start_time desc limit 20;
-- للإيقاف:    select cron.unschedule('ebtikar-reminders'); select cron.unschedule('ebtikar-daily');
