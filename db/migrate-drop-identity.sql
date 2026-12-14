# ترحيل لمرة واحدة على القاعدة الموجودة (يحافظ على كل البيانات والصفوف)
# شغّله من Supabase ← SQL Editor ← Run.
# الهدف: إزالة خاصية التسلسل التلقائي (identity) من عمود number فقط،
# حتى يتمكن الكود من كتابة أرقام المشاركين الصغيرة (تبدأ من 1 بعد الحذف).
# لا يحذف هذا الأمر أي جدول أو صف أو إجابة.

ALTER TABLE participants ALTER COLUMN number DROP IDENTITY IF EXISTS;
