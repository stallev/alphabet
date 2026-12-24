import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import NextAuth from 'next-auth';
import authConfig from '@/server/auth/auth.config';

const { auth } = NextAuth(authConfig);

const LOCALES = ['ru', 'en'] as const;
type AppLocale = (typeof LOCALES)[number];
const DEFAULT_LOCALE: AppLocale = 'ru';

function isLocale(value: string): value is AppLocale {
  return (LOCALES as readonly string[]).includes(value);
}

function detectLocale(request: NextRequest): AppLocale {
  const cookie = request.cookies.get('locale')?.value;
  if (cookie && isLocale(cookie)) return cookie;
  const accept = request.headers.get('accept-language')?.toLowerCase() ?? '';
  if (accept.includes('ru')) return 'ru';
  return 'en';
}

function pathnameLocale(pathname: string): AppLocale | null {
  const segment = pathname.split('/')[1];
  return segment && isLocale(segment) ? segment : null;
}

/**
 * Next.js 16 request interception (replaces middleware.ts).
 * Only auth.config.ts is imported — no Prisma, Edge-safe.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protect all /admin routes (except login page itself)
  const isAdminRoute =
    pathname.startsWith('/admin') && pathname !== '/admin/login';
  // Protect all /api/admin routes
  const isAdminApi = pathname.startsWith('/api/admin');

  if (isAdminRoute || isAdminApi) {
    const session = await auth();

    if (!session?.user?.role || session.user.role !== 'admin') {
      const loginUrl = new URL('/admin/login', request.url);
      loginUrl.searchParams.set('callbackUrl', pathname);
      return Response.redirect(loginUrl);
    }
  }

  const locale = pathnameLocale(pathname);
  const requestHeaders = new Headers(request.headers);
  if (locale) {
    requestHeaders.set('x-locale', locale);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Root redirect to localized home.
  if (pathname === '/') {
    const target = detectLocale(request);
    const url = request.nextUrl.clone();
    url.pathname = `/${target}`;
    return NextResponse.redirect(url);
  }

  // Legacy non-localized game URLs -> localized.
  if (
    pathname === '/alphabet' ||
    pathname.startsWith('/alphabet/') ||
    pathname === '/timeline' ||
    pathname.startsWith('/timeline/')
  ) {
    const target = detectLocale(request);
    const url = request.nextUrl.clone();
    url.pathname = `/${target}${pathname}`;
    return NextResponse.redirect(url, 308);
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    // Match all paths except static files, images, and _next internals
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
