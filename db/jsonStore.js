// وضع الاحتياطي: تخزين المشاركين في data/store.json محلياً (يعمل دون قاعدة بيانات).
// عند توفير DATABASE_URL يستخدم الخادم وضع Postgres بدلاً من هذا الملف.
const fs = require('fs');
const path = require('path');
const { shapeParticipant } = require('./shape');

const ROOT = path.join(__dirname, '..');
const IS_SERVERLESS = !!(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.FUNCTIONS_WORKER_RUNTIME);
const DATA_DIR = process.env.DATA_DIR || (IS_SERVERLESS ? '/tmp/data' : path.join(ROOT, 'data'));
const STORE_FILE = process.env.STORE_FILE || path.join(DATA_DIR, 'store.json');

function readSeed(){
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'seed.json'), 'utf8')); }
  catch (e) { try { return require(path.join(ROOT, 'data', 'seed.json')); } catch (e2) { return { sections: [], admin: { username: 'admin', password: 'admin123' } }; } }
}

class JsonStore {
  constructor(){
    fs.mkdirSync(DATA_DIR, { recursive: true });
    this.ready = Promise.resolve(true);
    this.load();
  }
  load(){
    let saved = null;
    try { saved = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')); } catch (e) { saved = null; }
    const seed = readSeed();
    this.data = Object.assign(
      { nextParticipantNumber: seed.nextParticipantNumber || 1, participants: [], sections: seed.sections || [], admin: seed.admin || {} },
      saved || {}
    );
    this.data.participants = this.data.participants || [];
  }
  save(){ fs.writeFileSync(STORE_FILE, JSON.stringify(this.data, null, 2)); }
  // يحفظ الأقسام التي أنشأها الأدمن محلياً (لا علاقة لها بجدول المشاركين)
  persistSections(sections, admin){ this.data.sections = sections; if (admin) this.data.admin = admin; this.save(); }

  async createParticipant(body){
    // أصغر رقم موجب غير مستخدم: لو لا يوجد أحد يبدأ من 1، وبعد الحذف تُملأ الفراغات من 1.
    const used = new Set(this.data.participants.map(p => Number(p.number) || 0));
    let number = 1; while (used.has(number)) number++;
    this.data.nextParticipantNumber = number + 1;
    const base = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      number,
      gender: String(body.gender || ''),
      ageRange: String(body.ageRange || ''),
      education: String(body.education || ''),
      priorExperience: String(body.priorExperience || ''),
      startedAt: new Date().toISOString(),
      finishedAt: null,
      readabilityDiff: '',
      readabilityNotes: ''
    };
    const p = shapeParticipant(base, []);
    this.data.participants.push(p);
    this.save();
    return p;
  }
  async getParticipant(id){ return this.data.participants.find(p => String(p.id) === String(id)) || null; }
  async addAttempt(participantId, att){
    const p = await this.getParticipant(participantId);
    if (!p) throw Object.assign(new Error('المشارك غير موجود.'), { status: 404 });
    const a = { captchaId: Number(att.captchaId), answerText: String(att.answerText || '').slice(0, 255), elapsedSeconds: Math.max(Number(att.elapsedSeconds) || 0, 0), createdAt: new Date().toISOString() };
    const i = p.attempts.findIndex(x => x.captchaId === a.captchaId);
    if (i >= 0) p.attempts[i] = a; else p.attempts.push(a);
    this.save();
    return { ok: true };
  }
  async finishParticipant(participantId, diff, notes){
    const p = await this.getParticipant(participantId);
    if (!p) throw Object.assign(new Error('المشارك غير موجود.'), { status: 404 });
    p.readabilityDiff = String(diff || '');
    p.readabilityNotes = String(notes || '');
    p.attemptsCount = p.attempts.length;
    p.totalSeconds = Number(p.attempts.reduce((s, a) => s + Number(a.elapsedSeconds || 0), 0).toFixed(3));
    p.averageSeconds = Number((p.totalSeconds / (p.attemptsCount || 1)).toFixed(3));
    if (!p.finishedAt) p.finishedAt = new Date().toISOString();
    this.save();
    return p;
  }
  async listFinished(){
    return this.listAll().filter(p => p.finishedAt);
  }
  // كل المشاركين (بمن فيهم غير المكتمل) حتى يمكن حذف الأرقام المتبقية من اللوحة.
  async listAll(){
    return this.data.participants.map(p => ({
      id: p.id,
      number: p.number, startedAt: p.startedAt, finishedAt: p.finishedAt || null,
      attemptsCount: p.attemptsCount ?? p.attempts.length,
      averageSeconds: p.averageSeconds ?? 0
    })).sort((a,b)=>a.number-b.number);
  }
  async getAllFinishedForExport(){ return this.data.participants.filter(p => p.finishedAt); }
  // حذف مشارك وكل إجاباته من ملف التخزين المحلي الاحتياطي.
  async deleteParticipant(participantId){
    const before = this.data.participants.length;
    this.data.participants = this.data.participants.filter(p => String(p.id) !== String(participantId));
    if (this.data.participants.length === before) return false;
    this.save();
    return true;
  }
}
module.exports = { JsonStore };
