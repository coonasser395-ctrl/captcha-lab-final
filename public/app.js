const app=document.getElementById('app'),toplinks=document.getElementById('toplinks'),motivationBar=document.getElementById('motivationBar');
const motivationMessages=['أحسنت، كل إجابة تقرّبنا من نتيجة أدق.','تقدّمك ممتاز، واصل بنفس الهدوء.','شكراً لمساهمتك؛ بياناتك تصنع فرقاً حقيقياً.','بقي القليل، أنت تقوم بعمل رائع.','تركيزك يساعدنا على فهم وضوح الخط العربي.','خطوة موفقة؛ أكمل التجربة حتى النهاية.'];
let motivationIndex=0;
function motivate(message){if(motivationBar)motivationBar.textContent=message||motivationMessages[motivationIndex++%motivationMessages.length];}
let cfg=null,parts=[],participant=JSON.parse(localStorage.getItem('captchaParticipant')||'null'),timerStart=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));

async function api(url,opt={}){
  const r=await fetch(url,{credentials:'same-origin',headers:opt.body instanceof FormData?{}:{'Content-Type':'application/json'},...opt});
  if(!r.ok){let e;try{e=await r.json()}catch{e={error:await r.text()}}throw Error(e.error||'حدث خطأ غير متوقع');}
  return r.headers.get('content-type')?.includes('json')?r.json():r;
}
function nav(){toplinks.innerHTML=`<a href="#/">الرئيسية</a><a href="#/admin-login">Login</a>`}
function page(html){app.innerHTML=html;motivate();window.scrollTo({top:0,behavior:'smooth'})}

// يدمج صور الأقسام الخمسين في قسمين بحثيين: الأول = الصور الأصلية، الثاني = الصور المُعالجة
// كل صورة تحمل فقط: رقم القسم (الأول/الثاني) وشارة (ذات معنى / بلا معنى) — لا تظهر أسماء خطوط أو خوارزميات.
function buildParts(){
  parts=[{label:'القسم الأول',images:[]},{label:'القسم الثاني',images:[]}];
  cfg.sections.forEach(s=>{
    const idx=(s.partLabel||'').indexOf('الثاني')>=0?1:0;
    s.images.forEach(im=>parts[idx].images.push(Object.assign({},im,{meaningLabel:s.meaningLabel,partLabel:s.partLabel})));
  });
}
function requireParticipant(){
  if(!participant){location.hash='#/questionnaire';return false;}
  return true;
}

function landing(){nav();page(`<div class="center" style="padding:24px 0"><svg width="84" height="84" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 3l3.6 9.4L29 16l-9.4 3.6L16 29l-3.6-9.4L3 16l9.4-3.6z" fill="#b8860b"/><circle cx="16" cy="16" r="3.4" fill="#14532d"/></svg><h2>مختبر الكابتشا العربي</h2><p class="muted" style="max-width:600px;margin:12px auto 20px;line-height:2.1">هذا الموقع جزء من دراسة بحثية تهدف إلى قياس سرعة الحل البشري لصور التحقق (CAPTCHA) المكتوبة بخطوط عربية متنوعة، ودراسة وضوح الحروف وسهولة قراءتها لدى المستخدمين.</p><p class="muted" style="max-width:600px;margin:0 auto 24px;line-height:2.1">لا نطلب اسماً أو بيانات شخصية؛ يُسجّل المشارك برقم تلقائي فقط مع قياس زمن قراءة كل صورة وكتابة الحروف الظاهرة فيها.</p><a class="btn gold" style="font-size:17px;padding:13px 34px" href="#/questionnaire">المساعدة في الدراسة والبدء</a></div>`)}

function questionnaire(){
  page(`<h2>بيانات عامة قبل بدء الاختبار</h2><p class="muted">تُستخدم هذه البيانات لأغراض الدراسة، ويُسجّل المشارك برقم تلقائي دون اسم.</p><form id="qform" class="stack"><label>الجنس</label><select name="gender" required><option value="">— اختر —</option><option>ذكر</option><option>أنثى</option></select><label>الفئة العمرية</label><select name="ageRange" required><option value="">— اختر —</option><option>18 - 25 سنة</option><option>26 - 35 سنة</option><option>36 - 45 سنة</option><option>أكثر من 45 سنة</option></select><label>المؤهل العلمي</label><select name="education" required><option value="">— اختر —</option><option>ثانوي</option><option>دبلوم</option><option>بكالوريوس</option><option>دراسات عليا</option></select><label>هل لديك أي خلفية عن اختبار التحقق؟</label><div class="example-wrap"><div class="example-title">مثال:</div><figure class="captcha-example"><img src="/media/examples/captcha_example.jpeg" alt="مثال توضيحي لشاشة اختبار التحقق: صورة نصية مشوشة يُطلب من المستخدم كتابة الرموز الظاهرة فيها"></figure><p class="caption muted">اختبار التحقق (CAPTCHA) هو صورة نصية مشوشة كما في المثال؛ يقرؤها الإنسان بسهولة وتصعب قراءتها على الآلة، ويُطلب من المشارك كتابة الرموز التي يراها في الصورة.</p></div><select name="priorExperience" required><option value="">— اختر —</option><option>نعم</option><option>لا</option></select><button class="btn gold" type="submit">بدء الاختبار</button></form>`);
  document.getElementById('qform').onsubmit=async e=>{
    e.preventDefault();
    try{
      const body=Object.fromEntries(new FormData(e.target));
      const r=await api('/api/participants',{method:'POST',body:JSON.stringify(body)});
      participant=r.participant;
      localStorage.setItem('captchaParticipant',JSON.stringify(participant));
      location.hash='#/part/0';
    }catch(err){alert(err.message)}
  };
}

// شاشة مقدمة القسم: زر واحد فقط لبدء صور هذا القسم، ثم تتوالى الصور تلقائياً
function partIntro(i){
  if(!requireParticipant())return;
  const p=parts[i];
  if(!p)return finish();
  const total=p.images.length;
  const meaningful=p.images.filter(im=>/ذات معنى/.test(im.meaningLabel||'')).length;
  const meaningless=total-meaningful;
  const note=i===1?'<div class="notice" style="margin-top:14px">أحسنت، لقد أنهيت القسم الأول. اضغط الزر أدناه للانتقال إلى القسم الثاني وتتابع الصور بنفس الطريقة.</div>':'';
  page(`<div class="center"><div class="experiment-divider"><span class="section-badge">${esc(p.label)}</span><h2>تعليمات القسم</h2><p>ستعرض أمامك ${total} صورة تحقق واحدة تلو الأخرى. لكل صورة شارة توضح ما إذا كانت <strong>كلمات ذات معنى</strong> أم <strong>كلمات بلا معنى</strong>.</p><p class="muted">اقرأ الحروف الظاهرة في كل صورة واكتبها في المربع ثم اضغط «التالي»؛ ستنتقل مباشرة إلى الصورة التالية دون العودة إلى الصفحة الرئيسية.</p><p class="muted" style="margin-top:8px">عدد الصور في هذا القسم: ${total} (ذات معنى: ${meaningful} — بلا معنى: ${meaningless})</p></div>${note}<a class="btn gold" style="font-size:16px;padding:12px 30px" href="#/test/${i}/0">ابدأ الاختبار</a></div>`);
}

// شاشة صورة واحدة داخل القسم؛ بعد الإرسال تنتقل تلقائياً للصورة التالية في نفس القسم
function test(i,j){
  if(!requireParticipant())return;
  const p=parts[i];
  const im=p?.images[j];
  if(!im){ // لا توجد صور إضافية في هذا القسم
    if(i+1<parts.length)location.hash=`#/part/${i+1}`;
    else location.hash='#/finish';
    return;
  }
  const total=p.images.length;
  const pct=Math.round((j/total)*100);
  page(`<div class="center"><div class="experiment-divider compact"><span class="group-kicker">${esc(im.partLabel)}</span><strong>${esc(im.meaningLabel)}</strong></div><div style="max-width:560px;margin:0 auto 12px"><div style="display:flex;justify-content:space-between;font-size:13px;color:#5d6b5d;margin-bottom:6px"><span>الصورة ${j+1} من ${total}</span><span>${pct}%</span></div><div style="height:8px;background:#e9f2e6;border-radius:8px;overflow:hidden"><div style="height:100%;width:${pct}%;background:#b8860b;border-radius:8px"></div></div></div><div class="captcha-frame"><img src="${encodeURI(im.path)}" alt="صورة التحقق"></div><form id="attempt" class="answer-form"><label class="answer-label" for="answer">اكتب الكلمة التي تراها في الصورة</label><input class="answer-input" type="text" id="answer" maxlength="60" placeholder="اكتب الإجابة هنا" autocomplete="off" spellcheck="false" autofocus><div style="margin-top:14px;text-align:center"><button class="btn" type="submit">التالي</button></div></form></div>`);
  timerStart=null;
  const input=document.getElementById('answer');
  input.addEventListener('input',()=>{if(input.value.length>0&&timerStart===null){timerStart=performance.now()}});
  document.getElementById('attempt').onsubmit=async e=>{
    e.preventDefault();
    const elapsed=timerStart===null?0:Number(((performance.now()-timerStart)/1000).toFixed(3));
    try{
      await api(`/api/participants/${participant.id}/attempts`,{method:'POST',body:JSON.stringify({captchaId:im.id,answerText:input.value,elapsedSeconds:elapsed})});
      motivate(j+1===total?'أحسنت، أنهيت هذا القسم بنجاح.':'إجابة محفوظة، واصل تقدّمك الرائع.'); if(j+1<total){location.hash=`#/test/${i}/${j+1}`}
      else if(i+1<parts.length){location.hash=`#/part/${i+1}`}
      else{location.hash='#/finish'}
    }catch(err){alert(err.message)}
  };
}

// شاشة السؤالين الأخيرين بعد انتهاء القسم الثاني
function finish(){
  if(!requireParticipant())return;
  page(`<h2>سؤالان أخيران قبل إنهاء المشاركة</h2><form id="finish" class="stack"><label>هل يوجد اختلاف في قابلية القراءة للنصوص؟</label><select name="readabilityDiff" required><option value="">— اختر —</option><option>نعم</option><option>لا</option></select><label>ملاحظات (اختياري)</label><textarea name="readabilityNotes" rows="3"></textarea><button class="btn gold" type="submit">إرسال الإجابات وإنهاء المشاركة</button></form>`);
  document.getElementById('finish').onsubmit=async e=>{
    e.preventDefault();
    try{
      const r=await api(`/api/participants/${participant.id}/finish`,{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});
      participant=r.participant;
      localStorage.setItem('captchaParticipant',JSON.stringify(participant));
      page(`<div class="success center" style="font-size:18px;padding:28px 22px;line-height:2">شكراً لمشاركتك! لقد أكملت اختبار الكابتشا بنجاح.</div><div class="notice center" style="line-height:2">نرجو التكرم بمشاركة رابط هذه الدراسة مع أصدقائك فقط، مع جزيل الشكر والتقدير.</div><p class="center"><a class="btn ghost small" href="#/restart">إنهاء والعودة إلى الصفحة الرئيسية</a></p>`);
    }catch(err){alert(err.message)}
  };
}

function adminLogin(){
  page(`<div class="login-shell"><div class="login-card"><div class="login-icon">◆</div><h2>دخول لوحة المدير</h2><p class="muted">أهلاً بك. أدخل بيانات المدير للوصول إلى أدوات الدراسة والتقارير.</p><form id="login" class="stack admin-login-form"><label for="admin-username">اسم المستخدم</label><input id="admin-username" name="username" autocomplete="username" required autofocus><label for="admin-password">كلمة المرور</label><input id="admin-password" name="password" type="password" autocomplete="current-password" required><div class="actions"><button class="btn gold login-submit" type="submit">دخول آمن</button></div></form><p id="login-status" class="login-status muted" aria-live="polite"></p></div></div>`);
  document.getElementById('login').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('button');const status=document.getElementById('login-status');btn.disabled=true;btn.textContent='جارٍ التحقق…';status.textContent='نجهّز لوحة المدير لك…';try{await api('/api/admin/login',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});status.textContent='تم الدخول بنجاح، جارٍ فتح اللوحة…';location.hash='#/admin';}catch(err){status.textContent=err.message;status.className='login-status error';btn.disabled=false;btn.textContent='إعادة المحاولة';}};
}

async function admin(){try{const d=await api('/api/admin/dashboard');toplinks.innerHTML='<a href="#/">الرئيسية</a><a href="#/admin" id="logout">خروج الأدمن</a>';page(`<h2>لوحة تحكم المدير</h2><div class="notice">مهام المدير: إنشاء الأقسام ورفع الصور وتصدير ملفات Excel؛ شاشات الاختبار مخصصة للمشاركين.</div><div class="row"><div class="card"><h3>1) إنشاء قسم / خط جديد</h3><form id="sectionForm" class="stack"><label>اسم القسم / الخط</label><input name="name" required><label>الترتيب (اختياري)</label><input name="order" type="number" min="0"><button class="btn" type="submit">إنشاء القسم</button></form></div><div class="card"><h3>2) رفع صور إلى قسم</h3><form id="uploadForm" class="stack" enctype="multipart/form-data"><label>القسم</label><select name="sectionId">${d.sections.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select><label>صور القسم</label><input name="captchaImages" type="file" accept="image/*" multiple required><button class="btn gold" type="submit">رفع الصور</button></form></div></div><h3 style="margin-top:26px">أقسام الخطوط وصورها</h3><table><tr><th>الترتيب</th><th>القسم</th><th>عدد الصور</th></tr>${d.sections.map(s=>`<tr><td>${s.order}</td><td>${esc(s.name)}</td><td>${s.images.length}</td></tr>`).join('')}</table><h3 style="margin-top:26px">المشاركون الذين أكملوا الاختبار</h3><p><a class="btn gold" href="/api/admin/export/all">تحميل Excel لجميع المشاركين</a></p><table><tr><th>رقم المشارك</th><th>وقت البدء</th><th>وقت الإكمال</th><th>عدد الصور</th><th>متوسط الزمن</th><th>Excel</th><th>حذف</th></tr>${d.participants.map(p=>`<tr><td>${p.number}</td><td dir="ltr">${p.startedAt}</td><td dir="ltr">${p.finishedAt}</td><td>${p.attemptsCount}</td><td>${Number(p.averageSeconds).toFixed(3)}</td><td style="white-space:nowrap">${p.finishedAt?`<a class="btn small" href="/api/admin/export/${p.number}">Excel خاص</a>`:'<span class="muted">غير مكتمل</span>'}</td><td style="white-space:nowrap"><button class="btn small danger" data-del="${esc(p.id)}" data-num="${p.number}">حذف</button></td></tr>`).join('')}</table>`);document.getElementById('logout').onclick=async()=>{await api('/api/admin/logout',{method:'POST'});location.hash='#/'};document.getElementById('sectionForm').onsubmit=async e=>{e.preventDefault();try{await api('/api/admin/sections',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});admin()}catch(err){alert(err.message)}};document.getElementById('uploadForm').onsubmit=async e=>{e.preventDefault();try{await api('/api/admin/upload',{method:'POST',body:new FormData(e.target)});admin()}catch(err){alert(err.message)}};document.querySelectorAll('[data-del]').forEach(btn=>{btn.onclick=async()=>{const id=btn.getAttribute('data-del'),num=btn.getAttribute('data-num');if(!confirm('سيتم حذف المشارك رقم '+num+' وجميع إجاباته وبياناته نهائياً ولن يظهر في ملف Excel بعد ذلك. هل أنت متأكد؟'))return;try{await api('/api/admin/participants/'+encodeURIComponent(id),{method:'DELETE'});admin()}catch(err){alert(err.message)}}})}catch{location.hash='#/admin-login'}}

async function route(){
  if(!cfg){cfg=await api('/api/config');buildParts();}
  const p=location.hash.slice(1)||'/';
  if(p==='/'){landing();return}
  if(p==='/questionnaire'){questionnaire();return}
  if(p==='/admin-login'){adminLogin();return}
  if(p==='/admin'){admin();return}
  if(p==='/restart'){localStorage.removeItem('captchaParticipant');participant=null;location.hash='#/';return}
  let m=p.match(/^\/part\/(\d+)$/);
  if(m){partIntro(Number(m[1]));return}
  m=p.match(/^\/test\/(\d+)\/(\d+)$/);
  if(m){test(Number(m[1]),Number(m[2]));return}
  if(p==='/finish'){finish();return}
  landing();
}
window.addEventListener('hashchange',route);route();
