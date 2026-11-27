# دليل التشغيل والتسليم للعميل ومتطلبات العمل الكاملة
## منظومة إدارة السوبر ماركت (`SuperMarket_Sys`)

<div dir="rtl">

هذا الدليل المرجعي مخصّص للمهندس أو الفني المسؤول عن تثبيت وتشغيل وتسليم **منظومة إدارة السوبر ماركت** لبيئة العميل الفعلية (سواء على جهاز محلي داخل السوبر ماركت، أو شبكة محلية متعددة الكاشيرات، أو سيرفر سحابي).

</div>

---

## فهرس المحتويات

1. [تنبيهات هامة قبل البدء](#1-تنبيهات-هامة-قبل-البدء)
2. [متطلبات التشغيل الكاملة (الأجهزة، البرمجيات، الشبكة، الملحقات)](#2-متطلبات-التشغيل-الكاملة)
3. [مقارنة نماذج التشغيل لاختيار الأنسب للعميل](#3-مقارنة-نماذج-التشغيل-لاختيار-الأنسب-للعميل)
4. [السيناريو الأول (الموصى به للمتاجر): التشغيل المحلي على Windows وشبكة LAN](#4-السيناريو-الأول-التشغيل-المحلي-على-windows-جهاز-واحد-أو-شبكة-lan)
5. [السيناريو الثاني: التشغيل السحابي على سيرفر Ubuntu Linux (VPS + Nginx + SSL)](#5-السيناريو-الثاني-التشغيل-السحابي-على-ubuntu-linux)
6. [إعداد اليوم الأول بعد التسليم للعميل (Day-1 Store Setup)](#6-إعداد-اليوم-الأول-بعد-التسليم-للعميل-day-1-store-setup)
7. [خطة النسخ الاحتياطي التلقائي والاستعادة (Backup & Restore)](#7-خطة-النسخ-الاحتياطي-التلقائي-والاستعادة)
8. [استكشاف الأخطاء الشائعة وحلولها + الصيانة الدورية](#8-استكشاف-الأخطاء-الشائعة-وحلولها--الصيانة-الدورية)
9. [قائمة التحقق النهائية لتسليم العميل (Handover Checklist)](#9-قائمة-التحقق-النهائية-لتسليم-العميل)

---

## 1. تنبيهات هامة قبل البدء

> [!CAUTION]
> **قبل تشغيل النظام لعميل تجاري حقيقي:**  
> أظهرت المراجعة الهندسية والأمنية للمشروع وجود ثغرات أمنية وأعطال تشغيلية حرجة في الوضع الحالي (راجع ملف [AUDIT_AND_IMPROVEMENT_PLAN.md](./AUDIT_AND_IMPROVEMENT_PLAN.md)). يجب التأكد من تطبيق إصلاحات **المرحلة 0** و**المرحلة 1** قبل الاعتماد الفعلي على النظام في المبيعات والحسابات اليومية.

> [!WARNING]
> **تصحيح أخطاء في دليل النشر السابق ([DEPLOYMENT.md](./DEPLOYMENT.md)):**
> 1. الأمر `npm ci --production` المذكور في الدليل القديم **يمنع** تثبيت أدوات البناء والتشغيل مثل `typescript` و`tsx`؛ يجب تثبيت التبعيات كاملة لتنفيذ `npm run build` و`npm run db:seed`.
> 2. تشغيل PM2 بالإعداد `script: 'npm', args: 'start'` مع `exec_mode: 'cluster'` غير متوافق مع Next.js؛ يجب تشغيل ملف Next.js مباشرة في وضع `fork` أو استخدام ملف التشغيل الصحيح الموضح في القسم 5.
> 3. ملف `migrations/20260813135127_init/migration.sql` يفتقد عمود `isDecimal` الموجود في `schema.prisma`؛ لذا يُستخدم `npx prisma db push` للتهيئة الحالية حتى يتم إنشاء ملف Migration جديد محدّث.

---

## 2. متطلبات التشغيل الكاملة

### أ. متطلبات الأجهزة (Server / Main PC & Cashier Terminals)

| المكون | فرع صغير (1–2 كاشير — جهاز رئيسي) | فرع متوسط/كبير (3–6 كاشيرات — سيرفر محلي) | جهاز كاشير فرعي (Terminal) |
|---|---|---|---|
| **المعالج (CPU)** | Intel Core i3 الجيل 10+ أو AMD Ryzen 3+ (نواتان فأكثر) | Intel Core i5/i7 أو Ryzen 5+ (4–6 أنوية) | Intel Core i3 / Celeron حديث أو Ryzen 3 |
| **الذاكرة (RAM)** | **8 GB** (الحد الأدنى المقبول 4 GB) | **16 GB** | **4 GB – 8 GB** |
| **التخزين (Storage)** | **256 GB SSD / NVMe** (يُمنع استخدام HDD لقاعدة البيانات) | **512 GB NVMe SSD** + قرص/مساحة للنسخ الاحتياطي | **128 GB SSD** |
| **مزود الطاقة (UPS)** | **ضروري جداً** (650VA–1000VA) لحماية PostgreSQL | **إلزامي** (1200VA–2000VA Pure Sine Wave) | مستحسن (أو توصيله على خط محمي) |

> [!IMPORTANT]
> **جهاز الـ UPS ليس كمالياً:** انقطاع الكهرباء المفاجئ أثناء كتابة الفواتير في PostgreSQL قد يسبب تلف ملفات قاعدة البيانات أو فقدان آخر الفواتير. يجب ربط الجهاز الرئيسي (الذي يعمل عليه PostgreSQL) ببطارية UPS دائماً.

---

### ب. متطلبات البرمجيات (Software Stack)

| البرنامج | الإصدار المطلوب / الموصى به | الغرض |
|---|---|---|
| **نظام التشغيل** | Windows 10/11 Pro (64-bit) أو Windows Server 2019/2022 أو Ubuntu 22.04/24.04 LTS | تشغيل الخادم وقاعدة البيانات |
| **Node.js** | **20 LTS** (أو 18.18+ كحد أدنى وفق `package.json`) | تشغيل خادم Next.js وأوامر Prisma |
| **npm** | **10.x** (يأتي مدمجاً مع Node.js 20 LTS) | إدارة الحزم والبناء |
| **PostgreSQL** | **14 / 15 / 16** | قاعدة البيانات العلائقية للمنظومة |
| **متصفح الويب** | Google Chrome أو Microsoft Edge (أحدث إصدار) | واجهة التشغيل ونقطة البيع والطباعة الحرارية |
| **أداة الخدمة (Windows)** | **NSSM** (Non-Sucking Service Manager) أو **PM2** | تشغيل النظام تلقائياً في الخلفية عند فتح الجهاز |
| **أداة البناء/النشر (Linux)** | **Nginx** + **PM2** + **Certbot** | Reverse Proxy وشهادات HTTPS |
| **اتصال الإنترنت** | مطلوب **أثناء التثبيت والبناء فقط** (`npm install` و`npm run build` لتحميل حزم npm وخط `Cairo` من Google Fonts عبر `next/font/google`)؛ وبعد إتمام البناء يعمل النظام محلياً **بدون إنترنت** | تثبيت وبناء التطبيق |

---

### ج. متطلبات ملحقات نقطة البيع (POS Hardware & Peripherals)

1. **قارئ الباركود (Barcode Scanner):**
   - النوع: سلكي USB أو لاسلكي 2.4GHz (1D للباركود العادي، أو 2D إذا كانت هناك رموز QR).
   - الإعداد المطلوب: ضبط القارئ على وضع **USB Keyboard Wedge (HID)** مع تفعيل لاحقة **`Enter` (CR/LF Suffix)** بعد كل مسحة.
   - **تنبيه مهم:** شاشة POS تعتمد على إدخال الباركود في حقل نصي، لذا يجب التأكد من أن لغة لوحة المفاتيح النشطة على جهاز الكاشير هي **الإنجليزية (`EN`)** أثناء المسح، أو ضبط القارئ في وضع Unicode حتى لا تتحول أرقام الباركود إلى رموز عربية أو أحرف غير مفهومة.
2. **طابعة الفواتير الحرارية (Thermal Receipt Printer 80mm):**
   - عرض الورق المدعوم في تصميم النظام (`src/app/dashboard/pos/page.tsx:110`): **`80mm`** (`width: 80mm`).
   - التوصيل: USB (لجهاز واحد) أو Ethernet LAN (لمشاركة الطابعة).
   - إعدادات الطباعة الصامتة في Google Chrome:
     - تعيين الطابعة الحرارية كـ **Default Printer** في Windows.
     - فتح اختصار Chrome بالمفتاح `--kiosk-printing` (انظر الخطوة 8 في السيناريو الأول) لإرسال الفاتورة للطابعة فوراً دون نافذة معاينة الطباعة المنبثقة.
     - في أول طباعة تجريبية قبل تفعيل `--kiosk-printing`: اختر مقاس الورق `80mm`، اضبط **Margins = None**، وألغِ تفعيل **Headers and footers**.
3. **درج النقدية (Cash Drawer):**
   - يتصل مباشرة بمنفذ **RJ11/RJ12 (DK Port)** في ظهر الطابعة الحرارية.
   - من إعدادات تعريف الطابعة في Windows (`Printer Properties → Device Settings`)، يتم تفعيل خيار **Open Cash Drawer before/after printing** ليفتح الدرج تلقائياً مع طباعة كل إيصال.
4. **الشبكة المحلية (في حال أكثر من كاشير):**
   - توصيل السيرفر الرئيسي وأجهزة الكاشير بكابل **Ethernet LAN (Cat6)** عبر Switch/Router مستقر (يُفضّل تجنّب الاعتماد على Wi-Fi لجهاز السيرفر).
   - تعيين **عنوان IP ثابت (Static IP)** لجهاز السيرفر الرئيسي (مثل `192.168.1.100`).

---

## 3. مقارنة نماذج التشغيل لاختيار الأنسب للعميل

| المعيار | 1. تشغيل محلي على Windows (جهاز أو LAN) | 2. سيرفر سحابي VPS (Linux + HTTPS) | 3. حاويات Docker |
|---|---|---|---|
| **الفئة الأنسب** | سوبر ماركت بفرع واحد (1 إلى 5 كاشيرات) | سلسلة فروع أو مالك يتابع من خارج المتجر | بيئات لديها فريق صيانة تقني / تحديثات سريعة |
| **الاعتماد على الإنترنت** | **لا يحتاج إنترنت للتشغيل اليومي** (أسرع استجابة للكاشير) | يحتاج إنترنت دائم في الفرع | محلياً أو سحابياً حسب مكان الاستضافة |
| **التكلفة الشهرية** | صفر (على جهاز المتجر) | اشتراك شهري للسيرفر + النطاق (Domain) | حسب الاستضافة |
| **ربط الكاشيرات** | عبر الشبكة المحلية `http://192.168.1.100:3000` | عبر `https://pos.yourdomain.com` | عبر المنفذ المكشوف |
| **أمن النسخ الاحتياطي** | نسخ مجدول على قرص خارجي + سحابة | نسخ تلقائي + Snapshots من السيرفر | نسخ Volume قاعدة البيانات |

---

## 4. السيناريو الأول: التشغيل المحلي على Windows (جهاز واحد أو شبكة LAN)

هذا هو السيناريو الأكثر استخداماً مع عملاء السوبر ماركت لضمان سرعة الكاشير وعدم التوقف عند انقطاع الإنترنت.

### الخطوة 1: تثبيت Node.js
1. حمّل وثبّت **Node.js 20 LTS (x64)** من الموقع الرسمي `https://nodejs.org` (أثناء التثبيت أبقِ خيار `Add to PATH` مفعّلاً).
2. افتح PowerShell وتحقق من الإصدارات:
```powershell
node -v   # يجب أن يطبع v20.x.x (أو >= v18.0.0)
npm -v    # يجب أن يطبع 10.x.x (أو >= 9.x)
```

### الخطوة 2: تثبيت وإعداد PostgreSQL
1. حمّل وثبّت **PostgreSQL 16 (أو 14+)** من `https://www.postgresql.org/download/windows/`.
2. أثناء التثبيت:
   - احفظ كلمة مرور المستخدم الإداري `postgres`.
   - أبقِ المنفذ الافتراضي `5432`.
   - تأكد أن خدمة `postgresql-x64-16` مضبوطة على البدء التلقائي (`Automatic`) في `services.msc`.
3. افتح موجه أوامر PostgreSQL (`SQL Shell (psql)`) أو `pgAdmin 4` وأنشئ مستخدماً مخصصاً وقاعدة بيانات للتطبيق (بدلاً من استخدام `postgres` مباشرة):
```sql
CREATE USER supermarket_user WITH PASSWORD 'Strong_DB_Password_Here_2026!';
CREATE DATABASE supermarket_db OWNER supermarket_user ENCODING 'UTF8';
GRANT ALL PRIVILEGES ON DATABASE supermarket_db TO supermarket_user;
```
> إذا كنت تستخدم PostgreSQL 15 أو 16، نفّذ أيضاً داخل قاعدة البيانات `supermarket_db`:
```sql
\c supermarket_db
GRANT ALL ON SCHEMA public TO supermarket_user;
```

### الخطوة 3: تجهيز مجلد المشروع
انسخ ملفات المشروع إلى مسار نظيف خالٍ من المسافات والأحرف العربية (مثال: `C:\SuperMarket_Sys`):
```powershell
cd C:\SuperMarket_Sys
```
> تأكد من عدم نسخ مجلد `node_modules` أو `.next` من جهاز التطوير إذا كان نظام التشغيل أو نسخة Node مختلفة؛ والأفضل دائماً نسخه بدون `node_modules` وإعادة التثبيت نظيفاً.

### الخطوة 4: إنشاء وتكوين ملف البيئة (`.env`)
1. أنشئ نسخة من ملف `.env.example` باسم `.env`:
```powershell
Copy-Item .env.example .env
```
2. ولّد مفتاح أمان عشوائي قوي لـ `NEXTAUTH_SECRET` باستخدام PowerShell (تشفير آمن `RandomNumberGenerator`):
```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```
3. افتح `C:\SuperMarket_Sys\.env` وحرره بالقيم الحقيقية:
```env
# قاعدة البيانات
DATABASE_URL="postgresql://supermarket_user:Strong_DB_Password_Here_2026!@localhost:5432/supermarket_db?schema=public"

# NextAuth - في حال جهاز واحد فقط:
NEXTAUTH_URL="http://localhost:3000"
# (في حال شبكة محلية LAN مع أكثر من كاشير، ضع IP السيرفر كما في الخطوة 9، مثال: http://192.168.1.100:3000)

# ضع هنا الناتج العشوائي من الأمر السابق
NEXTAUTH_SECRET="PUT_GENERATED_BASE64_SECRET_HERE"

# بيئة الإنتاج
NODE_ENV="production"
```
> **تنبيه الترميز:** في حال وجود رموز خاصة داخل كلمة مرور قاعدة البيانات (`@`, `#`, `:`, `/`, `%`, `!`) يجب ترميزها بـ URL Encoding داخل `DATABASE_URL` أو الاكتفاء بأحرف وأرقام و`_` و`-`.

### الخطوة 5: تثبيت الحزم وتوليد Prisma Client
داخل `C:\SuperMarket_Sys`:
```powershell
npm install
npx prisma generate
```
> يجب أن يكون الجهاز متصلاً بالإنترنت في هذه الخطوة وفي خطوة البناء (`npm run build`).

### الخطوة 6: إنشاء جداول قاعدة البيانات وتعبئة البيانات الأولية
1. التحقق من صحة المخطط ودفع الجداول لقاعدة البيانات:
```powershell
npx prisma validate
npx prisma db push
```
> ملاحظة: بعد استكمال المرحلة 0 وإضافة Migration موحد لعمود `Unit.isDecimal`، استبدل `prisma db push` في التحديثات المستقبلية بـ `npx prisma migrate deploy`.

2. تعبئة البيانات الأولية **مرة واحدة فقط** عند التأسيس الأول:
```powershell
npm run db:seed
```
> سيضيف هذا الأمر: الأدوار، وحسابي `admin` و`cashier`، و3 وحدات قياس، و3 فئات، ومستودع رئيسي، ومنتجين تجريبيين. **تنبيه:** لا تعد تشغيل `db:seed` بعد بدء العمل الفعلي حتى لا تتضارب البيانات، واحذف المنتجين والعملاء التجريبيين بعد تسجيل الدخول الأول.

### الخطوة 7: بناء التطبيق للإنتاج وتشغيله للاختبار
```powershell
npm run build
npm run start
```
افتح المتصفح على `http://localhost:3000`. يجب أن تظهر شاشة تسجيل الدخول بنجاح. أوقف التشغيل المؤقت بـ `Ctrl+C` للانتقال لتثبيته كخدمة دائمة.

### الخطوة 8: تشغيل النظام تلقائياً كـ Windows Service عند إقلاع الجهاز
لتشغيل السيرفر دائماً في الخلفية حتى بعد إعادة تشغيل الكمبيوتر دون ترك نافذة CMD مفتوحة (والتي قد يغلقها الكاشير بالخطأ):

1. حمّل أداة **NSSM** (`https://nssm.cc/download`) وفك ضغط `nssm.exe` (نسخة `win64`) إلى `C:\Tools\nssm.exe`.
2. أنشئ مجلد السجلات:
```powershell
New-Item -ItemType Directory -Force -Path "C:\SuperMarket_Sys\logs"
```
3. حدّد مسار `node.exe` الفعلي:
```powershell
(Get-Command node).Source
# عادةً: C:\Program Files\nodejs\node.exe
```
4. ثبّت الخدمة عبر PowerShell (بصلاحية Administrator):
```powershell
C:\Tools\nssm.exe install SupermarketApp "C:\Program Files\nodejs\node.exe" "C:\SuperMarket_Sys\node_modules\next\dist\bin\next start -p 3000 -H 0.0.0.0"
C:\Tools\nssm.exe set SupermarketApp AppDirectory "C:\SuperMarket_Sys"
C:\Tools\nssm.exe set SupermarketApp DisplayName "Supermarket Management System"
C:\Tools\nssm.exe set SupermarketApp Description "منظومة إدارة السوبر ماركت - Next.js Production Server"
C:\Tools\nssm.exe set SupermarketApp Start SERVICE_AUTO_START
C:\Tools\nssm.exe set SupermarketApp AppStdout "C:\SuperMarket_Sys\logs\app-out.log"
C:\Tools\nssm.exe set SupermarketApp AppStderr "C:\SuperMarket_Sys\logs\app-err.log"
C:\Tools\nssm.exe set SupermarketApp AppRotateFiles 1
C:\Tools\nssm.exe set SupermarketApp AppRotateBytes 10485760
C:\Tools\nssm.exe start SupermarketApp
```
5. التحقق من حالة الخدمة:
```powershell
Get-Service SupermarketApp
```

#### إعداد اختصار سطح المكتب للكاشير (وضع التطبيق + طباعة صامتة)
أنشئ اختصاراً (Shortcut) على سطح المكتب يشير إلى Google Chrome بالمُعاملات التالية:
```text
"C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://localhost:3000/dashboard/pos --kiosk-printing
```
> إذا كان الكاشير يعمل على جهاز فرعي في الشبكة، استبدل `localhost` بعنوان IP السيرفر (مثل `192.168.1.100`).

### الخطوة 9: ربط أجهزة كاشير إضافية على الشبكة المحلية (LAN)
إذا كان السوبر ماركت يحتوي على أكثر من جهاز كاشير:
1. **تثبيت عنوان IP لجهاز السيرفر:** من إعدادات محول الشبكة في Windows (أو DHCP Reservation في الراوتر)، ثبّت IP السيرفر (مثلاً `192.168.1.100`).
2. **تحديث `.env` على السيرفر:** غيّر قيمة `NEXTAUTH_URL` إلى:
   ```env
   NEXTAUTH_URL="http://192.168.1.100:3000"
   ```
   ثم أعد تشغيل الخدمة:
   ```powershell
   Restart-Service SupermarketApp
   ```
3. **فتح المنفذ `3000` في جدار الحماية (Windows Defender Firewall)** على الشبكة الخاصة فقط (بصلاحية Administrator):
```powershell
New-NetFirewallRule -DisplayName "Supermarket POS Web (TCP 3000)" -Direction Inbound -Protocol TCP -LocalPort 3000 -Profile Private -Action Allow
```
4. **من أجهزة الكاشير الفرعية:** افتح المتصفح على `http://192.168.1.100:3000` (يُفضّل أيضاً أن يدخل السيرفر نفسه من هذا العنوان لتوافق `NEXTAUTH_URL`). تأكد من توصيل قارئ الباركود وطابعة كل كاشير على جهازه المحلي وضبط إعدادات الطباعة الصامتة.

---

## 5. السيناريو الثاني: التشغيل السحابي على Ubuntu Linux

يصلح هذا السيناريو لمن يريد ربط عدة فروع أو متابعة التقارير عن بُعد عبر الإنترنت باستخدام نطاق (Domain) وشهادة أمان HTTPS.

### الخطوة 1: تجهيز السيرفر (Ubuntu 22.04 / 24.04 LTS)
```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs postgresql postgresql-contrib nginx certbot python3-certbot-nginx ufw
```

### الخطوة 2: إعداد قاعدة البيانات والجدار الناري
```bash
sudo -u postgres psql << 'EOF'
CREATE USER supermarket_user WITH PASSWORD 'Strong_Prod_Password_2026!';
CREATE DATABASE supermarket_prod OWNER supermarket_user ENCODING 'UTF8';
GRANT ALL PRIVILEGES ON DATABASE supermarket_prod TO supermarket_user;
\c supermarket_prod
GRANT ALL ON SCHEMA public TO supermarket_user;
EOF
```
تفعيل الجدار الناري:
```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

### الخطوة 3: نشر المشروع وإعداده
```bash
sudo mkdir -p /var/www/supermarket
sudo chown -R $USER:$USER /var/www/supermarket
cd /var/www/supermarket
# استنساخ الكود أو رفعه هنا
npm ci
cp .env.example .env
```
تعديل `/var/www/supermarket/.env`:
```env
DATABASE_URL="postgresql://supermarket_user:Strong_Prod_Password_2026!@localhost:5432/supermarket_prod?schema=public"
NEXTAUTH_URL="https://pos.yourdomain.com"
NEXTAUTH_SECRET="$(openssl rand -base64 32)"
NODE_ENV="production"
```
(احسب `openssl rand -base64 32` وضع الناتج النصي الفعلي داخل `.env`، واحمِ الملف بـ `chmod 600 .env`).

تهيئة قاعدة البيانات والبناء:
```bash
npx prisma generate
npx prisma db push
npm run db:seed    # مرة واحدة فقط عند التأسيس
npm run build
```

### الخطوة 4: تشغيل التطبيق عبر PM2 (التكوين الصحيح)
```bash
sudo npm install -g pm2
```
أنشئ `/var/www/supermarket/ecosystem.config.js`:
```javascript
module.exports = {
  apps: [
    {
      name: "supermarket",
      script: "./node_modules/next/dist/bin/next",
      args: "start -p 3000 -H 127.0.0.1",
      cwd: "/var/www/supermarket",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
  ],
};
```
شغّل واحفظ الخدمة عند الإقلاع:
```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### الخطوة 5: إعداد Nginx وSSL
أنشئ `/etc/nginx/sites-available/supermarket`:
```nginx
server {
    listen 80;
    server_name pos.yourdomain.com;

    client_max_body_size 10M;

    location /_next/static {
        proxy_pass http://127.0.0.1:3000;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```
فعّل الموقع وأصدر شهادة SSL:
```bash
sudo ln -s /etc/nginx/sites-available/supermarket /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d pos.yourdomain.com
```

---

## 6. إعداد اليوم الأول بعد التسليم للعميل (Day-1 Store Setup)

بعد فتح النظام أول مرة والدخول بحساب المدير (`admin` / `admin123`):

1. **تغيير كلمات المرور الافتراضية فوراً:**
   - انتقل إلى `/dashboard/users` وغيّر كلمة مرور `admin` و`cashier` إلى كلمات مرور قوية، أو أنشئ حساباً شخصياً لكل كاشير.
2. **ضبط إعدادات المتجر والفاتورة (`/dashboard/settings`):**
   - أدخل اسم السوبر ماركت بالعربية والإنجليزية، العنوان، رقم الهاتف، والضريبة الافتراضية.
   - اضبط العملة وتذييل الإيصال الحراري (مثل سياسة الاستبدال والاسترجاع).
   - اضغط **حفظ الإعدادات**.
3. **تهيئة البيانات الأساسية:**
   - **المستودعات (`/dashboard/warehouses`):** تأكد من المستودع الافتراضي (أو أضف مستودع الصالة + المخزن الخلفي).
   - **وحدات القياس (`/dashboard/units`):** تأكد من تفعيل الوحدات العشرية للأصناف الموزونة (مثل الكيلوجرام) والصحيحة للقطعة/العبوة.
   - **الفئات والعلامات التجارية (`/dashboard/categories`, `/dashboard/brands`):** أنشئ شجرة أقسام السوبر ماركت (ألبان، بقالة، مشروبات، منظفات، خضروات...).
   - **الموردون والعملاء (`/dashboard/suppliers`, `/dashboard/customers`):** سجّل بيانات الموردين الرئيسيين وعملاء الآجل وحدودهم الائتمانية.
   - **المنتجات والأرصدة الافتتاحية:** أدخل المنتجات بالباركود وأسعار التكلفة والبيع، ثم أضف الرصيد الافتتاحي عبر فاتورة مشتريات أو تسوية مخزون.
4. **اختبار التشغيل الكامل قبل الافتتاح (Live Dry Run):**
   - امسح باركود منتج واحد بقارئ الباركود في `/dashboard/pos`.
   - أتمم فاتورة نقدية تجريبية وتأكد من طباعتها على الطابعة الحرارية وفتح الدرج وخصم الكمية من المخزون.
   - اختبر عمل مرتجع ومراجعة التقارير ثم صفّر الفاتورة الاختبارية أو عوّض المخزون قبل تسليم الكاشير.

---

## 7. خطة النسخ الاحتياطي التلقائي والاستعادة

### أ. النسخ الاحتياطي التلقائي على Windows (Task Scheduler + PowerShell)

1. أنشئ مجلداً للنسخ الاحتياطي في `D:\SuperMarket_Backups` (على قرص منفصل إن وُجد، أو داخل مجلد يتزامن مع Google Drive / OneDrive أو هارد خارجي).
2. أنشئ ملف ملف مرور PostgreSQL الآمن للمستخدم الحالي حتى لا تُكتب كلمة المرور داخل السكريبت:
   - المسار: `%APPDATA%\postgresql\pgpass.conf`
   - المحتوى (سطر واحد):
     ```text
     localhost:5432:supermarket_db:supermarket_user:Strong_DB_Password_Here_2026!
     ```
3. أنشئ السكريبت `C:\SuperMarket_Sys\scripts\backup-db.ps1`:
```powershell
$ErrorActionPreference = "Stop"

$PgBinDir = "C:\Program Files\PostgreSQL\16\bin"
$BackupDir = "D:\SuperMarket_Backups\database"
$CloudSyncDir = "C:\Users\$env:USERNAME\OneDrive\SuperMarket_Backups" # اختياري للمزامنة السحابية
$RetentionDays = 30
$DbName = "supermarket_db"
$DbUser = "supermarket_user"

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$DumpFile = Join-Path $BackupDir "supermarket_${Timestamp}.dump"
$ZipFile  = "${DumpFile}.zip"

# إنشاء نسخة احتياطية مضغوطة بصيغة Custom
& (Join-Path $PgBinDir "pg_dump.exe") -h localhost -p 5432 -U $DbUser -F c -f $DumpFile $DbName
if ($LASTEXITCODE -ne 0) {
    throw "pg_dump failed with exit code $LASTEXITCODE"
}

Compress-Archive -Path $DumpFile -DestinationPath $ZipFile -Force
Remove-Item $DumpFile -Force

# نسخ نسخة إضافية لمجلد سحابي/خارجي إذا كان موجوداً
if (Test-Path (Split-Path $CloudSyncDir -Parent)) {
    New-Item -ItemType Directory -Force -Path $CloudSyncDir | Out-Null
    Copy-Item $ZipFile -Destination $CloudSyncDir -Force
}

# حذف النسخ الأقدم من 30 يوماً
$CutoffDate = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "*.zip" |
    Where-Object { $_.LastWriteTime -lt $CutoffDate } |
    Remove-Item -Force

Write-Output "Backup completed: $ZipFile"
```
4. **جدولة السكريبت يومياً عبر Windows Task Scheduler (مرتين يومياً مثلاً 2:00 ظهراً و11:55 مساءً):**
   - شغّل الأمر التالي في PowerShell (بصلاحية Administrator):
   ```powershell
   $Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File C:\SuperMarket_Sys\scripts\backup-db.ps1"
   $Trigger1 = New-ScheduledTaskTrigger -Daily -At 2:00PM
   $Trigger2 = New-ScheduledTaskTrigger -Daily -At 11:55PM
   $Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries
   Register-ScheduledTask -TaskName "SupermarketDailyBackup" -Action $Action -Trigger $Trigger1,$Trigger2 -Settings $Settings -RunLevel Highest -Force
   ```

### ب. استعادة النسخة الاحتياطية على Windows (Restore)
عند الحاجة لاستعادة نسخة احتياطية بعد تلف جهاز أو خطأ كبير:
```powershell
# 1. أوقف خدمة التطبيق مؤقتاً
Stop-Service SupermarketApp

# 2. فك ضغط ملف النسخة
Expand-Archive -Path "D:\SuperMarket_Backups\database\supermarket_20261119_235500.dump.zip" -DestinationPath "C:\Temp\restore" -Force

# 3. الاستعادة إلى قاعدة البيانات
& "C:\Program Files\PostgreSQL\16\bin\pg_restore.exe" -h localhost -p 5432 -U supermarket_user -d supermarket_db --clean --if-exists "C:\Temp\restore\supermarket_20261119_235500.dump"

# 4. أعد تشغيل الخدمة
Start-Service SupermarketApp
```
> **وصية إلزامية:** اختبر استعادة نسخة احتياطية كاملة على قاعدة بيانات تجريبية مرة كل شهر للتأكد من سلامة النسخ.

---

## 8. استكشاف الأخطاء الشائعة وحلولها + الصيانة الدورية

### أ. جدول استكشاف الأخطاء الشائعة (Troubleshooting)

| # | المشكلة / رسالة الخطأ | السبب الحقيقي | الحل العملي |
|---|---|---|---|
| **1** | `'next' is not recognized` أو `Can't resolve 'next-themes'` (الخطأ المسجل في `run_ error.txt`) | مجلد `node_modules` غير مثبّت أو ناقص | شغّل `npm install` ثم `npx prisma generate` ثم `npm run build` |
| **2** | `Error: P1012` أو فشل `prisma db push` حول علاقات النماذج | استخدام ملف schema غير محدّث أو من مجلد خاطئ | تأكد من العمل من جذر المشروع حيث يوجد `schema.prisma` وشغّل `npx prisma validate` |
| **3** | `PrismaClientInitializationError` / `Can't reach database server at localhost:5432` | خدمة PostgreSQL متوقفة أو بيانات `.env` غير صحيحة | افتح `services.msc` وتأكد أن خدمة `postgresql-x64-*` قيد التشغيل (`Running`)، وتحقق من اسم المستخدم وكلمة المرور والمنفذ في `DATABASE_URL` |
| **4** | `Port 3000 is already in use` | تطبيق آخر أو نسخة سابقة تعمل على المنفذ 3000 | أوقف العملية القديمة (`Get-NetTCPConnection -LocalPort 3000` ثم `Stop-Process`) أو أعد تشغيل خدمة `SupermarketApp` |
| **5** | الكاشير الثاني على الشبكة لا يفتح الصفحة | جدار حماية Windows يحجب المنفذ 3000 أو السيرفر يستمع على `127.0.0.1` فقط | تأكد من تشغيل Next.js مع `-H 0.0.0.0` وتنفيذ قاعدة Windows Firewall للمنفذ 3000 على الشبكة الخاصة |
| **6** | تسجيل الدخول يعيد المستخدم لنفس الصفحة أو يعرض خطأ CSRF على جهاز الكاشير الفرعي | عدم تطابق `NEXTAUTH_URL` في `.env` مع العنوان في متصفح الكاشير | اضبط `NEXTAUTH_URL="http://192.168.1.100:3000"` وافتح النظام من هذا العنوان على جميع الأجهزة، ثم أعد تشغيل الخدمة |
| **7** | قارئ الباركود يكتب حروفاً عربية أو أرقاماً ناقصة بدلاً من الباركود | لغة لوحة المفاتيح على جهاز الكاشير مضبوطة على العربية | حوّل لغة الإدخال إلى الإنجليزية (`Alt+Shift`) أو فعّل وضع Unicode في برمجة القارئ، وتأكد من تفعيل `Enter` تلقائياً |
| **8** | الإيصال الحراري يُطبع بهامش كبير أو يظهر اسم الرابط والتاريخ أعلى/أسفل الفاتورة | إعدادات الطباعة الافتراضية لمتصفح Chrome | اضبط `Paper Size = 80mm` و`Margins = None` وألغِ `Headers and footers`، ثم استخدم اختصار `--kiosk-printing` |
| **9** | درج النقدية لا يفتح بعد الطباعة | كابل RJ11 غير متصل بالطابعة أو خيار نبضة الدرج معطّل | تأكد من توصيل كابل الدرج بمنفذ `DK` في الطابعة الحرارية وتفعيل `Open Cash Drawer` في خصائص تعريف الطابعة في Windows |
| **10** | شاشة تفشل بـ `P2022` (عمود مفقود مثل `isDecimal`) | لم يتم دفع تعديلات المخطط لقاعدة البيانات | شغّل `npx prisma db push` ثم `npx prisma generate` ثم أعد بناء وتشغيل التطبيق |
| **11** | توقف التطبيق فجأة بعد تحديث الكود دون `npm run build` | الكود المصدري تغير ولكن مجلد `.next` قديم | شغّل دائماً `npm run build` بعد أي تعديل قبل تشغيل `npm run start` أو إعادة تشغيل الخدمة |
| **12** | نسيان كلمة مرور المدير `admin` | تغيير كلمة المرور أو فقدانها | عبر قاعدة البيانات أو سكريبت Node.js مؤقت لتحديث `User.passwordHash` باستخدام `bcryptjs` للمستخدم `admin` |

### ب. جدول الصيانة الدورية الموصى بها

| التكرار | المهمة |
|---|---|
| **يومياً** | • التأكد من إغلاق صناديق النقدية ومطابقة الكاش الفعلي في نهاية كل وردية.<br>• التأكد من اكتمال النسخة الاحتياطية التلقائية (مراجعة حجم ملف `.zip` الأخير). |
| **أسبوعياً** | • نسخ ملفات النسخ الاحتياطي على وحدة تخزين خارجية (USB Flash / External HDD) والاحتفاظ بها خارج المتجر.<br>• مراجعة تنبيهات المخزون المنخفض وقرب انتهاء الصلاحية وتنظيف السجلات `logs/`. |
| **شهرياً** | • إجراء اختبار استعادة نسخة احتياطية على بيئة اختبارية.<br>• فحص المساحة الحرة على قرص SSD وصحة بطارية الـ UPS.<br>• تنفيذ `VACUUM ANALYZE;` على PostgreSQL ومراجعة صلاحيات الموظفين (إلغاء حسابات الموظفين السابقين). |

---

## 9. قائمة التحقق النهائية لتسليم العميل (Handover Checklist)

### قبل الذهاب لموقع العميل
- [ ] التحقق من إتمام إصلاحات الأمان والحسابات (المرحلة 0 والمرحلة 1 من `AUDIT_AND_IMPROVEMENT_PLAN.md`).
- [ ] التأكد من عدم وجود ملفات مفاتيح أو كلمات مرور اختبارية داخل المجلد المسلّم (مثل `omini api key.txt` وملفات `*.txt` القديمة).
- [ ] التأكد من نجاح `npm run build` على نفس بيئة/إصدار Node.js الموجود لدى العميل.

### أثناء التركيب في موقع العميل
- [ ] تثبيت Node.js 20 LTS وPostgreSQL 14–16 وضبط مستخدم قاعدة بيانات مخصص.
- [ ] إعداد `.env` بمفتاح `NEXTAUTH_SECRET` عشوائي فريد و`NODE_ENV="production"` و`NEXTAUTH_URL` الصحيح.
- [ ] تشغيل `npx prisma db push` ثم `npm run db:seed` (مرة واحدة فقط) ثم `npm run build`.
- [ ] تثبيت خدمة `SupermarketApp` عبر NSSM (أو PM2 في Linux) والتحقق من عملها تلقائياً بعد إعادة تشغيل الجهاز (Reboot Test).
- [ ] ضبط Static IP وقواعد جدار الحماية (في حال أكثر من كاشير) وتجربة الدخول من كل جهاز كاشير.
- [ ] توصيل واختبار قارئ الباركود، الطابعة الحرارية 80mm (`--kiosk-printing`)، درج النقدية، وجهاز UPS.

### بعد التركيب والتدريب
- [ ] تغيير كلمات مرور `admin` و`cashier` الافتراضية فوراً وحذف البيانات التجريبية.
- [ ] إدخال بيانات المتجر والضريبة وتذييل الإيصال في الإعدادات.
- [ ] تفعيل واختبار مهمة النسخ الاحتياطي التلقائي اليومي يدوياً والتحقق من خروج ملف `.zip` سليم.
- [ ] تدريب الكاشير على: فتح/إغلاق الصندوق، مسح الباركود، البحث اليدوي، الدفع، المرتجع، وتعليق الفاتورة.
- [ ] تدريب المدير على: إضافة الأصناف، فواتير المشتريات، الجرد والتسويات، ومراجعة التقارير اليومية.
- [ ] تسليم العميل ورقة بيانات التشغيل (عنوان النظام، بيانات الحساب الإداري، مسار النسخ الاحتياطي، ورقم الدعم الفني).
