import { Mark } from "@/components/ui";

export const metadata = { title: "الحساب موقوف" };

/** يصل إليها الموظف الموقوف حسابه */
export default function StoppedPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <Mark className="mx-auto size-16" />
        <h1 className="mt-6 text-2xl font-bold">هذا الحساب موقوف</h1>
        <p className="mt-2 max-w-sm leading-7 text-ink-2">لا يمكنك رؤية المهام الآن. تواصل مع صاحب العمل لإعادة تفعيل حسابك.</p>
        <form action="/auth/signout" method="post" className="mt-6">
          <button className="btn btn-primary">تسجيل الخروج</button>
        </form>
      </div>
    </main>
  );
}
