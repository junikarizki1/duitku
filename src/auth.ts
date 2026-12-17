import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import bcrypt from 'bcryptjs';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import {
  createUserWithDefaults,
  EmailAlreadyRegisteredError,
  findUserByEmail,
} from '@/lib/data/user';
import { isGoogleAuthEnabled, isRegistrationAllowed } from '@/lib/google-auth';
import { loginSchema } from '@/lib/validators';
import { authConfig } from './auth.config';

const googleProvider = Google({
  clientId: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60,
  },
  providers: [
    ...(isGoogleAuthEnabled() ? [googleProvider] : []),
    Credentials({
      name: 'Kredensial',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Kata Sandi', type: 'password' },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const { email, password } = parsed.data;
        try {
          const db = getDb();

          const [user] = await db
            .select({
              id: users.id,
              email: users.email,
              name: users.name,
              passwordHash: users.passwordHash,
            })
            .from(users)
            .where(sql`lower(${users.email}) = ${email}`)
            .limit(1);

          if (!user || !user.passwordHash) {
            return null;
          }

          const isValid = await bcrypt.compare(password, user.passwordHash);
          if (!isValid) {
            return null;
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name,
          };
        } catch (err) {
          const errName = err instanceof Error ? err.name : 'UnknownError';
          const pgCode = (err as { code?: string })?.code;
          console.error('[auth/authorize] error:', errName, pgCode ?? '');
          throw err;
        }
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account }) {
      if (account?.provider !== 'google') {
        return true;
      }

      const email = user.email?.trim().toLowerCase();
      if (!email) {
        return '/masuk?error=google-gagal';
      }

      try {
        const existing = await findUserByEmail(email);
        if (existing) {
          user.id = existing.id;
          user.name = existing.name;
          user.email = existing.email;
          return true;
        }

        if (!isRegistrationAllowed()) {
          return '/masuk?error=google-daftar-nonaktif';
        }

        try {
          const created = await createUserWithDefaults({
            name: (user.name?.trim() || email.split('@')[0]).slice(0, 80),
            email,
            passwordHash: null,
          });
          user.id = created.id;
          user.name = created.name;
          user.email = created.email;
          return true;
        } catch (err) {
          if (err instanceof EmailAlreadyRegisteredError) {
            const again = await findUserByEmail(email);
            if (again) {
              user.id = again.id;
              user.name = again.name;
              user.email = again.email;
              return true;
            }
          }
          throw err;
        }
      } catch (err) {
        const errName = err instanceof Error ? err.name : 'UnknownError';
        const pgCode = (err as { code?: string })?.code;
        console.error('[auth/google] error:', errName, pgCode ?? '');
        return '/masuk?error=google-gagal';
      }
    },
    async jwt({ token, user, account, trigger, session }) {
      if (user) {
        if (account?.provider === 'google' && user.email) {
          const dbUser = await findUserByEmail(user.email);
          token.id = dbUser?.id ?? user.id;
          token.name = dbUser?.name ?? user.name;
          token.email = dbUser?.email ?? user.email;
        } else {
          token.id = user.id;
          token.name = user.name;
          token.email = user.email;
        }
      }
      if (trigger === 'update' && session && typeof session === 'object') {
        const updatedName = (session as { name?: unknown }).name;
        if (typeof updatedName === 'string' && updatedName.trim()) {
          token.name = updatedName.trim();
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = String(token.id);
        if (token.name) session.user.name = String(token.name);
        if (token.email) session.user.email = String(token.email);
      }
      return session;
    },
  },
});
