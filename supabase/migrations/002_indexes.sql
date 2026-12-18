-- فهارس للاستعلامات الأكثر استخدامًا. شغّلها على بيئة تجريبية أولًا، لا على الإنتاج مباشرة.
-- للمقارنة قبل وبعد: EXPLAIN ANALYZE select ... (انظر README قسم الأداء).

-- كل الصفحات تقرأ بيانات المستخدم مرتبة؛ فهرس (المالك + عمود الترتيب) يغني عن فرز الجدول كله
create index if not exists tasks_owner_created_idx on public.tasks (owner_id, created_at desc);
create index if not exists payments_owner_paid_idx on public.payments (owner_id, paid_at desc);
create index if not exists expenses_owner_spent_idx on public.expenses (owner_id, spent_at desc);
create index if not exists appointments_owner_starts_idx on public.appointments (owner_id, starts_at);
create index if not exists packages_owner_created_idx on public.packages (owner_id, created_at desc);

-- تذكير المهام المتأخرة والمستحقة اليوم (المهمة المجدولة) يبحث في المهام غير المسلّمة حسب الموعد
create index if not exists tasks_open_due_idx on public.tasks (due_date) where status <> 'done';

-- كشف حساب العميل وتسجيل دفعة "المتبقي" يقرآن حسب العميل
create index if not exists tasks_client_idx on public.tasks (client_id);
create index if not exists payments_client_idx on public.payments (client_id);
create index if not exists packages_client_idx on public.packages (client_id);

-- عدّاد الإشعارات غير المقروءة في الشريط العلوي
create index if not exists notifications_unread_idx on public.notifications (owner_id) where read_at is null;

-- حذف عميل أو مهمة يفحص الجداول المرتبطة؛ بدون فهرس على المفتاح الأجنبي يصير فحصًا كاملًا
create index if not exists tasks_package_idx on public.tasks (package_id) where package_id is not null;
create index if not exists payments_task_idx on public.payments (task_id) where task_id is not null;
create index if not exists payments_package_idx on public.payments (package_id) where package_id is not null;
create index if not exists appointments_client_idx on public.appointments (client_id) where client_id is not null;

-- تذكير المواعيد (كل ١٥ دقيقة) يبحث في مواعيد كل المستخدمين خلال الساعة القادمة
create index if not exists appointments_starts_idx on public.appointments (starts_at);
