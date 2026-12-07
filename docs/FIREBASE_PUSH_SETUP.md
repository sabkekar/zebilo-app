# راهنمای اتصال Firebase (FCM HTTP v1) برای پوش نوتیفیکیشن زبیلو

این اپلیکیشن به‌صورت کامل به افزونه `zabilo-push-notifications` متصل است. برای فعال‌سازی ارسال واقعی اعلان از کنسول Firebase به گوشی کاربران، مراحل زیر را انجام دهید:

## ۱. ساخت پروژه Firebase و دریافت فایل `google-services.json` (سمت اپ اندروید)
1. وارد [Firebase Console](https://console.firebase.google.com) شوید و یک پروژه جدید (مثلاً `Zabilo`) بسازید.
2. در صفحه پروژه، روی آیکن **Android** کلیک کنید و شناسه بسته (Package name) را دقیقاً برابر زیر وارد کنید:
   - `ir.zabilo.shop`
3. فایل **`google-services.json`** را دانلود کنید.
4. برای بیلد خودکار APK در GitHub Actions:
   - در مخزن گیت‌هاب وارد `Settings > Secrets and variables > Actions` شوید.
   - یک Secret جدید با نام `GOOGLE_SERVICES_JSON` بسازید و کل محتوای فایل `google-services.json` را داخل آن قرار دهید.
   - (یا اگر بیلد محلی می‌گیرید، فایل `google-services.json` را کنار فایل `package.json` در ریشه پروژه قرار دهید تا اسکریپت `configure-android.mjs` آن را کپی کند.)

## ۲. ساخت کلید Service Account JSON (سمت افزونه وردپرس)
1. در کنسول Firebase وارد `Project Settings > Service accounts` شوید.
2. روی دکمه **Generate new private key** کلیک کنید تا یک فایل `.json` دانلود شود.
3. در پیشخوان وردپرس به مسیر **پوش اندروید > تنظیمات** بروید و محتوای آن فایل JSON را در فیلد **Service Account JSON** جای‌گذاری و ذخیره کنید.
4. مطمئن شوید مقدار **شناسه کانال اندروید (Channel ID)** روی `zabilo_general_notifications` قرار دارد.

## ۳. تست و بررسی بدون تنظیمات اضافی
- اگر فیلد `بررسی هدر X-App-Secret` را در پیشخوان فعال کردید، همان کلید را در متغیر محیطی `ZABILO_PUSH_SECRET` (برای سرور وب) و `VITE_ZABILO_PUSH_SECRET` (برای بیلد اندروید) قرار دهید.
- پس از ساخت APK با حضور `google-services.json`، با اولین ورود یا باز کردن اپلیکیشن، توکن FCM دستگاه به‌صورت خودکار به آدرس `/wp-json/zabilo/v1/push/register` ارسال و در تب «دستگاه‌ها» ثبت می‌شود.
