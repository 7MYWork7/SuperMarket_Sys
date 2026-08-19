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

npm run db:push             # synchronize the root schema.prisma with DATABASE_URL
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
- The canonical Prisma schema is the repository-root `schema.prisma` (not `prisma/schema.prisma`); the seed script is `prisma/seed.ts`.
- Seeded development credentials are documented in `README.md` and `INSTALLATION.md`; do not use them outside local development.

## Architecture

- `src/app/` is the App Router entry point: root layout configures Arabic/RTL UI and providers, `login/` hosts authentication UI, `dashboard/` hosts protected application screens, and `api/` exposes route handlers.
- `src/app/api/auth/[...nextauth]/route.ts` wires NextAuth. `src/lib/auth.ts` defines credential validation, JWT session claims, and role/permission helpers; preserve RBAC checks in both UI and API work.
- API route handlers use `src/lib/prisma.ts`, which owns the singleton Prisma Client. Query data in route handlers rather than instantiating new clients.
- `schema.prisma` models the domain: users/RBAC, catalogue/inventory, customers/suppliers, sales/purchases/returns, cash registers, finance, audit logs, notifications, and settings. Sales and stock changes affect linked inventory, balances, payments, and audit-style records, so make related writes transactional.
- `src/components/providers/` supplies React Query and theme state. Dashboard and layout components are organized under `src/components/dashboard/` and `src/components/layout/`; reusable styling helpers are in `src/lib/utils.ts`.
- `src/app/dashboard/pos/page.tsx` uses Zustand for local POS cart state. Use React Query for server data/cache concerns and React Hook Form plus Zod for form validation.

## UI conventions

- The application is Arabic-first and RTL. Keep Arabic labels/messages and verify RTL layouts, tables, icons, and responsive behavior when changing UI.
- Light, dark, and system themes are supported via `next-themes`; new visual elements must work in all three modes.
- Tailwind is the established styling system; use the shared `cn` helper from `@/lib/utils` for conditional class names.

## Current verification baseline

- `npm run lint` currently fails before project-specific linting because `.eslintrc.json` enables `@typescript-eslint/no-explicit-any` and `@typescript-eslint/no-unused-vars`, but the corresponding ESLint plugin is unavailable. It also reports an existing POS hook-dependency warning.
- `npx tsc --noEmit` currently fails in `src/app/dashboard/page.tsx` because values typed as `number | Prisma.Decimal` are assigned where `number` is required.
- Treat these as pre-existing baseline failures unless the task is specifically to resolve them; still run the relevant command after changes and report its actual result.
