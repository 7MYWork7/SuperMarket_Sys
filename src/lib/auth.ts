import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";

const MAX_LOGIN_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_REFRESH_INTERVAL_MS = 60 * 1000; // 60 seconds

const failedLoginAttempts = new Map<string, number[]>();

function getRecentAttempts(key: string, now: number): number[] {
  const attempts = failedLoginAttempts.get(key) ?? [];
  const valid = attempts.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (valid.length === 0) {
    failedLoginAttempts.delete(key);
  } else if (valid.length !== attempts.length) {
    failedLoginAttempts.set(key, valid);
  }
  return valid;
}

function recordFailedAttempt(key: string, now: number): void {
  if (failedLoginAttempts.size > 1000) {
    for (const k of Array.from(failedLoginAttempts.keys())) {
      getRecentAttempts(k, now);
    }
  }
  const recent = getRecentAttempts(key, now);
  recent.push(now);
  failedLoginAttempts.set(key, recent);
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        username: { label: "اسم المستخدم", type: "text" },
        password: { label: "كلمة المرور", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) {
          throw new Error("بيانات تسجيل الدخول مطلوبة");
        }

        const normalizedUsername = credentials.username.trim().toLowerCase();
        const now = Date.now();
        const recentAttempts = getRecentAttempts(normalizedUsername, now);

        if (recentAttempts.length >= MAX_LOGIN_ATTEMPTS) {
          throw new Error(
            "تم تجاوز الحد الأقصى لمحاولات تسجيل الدخول. يرجى المحاولة بعد 15 دقيقة"
          );
        }

        const user = await prisma.user.findUnique({
          where: { username: credentials.username.trim() },
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        });

        if (!user) {
          recordFailedAttempt(normalizedUsername, now);
          throw new Error("اسم المستخدم أو كلمة المرور غير صحيحة");
        }

        if (!user.isActive) {
          throw new Error("الحساب غير نشط. يرجى الاتصال بالمسؤول");
        }

        const isPasswordValid = await compare(
          credentials.password,
          user.passwordHash
        );

        if (!isPasswordValid) {
          recordFailedAttempt(normalizedUsername, now);
          throw new Error("اسم المستخدم أو كلمة المرور غير صحيحة");
        }

        failedLoginAttempts.delete(normalizedUsername);

        // Update last login
        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });

        return {
          id: user.id,
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          role: user.role.name,
          roleId: user.roleId,
          isActive: user.isActive,
          permissions: user.role.permissions.map((rp) => ({
            resource: rp.permission.resource,
            action: rp.permission.action,
          })),
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
        token.fullName = user.fullName;
        token.role = user.role;
        token.roleId = user.roleId;
        token.isActive = user.isActive;
        token.permissions = user.permissions;
        token.lastRefreshed = Date.now();
        return token;
      }

      const now = Date.now();
      if (
        token.id &&
        (!token.lastRefreshed ||
          now - token.lastRefreshed > SESSION_REFRESH_INTERVAL_MS)
      ) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id },
            select: {
              isActive: true,
              fullName: true,
              roleId: true,
              role: {
                select: {
                  name: true,
                  permissions: {
                    include: {
                      permission: true,
                    },
                  },
                },
              },
            },
          });

          if (!dbUser || !dbUser.isActive) {
            token.isActive = false;
            token.permissions = [];
          } else {
            token.isActive = dbUser.isActive;
            token.fullName = dbUser.fullName;
            token.role = dbUser.role.name;
            token.roleId = dbUser.roleId;
            token.permissions = dbUser.role.permissions.map((rp) => ({
              resource: rp.permission.resource,
              action: rp.permission.action,
            }));
          }
          token.lastRefreshed = now;
        } catch {
          // Preserve existing token claims if database is temporarily unavailable
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.username = token.username as string;
        session.user.fullName = token.fullName as string;
        session.user.role = token.role as string;
        session.user.roleId = token.roleId as string;
        session.user.isActive = token.isActive !== false;
        session.user.permissions = token.permissions as Array<{
          resource: string;
          action: string;
        }>;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60, // 24 hours
  },
  secret: process.env.NEXTAUTH_SECRET,
};
