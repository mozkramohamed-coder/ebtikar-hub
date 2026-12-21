import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** صفحات متاحة بدون تسجيل دخول */
const PUBLIC = ["/login", "/register", "/forgot", "/verify", "/auth", "/terms", "/privacy", "/api/cron"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  // يجدد الجلسة ويتحقق منها لدى Supabase (لا تعتمد على getSession هنا)
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC.some((p) => path === p || path.startsWith(`${p}/`));

  const redirect = (to: string, keepNext = false) => {
    const u = request.nextUrl.clone();
    u.pathname = to;
    u.search = keepNext && path !== "/" ? `?next=${encodeURIComponent(path + request.nextUrl.search)}` : "";
    const r = NextResponse.redirect(u);
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    return r;
  };

  const isApi = path.startsWith("/api/");
  if (!user && !isPublic && path !== "/reset") {
    // الواجهات البرمجية ترد بخطأ واضح بدل التحويل لصفحة الدخول
    if (isApi) return NextResponse.json({ error: "انتهت الجلسة. سجّل الدخول مرة أخرى." }, { status: 401 });
    return redirect("/login", true);
  }

  if (user) {
    // التحقق بخطوتين: لو المستخدم مفعّله ولم يُكمل الخطوة الثانية في هذه الجلسة
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const needsMfa = aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2";
    if (needsMfa && isApi) return NextResponse.json({ error: "أكمل التحقق بخطوتين أولًا." }, { status: 403 });
    if (needsMfa && path !== "/mfa" && !path.startsWith("/auth")) return redirect("/mfa");
    if (!needsMfa && (path === "/login" || path === "/register" || path === "/mfa")) return redirect("/");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|icons/|sw.js|offline.html|manifest.webmanifest|.*\\.(?:svg|png|jpg|ico|webp|woff2)$).*)"],
};
