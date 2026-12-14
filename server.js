const express = require('express');
const session = require('express-session');
const multer = require('multer');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const { JsonStore } = require('./db/jsonStore');
const { PgStore } = require('./db/pgStore');

const ROOT = __dirname;
const IS_SERVERLESS = !!(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.FUNCTIONS_WORKER_RUNTIME);
const DATA_DIR = process.env.DATA_DIR || (IS_SERVERLESS ? '/tmp/data' : path.join(ROOT, 'data'));
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOAD_DIR = process.env.UPLOAD_DIR || (IS_SERVERLESS ? '/tmp/uploads' : path.join(PUBLIC_DIR, 'uploads'));
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function readSeed(){
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'seed.json'), 'utf8')); }
  catch (e) { try { return require('./data/seed.json'); } catch (e2) { return require(path.join(ROOT, 'data', 'seed.json')); } }
}

// أقسام وصور الدراسة ثابتة (من seed.json)؛ بيانات المشاركين في طبقة تخزين قابلة للتبديل.
const seed = readSeed();
const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'thurya';
const sectionsStore = { sections: seed.sections || [], admin: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD } };

// وضعان: Postgres عند توفّر DATABASE_URL (حفظ دائم)، وإلا ملف JSON محلي (تجربة).
const participantStore = process.env.DATABASE_URL ? new PgStore() : new JsonStore();
console.log('storage mode:', process.env.DATABASE_URL ? 'postgres (durable)' : 'json-file (local fallback)');

function publicConfig(){
  const mapped = sectionsStore.sections.map(s=>{
    const parts=String(s.name||'').split('|').map(x=>x.trim());
    const processed=parts[0]==='JSMA';
    const meaningless=/بلا معنى|بدون معنى/.test(parts[2]||'');
    // لا تُرسل للمشارك إلا هوية الصورة ومساراً محايداً (/captcha/:id)؛ تفاصيل أسماء الخطوط تبقى في الخادم فقط.
    const images=s.images.map(im=>({id:im.id,order:im.order,path:'/captcha/'+im.id}));
    return {id:s.id,order:s.order,images,processed,partLabel:processed?'القسم الثاني':'القسم الأول',meaningLabel:meaningless?'كلمات بلا معنى':'كلمات ذات معنى'};
  });
  const first=mapped.filter(s=>!s.processed);
  const second=mapped.filter(s=>s.processed);
  return {sections:[...first,...second].map(({processed,...rest})=>rest)};
}

function adminOnly(req,res,next){ if(req.session.admin) return next(); return res.status(401).json({error:'يجب تسجيل دخول المدير.'}); }
const upload = multer({storage: multer.diskStorage({destination:(req,file,cb)=>{fs.mkdirSync(UPLOAD_DIR,{recursive:true});cb(null,UPLOAD_DIR)},filename:(req,file,cb)=>cb(null,Date.now()+'-'+file.originalname.replace(/[^\w.\-ء-ي]/g,'_'))})});
const app = express();
app.set('trust proxy', 1);
app.use(express.json({limit:'2mb'}));
app.use(express.urlencoded({extended:true}));
app.use(session({secret:process.env.SESSION_SECRET||'local-change-me',resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:8*60*60*1000}}));
app.use(express.static(PUBLIC_DIR));
app.use('/uploads', express.static(UPLOAD_DIR));
app.get('/api/health',(req,res)=>res.json({ok:true,service:'arabic-captcha-lab-node',storage:process.env.DATABASE_URL?'postgres':'json-file'}));
app.get('/api/config',(req,res)=>res.json(publicConfig()));

app.post('/api/participants',async(req,res)=>{
  try{
    const allowed=['gender','ageRange','education','priorExperience'];
    const body=Object.fromEntries(allowed.map(k=>[k,String(req.body[k]||'')]));
    const participant=await participantStore.createParticipant(body);
    res.status(201).json({participant});
  }catch(e){ res.status(500).json({error:e.message||'حدث خطأ في حفظ المشارك.'}); }
});
app.post('/api/participants/:id/attempts',async(req,res)=>{
  try{
    const p=await participantStore.getParticipant(req.params.id);
    if(!p) return res.status(404).json({error:'المشارك غير موجود.'});
    await participantStore.addAttempt(req.params.id, req.body);
    res.json({ok:true});
  }catch(e){ res.status(e.status||500).json({error:e.message||'حدث خطأ في حفظ الإجابة.'}); }
});
app.post('/api/participants/:id/finish',async(req,res)=>{
  try{
    const p=await participantStore.getParticipant(req.params.id);
    if(!p) return res.status(404).json({error:'المشارك غير موجود.'});
    const participant=await participantStore.finishParticipant(req.params.id, req.body.readabilityDiff, req.body.readabilityNotes);
    res.json({participant});
  }catch(e){ res.status(e.status||500).json({error:e.message||'حدث خطأ في إنهاء المشاركة.'}); }
});

app.post('/api/admin/login',(req,res)=>{const u=ADMIN_USERNAME;const pw=ADMIN_PASSWORD;if(req.body.username===u&&req.body.password===pw){req.session.admin=true;return res.json({ok:true})}res.status(401).json({error:'بيانات الدخول الخاصة بالأدمن غير صحيحة.'})});
app.post('/api/admin/logout',(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get('/api/admin/session',(req,res)=>res.json({authenticated:Boolean(req.session.admin)}));
app.get('/api/admin/dashboard',adminOnly,async(req,res)=>{
  try{
    const participants=await participantStore.listAll();
    res.json({sections:sectionsStore.sections,participants});
  }catch(e){ res.status(500).json({error:e.message}); }
});
app.post('/api/admin/sections',adminOnly,(req,res)=>{
  const name=String(req.body.name||'').trim();
  if(!name)return res.status(400).json({error:'اسم القسم مطلوب.'});
  if(sectionsStore.sections.some(s=>s.name===name))return res.status(409).json({error:'القسم موجود مسبقاً.'});
  const s={id:Math.max(0,...sectionsStore.sections.map(x=>x.id))+1,name,order:Number(req.body.order)||sectionsStore.sections.length+1,images:[]};
  sectionsStore.sections.push(s);
  sectionsStore.sections.sort((a,b)=>a.order-b.order);
  if(participantStore.persistSections) participantStore.persistSections(sectionsStore.sections, sectionsStore.admin);
  res.status(201).json({section:s});
});
app.post('/api/admin/upload',adminOnly,upload.array('captchaImages'),(req,res)=>{
  const s=sectionsStore.sections.find(x=>x.id===Number(req.body.sectionId));
  if(!s)return res.status(400).json({error:'القسم غير موجود.'});
  const start=s.images.length;
  for(const [i,f] of req.files.entries()) s.images.push({id:Math.max(0,...sectionsStore.sections.flatMap(x=>x.images.map(y=>y.id)))+i+1,fileName:f.originalname,path:'/uploads/'+f.filename,order:start+i+1});
  if(participantStore.persistSections) participantStore.persistSections(sectionsStore.sections, sectionsStore.admin);
  res.json({ok:true,count:req.files.length});
});

// مجموعات الصور: القسم الأول (بدون JSMA) ذات معنى / بلا معنى، ثم القسم الثاني (JSMA) ذات معنى / بلا معنى.
function sectionGroups(){
  const groups=[
    {key:'g1',part:'القسم الأول',kind:'كلمات ذات معنى',processed:false,meaningless:false,fill:'FFD9EAD3',cellFill:'FFF4FAF0',sumFill:'FFC6E0B4'},
    {key:'g2',part:'القسم الأول',kind:'كلمات بلا معنى',processed:false,meaningless:true,fill:'FFFFF2CC',cellFill:'FFFFFBF0',sumFill:'FFFFE599'},
    {key:'g3',part:'القسم الثاني',kind:'كلمات ذات معنى',processed:true,meaningless:false,fill:'FFCFE2F3',cellFill:'FFF0F6FC',sumFill:'FF9FC5E8'},
    {key:'g4',part:'القسم الثاني',kind:'كلمات بلا معنى',processed:true,meaningless:true,fill:'FFEAD1DC',cellFill:'FFFBF4F7',sumFill:'FFD5A6BD'}
  ];
  for(const g of groups){
    g.images=[];
    for(const s of sectionsStore.sections){
      const parts=String(s.name||'').split('|').map(x=>x.trim());
      const processed=parts[0]==='JSMA';
      const meaningless=/بلا معنى|بدون معنى/.test(parts[2]||'');
      if(processed===g.processed && meaningless===g.meaningless){
        for(const im of s.images) g.images.push({id:im.id,order:im.order,path:im.path,font:parts[1]||'',sectionName:s.name});
      }
    }
    g.images.sort((a,b)=>a.id-b.id);
  }
  return groups;
}

function workbook(participants){
  const wb=new ExcelJS.Workbook();
  const images=sectionsStore.sections.flatMap(s=>s.images.map(i=>({...i,section:s.name})));
  const thin={style:'thin',color:{argb:'FFBFBFBF'}};
  const borders={top:thin,left:thin,bottom:thin,right:thin};
  const center={horizontal:'center',vertical:'middle',wrapText:true};
  const avg=arr=>arr.length?arr.reduce((sum,x)=>sum+x,0)/arr.length:null;
  const groups=sectionGroups();
  const allTimes=participants.flatMap(p=>p.attempts.map(a=>Number(a.elapsedSeconds)).filter(Number.isFinite));
  const groupStats=groups.map(g=>{
    const times=[];
    participants.forEach(p=>{const by=new Map(p.attempts.map(a=>[a.captchaId,a]));g.images.forEach(im=>{const a=by.get(im.id);if(a&&Number.isFinite(Number(a.elapsedSeconds)))times.push(Number(a.elapsedSeconds));});});
    return {label:`${g.part} — ${g.kind}`,times,avg:avg(times)||0,total:times.reduce((x,y)=>x+y,0),count:times.length};
  });

  // الشيت الأول: النتائج الخام
  const ws=wb.addWorksheet('النتائج');
  ws.views=[{rightToLeft:true,state:'frozen',ySplit:1}];
  ws.addRow(['رقم المشارك','وقت البدء','وقت الإكمال','الجنس','العمر','المؤهل','خبرة CAPTCHA','اختلاف قابلية القراءة','ملاحظات القراءة',...images.flatMap((im,i)=>[`الصورة ${i+1} - ${im.section}`,'الزمن بالثانية'])]);
  for(const p of participants){
    const by=new Map(p.attempts.map(a=>[a.captchaId,a]));
    ws.addRow([p.number,p.startedAt,p.finishedAt,p.gender,p.ageRange,p.education,p.priorExperience,p.readabilityDiff,p.readabilityNotes,...images.flatMap(im=>{const a=by.get(im.id);return [a?.answerText||'',a?.elapsedSeconds??''];})]);
  }
  ws.getRow(1).font={bold:true}; ws.getRow(1).alignment=center; ws.getRow(1).eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE7E6E6'}};c.border=borders;});
  ws.columns.forEach(c=>{c.width=Math.min(Math.max(c.width||12,12),28);});

  // الشيت الثاني: ملخص الأزمنة والبيانات التي تعتمد عليها المخططات
  const ws2=wb.addWorksheet('ملخص الأزمنة');
  ws2.views=[{rightToLeft:true,state:'frozen',ySplit:1}];
  ws2.addRow(['رقم المشارك','القسم','نوع الكلمات','عدد الصور المجابة','مجموع الزمن (ث)','متوسط الزمن للصورة (ث)']);
  ws2.getRow(1).font={bold:true}; ws2.getRow(1).alignment=center; ws2.getRow(1).eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE7E6E6'}};c.border=borders;});
  [10,16,18,16,15,20].forEach((w,i)=>ws2.getColumn(i+1).width=w);
  participants.forEach(p=>{
    const by=new Map(p.attempts.map(a=>[a.captchaId,a]));
    groups.forEach(g=>{
      const times=g.images.map(im=>by.get(im.id)).filter(Boolean).map(a=>Number(a.elapsedSeconds)).filter(Number.isFinite);
      const total=times.reduce((x,y)=>x+y,0);
      ws2.addRow([p.number,g.part,g.kind,times.length,times.length?Number(total.toFixed(3)):'',times.length?Number((total/times.length).toFixed(3)):'']);
      const r=ws2.rowCount;
      ws2.getCell(r,2).fill={type:'pattern',pattern:'solid',fgColor:{argb:g.fill}}; ws2.getCell(r,3).fill={type:'pattern',pattern:'solid',fgColor:{argb:g.fill}};
      ws2.getCell(r,5).fill={type:'pattern',pattern:'solid',fgColor:{argb:g.sumFill}}; ws2.getCell(r,6).fill={type:'pattern',pattern:'solid',fgColor:{argb:g.sumFill}};
      for(let c=1;c<=6;c++){const cell=ws2.getCell(r,c);cell.border=borders;cell.alignment=center;} ws2.getCell(r,6).font={bold:true};
    });
  });
  const legendRow=ws2.rowCount+2; ws2.getCell(legendRow,2).value='دليل الألوان:'; ws2.getCell(legendRow,2).font={bold:true};
  groups.forEach((g,i)=>{const cell=ws2.getCell(legendRow,3+i);cell.value=`${g.part} — ${g.kind}`;cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:g.fill}};cell.alignment=center;cell.border=borders;});

  // الشيت الثالث: خمسة مخططات بيانية مشتقة من الشيت الثاني
  const chartSheet=wb.addWorksheet('المخططات البيانية');
  chartSheet.views=[{rightToLeft:true}];
  chartSheet.getCell('A1').value='خمسة مخططات تحليلية للأزمنة والإجابات'; chartSheet.getCell('A1').font={bold:true,size:16,color:{argb:'FF14532D'}};
  chartSheet.mergeCells('A1:N1');
  const xml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const colors=['#14532d','#b8860b','#2f75b5','#9c241c','#6a3d9a','#2a9d8f'];
  function chartSvg(title,labels,values,color='#14532d'){
    const W=620,H=300,L=64,R=22,T=48,B=76; const max=Math.max(...values,1); const plotW=W-L-R, plotH=H-T-B; const gap=12; const bw=Math.max(18,Math.min(58,(plotW-gap*(labels.length+1))/Math.max(labels.length,1)));
    const bars=labels.map((lab,i)=>{const v=Number(values[i])||0; const h=(v/max)*plotH; const x=L+gap+i*(bw+gap); const y=T+plotH-h; return `<rect x="${x}" y="${y}" width="${bw}" height="${Math.max(h,1)}" rx="5" fill="${color}" opacity="0.88"/><text x="${x+bw/2}" y="${y-6}" text-anchor="middle" font-size="12" fill="#243326">${v.toFixed(2)}</text><text x="${x+bw/2}" y="${H-42}" text-anchor="middle" font-size="11" fill="#243326">${xml(lab).slice(0,18)}</text>`;}).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" rx="12" fill="#fffdf8" stroke="#d6c493"/><text x="${W/2}" y="28" text-anchor="middle" font-size="17" font-family="Arial" font-weight="bold" fill="#14532d">${xml(title)}</text><line x1="${L}" y1="${T+plotH}" x2="${W-R}" y2="${T+plotH}" stroke="#9aa79a"/>${bars}</svg>`;
  }
  function addChart(title,labels,values,anchor,color){const id=wb.addImage({buffer:Buffer.from(chartSvg(title,labels,values,color)),extension:'svg'});chartSheet.addImage(id,anchor);}
  const groupLabels=groupStats.map(x=>x.label);
  addChart('1) متوسط الزمن حسب المجموعة',groupLabels,groupStats.map(x=>x.avg),'A3',colors[0]);
  addChart('2) مجموع الزمن حسب المجموعة',groupLabels,groupStats.map(x=>x.total),'H3',colors[1]);
  addChart('3) عدد الإجابات المسجلة',groupLabels,groupStats.map(x=>x.count),'A20',colors[2]);
  const participantStats=participants.map(p=>{const ts=p.attempts.map(a=>Number(a.elapsedSeconds)).filter(Number.isFinite);return {label:`م${p.number}`,value:avg(ts)||0};}).sort((a,b)=>a.value-b.value).slice(0,12);
  addChart('4) متوسط الزمن لكل مشارك (أول 12)',participantStats.map(x=>x.label),participantStats.map(x=>x.value),'H20',colors[3]);
  const buckets=[['أقل من 1ث',0],['1–2ث',0],['2–3ث',0],['3–5ث',0],['أكثر من 5ث',0]];
  allTimes.forEach(t=>{if(t<1)buckets[0][1]++;else if(t<2)buckets[1][1]++;else if(t<3)buckets[2][1]++;else if(t<5)buckets[3][1]++;else buckets[4][1]++;});
  addChart('5) توزيع الأزمنة',buckets.map(x=>x[0]),buckets.map(x=>x[1]),'A37',colors[4]);
  chartSheet.getColumn(1).width=16; chartSheet.getColumn(8).width=16;
  return wb;
}
app.get('/api/admin/export/all',adminOnly,async(req,res)=>{
  const ps=await participantStore.getAllFinishedForExport();
  if(!ps.length)return res.status(400).send('لا يوجد مشارك أكمل الاختبار بعد.');
  const wb=workbook(ps);
  res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition','attachment; filename="participants_all.xlsx"');
  await wb.xlsx.write(res); res.end();
});
app.get('/api/admin/export/:number',adminOnly,async(req,res)=>{
  const ps=await participantStore.getAllFinishedForExport();
  const p=ps.find(x=>x.number===Number(req.params.number)&&x.finishedAt);
  if(!p)return res.status(400).send('هذا المشارك لم يكمل الاختبار بعد.');
  const wb=workbook([p]);
  res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition',`attachment; filename="participant_${p.number}.xlsx"`);
  await wb.xlsx.write(res); res.end();
});

// حذف مشارك نهائياً مع كل إجاباته (من وضع Postgres الدائم أو وضع JSON الاحتياطي حسب التخزين الفعلي).
app.delete('/api/admin/participants/:id', adminOnly, async (req,res)=>{
  try{
    const deleted = await participantStore.deleteParticipant(req.params.id);
    if(!deleted) return res.status(404).json({error:'المشارك غير موجود أو سبق حذفه.'});
    res.json({ok:true});
  }catch(e){ console.error(e); res.status(500).json({error:e.message||'حدث خطأ في حذف المشارك.'}); }
});

// مسار صور محايد: /captcha/:id يقدّم الملف الحقيقي من الخادم حتى لا تظهر أسماء المجلدات أو الخطوط في واجهة المشارك.
app.get('/captcha/:id',(req,res)=>{
  const im=sectionsStore.sections.flatMap(s=>s.images).find(x=>String(x.id)===String(req.params.id));
  if(!im)return res.status(404).json({error:'الصورة غير موجودة.'});
  let f=null;
  if(im.path && im.path.startsWith('/uploads/')){ f=path.join(UPLOAD_DIR,path.basename(decodeURIComponent(im.path))); }
  else if(im.path){ f=path.join(PUBLIC_DIR,decodeURIComponent(im.path)); }
  if(!f||!fs.existsSync(f))return res.status(404).json({error:'ملف الصورة غير متوفر.'});
  res.sendFile(f);
});
app.get('*',(req,res)=>res.sendFile(path.join(PUBLIC_DIR,'index.html')));

const handler = require('serverless-http')(app);
if(require.main===module){const port=Number(process.env.PORT||3000);app.listen(port,'0.0.0.0',()=>console.log(`Arabic CAPTCHA Lab running on http://127.0.0.1:${port}`));}
module.exports={app,handler};
