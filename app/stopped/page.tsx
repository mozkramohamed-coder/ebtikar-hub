import Link from "next/link";
import { requireUser } from "@/lib/data";
import { inviteOf, isLinked } from "@/lib/team";
import { SwitchButton } from "@/components/space-buttons";
import { Logo } from "@/components/ui";

export const metadata = { title: "الحساب موقوف" };

/** يصل إليها الموظف الموقوف حسابه */
export default async function StoppedPage() {
  const { user } = await requireUser();
  const linked = isLinked(user);
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <Logo className="mx-auto h-12 w-auto" />
        <h1 className="mt-6 text-2xl font-bold">{linked ? "عضويتك في الفريق متوقفة" : "هذا الحساب موقوف"}</h1>
        <p className="mt-2 max-w-sm leading-7 text-ink-2">لا يمكنك رؤية المهام الآن. تواصل مع صاحب العمل لإعادة تفعيل حسابك.</p>
        {inviteOf(user) && (
          <Link href="/join" className="btn btn-primary mt-6">
            عرض الدعوة الجديدة
          </Link>
        )}
        {linked && (
          <div className="mt-6">
            <SwitchButton to="own" className="btn btn-primary">
              الانتقال إلى مساحتي الخاصة
            </SwitchButton>
          </div>
        )}
        <form action="/auth/signout" method="post" className="mt-3">
          <button className={`btn ${linked ? "btn-ghost" : "btn-primary"}`}>تسجيل الخروج</button>
        </form>
      </div>
    </main>
  );
}
