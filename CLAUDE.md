# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Arabic, RTL supermarket-management application built with Next.js 14 App Router, TypeScript, Tailwind CSS, NextAuth credentials authentication, PostgreSQL, and Prisma. The `@/*` TypeScript alias resolves to `src/*`.

## Commands

```bash
npm install                 # install dependencies; postinstall runs prisma generate
npm run dev                 # start the development server at http://localhost:3000
npm run build               # create a production build
npm run start               # serve the production build
npm run lint                # run Next.js ESLint
npx tsc --noEmit            # type-check without emitting files

npm run db:push             # synchronize prisma/schema.prisma with DATABASE_URL
npm run db:migrate          # create/apply a development Prisma migration
npm run db:seed             # seed roles, demo users, products, warehouse, and settings
npm run db:studio           # open Prisma Studio
npx prisma generate         # regenerate Prisma Client when the schema changes
npx prisma validate         # validate the Prisma schema
```

There is no automated test runner or single-test command configured. `TESTING.md` is the manual regression checklist; use it to select affected flows after changes.

## Required local setup

- Copy `.env.example` to `.env` and set `DATABASE_URL`, `NEXTAUTH_URL`, and `NEXTAUTH_SECRET`.
- Use PostgreSQL 14+ and Node.js 18+.
- The canonical Prisma schema is `prisma/schema.prisma` (with migrations under `prisma/migrations/`); the idempotent seed script is `prisma/seed.ts`.
- Seeded development credentials are documented in `README.md` and `INSTALLATION.md`; do not use them outside local development.

## Architecture

- `src/app/` is the App Router entry point: root layout configures Arabic/RTL UI and providers, `login/` hosts authentication UI, `dashboard/` hosts protected application screens, and `api/` exposes route handlers.
- `src/middleware.ts` enforces session and active-account protection across `/dashboard/:path*` and `/api/:path*` (excluding `/api/auth/*`).
- `src/app/api/auth/[...nextauth]/route.ts` wires NextAuth. `src/lib/auth.ts` defines credential validation (with login rate limiting), JWT session claims (periodically refreshed), and `src/lib/rbac.ts` enforces route-level RBAC (`requireAuth`, `requirePermission`, `requireAnyPermission`), `SAFE_USER_SELECT`, and `sanitizeAuditData`. Preserve RBAC checks in both UI and API work.
- API route handlers use `src/lib/prisma.ts`, which owns the singleton Prisma Client. Query data in route handlers rather than instantiating new clients.
- `prisma/schema.prisma` models the domain: users/RBAC, catalogue/inventory, customers/suppliers, sales/purchases/returns, cash registers, finance, audit logs, notifications, and settings. Sales and stock changes affect linked inventory, balances, payments, and audit-style records, so make related writes transactional.
- `src/components/providers/` supplies React Query and theme state. Dashboard and layout components are organized under `src/components/dashboard/` and `src/components/layout/`; reusable styling helpers are in `src/lib/utils.ts`.
- `src/app/dashboard/pos/page.tsx` uses Zustand for local POS cart state. Use React Query for server data/cache concerns and React Hook Form plus Zod for form validation.

## UI conventions

- The application is Arabic-first and RTL. Keep Arabic labels/messages and verify RTL layouts, tables, icons, and responsive behavior when changing UI.
- Light, dark, and system themes are supported via `next-themes`; new visual elements must work in all three modes.
- Tailwind is the established styling system; use the shared `cn` helper from `@/lib/utils` for conditional class names.

## Current verification baseline

- `npx prisma validate` passes when `DATABASE_URL` is configured (verified against `prisma/schema.prisma` with a process-scoped PostgreSQL URL).
- `npx tsc --noEmit` passes (`exit 0`).
- `npm run lint` passes (`exit 0`) with zero errors and pre-existing `react-hooks/exhaustive-deps` warnings across client dashboard pages.
- `npm run build` succeeds (`exit 0`), compiling all App Router routes and `src/middleware.ts`.
