import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

// Herkese açık yollar (D2 §1.1). Geri kalan her şey giriş ister.
const PUBLIC_EXACT = new Set(["/", "/giris", "/kvkk", "/hata", "/kurulum", "/sifre-yenile"]);

function isPublic(path: string) {
  return PUBLIC_EXACT.has(path) || path.startsWith("/davet/");
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (isPublic(pathname)) return NextResponse.next();

  // İyimser denetim: çerez yoksa girişe. Gerçek oturum denetimi sunucu bileşenlerinde de yapılır.
  if (!getSessionCookie(req)) {
    const url = new URL("/giris", req.url);
    url.searchParams.set("sonra", pathname + search);
    return NextResponse.redirect(url);
  }

  // /admin: rol gerçek oturumdan okunur.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const session = await auth.api.getSession({ headers: req.headers });
    if (!session) return NextResponse.redirect(new URL("/giris", req.url));
    if ((session.user as { role?: string }).role !== "admin") return NextResponse.redirect(new URL("/ilanlar", req.url));
  }
  // (app) düzeni yol bilmez; başlangıç yönlendirmesi /admin'i dışarıda bırakmak için buradan okur.
  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|woff2?)$).*)"],
};
