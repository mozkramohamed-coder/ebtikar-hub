import Link from "next/link";
import { UsersRound } from "lucide-react";
import { requireUser } from "@/lib/data";
import { inviteOf, isLinked } from "@/lib/team";
import { SwitchButton } from "./space-buttons";

/** أعلى المساحة الخاصة: دعوة تنتظر الرد، أو طريق العودة إلى مهام الفريق */
export async function TeamBar() {
  const { user } = await requireUser();
  const invite = inviteOf(user);
  if (!invite && !isLinked(user)) return null;
  return (
    <div className="no-print flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 bg-b-50 px-4 py-2 text-sm text-ink-2">
      <span className="flex min-w-0 items-center gap-2 font-semibold">
        <UsersRound className="size-4 shrink-0 text-b-600" aria-hidden />
        <span className="min-w-0">{invite ? `يدعوك ${invite.team} إلى فريقه` : `أنت في مساحتك الخاصة، وعضو في فريق ${user.app_metadata.team ?? ""}`}</span>
      </span>
      {invite ? (
        <Link href="/join" className="btn btn-primary btn-sm">
          عرض الدعوة
        </Link>
      ) : (
        <SwitchButton to="team" className="btn btn-soft btn-sm">
          مهامي في الفريق
        </SwitchButton>
      )}
    </div>
  );
}
