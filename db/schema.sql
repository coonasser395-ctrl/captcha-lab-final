-- مخطط قاعدة بيانات Supabase / Postgres لمختبر الكابتشا العربي
-- يُنشأ تلقائياً عند تشغيل الخادم بمتغير DATABASE_URL؛ هذا الملف مرجعي للتنفيذ اليدوي في SQL Editor.

create table if not exists participants (
  id text primary key,
  number bigint,
  gender text,
  age_range text,
  education text,
  prior_experience text,
  started_at timestamptz default now(),
  finished_at timestamptz,
  readability_diff text,
  readability_notes text
);

create table if not exists attempts (
  id bigserial primary key,
  participant_id text references participants(id) on delete cascade,
  captcha_id int,
  answer_text text,
  elapsed_seconds numeric,
  created_at timestamptz default now()
);

create index if not exists idx_attempts_participant on attempts(participant_id);

-- الصلاحيات: مفتاح الخادم service_role يتجاوز RLS؛ لا توجد حاجة لسياسات عامة.
-- إن فُعّل RLS على الجداول، أبقِها بلا سياسات عامة حتى لا يقرأها مجهول.
