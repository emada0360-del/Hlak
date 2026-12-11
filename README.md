# Hlak — تطبيق حجوزات الحلاق والزبون

الملفات: `customer.html` (الزبون) · `barber.html` (الحلاق) · `admin.html` (الأدمن) · `android-project.zip` (مشروع الأندرويد) · `.github/workflows/build.yml` (بناء الـ APK).

## قبل ما تبني الـ APK
أضف السر `KS_PASS` من: Settings → Secrets and variables → Actions → New repository secret
(نفس كلمة السر اللي شفّرت بها `halak.jks.enc`).

## ملاحظات مهمة
- الإشعارات: التطبيق يسجّل رموز FCM في `tokens/`، لكن لازم يكون عندك Cloud Function (أو سيرفر) يرسل الإشعار فعلياً. هذا غير موجود في المستودع.
- أمن قاعدة البيانات: راجع Rules في Firebase Realtime Database ولا تتركها مفتوحة للجميع (خصوصاً `auth` و`customers`).
