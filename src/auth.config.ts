import type { NextAuthConfig } from 'next-auth';
import { NextResponse } from 'next/server';

const AUTH_PAGES = new Set(['/masuk', '/daftar', '/login', '/register']);

export const authConfig = {
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  trustHost: true,
  pages: {
    signIn: '/masuk',
  },
  session: {
    strategy: 'jwt',
  },
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const pathname = nextUrl.pathname;
      const isLoggedIn = !!auth?.user;

      if (pathname === '/api/health' || pathname.startsWith('/api/auth')) {
        return true;
      }

      if (pathname.startsWith('/api/')) {
        if (!isLoggedIn) {
          return NextResponse.json(
            { error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.' },
            { status: 401 }
          );
        }
        return true;
      }

      if (AUTH_PAGES.has(pathname)) {
        if (isLoggedIn) {
          return NextResponse.redirect(new URL('/', nextUrl));
        }
        return true;
      }

      if (!isLoggedIn) {
        return false; // Redirects to /masuk
      }

      return true;
    },
  },
} satisfies NextAuthConfig;
