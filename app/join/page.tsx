import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/data";
import { businessName } from "@/lib/employee";
import { inviteOf, isEmployee, isLinked } from "@/lib/team";
import { InviteButtons, SwitchButton } from "@/components/space-buttons";
import { Logo } from "@/components/ui";

export const metadata = { title: "الانضمام إلى الفريق" };

/** دعوة لصاحب حساب قائم، أو رابط من مهام الفريق فُتح من مساحته الخاصة */
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ user }, { next }] = await Promise.all([requireUser(), searchParams]);
  const invite = inviteOf(user);
  if (!invite && isEmployee(user)) redirect("/my");
  const team = invite ? await businessName(invite.owner) : isLinked(user) ? String(user.app_metadata.team ?? "") : "";
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <div className="w-full max-w-[420px] animate-rise text-center">
        <Logo className="mx-auto h-12 w-auto" />
        {invite ? (
          <>
            <h1 className="mt-6 text-2xl leading-10 font-bold">يدعوك {team} إلى فريقه</h1>
            <p className="mt-1 truncate text-sm text-ink-3" dir="ltr">
              {user.email}
            </p>
            <ul className="card my-6 list-disc space-y-2 py-4 ps-9 pe-4 text-start leading-7 text-ink-2">
              <li>ترى المهام المسندة إليك ومواعيدها، وتسلّم عملك منها.</li>
              <li>كلمة مرورك لا تتغير، ولا يستطيع {team} تغييرها.</li>
              <li>بياناتك في حسابك تبقى لك وحدك، وتنتقل إليها متى شئت.</li>
            </ul>
            <InviteButtons />
          </>
        ) : team ? (
          <>
            <h1 className="mt-6 text-2xl font-bold">مهامك في فريق {team}</h1>
            <p className="mt-2 mb-6 leading-7 text-ink-2">أنت الآن في مساحتك الخاصة. انتقل إلى الفريق لفتح هذه الصفحة.</p>
            <SwitchButton to="team" next={next} className="btn btn-primary w-full">
              الانتقال إلى مهامي
            </SwitchButton>
            <Link href="/" className="btn btn-ghost mt-3 w-full">
              البقاء في مساحتي
            </Link>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-bold">لا توجد دعوة الآن</h1>
            <p className="mt-2 mb-6 leading-7 text-ink-2">ربما رددت عليها من قبل، أو ألغاها صاحبها.</p>
            <Link href="/" className="btn btn-primary w-full">
              الصفحة الرئيسية
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
