# Deployment Guide - Production Setup

## نظام إدارة السوبر ماركت - دليل النشر للإنتاج

---

## 📋 جدول المحتويات

1. [متطلبات النظام](#متطلبات-النظام)
2. [التحضير للنشر](#التحضير-للنشر)
3. [إعداد قاعدة البيانات](#إعداد-قاعدة-البيانات)
4. [متغيرات البيئة](#متغيرات-البيئة)
5. [بناء التطبيق](#بناء-التطبيق)
6. [خيارات النشر](#خيارات-النشر)
7. [الأمان والحماية](#الأمان-والحماية)
8. [النسخ الاحتياطي](#النسخ-الاحتياطي)
9. [المراقبة والصيانة](#المراقبة-والصيانة)
10. [استكشاف الأخطاء](#استكشاف-الأخطاء)

---

## متطلبات النظام

### الحد الأدنى للمواصفات

**السيرفر:**
- CPU: 2 cores
- RAM: 4 GB
- Storage: 50 GB SSD
- OS: Ubuntu 20.04 LTS أو أحدث / Windows Server 2019 أو أحدث

**قاعدة البيانات:**
- PostgreSQL 14 أو أحدث
- 20 GB storage للبداية
- نسخ احتياطي تلقائي

**البرمجيات المطلوبة:**
- Node.js 18.x أو أحدث
- npm 9.x أو أحدث
- PostgreSQL 14+
- Nginx (للإنتاج)
- PM2 (لإدارة العمليات)
- Certbot (لشهادات SSL)

### المواصفات الموصى بها

**السيرفر:**
- CPU: 4 cores
- RAM: 8 GB
- Storage: 100 GB SSD
- Bandwidth: 100 Mbps

---

## التحضير للنشر

### 1. استنساخ المشروع

```bash
cd /var/www
git clone <repository-url> supermarket
cd supermarket
```

### 2. تثبيت المكتبات

```bash
npm ci --production
```

### 3. التحقق من الإصدارات

```bash
node --version  # v18.x.x أو أحدث
npm --version   # 9.x.x أو أحدث
psql --version  # 14.x أو أحدث
```

---

## إعداد قاعدة البيانات

### 1. إنشاء مستخدم قاعدة البيانات

```sql
-- كمستخدم postgres
sudo -u postgres psql

CREATE USER supermarket_user WITH PASSWORD 'your_secure_password_here';
CREATE DATABASE supermarket_prod OWNER supermarket_user;
GRANT ALL PRIVILEGES ON DATABASE supermarket_prod TO supermarket_user;
\q
```

### 2. تحسين أداء PostgreSQL

قم بتحرير `/etc/postgresql/14/main/postgresql.conf`:

```conf
# Memory Settings
shared_buffers = 1GB
effective_cache_size = 3GB
maintenance_work_mem = 256MB
work_mem = 16MB

# Checkpoint Settings
checkpoint_completion_target = 0.9
wal_buffers = 16MB

# Query Tuning
random_page_cost = 1.1
effective_io_concurrency = 200

# Connection Settings
max_connections = 100
```

أعد تشغيل PostgreSQL:

```bash
sudo systemctl restart postgresql
```

### 3. تمكين النسخ الاحتياطي التلقائي

أنشئ ملف `/etc/cron.daily/postgres-backup`:

```bash
#!/bin/bash
BACKUP_DIR="/var/backups/postgres"
DATE=$(date +%Y%m%d_%H%M%S)
DB_NAME="supermarket_prod"

mkdir -p $BACKUP_DIR

# Backup
pg_dump -U supermarket_user $DB_NAME | gzip > $BACKUP_DIR/${DB_NAME}_${DATE}.sql.gz

# Delete backups older than 30 days
find $BACKUP_DIR -name "*.sql.gz" -mtime +30 -delete

# Upload to S3 (optional)
# aws s3 cp $BACKUP_DIR/${DB_NAME}_${DATE}.sql.gz s3://your-bucket/backups/
```

اجعله قابلاً للتنفيذ:

```bash
sudo chmod +x /etc/cron.daily/postgres-backup
```

---

## متغيرات البيئة

### 1. إنشاء ملف .env للإنتاج

```bash
cd /var/www/supermarket
nano .env
```

### 2. محتوى .env للإنتاج

```env
# Database
DATABASE_URL="postgresql://supermarket_user:your_secure_password@localhost:5432/supermarket_prod?schema=public&connect_timeout=30&pool_timeout=30"

# NextAuth
NEXTAUTH_URL="https://yourdomain.com"
NEXTAUTH_SECRET="GENERATE_A_VERY_SECURE_RANDOM_STRING_HERE"

# Application
NODE_ENV="production"

# Optional: Sentry for error tracking
# SENTRY_DSN="your-sentry-dsn"

# Optional: Email settings
# SMTP_HOST="smtp.gmail.com"
# SMTP_PORT="587"
# SMTP_USER="your-email@gmail.com"
# SMTP_PASS="your-app-password"
```

### 3. توليد NEXTAUTH_SECRET آمن

```bash
openssl rand -base64 32
```

### 4. حماية ملف .env

```bash
chmod 600 .env
chown www-data:www-data .env
```

---

## بناء التطبيق

### 1. إنشاء جداول قاعدة البيانات

```bash
npx prisma db push
```

### 2. تعبئة البيانات الأولية

```bash
npm run db:seed
```

**⚠️ مهم:** قم بتغيير كلمات المرور الافتراضية فوراً!

### 3. بناء التطبيق

```bash
npm run build
```

### 4. التحقق من البناء

```bash
# يجب أن يظهر مجلد .next
ls -la .next/
```

---

## خيارات النشر

### الخيار 1: PM2 (موصى به)

#### 1. تثبيت PM2

```bash
sudo npm install -g pm2
```

#### 2. إنشاء ملف تكوين PM2

أنشئ `ecosystem.config.js`:

```javascript
module.exports = {
  apps: [{
    name: 'supermarket',
    script: 'npm',
    args: 'start',
    cwd: '/var/www/supermarket',
    instances: 2,
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: '/var/log/pm2/supermarket-error.log',
    out_file: '/var/log/pm2/supermarket-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,
    autorestart: true,
    max_restarts: 10,
    min_uptime: '10s'
  }]
};
```

#### 3. تشغيل التطبيق

```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

#### 4. أوامر PM2 المفيدة

```bash
# عرض الحالة
pm2 status

# عرض السجلات
pm2 logs supermarket

# إعادة تشغيل
pm2 restart supermarket

# إيقاف
pm2 stop supermarket

# مراقبة الأداء
pm2 monit
```

### الخيار 2: Systemd Service

أنشئ `/etc/systemd/system/supermarket.service`:

```ini
[Unit]
Description=Supermarket Management System
After=network.target postgresql.service

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/supermarket
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

تفعيل وتشغيل:

```bash
sudo systemctl daemon-reload
sudo systemctl enable supermarket
sudo systemctl start supermarket
sudo systemctl status supermarket
```

---

## إعداد Nginx (Reverse Proxy)

### 1. تثبيت Nginx

```bash
sudo apt update
sudo apt install nginx
```

### 2. إنشاء تكوين الموقع

أنشئ `/etc/nginx/sites-available/supermarket`:

```nginx
# Rate limiting
limit_req_zone $binary_remote_addr zone=api_limit:10m rate=10r/s;
limit_req_zone $binary_remote_addr zone=login_limit:10m rate=5r/m;

# Upstream
upstream supermarket_app {
    least_conn;
    server 127.0.0.1:3000 max_fails=3 fail_timeout=30s;
    server 127.0.0.1:3001 max_fails=3 fail_timeout=30s backup;
    keepalive 32;
}

server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    # Redirect to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com www.yourdomain.com;

    # SSL Configuration (will be added by Certbot)
    # ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    # ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    # SSL Settings
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "no-referrer-when-downgrade" always;
    add_header Content-Security-Policy "default-src 'self' https: data: 'unsafe-inline' 'unsafe-eval';" always;

    # Logging
    access_log /var/log/nginx/supermarket_access.log;
    error_log /var/log/nginx/supermarket_error.log;

    # Max upload size
    client_max_body_size 20M;

    # Compression
    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types text/plain text/css text/xml text/javascript application/json application/javascript application/xml+rss application/rss+xml font/truetype font/opentype application/vnd.ms-fontobject image/svg+xml;

    # Static files caching
    location /_next/static {
        proxy_pass http://supermarket_app;
        proxy_cache_valid 200 60m;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # API rate limiting
    location /api/ {
        limit_req zone=api_limit burst=20 nodelay;
        proxy_pass http://supermarket_app;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 90s;
        proxy_connect_timeout 90s;
        proxy_send_timeout 90s;
    }

    # Login rate limiting
    location /api/auth/signin {
        limit_req zone=login_limit burst=3 nodelay;
        proxy_pass http://supermarket_app;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Main application
    location / {
        proxy_pass http://supermarket_app;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 90s;
        proxy_connect_timeout 90s;
        proxy_send_timeout 90s;
    }
}
```

### 3. تفعيل الموقع

```bash
sudo ln -s /etc/nginx/sites-available/supermarket /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 4. إعداد SSL مع Let's Encrypt

```bash
# تثبيت Certbot
sudo apt install certbot python3-certbot-nginx

# الحصول على شهادة SSL
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# تجديد تلقائي
sudo certbot renew --dry-run
```

---

## الأمان والحماية

### 1. إعداد الجدار الناري (UFW)

```bash
# تفعيل UFW
sudo ufw enable

# السماح بالخدمات الأساسية
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS

# التحقق من الحالة
sudo ufw status
```

### 2. تأمين PostgreSQL

في `/etc/postgresql/14/main/pg_hba.conf`:

```conf
# قبول الاتصالات المحلية فقط
local   all             all                                     peer
host    all             all             127.0.0.1/32            scram-sha-256
host    all             all             ::1/128                 scram-sha-256
```

### 3. تأمين SSH

في `/etc/ssh/sshd_config`:

```conf
PermitRootLogin no
PasswordAuthentication no
PubkeyAuthentication yes
Port 2222  # تغيير المنفذ الافتراضي
```

إعادة تشغيل SSH:

```bash
sudo systemctl restart sshd
```

### 4. تثبيت Fail2Ban

```bash
sudo apt install fail2ban

# إنشاء تكوين مخصص
sudo nano /etc/fail2ban/jail.local
```

محتوى `jail.local`:

```ini
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 5

[sshd]
enabled = true
port = 2222

[nginx-limit-req]
enabled = true
filter = nginx-limit-req
logpath = /var/log/nginx/supermarket_error.log
```

تشغيل Fail2Ban:

```bash
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

### 5. تحديثات الأمان التلقائية

```bash
sudo apt install unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
```

---

## النسخ الاحتياطي

### 1. استراتيجية النسخ الاحتياطي

**يومي:**
- قاعدة البيانات
- ملفات التطبيق المهمة
- السجلات

**أسبوعي:**
- نسخة كاملة للنظام

**شهري:**
- نسخة احتياطية طويلة الأمد

### 2. سكريبت النسخ الاحتياطي الشامل

أنشئ `/usr/local/bin/backup-supermarket.sh`:

```bash
#!/bin/bash

BACKUP_DIR="/var/backups/supermarket"
DATE=$(date +%Y%m%d_%H%M%S)
RETENTION_DAYS=30

mkdir -p $BACKUP_DIR/{database,files,logs}

# Database backup
echo "Backing up database..."
pg_dump -U supermarket_user supermarket_prod | gzip > $BACKUP_DIR/database/db_${DATE}.sql.gz

# Application files backup
echo "Backing up application files..."
tar -czf $BACKUP_DIR/files/app_${DATE}.tar.gz \
    -C /var/www/supermarket \
    --exclude=node_modules \
    --exclude=.next \
    .env prisma src public package.json

# Logs backup
echo "Backing up logs..."
tar -czf $BACKUP_DIR/logs/logs_${DATE}.tar.gz \
    /var/log/nginx/supermarket_*.log \
    /var/log/pm2/supermarket-*.log

# Delete old backups
echo "Cleaning old backups..."
find $BACKUP_DIR -name "*.gz" -mtime +$RETENTION_DAYS -delete
find $BACKUP_DIR -name "*.tar.gz" -mtime +$RETENTION_DAYS -delete

# Upload to cloud storage (optional)
# aws s3 sync $BACKUP_DIR s3://your-bucket/supermarket-backups/

echo "Backup completed: $DATE"
```

اجعله قابلاً للتنفيذ وجدوله:

```bash
sudo chmod +x /usr/local/bin/backup-supermarket.sh

# إضافة إلى crontab (يومياً الساعة 2 صباحاً)
sudo crontab -e
# 0 2 * * * /usr/local/bin/backup-supermarket.sh >> /var/log/backup-supermarket.log 2>&1
```

### 3. استعادة النسخ الاحتياطي

```bash
# استعادة قاعدة البيانات
gunzip < db_backup.sql.gz | psql -U supermarket_user supermarket_prod

# استعادة ملفات التطبيق
cd /var/www
tar -xzf app_backup.tar.gz

# إعادة بناء
cd supermarket
npm install
npm run build
pm2 restart supermarket
```

---

## المراقبة والصيانة

### 1. مراقبة الأداء

```bash
# مراقبة PM2
pm2 monit

# مراقبة الموارد
htop

# مراقبة قاعدة البيانات
sudo -u postgres psql supermarket_prod
\l+  # حجم قاعدة البيانات
\dt+ # حجم الجداول

# مراقبة السجلات
tail -f /var/log/nginx/supermarket_access.log
tail -f /var/log/pm2/supermarket-out.log
```

### 2. مهام الصيانة الدورية

أنشئ `/usr/local/bin/maintenance-supermarket.sh`:

```bash
#!/bin/bash

echo "Starting maintenance tasks..."

# Vacuum database
echo "Vacuuming database..."
sudo -u postgres psql supermarket_prod -c "VACUUM ANALYZE;"

# Clear old logs
echo "Clearing old logs..."
find /var/log/nginx -name "*.log" -mtime +30 -delete
pm2 flush supermarket

# Update system packages
echo "Updating system packages..."
sudo apt update && sudo apt upgrade -y

# Check disk space
echo "Checking disk space..."
df -h

echo "Maintenance completed!"
```

جدولة شهرية:

```bash
sudo chmod +x /usr/local/bin/maintenance-supermarket.sh
sudo crontab -e
# 0 3 1 * * /usr/local/bin/maintenance-supermarket.sh >> /var/log/maintenance-supermarket.log 2>&1
```

### 3. إعداد المراقبة مع Uptime Kuma

```bash
docker run -d \
  --name uptime-kuma \
  -p 3001:3001 \
  -v uptime-kuma:/app/data \
  --restart=always \
  louislam/uptime-kuma:1
```

---

## استكشاف الأخطاء

### مشاكل شائعة وحلولها

#### 1. التطبيق لا يبدأ

```bash
# التحقق من السجلات
pm2 logs supermarket --lines 50

# التحقق من البورت
sudo netstat -tlnp | grep 3000

# التحقق من المتغيرات البيئية
cat .env

# إعادة بناء
npm run build
pm2 restart supermarket
```

#### 2. خطأ في الاتصال بقاعدة البيانات

```bash
# التحقق من حالة PostgreSQL
sudo systemctl status postgresql

# التحقق من الاتصال
psql -U supermarket_user -d supermarket_prod -c "SELECT 1;"

# التحقق من عدد الاتصالات
sudo -u postgres psql -c "SELECT count(*) FROM pg_stat_activity;"
```

#### 3. بطء في الأداء

```bash
# التحقق من استخدام الموارد
pm2 monit
htop

# التحقق من استعلامات قاعدة البيانات البطيئة
sudo -u postgres psql supermarket_prod
SELECT pid, now() - pg_stat_activity.query_start AS duration, query 
FROM pg_stat_activity 
WHERE (now() - pg_stat_activity.query_start) > interval '5 minutes';

# إعادة فهرسة
REINDEX DATABASE supermarket_prod;
```

#### 4. خطأ في SSL

```bash
# تجديد الشهادة
sudo certbot renew --force-renewal

# التحقق من الشهادة
sudo certbot certificates

# إعادة تشغيل Nginx
sudo systemctl restart nginx
```

---

## قائمة المراجعة للنشر

### قبل النشر

- [ ] تحديث جميع كلمات المرور الافتراضية
- [ ] توليد NEXTAUTH_SECRET جديد وآمن
- [ ] إعداد قاعدة بيانات الإنتاج
- [ ] تكوين متغيرات البيئة الصحيحة
- [ ] بناء التطبيق بنجاح
- [ ] اختبار الاتصال بقاعدة البيانات
- [ ] إعداد النسخ الاحتياطي التلقائي
- [ ] تكوين الجدار الناري
- [ ] إعداد SSL/HTTPS
- [ ] اختبار جميع الوظائف الأساسية

### بعد النشر

- [ ] تغيير كلمة مرور المدير
- [ ] إنشاء حسابات المستخدمين الحقيقية
- [ ] تكوين إعدادات النظام
- [ ] إضافة المنتجات الفعلية
- [ ] إعداد المستودعات
- [ ] اختبار POS
- [ ] التحقق من التقارير
- [ ] اختبار النسخ الاحتياطي والاستعادة
- [ ] إعداد المراقبة
- [ ] تدريب المستخدمين

---

## الدعم

للحصول على المساعدة:
- راجع [README.md](./README.md)
- راجع [FEATURES.md](./FEATURES.md)
- راجع [INSTALLATION.md](./INSTALLATION.md)
- افتح issue على GitHub

---

**الإصدار:** 1.0.0  
**آخر تحديث:** 13 أغسطس 2026

تم التطوير بـ ❤️ للمجتمع العربي
