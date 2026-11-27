#!/bin/sh
set -e

echo "⏳ Waiting for PostgreSQL..."
until npx prisma db execute --stdin <<'EOF'
SELECT 1
EOF
do
  echo "   ...not ready yet, retrying in 2s"
  sleep 2
done

echo "✅ PostgreSQL is ready"
echo "🔄 Running database migrations..."
npx prisma db push --skip-generate

echo "🌱 Seeding database (skipped if already seeded)..."
npx tsx prisma/seed.ts || echo "⚠️  Seed skipped (already done or error)"

echo "🚀 Starting Next.js..."
exec node server.js
