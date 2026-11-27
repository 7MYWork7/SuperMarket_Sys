import { getServerSession, type Session } from "next-auth";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";

export interface PermissionCheck {
  resource: string;
  action: string;
}

export const SAFE_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  fullName: true,
  phone: true,
  isActive: true,
  roleId: true,
} as const;

const SENSITIVE_KEYS = new Set([
  "passwordHash",
  "password",
  "hashedPassword",
  "token",
  "secret",
]);

function sanitizeRecursive(
  value: unknown,
  seen: WeakSet<object>
): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    // Handle Decimal-like objects safely without requiring Prisma runtime class
    const maybeDecimal = value as { toNumber?: unknown; toJSON?: unknown };
    if (typeof maybeDecimal.toNumber === "function") {
      try {
        const num = (maybeDecimal.toNumber as () => number)();
        return Number.isFinite(num) ? num : null;
      } catch {
        // Fallback below
      }
    }

    if (seen.has(value)) {
      return "[Circular]";
    }
    seen.add(value);

    if (Array.isArray(value)) {
      return value
        .map((item) => sanitizeRecursive(item, seen))
        .filter((item) => item !== undefined);
    }

    if (typeof maybeDecimal.toJSON === "function") {
      try {
        const jsonVal = (maybeDecimal.toJSON as () => unknown)();
        if (jsonVal !== value) {
          return sanitizeRecursive(jsonVal, seen);
        }
      } catch {
        // Continue with object keys
      }
    }

    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key) || val === undefined || typeof val === "function") {
        continue;
      }
      result[key] = sanitizeRecursive(val, seen);
    }
    return result;
  }
  return undefined;
}

export function sanitizeAuditData(
  data: unknown
): Prisma.InputJsonValue | undefined {
  if (data === null || data === undefined) {
    return undefined;
  }
  const sanitized = sanitizeRecursive(data, new WeakSet<object>());
  if (sanitized === null || sanitized === undefined) {
    return undefined;
  }
  return sanitized as Prisma.InputJsonValue;
}

export function hasPermission(
  session: Session | null,
  resource: string,
  action: string
): boolean {
  if (!session?.user || session.user.isActive === false) {
    return false;
  }
  const permissions = session.user.permissions ?? [];
  return permissions.some(
    (p) => p.resource === resource && p.action === action
  );
}

export function hasAnyPermission(
  session: Session | null,
  checks: PermissionCheck[]
): boolean {
  if (!session?.user || session.user.isActive === false) {
    return false;
  }
  return checks.some((check) =>
    hasPermission(session, check.resource, check.action)
  );
}

export async function requireAuth(): Promise<
  | { session: Session; error: null }
  | { session: null; error: NextResponse }
> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return {
      session: null,
      error: NextResponse.json({ error: "غير مصرح" }, { status: 401 }),
    };
  }
  if (session.user.isActive === false) {
    return {
      session: null,
      error: NextResponse.json({ error: "الحساب غير نشط" }, { status: 403 }),
    };
  }
  return { session, error: null };
}

export async function requirePermission(
  resource: string,
  action: string
): Promise<
  | { session: Session; error: null }
  | { session: null; error: NextResponse }
> {
  const authResult = await requireAuth();
  if (authResult.error) {
    return authResult;
  }
  if (!hasPermission(authResult.session, resource, action)) {
    return {
      session: null,
      error: NextResponse.json(
        { error: "ليس لديك صلاحية تنفيذ هذا الإجراء" },
        { status: 403 }
      ),
    };
  }
  return authResult;
}

export async function requireAnyPermission(
  checks: PermissionCheck[]
): Promise<
  | { session: Session; error: null }
  | { session: null; error: NextResponse }
> {
  const authResult = await requireAuth();
  if (authResult.error) {
    return authResult;
  }
  if (!hasAnyPermission(authResult.session, checks)) {
    return {
      session: null,
      error: NextResponse.json(
        { error: "ليس لديك صلاحية تنفيذ هذا الإجراء" },
        { status: 403 }
      ),
    };
  }
  return authResult;
}
