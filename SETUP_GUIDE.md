# دليل تشغيل نظام إدارة السوبر ماركت

> **لمن هذا الدليل؟** للمستخدم العادي الذي يريد تشغيل المشروع على جهازه خطوة بخطوة، بدون خبرة برمجية مسبقة.

---

## المحتويات

1. [متطلبات التثبيت](#1-متطلبات-التثبيت)
2. [تحميل المشروع](#2-تحميل-المشروع)
3. [تثبيت الاعتماديات](#3-تثبيت-الاعتماديات)
4. [إعداد قاعدة البيانات](#4-إعداد-قاعدة-البيانات)
   - [الخيار أ: Supabase (سحابي - الأسهل)](#الخيار-أ-supabase-سحابي---الأسهل)
   - [الخيار ب: PostgreSQL (محلي)](#الخيار-ب-postgresql-محلي)
   - [الخيار ج: SQL Server (محلي)](#الخيار-ج-sql-server-محلي)
5. [إعداد ملف البيئة](#5-إعداد-ملف-البيئة)
6. [تشغيل قاعدة البيانات](#6-تشغيل-قاعدة-البيانات)
7. [تشغيل المشروع](#7-تشغيل-المشروع)
8. [بيانات الدخول التجريبية](#8-بيانات-الدخول-التجريبية)
9. [حل المشاكل الشائعة](#9-حل-المشاكل-الشائعة)

---

## 1. متطلبات التثبيت

قبل البدء، تأكد من تثبيت البرامج التالية على جهازك:

### Node.js (مطلوب)
- **الإصدار المطلوب:** 18 أو أحدث
- **التحميل:** https://nodejs.org
- اختر **LTS** (النسخة المستقرة)
- بعد التثبيت، افتح `PowerShell` وتحقق:
  ```
  node --version
  ```
  يجب أن يظهر رقم يبدأ بـ `v18` أو أعلى.

### Git (مطلوب لتحميل المشروع)
- **التحميل:** https://git-scm.com
- ثبّته بالإعدادات الافتراضية

---

## 2. تحميل المشروع

افتح `PowerShell` أو `Command Prompt` واختر مجلداً لحفظ المشروع فيه، ثم نفّذ:

```bash
git clone https://github.com/YOUR_REPO/supermarket_sys.git
cd supermarket_sys
```

> إذا حصلت على ملف ZIP بدلاً من Git، فكّه وافتح PowerShell داخل المجلد المفكوك.

---

## 3. تثبيت الاعتماديات

داخل مجلد المشروع، نفّذ:

```bash
npm install
```

هذا الأمر يحمّل جميع المكتبات المطلوبة. قد يستغرق **2-5 دقائق** حسب سرعة الإنترنت.

---

## 4. إعداد قاعدة البيانات

اختر **واحداً فقط** من الخيارات التالية:

---

### الخيار أ: Supabase (سحابي - الأسهل)

> ✅ **موصى به للمبتدئين** — لا يحتاج تثبيت أي برنامج إضافي، مجاني، ويعمل خلال دقيقتين.

**الخطوات:**

1. افتح https://supabase.com وسجّل حساباً مجانياً (يمكن تسجيل الدخول بحساب GitHub أو Google).

2. بعد الدخول، اضغط **"New project"**.

3. أدخل:
   - **Name:** `supermarket-db` (أو أي اسم تريده)
   - **Database Password:** اختر كلمة مرور قوية واحفظها جيداً
   - **Region:** اختر الأقرب لك (مثلاً `EU West` إذا كنت في مصر/الخليج)

4. اضغط **"Create new project"** وانتظر دقيقة حتى يكتمل الإنشاء.

5. من القائمة اليسرى اضغط **Settings** ← **Database**.

6. في قسم **"Connection string"** اختر تبويب **URI**.

7. انسخ الرابط كاملاً، يبدو هكذا:
   ```
   postgresql://postgres:[YOUR-PASSWORD]@db.xxxxxxxxxxxx.supabase.co:5432/postgres
   ```
   > استبدل `[YOUR-PASSWORD]` بكلمة المرور التي اخترتها في الخطوة 3.

8. هذا الرابط هو `DATABASE_URL` الذي ستضعه في ملف `.env` (انظر الخطوة 5).

---

### الخيار ب: PostgreSQL (محلي)

> 💻 **للعمل بدون إنترنت** — يحتاج تثبيت PostgreSQL على جهازك.

**الخطوات:**

1. حمّل PostgreSQL من: https://www.postgresql.org/download/windows
   - اختر **الإصدار 16** أو أحدث
   - شغّل المثبّت

2. أثناء التثبيت:
   - **Password:** اختر كلمة مرور للمستخدم `postgres` واحفظها
   - **Port:** اتركه `5432` (الافتراضي)
   - **Locale:** اتركه كما هو
   - اضغط Next حتى ينتهي التثبيت

3. بعد التثبيت، افتح **pgAdmin** (يُثبَّت تلقائياً مع PostgreSQL).

4. في pgAdmin، افتح قائمة الجهة اليسرى ← `Servers` ← `PostgreSQL 16` ← انقر بزر الماوس الأيمن على **Databases** ← **Create** ← **Database**.

5. في خانة **Database** اكتب: `supermarket_db` ثم اضغط **Save**.

6. رابط الاتصال سيكون:
   ```
   postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/supermarket_db
   ```
   > استبدل `YOUR_PASSWORD` بكلمة المرور التي اخترتها.

---

### الخيار ج: SQL Server (محلي)

> ⚠️ **للمستخدمين المتقدمين** — يحتاج تعديلات في كود المشروع إضافةً إلى التثبيت.

**ملاحظة مهمة:** المشروع مبني أساساً على PostgreSQL. للتحويل إلى SQL Server تحتاج:
1. تثبيت SQL Server
2. تعديل `prisma/schema.prisma`
3. مراجعة بعض الاستعلامات

**خطوات التثبيت:**

1. حمّل **SQL Server 2022 Express** (مجاني) من:
   https://www.microsoft.com/sql-server/sql-server-downloads
   - اختر **Express** من قسم "Free specialized edition"

2. شغّل المثبّت واختر **Basic installation**.

3. بعد التثبيت، حمّل **SQL Server Management Studio (SSMS)** من الرابط الذي سيظهر.

4. افتح SSMS واتصل بالخادم المحلي، ثم أنشئ قاعدة بيانات جديدة اسمها `supermarket_db`.

5. **تعديل Prisma للعمل مع SQL Server:**

   افتح ملف `prisma/schema.prisma` وعدّل السطور الأولى:

   ```prisma
   datasource db {
     provider = "sqlserver"
     url      = env("DATABASE_URL")
   }
   ```

6. رابط الاتصال سيكون:
   ```
   sqlserver://localhost:1433;database=supermarket_db;user=sa;password=YOUR_PASSWORD;trustServerCertificate=true
   ```

7. بعد تعديل `schema.prisma`، شغّل:
   ```bash
   npx prisma generate
   ```

> ⚠️ **تحذير:** بعض ميزات المشروع قد تحتاج مراجعة بعد التحويل لأن SQL Server يختلف عن PostgreSQL في بعض أنواع البيانات والدوال.

---

## 5. إعداد ملف البيئة

1. في مجلد المشروع، ابحث عن ملف اسمه `.env.example`.

2. انسخه وأعد تسميته إلى `.env` (بدون `.example`).
   - في PowerShell:
     ```bash
     copy .env.example .env
     ```

3. افتح ملف `.env` بأي محرر نصوص (Notepad، VS Code، إلخ).

4. عدّل محتواه كالتالي:

```env
# قاعدة البيانات — ضع هنا الرابط من الخطوة السابقة
DATABASE_URL="ضع_رابط_قاعدة_البيانات_هنا"

# NextAuth — عنوان الموقع
NEXTAUTH_URL="http://localhost:3000"

# NextAuth — مفتاح سري عشوائي (غيّره لأي نص طويل)
NEXTAUTH_SECRET="اكتب_هنا_اي_نص_طويل_عشوائي_لا_يقل_عن_32_حرف"

NODE_ENV="development"
```

**مثال مكتمل مع Supabase:**
```env
DATABASE_URL="postgresql://postgres:mypassword123@db.abcdefgh.supabase.co:5432/postgres"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="hj3k2l1m9n8o7p6q5r4s3t2u1v0w9x8y7z6a5b4c3d2e1f"
NODE_ENV="development"
```

---

## 6. تشغيل قاعدة البيانات

بعد إعداد `.env`، شغّل الأوامر التالية بالترتيب:

### أولاً: مزامنة هيكل قاعدة البيانات
```bash
npm run db:push
```
هذا الأمر ينشئ جميع الجداول في قاعدة البيانات. انتظر حتى يظهر:
```
✔ Your database is now in sync with your Prisma schema.
```

### ثانياً: تعبئة البيانات التجريبية
```bash
npm run db:seed
```
هذا الأمر يضيف بيانات تجريبية: مستخدمين، منتجات، مستودع، وإعدادات. انتظر حتى يظهر:
```
✅ Database seeded successfully
```

---

## 7. تشغيل المشروع

```bash
npm run dev
```

انتظر حتى يظهر:
```
▲ Next.js 14.x.x
- Local:   http://localhost:3000
```

افتح المتصفح واذهب إلى: **http://localhost:3000**

---

## 8. بيانات الدخول التجريبية

| الدور | اسم المستخدم | كلمة المرور |
|-------|-------------|-------------|
| مدير النظام | `admin` | `admin123` |
| كاشير | `cashier` | `cashier123` |
| محاسب | `accountant` | `accountant123` |
| مخزني | `warehouse` | `warehouse123` |

> هذه البيانات للتجربة المحلية فقط. غيّرها فور نشر المشروع على الإنترنت.

---

## 9. حل المشاكل الشائعة

### ❌ خطأ: `Can't reach database server`
**السبب:** ملف `.env` يحتوي على رابط خاطئ أو قاعدة البيانات لا تعمل.
**الحل:**
- تحقق من `DATABASE_URL` في ملف `.env`
- إذا كنت تستخدم Supabase، تأكد من نسخ الرابط كاملاً مع كلمة المرور
- إذا كنت تستخدم PostgreSQL محلياً، تأكد من تشغيل الخدمة

### ❌ خطأ: `npm: command not found`
**السبب:** Node.js غير مثبت أو المسار غير صحيح.
**الحل:** أعد تثبيت Node.js من https://nodejs.org وأعد فتح PowerShell.

### ❌ خطأ: `Port 3000 is already in use`
**السبب:** برنامج آخر يستخدم المنفذ 3000.
**الحل:** شغّل على منفذ مختلف:
```bash
npm run dev -- -p 3001
```
ثم افتح http://localhost:3001

### ❌ خطأ: `Environment variable not found: DATABASE_URL`
**السبب:** ملف `.env` غير موجود أو اسمه خاطئ.
**الحل:** تأكد أن الملف اسمه `.env` وليس `.env.example` أو `.env.txt`.

### ❌ خطأ أثناء `db:push` مع SQL Server
**السبب:** بعض أنواع البيانات في الـ schema تحتاج تعديلاً.
**الحل:** راجع [وثائق Prisma لـ SQL Server](https://www.prisma.io/docs/concepts/database-connectors/sql-server).

---

## أوامر مفيدة

| الأمر | الوظيفة |
|-------|---------|
| `npm run dev` | تشغيل بيئة التطوير |
| `npm run build` | بناء نسخة الإنتاج |
| `npm run start` | تشغيل نسخة الإنتاج |
| `npm run db:push` | مزامنة هيكل قاعدة البيانات |
| `npm run db:seed` | تعبئة البيانات التجريبية |
| `npm run db:studio` | فتح واجهة إدارة قاعدة البيانات |
| `npm run lint` | فحص جودة الكود |

---

*دليل إعداد نظام إدارة السوبر ماركت — شركة الهنا واليسر للحلول البرمجية*
