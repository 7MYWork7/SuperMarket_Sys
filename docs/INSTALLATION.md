# Installation Guide - Supermarket Management System

## Quick Start

Follow these steps to get the system running:

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up Environment Variables

Copy the example environment file:

```bash
cp .env.example .env
```

Then edit `.env` and update the following:

```env
# Database Connection
DATABASE_URL="postgresql://username:password@localhost:5432/supermarket_db"

# NextAuth Configuration
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="your-random-secret-here"

# Application Environment
NODE_ENV="development"
```

**Generate a secure NEXTAUTH_SECRET:**

```bash
# On Linux/Mac:
openssl rand -base64 32

# On Windows (PowerShell):
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

### 3. Create PostgreSQL Database

**Option A: Using psql command line**

```bash
psql -U postgres
CREATE DATABASE supermarket_db;
\q
```

**Option B: Using pgAdmin**
1. Open pgAdmin
2. Right-click on "Databases"
3. Select "Create" > "Database"
4. Enter "supermarket_db" as the database name
5. Click "Save"

**Option C: Using Docker**

```bash
docker run --name supermarket-postgres \
  -e POSTGRES_PASSWORD=yourpassword \
  -e POSTGRES_DB=supermarket_db \
  -p 5432:5432 \
  -d postgres:14
```

### 4. Initialize Database Schema

```bash
npx prisma db push
```

This will create all the necessary tables in your database.

### 5. Seed Initial Data

```bash
npm run db:seed
```

This will populate your database with:
- System roles and permissions
- Demo user accounts
- Sample products and categories
- Sample customers and suppliers
- Initial warehouse
- System settings

### 6. Start the Development Server

```bash
npm run dev
```

Open your browser and navigate to: **http://localhost:3000**

You should be redirected to the login page.

## Login Credentials

### Administrator Account (Full Access)
- **Username:** `admin`
- **Password:** `admin123`

### Cashier Account (Limited Access)
- **Username:** `cashier`
- **Password:** `cashier123`

## Post-Installation Steps

### 1. Change Default Passwords

⚠️ **IMPORTANT:** For production use, immediately change the default passwords:

1. Log in as admin
2. Go to Settings > Users
3. Update passwords for all default accounts

### 2. Configure System Settings

1. Navigate to Settings
2. Update company information
3. Configure tax rates
4. Set up additional warehouses if needed

### 3. Add Your Products

1. Go to Products > Categories and set up your product categories
2. Add brands (optional)
3. Start adding your products

### 4. Set Up Users and Roles

1. Create user accounts for your staff
2. Assign appropriate roles
3. Customize permissions as needed

## Troubleshooting

### Database Connection Issues

**Error: "Cannot connect to database"**

- Verify PostgreSQL is running: `sudo service postgresql status` (Linux) or check Services (Windows)
- Check your DATABASE_URL in `.env` file
- Ensure the database exists: `psql -U postgres -l`
- Verify PostgreSQL is accepting connections on port 5432

### Port Already in Use

**Error: "Port 3000 is already in use"**

```bash
# Option 1: Use a different port
PORT=3001 npm run dev

# Option 2: Find and kill the process using port 3000
# On Linux/Mac:
lsof -ti:3000 | xargs kill -9

# On Windows (PowerShell):
Get-Process -Id (Get-NetTCPConnection -LocalPort 3000).OwningProcess | Stop-Process
```

### Prisma Issues

**Error: "Prisma Client not generated"**

```bash
npx prisma generate
```

**Need to reset the database?**

⚠️ **WARNING:** This will delete all data!

```bash
npx prisma db push --force-reset
npm run db:seed
```

### Node Version Issues

Ensure you're using Node.js 18 or higher:

```bash
node --version
```

If you need to upgrade, use [nvm](https://github.com/nvm-sh/nvm):

```bash
nvm install 18
nvm use 18
```

## Production Deployment

### Environment Variables

For production, update `.env` with:

```env
NODE_ENV="production"
NEXTAUTH_URL="https://yourdomain.com"
NEXTAUTH_SECRET="a-very-secure-random-secret"
DATABASE_URL="postgresql://user:pass@your-db-host:5432/db_name"
```

### Build for Production

```bash
npm run build
```

### Start Production Server

```bash
npm start
```

### Recommended Production Setup

1. **Use a process manager** (PM2):
```bash
npm install -g pm2
pm2 start npm --name "supermarket" -- start
```

2. **Set up a reverse proxy** (Nginx):
```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

3. **Enable SSL with Let's Encrypt**:
```bash
sudo certbot --nginx -d yourdomain.com
```

4. **Database Backup**:
```bash
# Daily backup script
pg_dump supermarket_db > backup_$(date +%Y%m%d).sql
```

## Additional Commands

```bash
# Open Prisma Studio (Database GUI)
npm run db:studio

# Create a new migration
npm run db:migrate

# Reset database and reseed
npx prisma migrate reset

# Check for TypeScript errors
npx tsc --noEmit

# Format code
npx prettier --write .
```

## Getting Help

If you encounter any issues:

1. Check the [README.md](./README.md) for detailed documentation
2. Review the logs in the terminal
3. Open an issue on GitHub
4. Contact support

## Next Steps

- Explore the dashboard
- Set up your products and inventory
- Configure POS settings
- Train your staff
- Start selling!

---

**System Version:** 1.0.0  
**Last Updated:** August 2026
