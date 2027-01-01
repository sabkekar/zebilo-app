# راهنمای استقرار، تست زنده و انتقال نهایی زبیلو روی میهن‌وب‌هاست (ایران)

این راهنما دقیقاً برای سرویس تاییدشده شما (**cPanel، ۲ گیگابایت رم، ۴ هسته CPU، NVMe، LiteSpeed، Node.js 22، PostgreSQL و ترمینال**) نوشته شده است.

> **اصل ایمنی:** تا زمانی که تمام تست‌های زنده روی ساب‌دامین آزمایشی (Staging) تایید نشده‌اند، مقدار `BACKEND_MODE` روی نسخه اصلی برابر `wordpress` باقی بماند تا اپ فعلی مایکت (`2.9.9`) و سایت وردپرس هیچ اختلالی نبینند.

---

## ۱. آماده‌سازی دیتابیس PostgreSQL در cPanel

1. وارد **cPanel → PostgreSQL Databases** شوید.
2. یک دیتابیس جدید بسازید (مثلاً `zebilo_prod`).
3. یک کاربر دیتابیس جدید بسازید با رمز عبور قوی و تصادفی.
4. کاربر را به دیتابیس متصل کرده و همه دسترسی‌ها (`ALL PRIVILEGES`) را فعال کنید.
5. نام کامل دیتابیس، نام کاربری، رمز عبور و پورت (معمولاً `5432`) را یادداشت کنید.

---

## ۲. انتقال پروژه به سرور خالی (کجا و چه فایل‌هایی؟)

در cPanel **پروژه را بیرون از پوشه `public_html` قرار دهید** تا فایل `.env` و کدهای سرور هیچ‌وقت از مرورگر قابل دانلود نباشند. یک پوشه اختصاصی بسازید، مثلاً:

```text
/home/YOUR_USER/zebilo-app
```

دو روش ساده برای منتقل کردن این پروژه به آن پوشه دارید:

- **روش الف (پیشنهادی): از طریق GitHub و ترمینال**
  1. ابتدا همین پروژه را به یک مخزن **Private** در گیت‌هاب Push کنید.
  2. در **cPanel → Terminal** اجرا کنید:
     ```bash
     cd /home/YOUR_USER
     git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git zebilo-app
     cd zebilo-app
     ```
- **روش ب: آپلود فایل ZIP در cPanel File Manager**
  - **مواردی که باید داخل ZIP باشند:** `src/`، `server/`، `scripts/`، `public/`، `docs/`، `server.ts`، `package.json`، `package-lock.json`، `index.html`، `tsconfig.json`، `vite.config.ts` و `.env.example`.
  - **مواردی که نباید آپلود شوند:** `node_modules/`، `dist/`، `.env`، `.git/`، `.playwright-cli/`، `backups/`، `wordpress-plugin/` و فایل‌های `*.zip` افزونه وردپرس.
  - بعد در **File Manager** فایل ZIP را داخل `/home/YOUR_USER/zebilo-app` آپلود و **Extract** کنید. (`node_modules/` و `dist/` را خودِ سرور در مرحله نصب و ساخت ایجاد می‌کند.)

---

## ۳. ساخت فایل `.env` در سرور

در همان پوشه `/home/YOUR_USER/zebilo-app` یک کپی از `.env.example` با نام `.env` بسازید و مقادیر زیر را فقط **روی سرور** (نه داخل گیت‌هاب) پر کنید:

- **حالت اجرا و نشست امن:**
  - `NODE_ENV="production"`
  - `BACKEND_MODE="postgres"` (فقط روی محیط جدید/استیجینگ؛ برای بازگشت اضطراری کافی است به `"wordpress"` برگردانید)
  - `APP_URL="https://YOUR-DOMAIN.ir"`
  - `CORS_ALLOWED_ORIGINS="https://zebilo.ir,https://www.zebilo.ir"` (هر دامنه مجاز با کاما؛ هرگز `*` نگذارید)
  - `AUTH_JWT_SECRET="..."` — یک کلید تصادفی طولانی بسازید:
    ```bash
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
    ```
- **دیتابیس PostgreSQL:** یکی از دو روش زیر را پر کنید:
  - `DATABASE_URL="postgresql://USER:PASSWORD@127.0.0.1:5432/DATABASE"`
  - یا فیلدهای جداگانه: `PGHOST="127.0.0.1"`, `PGPORT="5432"`, `PGUSER="..."`, `PGPASSWORD="..."`, `PGDATABASE="..."`, `PGSSL="false"`
- **پیامک فراز (OTP واقعی):**
  - `FARAZ_API_KEY`, `FARAZ_PATTERN_CODE`, `FARAZ_ORIGINATOR`, `FARAZ_PATTERN_VAR="code"`
  - `OTP_DEV_MODE="false"` (در حالت `production` به‌صورت خودکار هم نادیده گرفته می‌شود)
- **درگاه پرداخت:**
  - آقای پرداخت: `AQAYEPARDAKHT_PIN` و در مرحله تست `AQAYEPARDAKHT_SANDBOX="true"` (برای فروش واقعی `"false"`)
  - زرین‌پال: `ZARINPAL_MERCHANT_ID` و در مرحله تست `ZARINPAL_SANDBOX="true"`
- **اعلان پوش (FCM HTTP v1):**
  - `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`
- **سرویس‌های همراه (فاز ۴):**
  - `OKALA_SYNC_API_KEY` (کلید اختصاصی برای `okala-automation` در هدر `x-sync-key`)
  - `TARAZ_API_KEY` (کلید اختصاصی برای `zebilo-taraz` در هدر `x-taraz-key`)
- **بکاپ روزانه:**
  - `BACKUP_DIR="./backups"`
  - `BACKUP_KEEP_DAYS="14"`
- **انتقال اولیه از ووکامرس (فقط برای اجرای `migrate:wp`):**
  - `WP_SITE_URL`, `WC_CONSUMER_KEY`, `WC_CONSUMER_SECRET`

---

## ۴. نصب، ساخت نسخه وب و اجرای مایگریشن دیتابیس

از **cPanel → Terminal** وارد پوشه `/home/YOUR_USER/zebilo-app` شوید:

```bash
# ۱) نصب وابستگی‌ها (مطابق lockfile یا با سازگاری peer deps)
npm install --legacy-peer-deps

# ۲) ساخت نسخه نهایی فرانت‌اند (وب‌سایت دسکتاپ و موبایل) داخل پوشه dist/
npm run build

# ۳) ساخت جدول‌های PostgreSQL (ایمن برای اجرای مجدد)
npm run db:migrate
```

---

## ۵. انتقال آزمایشی و واقعی اطلاعات از وردپرس / ووکامرس

ابتدا بدون هیچ تغییری در دیتابیس، فقط پیش‌نمایش بگیرید:

```bash
npm run migrate:wp
```

وقتی تعداد دسته‌بندی‌ها و محصولات تایید شد، با پرچم `--apply` منتقل کنید:

```bash
npm run migrate:wp -- --apply
```

> این اسکریپت **idempotent** است؛ اگر دوباره اجرا شود رکوردهای تکراری نمی‌سازد و همان محصولات/دسته‌بندی‌ها را به‌روزرسانی می‌کند.

---

## ۶. راه‌اندازی اپلیکیشن Node.js در cPanel

1. وارد **cPanel → Setup Node.js App** شوید.
2. نسخه Node.js را روی **22** (یا جدیدترین نسخه موجود ۲۰+) قرار دهید.
3. Application mode را روی **Production** بگذارید.
4. مسیر پوشه پروژه و دامنه/ساب‌دامین (ابتدا ساب‌دامین آزمایشی مثل `api.zebilo.ir` یا `next.zebilo.ir`) را انتخاب کنید.
5. برای فایل اجرا (`server.ts`)، اگر Passenger سرور از اجرای مستقیم فایل `.ts` پشتیبانی نکرد، با اسکریپت `npx tsx server.ts` اجرا کنید یا با `npx esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=server.mjs` یک خروجی آماده بسازید.
6. پس از Restart، آدرس زیر را باز کنید:
   ```
   https://YOUR-DOMAIN.ir/api/health
   ```
   باید خروجی شبیه زیر ببینید:
   ```json
   {
     "ok": true,
     "mode": "live",
     "backendMode": "postgres",
     "postgresConfigured": true
   }
   ```

---

## ۷. تنظیم Cron Jobهای ضروری در cPanel

چون بکاپ خود میزبانی **هفتگی** است، حتماً بکاپ **روزانه** دیتابیس و Cron اتوماسیون CRM را اضافه کنید (**cPanel → Cron Jobs**):

```cron
# بکاپ روزانه فشرده PostgreSQL ساعت ۰۳:۳۰ بامداد (نگهداری ۱۴ روز)
30 3 * * * cd /home/YOUR_USER/zebilo-app && npm run db:backup >> backup.log 2>&1

# اجرای اتوماسیون‌های CRM و یادآور تولد هر ۱۵ دقیقه
*/15 * * * * cd /home/YOUR_USER/zebilo-app && npm run crm:cron >> crm-cron.log 2>&1
```

> در اولین روز، فایل `backup.log` را بررسی کنید و از ایجاد فایل `.sql.gz` داخل پوشه `backups/` مطمئن شوید. یک بار هم تست بازیابی (Restore) روی دیتابیس آزمایشی انجام دهید.

---

## ۸. چک‌لیست تست زنده قبل از قطع وردپرس

تمام موارد زیر را روی محیط جدید با داده واقعی چک کنید:

- [ ] **اتصال خروجی به FCM از دیتاسنتر ایران:** از ترمینال سرور تست کنید آیا `https://fcm.googleapis.com` قابل دسترس است یا نیاز به پروکسی/رله دارد:
  ```bash
  curl -I --max-time 8 https://fcm.googleapis.com
  ```
- [ ] **ورود پیامکی (OTP):** دریافت پیامک واقعی فراز، محدودیت ۶۰ ثانیه‌ای، خروج و تمدید نشست.
- [ ] **فروشگاه و سفارش:** مشاهده دسته‌ها/محصولات، افزودن آدرس، ثبت سفارش، کسر اتمیک موجودی، لغو سفارش معلق و برگشت خودکار کیف پول/موجودی.
- [ ] **پرداخت:** یک تراکنش سندباکس موفق و یک ناموفق، سپس یک تراکنش واقعی مبلغ کم در آقای پرداخت / زرین‌پال (`SANDBOX="false"`).
- [ ] **سفیر (`zebilo-safir`):** ورود سفیر با `/api/courier/login`، دریافت سفارش‌ها، تغییر وضعیت حرکت و تحویل با کد و پاک شدن لوکیشن پس از تحویل.
- [ ] **اتوماسیون اوکالا (`okala-automation`):** تغییر آدرس مقصد اسکریپت به `POST /api/sync/okala/batch` با هدر `x-sync-key` و تایید آپدیت قیمت و موجودی.
- [ ] **پنل تراز (`zebilo-taraz`):** اتصال با هدر `x-taraz-key` (یا توکن ادمین) و تست خلاصه فروش، تغییر وضعیت سفارش، اصلاح موجودی، سند مالی و وظایف.
- [ ] **وب‌سایت دسکتاپ و موبایل:** باز کردن نسخه وب روی دسکتاپ (منوی بالا، بنر دوستونه، دسته‌بندی‌ها، جستجوی سه‌ستونه، صفحه محصول، فوتر و صفحه ورود) و موبایل.

---

## ۹. انتقال نهایی (Cutover) و بازگشت اضطراری (Rollback)

1. پس از پاس شدن کامل بخش ۸، از وردپرس و PostgreSQL یک بکاپ نهایی بگیرید.
2. آخرین بار `npm run migrate:wp -- --apply` را اجرا کنید.
3. نسخه جدید اپ اندروید (که آدرس API جدید را هدف می‌گیرد) را منتشر کنید و دامنه اصلی سایت را به اپ Node.js متصل کنید.
4. **بازگشت اضطراری (در کمتر از ۱ دقیقه):** تا مدتی سایت وردپرس را به‌صورت خاموش/آماده نگه دارید. در صورت بروز مشکل غیرمنتظره، فقط `BACKEND_MODE="wordpress"` کرده و سرویس را Restart کنید.
5. پس از ۲ تا ۴ هفته عملکرد پایدار و بدون خطا، می‌توانید افزونه‌ها و سرویس وردپرس قدیمی را به‌صورت کامل بازنشسته کنید.
