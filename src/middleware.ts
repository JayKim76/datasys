import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { i18n } from './i18n-config';
import { match as matchLocale } from '@formatjs/intl-localematcher';
import Negotiator from 'negotiator';

function getLocale(request: NextRequest): string | undefined {
    // Negotiator expects plain object so we need to transform headers
    const negotiatorHeaders: Record<string, string> = {};
    request.headers.forEach((value, key) => (negotiatorHeaders[key] = value));

    // @ts-expect-error locales are readonly
    const locales: string[] = i18n.locales;

    // Use negotiator and intl-localematcher to get best locale
    const languages = new Negotiator({ headers: negotiatorHeaders }).languages(
        locales
    );

    const locale = matchLocale(languages, locales, i18n.defaultLocale);

    return locale;
}

function unauthorizedResponse() {
    return new NextResponse('Auth Required', {
        status: 401,
        headers: { 'WWW-Authenticate': 'Basic realm="Secure Area"' },
    });
}

export function middleware(request: NextRequest) {
    const pathname = request.nextUrl.pathname;

    // Basic Auth for Admin
    if (pathname.includes('/admin')) {
        const adminUser = process.env.ADMIN_USER;
        const adminPassword = process.env.ADMIN_PASSWORD;

        // Fail closed: without configured credentials, never fall back to a default password.
        if (!adminUser || !adminPassword) {
            console.error('ADMIN_USER / ADMIN_PASSWORD are not configured. /admin is disabled.');
            return new NextResponse('Service Unavailable', {
                status: 503,
                headers: { 'Cache-Control': 'no-store' },
            });
        }

        const basicAuth = request.headers.get('authorization');
        if (!basicAuth || !basicAuth.startsWith('Basic ')) {
            return unauthorizedResponse();
        }

        let decoded = '';
        try {
            decoded = atob(basicAuth.slice('Basic '.length).trim());
        } catch {
            return unauthorizedResponse();
        }

        const separatorIndex = decoded.indexOf(':');
        const user = separatorIndex >= 0 ? decoded.slice(0, separatorIndex) : '';
        const pwd = separatorIndex >= 0 ? decoded.slice(separatorIndex + 1) : '';

        if (user !== adminUser || pwd !== adminPassword) {
            return unauthorizedResponse();
        }
        // authorized: proceed to locale check
    }

    // Metadata routes (robots.txt / sitemap.xml) and static files must pass through untouched.
    if (
        pathname === '/robots.txt' ||
        pathname === '/sitemap.xml' ||
        pathname.startsWith('/_next') ||
        pathname.startsWith('/api') ||
        /\.[^/]+$/.test(pathname) // file extension (e.g. .svg, .png)
    ) {
        return NextResponse.next();
    }

    // Check if there is any supported locale in the pathname
    const pathnameIsMissingLocale = i18n.locales.every(
        (locale) => !pathname.startsWith(`/${locale}/`) && pathname !== `/${locale}`
    );

    // Redirect if there is no locale
    if (pathnameIsMissingLocale) {
        const locale = getLocale(request);

        // e.g. incoming request is /products
        // The new URL is now /en/products
        return NextResponse.redirect(
            new URL(
                `/${locale}${pathname.startsWith('/') ? '' : '/'}${pathname}`,
                request.url
            )
        );
    }
}

export const config = {
    // Matcher ignoring `/_next/` and `/api/`, plus metadata routes
    matcher: ['/((?!api|_next/static|_next/image|favicon.ico|robots\\.txt|sitemap\\.xml).*)'],
};
