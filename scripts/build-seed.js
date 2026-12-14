// يُعيد بناء data/seed.json من مجلد الصور الفعلي: public/media/captcha_images/dataset
// الترتيب: حسب جدول أنماط الخطوط (من الأعلى للأسفل في الصورة المرجعية)، ثم الخطوط الإضافية.
// كل خلية = خط × مجموعة (Secured معالجة / Original أصلية) × فئة (Meaningful ذات معنى / Meaningless بلا معنى)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATASET = path.join(ROOT, 'public', 'media', 'captcha_images', 'dataset');

// الاسم العربي الداخلي لكل خط (يظهر للأدمن وExcel فقط؛ لا يظهر للمشارك)
const AR = {
  "Ruq‘ah": "خط الرقعة",
  "Diwani": "خط الديواني",
  "Farsi": "خط الفارسي",
  "Diwani Jali": "خط الديواني الجلي",
  "Ijazah": "خط الإجازة",
  "Shikasta": "خط الشَكستة",
  "Maghribi": "خط المغربي",
  "Sunbuli": "خط السنبلّي",
  "Square Kufic": "خط الكوفي المربع",
  "Andalusi": "خط الأندلسي",
  "Al-Battar": "خط البَتّار",
  "Al-Gharib Al-Hijazi": "خط الغريب الحجازي",
  "Decorative Thuluth": "خط الثلث المزخرف"
};

// ترتيب الخطوط حسب الصورة المرجعية (تنازلياً من الأعلى للأسفل)، ثم الإضافيان
const ORDER = [
  "Ruq‘ah", "Diwani", "Farsi", "Diwani Jali", "Ijazah",
  "Shikasta", "Maghribi", "Sunbuli", "Square Kufic", "Andalusi", "Al-Battar",
  "Al-Gharib Al-Hijazi", "Decorative Thuluth"
];

// جمع الملفات: مفتاح الخط|المجموعة|الفئة
const cells = {};
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else {
      const rel = path.relative(DATASET, p).split(path.sep);
      const [font, group, category] = rel;
      cells[`${font}|${group}|${category}`] = rel.join('/');
    }
  }
})(DATASET);

const sections = [];
let id = 1;
function addGroup(group, orderStart) {
  let order = orderStart;
  const prefix = group === 'Secured' ? 'JSMA' : 'بدون JSMA';
  for (const font of ORDER) {
    for (const [category, label] of [
      ['Meaningful', 'كلمات ذات معنى'],
      ['Meaningless', 'كلمات بلا معنى']
    ]) {
      const rel = cells[`${font}|${group}|${category}`];
      if (!rel) throw new Error('خلية ناقصة: ' + font + ' | ' + group + ' | ' + category);
      sections.push({
        id,
        order,
        name: `${prefix} | ${AR[font]} | ${label}`,
        images: [{
          id,
          fileName: 'captcha_images/dataset/' + rel,
          path: '/media/captcha_images/dataset/' + rel,
          order: 1
        }]
      });
      id++;
      order++;
    }
  }
}
addGroup('Secured', 1);   // 1–26: المجموعة المعالجة (القسم الثاني للمشارك)
addGroup('Original', 27); // 27–52: المجموعة الأصلية (القسم الأول للمشارك)

// التحقق من وجود كل ملف على القرص
for (const sec of sections) {
  const f = path.join(ROOT, 'public', sec.images[0].path.replace(/^\//, ''));
  if (!fs.existsSync(f)) throw new Error('ملف غير موجود: ' + f);
}

const seed = {
  nextParticipantNumber: 1,
  sections,
  participants: [],
  admin: { username: 'admin', password: 'admin123' }
};
fs.writeFileSync(path.join(ROOT, 'data', 'seed.json'), JSON.stringify(seed, null, 2));
console.log('seed.json rebuilt — sections:', sections.length);
