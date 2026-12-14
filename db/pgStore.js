// وضع قاعدة البيانات: Postgres عبر مكتبة pg (يُفعّل بوجود متغير DATABASE_URL).
// الجداول تُنشأ تلقائياً عند أول اتصال (CREATE TABLE IF NOT EXISTS)؛ لا حاجة لتنفيذ SQL يدوياً للاختبار.
const { Pool } = require('pg');
const { shapeParticipant } = require('./shape');

const SCHEMA = `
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
`;

class PgStore {
  constructor(){
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 5
    });
    this.ready = this.pool.query(SCHEMA)
      .then(() => { console.log('Postgres connected (durable storage mode)'); return true; })
      .catch(e => { console.error('Postgres init error:', e.message); return false; });
  }
  persistSections(){ /* في وضع القاعدة: الأقسام الثابتة تُقرأ من seed.json؛ لا حفظ ملفات هنا */ }

  shape(row, attemptRows){
    const attempts = (attemptRows || []).map(a => ({
      captchaId: a.captcha_id,
      answerText: a.answer_text,
      elapsedSeconds: Number(a.elapsed_seconds) || 0,
      createdAt: a.created_at
    }));
    return shapeParticipant({
      id: row.id,
      number: row.number,
      gender: row.gender,
      ageRange: row.age_range,
      education: row.education,
      priorExperience: row.prior_experience,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      readabilityDiff: row.readability_diff,
      readabilityNotes: row.readability_notes
    }, attempts);
  }

  async createParticipant(body){
    await this.ready;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    // أصغر رقم موجب غير مستخدم: لو لا يوجد أحد يبدأ من 1، وبعد الحذف تُملأ الفراغات من 1.
    const nr = await this.pool.query('select number from participants');
    const used = new Set(nr.rows.map(r => Number(r.number) || 0));
    let number = 1; while (used.has(number)) number++;
    await this.pool.query(
      `insert into participants(id,number,gender,age_range,education,prior_experience)
       values($1,$2,$3,$4,$5,$6)`,
      [id, number, body.gender || '', body.ageRange || '', body.education || '', body.priorExperience || '']
    );
    return this.getParticipant(id);
  }

  async getParticipant(id){
    await this.ready;
    const r = await this.pool.query('select * from participants where id=$1', [String(id)]);
    if (!r.rows.length) return null;
    const a = await this.pool.query('select captcha_id,answer_text,elapsed_seconds,created_at from attempts where participant_id=$1 order by id', [String(id)]);
    return this.shape(r.rows[0], a.rows);
  }

  async addAttempt(participantId, att){
    await this.ready;
    await this.pool.query('delete from attempts where participant_id=$1 and captcha_id=$2', [String(participantId), Number(att.captchaId)]);
    await this.pool.query(
      'insert into attempts(participant_id,captcha_id,answer_text,elapsed_seconds) values($1,$2,$3,$4)',
      [String(participantId), Number(att.captchaId), String(att.answerText || '').slice(0, 255), Math.max(Number(att.elapsedSeconds) || 0, 0)]
    );
    return { ok: true };
  }

  async finishParticipant(participantId, diff, notes){
    await this.ready;
    await this.pool.query(
      `update participants set readability_diff=$2, readability_notes=$3, finished_at=coalesce(finished_at, now()) where id=$1`,
      [String(participantId), String(diff || ''), String(notes || '')]
    );
    return this.getParticipant(participantId);
  }

  async listAll(){
    await this.ready;
    const r = await this.pool.query(
      `select p.id,p.number,p.started_at,p.finished_at,count(a.id)::int as attempts_count,
              coalesce(avg(a.elapsed_seconds),0) as avg_seconds
       from participants p left join attempts a on a.participant_id=p.id
       group by p.id order by p.number`
    );
    return r.rows.map(x => ({
      id: x.id,
      number: x.number,
      startedAt: x.started_at,
      finishedAt: x.finished_at,
      attemptsCount: x.attempts_count,
      averageSeconds: Number(Number(x.avg_seconds).toFixed(3))
    }));
  }
  async listFinished(){
    return (await this.listAll()).filter(p => p.finishedAt);
  }

  // حذف مشارك: تُحذف إجاباته أولاً ثم سجله (والمفتاح الأجنبي عليه on delete cascade أيضاً).
  async deleteParticipant(participantId){
    await this.ready;
    await this.pool.query('delete from attempts where participant_id=$1', [String(participantId)]);
    const r = await this.pool.query('delete from participants where id=$1', [String(participantId)]);
    return r.rowCount > 0;
  }

  async getAllFinishedForExport(){
    await this.ready;
    const r = await this.pool.query('select * from participants where finished_at is not null order by number');
    const out = [];
    for (const row of r.rows){
      const a = await this.pool.query('select captcha_id,answer_text,elapsed_seconds,created_at from attempts where participant_id=$1 order by id', [row.id]);
      out.push(this.shape(row, a.rows));
    }
    return out;
  }
}
module.exports = { PgStore };
