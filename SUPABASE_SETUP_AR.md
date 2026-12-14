# دليل Supabase (Postgres المجاني) لحفظ بيانات المشاركين

هذا الدليل يحوّل حفظ المشاركين من ملف مؤقت (`data/store.json`) إلى قاعدة بيانات مجانية على الإنترنت، فتبقى النتائج بعد كل إعادة نشر أو توقف للخدمة. واجهة المشاركين ولوحة المدير وتصدير Excel تبقى كما هي.

## 1) كيف يعمل النظام الآن

- **بدون `DATABASE_URL`** (الوضع الاحتياطي): تُحفظ البيانات في ملف JSON محلي — مناسب للتجربة على جهازك فقط، ويُمسح على الاستضافة المجانية.
- **مع `DATABASE_URL`** (الوضع الدائم): تُحفظ بيانات المشاركين والإجابات في Postgres على Supabase؛ صور الدراسة تبقى في كود GitHub، ولا تتأثر بإعادة البناء.

## 2) إنشاء مشروع Supabase

1. افتح <https://supabase.com> وسجّل الدخول عبر GitHub.
2. **New project**:
   - Name: `captcha-lab`
   - Database Password: كلمة قوية، احفظها (ستستخدم داخل رابط الاتصال).
   - Region: اختر الأقرب (مثل Frankfurt).
   - Plan: **Free**.
3. في شاشة الخيارات (Data access) اضبط:
   | الخيار | القيمة |
   |---|---|
   | Enable Data API | ✅ مفعّل (لا ضرر) |
   | Grant API access to new tables automatically | ❌ غير مفعّل |
   | Enable RLS on new tables automatically | ✅ مفعّل |
4. اضغط **Create project** وانتظر حتى اكتمال التهيئة (~دقيقتان).

## 3) الحصول على رابط الاتصال (DATABASE_URL)

1. من المشروع: **Settings ← Database ← Connection string**.
2. اختر تبويب **Transaction pooler** (وليس Direct session، لأنه الأنسب لخدمة منشورة).
3. انسخ الرابط بصيغة:

```
postgresql://postgres.xxxx:[كلمة مرور قاعدة البيانات]@aws-0-eu-central-1-pooler.supabase.com:6543/postgres
```

4. الجداول تُنشأ تلقائياً عند أول تشغيل للخادم؛ وإن فضّلت الإنشاء اليدوي فشغّل محتوى `db/schema.sql` في **SQL Editor**.

## 4) الملفات الجديدة في هذا التحديث

| الملف | الغرض |
|---|---|
| `db/pgStore.js` | الاتصال بـ Postgres وإنشاء الجداول تلقائياً |
| `db/jsonStore.js` | الوضع الاحتياطي بملف JSON عند غياب DATABASE_URL |
| `db/shape.js` | توحيد شكل بيانات المشارك للواجهة وExcel |
| `db/schema.sql` | مرجع SQL للجداول |
| `scripts/import-json-to-supabase.js` | ترحيل مشاركي ملف `store.json` القديم إلى القاعدة |
| `server.js` | يختار الوضع تلقائياً: Postgres أو JSON |

## 4م) ترقية قاعدة بيانات موجودة دون فقدان أي بيانات

إذا كانت القاعدة تحتوي مشاركين سابقين ولا تريد حذفها إطلاقاً، افتح **SQL Editor** في Supabase وشغّل هذا الأمر مرة واحدة فقط (موجود أيضاً في `db/migrate-drop-identity.sql`):

```sql
ALTER TABLE participants ALTER COLUMN number DROP IDENTITY IF EXISTS;
```

- هذا الإمر يزيل خاصية التسلسل التلقائي من عمود `number` فقط، **ولا يحذف أي صف أو إجابة**.
- بعده يصبح الكود حراً في كتابة الترقيم الذي يبدأ من 1 بعد الحذف.
- لا تنفّذ أوامر `DROP TABLE` إلا إذا قررت مسح البيانات من الصفر؛ البيانات الحالية تبقى كما هي بعد هذا التحديث.

## 5) الاختبار على جهازك (اختياري)

### أ) اختبار سريع بالوضع المحلي
```bash
npm install
npm run build
npm start
```
افتح `http://localhost:3000` وأكمل مشاركاً؛ يعمل دون قاعدة بيانات.

### ب) اختبار حقيقي مع القاعدة
1. أنشئ ملف `.env` في جذر المشروع (انظر `.env.example`) وأضف:
```env
DATABASE_URL=الرابط_المنسوخ_من_خطوة_3
SESSION_SECRET=سلسلة_عشوائية_طويلة
ADMIN_USERNAME=admin
ADMIN_PASSWORD=كلمة_قوية
```
> ملاحظة: التشغيل المباشر يقرأ المتغيرات من البيئة؛ إن لم يكن لديك `dotenv`، مرّر المتغير في سطر التشغيل على Windows Git Bash:
> `DATABASE_URL="الرابط" npm start`
2. أعد `npm start`؛ في السجل يجب أن يظهر:
   `Postgres connected (durable storage mode)`
3. سجّل مشاركاً تجريبياً، ثم افتح Supabase ← **Table Editor**: صف في `participants` وصفوف في `attempts`.
4. أوقف الخادم وأعد التشغيل، ثم افتح لوحة المدير: المشارك ما زال ظاهراً — هذا هو الفرق الدائم.

## 6) النشر على Render مع الحفظ الدائم

1. ارفع الكود إلى GitHub (راجع `UPDATE_GUIDE_AR.md` لأوامر Git).
2. في Render ← خدمتك ← **Environment** أضف:

| Variable | Value |
|---|---|
| `DATABASE_URL` | رابط الـ pooler من خطوة 3 |
| `NODE_VERSION` | `20` |
| `NODE_ENV` | `production` |
| `SESSION_SECRET` | نص عشوائي طويل |
| `ADMIN_USERNAME` | `admin` |
| `ADMIN_PASSWORD` | كلمة قوية |

3. احفظ ثم **Manual Deploy ← Deploy latest commit**.
4. بعد **Live** افتح `/api/health`؛ يجب أن تظهر:
   `"storage":"postgres"` — أما `"storage":"json-file"` فمعناها أن `DATABASE_URL` غير معبأ.

## 7) التحقق من بقاء البيانات بعد النشر

1. من الرابط العام سجّل مشاركاً تجريبياً وأكمله.
2. من Render اضغط **Manual Deploy** أو ارفع تعديلاً جديداً (إعادة بناء كاملة).
3. بعد Live افتح لوحة المدير: المشارك التجريبي يجب أن يبقى موجوداً.
4. اضغط **تحميل Excel لجميع المشاركين** للتأكد من اكتمال الأعمدة والأزمنة.

## 8) ترحيل المشاركين القدامى (إن وجدوا في ملف محلي)

إذا كان لديك `data/store.json` بمشاركين سابقين على جهازك:

```bash
DATABASE_URL="الرابط" node scripts/import-json-to-supabase.js
```

يُدرج المشاركين والإجابات مع أرقامهم وأزمنتهم، ويتجاهل التكرار عند إعادة التشغيل.

## 9) حدود الخطة المجانية والصيانة

- سعة قاعدة بيانات 500 MB، ونقل ~2 GB شهرياً؛ تكفي آلاف المشاركين بصيغة الصفوف الصغيرة.
- المشروع المجاني قد يُوقف مؤقتاً بعد أسبوع بلا نشاط؛ افتح لوحة Supabase للاستيقاظ، والبيانات لا تمحى.
- النسخ الاحتياطية اليومية محفوظة لمدة 7 أيام؛ ومع ذلك احتفظ بتصدير Excel دوري من لوحة المدير كنسخة بحثية.
- صور الرفع اليدوي من لوحة الأدمن تبحت مؤقتة على Render المجاني؛ صور الداتاسيت الموجودة في GitHub لا تتأثر. لاحقاً يمكن تخزين الرفوعات في Supabase Storage أو Cloudinary.

## 10) استكشاف الأخطاء

| العرض | السبب والحل |
|---|---|
| `/api/health` يقول `json-file` | `DATABASE_URL` غير معبأ في Render أو لم يُعاد النشر بعد إضافته |
| خطأ اتصال `ETIMEDOUT / ECONNREFUSED` | الرابط ناقص أو من نوع Direct بدل pooler؛ انسخ Transaction pooler URI |
| ظهور رسالة RLS / permission denied | لا تُستخدم مفاتيح anon مع الخادم؛ نعتمد رابط Postgres الكامل بكلمة المرور |
| الجداول فارغة بعد الإنشاء اليدوي | شغّل `db/schema.sql` في SQL Editor أو أعد تشغيل الخادم لإنشائها تلقائياً |
| لا يظهر مشارك في اللوحة | المشارك يجب أن يضغط زر الإنهاء (finish)؛ غير المكتمل يظهر الآن في اللوحة مع زر حذف |
| `cannot insert a non-DEFAULT value into column "number"` أو `overriding` syntax error | جدول قديم بتسلسل تلقائي قديم؛ شغّل أمر القسم 4م مرة واحدة، وأعد النشر — بلا حذف للبيانات |
