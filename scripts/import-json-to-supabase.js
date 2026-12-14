// ترحيل لمرة واحدة: ينقل مشاركي data/store.json القدامى إلى قاعدة Postgres (Supabase).
// التشغيل على جهازك بعد ضبط DATABASE_URL:
//   DATABASE_URL="postgresql://...pooler.supabase.com:6543/postgres" node scripts/import-json-to-supabase.js
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

(async () => {
  if (!process.env.DATABASE_URL) { console.error('اضبط DATABASE_URL قبل التشغيل.'); process.exit(1); }
  const file = path.join(__dirname, '..', 'data', 'store.json');
  if (!fs.existsSync(file)) { console.log('لا يوجد data/store.json محلي للترحيل.'); process.exit(0); }
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const participants = data.participants || [];
  if (!participants.length) { console.log('ملف store.json فارغ من المشاركين.'); process.exit(0); }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  let nP = 0, nA = 0;
  for (const p of participants) {
    await pool.query(
      `insert into participants(id,number,gender,age_range,education,prior_experience,started_at,finished_at,readability_diff,readability_notes)
       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (id) do nothing`,
      [p.id, p.number, p.gender || '', p.ageRange || '', p.education || '', p.priorExperience || '', p.startedAt || null, p.finishedAt || null, p.readabilityDiff || '', p.readabilityNotes || '']
    );
    nP++;
    for (const a of (p.attempts || [])) {
      await pool.query(
        `insert into attempts(participant_id,captcha_id,answer_text,elapsed_seconds,created_at) values($1,$2,$3,$4,$5) on conflict do nothing`,
        [p.id, a.captchaId, a.answerText, a.elapsedSeconds, a.createdAt || new Date().toISOString()]
      );
      nA++;
    }
  }
  console.log(`تم الترحيل: ${nP} مشارك و ${nA} إجابة.`);
  await pool.end();
})().catch(e => { console.error('خطأ الترحيل:', e.message); process.exit(1); });
