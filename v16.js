// Football Quiz Pro 17: map, lifelines, penalties, daily, mistake review
(()=>{
const css=document.createElement('style');
css.textContent=`
.v16-menu{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}
.v16-menu button,.v16-life button,.v16-node{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--line);background:var(--panel2)}
.v16-menu button{min-height:76px;border-radius:16px;font-weight:700}
.v16-menu button:first-child{grid-column:1/-1;border-color:var(--gold)}
.v16-menu .v16-new{display:inline-block;margin-inline-start:6px;padding:2px 6px;border-radius:6px;background:var(--gold);color:#171717;font-size:10px;font-weight:900;vertical-align:middle}
.v16-map{display:flex;flex-direction:column;gap:12px;margin:14px 0}
.v16-node{width:68%;padding:12px;border-radius:40px;align-self:flex-start}
.v16-node:nth-child(even){align-self:flex-end}
.v16-node:disabled{opacity:.4;cursor:default}
.v16-node b{display:block;color:var(--gold)}
.v16-life{display:flex;gap:8px;margin:10px 0}
.v16-life.is-no-assist,.v16-life[hidden],.v16-life[aria-hidden="true"]{display:none!important}
.v16-life button{flex:1;min-height:44px;border-radius:12px}
.v16-life button:disabled{opacity:.35}
.v16-shots{text-align:center;font-size:26px;letter-spacing:6px}
.answer.correct{animation:v16pop .4s}
@keyframes v16pop{50%{transform:scale(1.05)}}
@media(prefers-reduced-motion:reduce){.answer.correct{animation:none}}
#stages{display:none}`;
document.head.append(css);
const el=(tag,cls,html='')=>{const e=document.createElement(tag);e.className=cls;e.innerHTML=html;return e;};
const shuffle=a=>a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);
const home=$('home'), hero=home.querySelector('.hero');
const menu=el('div','v16-menu','<button data-go="map">🗺️ مشوار البطولة</button><button data-go="pen">🥅 ضربات الترجيح</button><button data-go="daily">📅 تحدي اليوم</button><button data-go="review"></button><button data-go="duel">⚔️ مواجهة 1 ضد 1</button><button data-go="history">📚 سجل الجولات</button><button data-go="weekly">🏆 بطولة الأسبوع <span class="v16-new">NEW</span></button>');
const map=el('div','v16-map hidden');
const historyPanel=el('section','card hidden'); historyPanel.style.margin='14px 0';
const weeklyPanel=el('section','card hidden'); weeklyPanel.style.margin='14px 0';
hero.after(menu,map,historyPanel,weeklyPanel);
const hub=$('fqpSeasonHub'); if(hub)$('stages').after(hub);
const life=el('div','v16-life','<button data-l="half">حذف إجابتين</button><button data-l="swap">تغيير السؤال</button><button data-l="time">+15 ثانية</button>');
const noAssistBadge=el('span','new-tag hidden','قفل المساعدات');
$('roundLabel').after(noAssistBadge);
const shots=el('div','v16-shots');
$('answers').before(shots); $('answers').after(life);
let round=null, used={}, kicks=[], duelScores=[0,0], duelTurn=0;
const weekId=()=>{const d=new Date(),day=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-day);return d.toISOString().slice(0,10);};
const weeklyQuestions=()=>{const key=weekId();const hash=str=>{let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};return [...BANK].sort((a,b)=>hash(key+'|'+a.q)-hash(key+'|'+b.q)).slice(0,10);};
function renderWeekly(){const d=load(),key=weekId(),rows=Array.isArray(d.weeklyTournamentHistory)?d.weeklyTournamentHistory:[],best=rows.find(x=>x.week===key);weeklyPanel.innerHTML=`<h3>🏆 بطولة الأسبوع <span class="v16-new">NEW</span></h3><p class="muted">10 أسئلة موحّدة لكل اللاعبين خلال الأسبوع. تُحفظ نتيجتك وأفضل محاولة على هذا الجهاز. الترتيب العالمي العام موجود في زر الترتيب العالمي ويعتمد على الجولات الموثقة بالخادم.</p><div class="admin-tile"><b>أسبوع يبدأ ${key}</b><span>أفضل نتيجة: ${best?best.correct+'/10':'لم تشارك بعد'} · المحاولات: ${best?.attempts||0}</span><span>شارة البطولة: ${best?.badge||'لم تُكتسب بعد'}</span></div><button class="btn" id="fqpStartWeekly" type="button">ابدأ بطولة الأسبوع</button><h4>سجل البطولات السابقة</h4>${rows.length?rows.slice(0,8).map(x=>`<div class="admin-tile" style="margin:7px 0"><b>${x.week}</b><span>${x.correct}/10 صحيحة · ${x.badge||'مشاركة'}</span></div>`).join(''):'<p class="muted">ستظهر نتائجك السابقة هنا بعد إكمال أول بطولة.</p>'}`;weeklyPanel.querySelector('#fqpStartWeekly')?.addEventListener('click',()=>custom('weekly',weeklyQuestions()));}
const reviewPool=()=>{const w=load().wrong||[];return BANK.filter(q=>w.includes(q.q));};
const label=()=>menu.querySelector('[data-go=review]').textContent=`🔁 مراجعة أخطائي (${reviewPool().length})`;
function custom(kind,list){
  secureMode=false; mode=kind; currentStage=0; category='الكل';
  questions=list; index=0; score=0; correct=0;
  $('hintBtn').disabled=false; $('next').disabled=false;
  home.classList.add('hidden'); $('result').classList.add('hidden'); $('game').classList.remove('hidden');
  playSound('start'); showQuestion();
}
function drawMap(){
  const d=load(), stars=d.stars||{};
  map.innerHTML='';
  for(let n=1;n<=20;n++){
    const s=stars[n]||0, locked=n>d.unlockedStage;
    const b=el('button','v16-node',`${locked?'🔒 ':''}المرحلة ${n}<b>${'★'.repeat(s)}${'☆'.repeat(3-s)}</b>`);
    b.disabled=locked; b.onclick=()=>startStage(n); map.append(b);
  }
}
menu.onclick=e=>{
  const go=e.target.closest('button')?.dataset.go;
  if(go==='map'){drawMap();map.classList.toggle('hidden');}
  if(go==='pen'){kicks=[];custom('pen',shuffle(BANK.slice()).slice(0,5));}
  if(go==='daily'){secureMode=false;start('الكل',true);}
  if(go==='review'){
    const list=shuffle(reviewPool()).slice(0,10);
    if(list.length)custom('review',list);else $('notice').textContent='مفيش أخطاء للمراجعة دلوقتي.';
  }
  if(go==='duel'){
    try{
      if(typeof BANK==='undefined'||!Array.isArray(BANK))throw new Error('بنك الأسئلة غير متاح حالياً.');
      const pool=BANK.filter(q=>q&&Array.isArray(q.a)&&q.a.length>=2&&Number.isInteger(q.k)&&q.k>=0&&q.k<q.a.length&&typeof q.q==='string'&&q.q.trim());
      if(pool.length<10)throw new Error('عدد الأسئلة المتاحة غير كافٍ لبدء المواجهة.');
      const picked=pool.slice();
      for(let i=picked.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[picked[i],picked[j]]=[picked[j],picked[i]];}
      duelScores=[0,0];duelTurn=0;
      custom('duel',picked.slice(0,10));
    }catch(err){
      console.error('تعذر بدء مواجهة 1 ضد 1:',err);
      $('notice').textContent=err.message||'حصلت مشكلة أثناء بدء المواجهة. حاول مرة أخرى.';
      $('notice').classList.remove('hidden');
    }
  }
  if(go==='history'){renderHistory();historyPanel.classList.toggle('hidden');historyPanel.scrollIntoView({behavior:'smooth',block:'nearest'});}
  if(go==='weekly'){renderWeekly();weeklyPanel.classList.toggle('hidden');weeklyPanel.scrollIntoView({behavior:'smooth',block:'nearest'});}
};
const isNoAssistRound=()=>mode==='blitz' || /تحدي السرعة|بدون مساعدات/.test(($('roundLabel').textContent||'')+' '+($('hintBtn').textContent||''));
const lifeState=()=>{
  const noAssist=isNoAssistRound();
  const blocked=noAssist||mode==='pen'||mode==='duel'||secureMode;
  life.hidden=blocked; life.inert=blocked;
  life.setAttribute('aria-hidden',String(blocked));
  life.style.setProperty('display',blocked?'none':'flex','important');
  life.style.pointerEvents=blocked?'none':'auto';
  noAssistBadge.classList.toggle('hidden',!noAssist);
  noAssistBadge.textContent=noAssist?'بدون مساعدات':'';
  life.querySelectorAll('button').forEach(b=>{
    const k=b.dataset.l;
    b.disabled=blocked||answered||used[k]||(k==='swap'&&mode==='daily');
  });
  $('hintBtn').disabled=blocked;
  if(noAssist)$('hintBtn').textContent='⚡ بدون مساعدات';
};
// Re-check whenever the round label changes. This covers embedded/PWA builds where
// the base quiz renderer updates the label after the first state pass.
const roundLabelObserver=new MutationObserver(()=>lifeState());
roundLabelObserver.observe($('roundLabel'),{childList:true,characterData:true,subtree:true});
new MutationObserver(()=>lifeState()).observe($('hintBtn'),{childList:true,characterData:true,subtree:true,attributes:true});
new MutationObserver(()=>lifeState()).observe(document.body,{childList:true,subtree:true});
lifeState();
function renderHistory(){
  const rows=load().recentRounds||[];
  historyPanel.innerHTML=`<h3>📚 سجل آخر الجولات <span class="v16-new">NEW</span></h3>${rows.length?rows.map(r=>`<div class="admin-tile" style="margin:8px 0"><b>${r.label}</b><span>${r.correct}/${r.total} صحيحة · ${r.score} نقطة · ${r.date}</span></div>`).join(''):'<p class="muted">لسه مفيش جولات مكتملة. العب جولة وهتظهر هنا.</p>'}`;
}
const baseShow=showQuestion;
showQuestion=function(){
  if(round!==questions){round=questions;used={};}
  baseShow();
  if(mode==='pen'){seconds=8;$('time').textContent=seconds;$('roundLabel').textContent=`ضربة ${index+1} / 5`;}
  if(mode==='duel')$('roundLabel').textContent=`⚔️ مواجهة 1 ضد 1 · دور اللاعب ${duelTurn+1} · السؤال ${index+1}/10`;
  shots.textContent=mode==='pen'?[0,1,2,3,4].map(i=>kicks[i]||'⚪').join(''):'';
  lifeState();
};
life.addEventListener('click',e=>{
  if(isNoAssistRound()){e.preventDefault();e.stopImmediatePropagation();lifeState();return;}
  const b=e.target.closest('button'); if(!b||b.disabled||answered||secureMode||mode==='blitz'||mode==='pen')return;
  const k=b.dataset.l, q=questions[index];
  if(k==='half')shuffle([...document.querySelectorAll('.answer')].filter(x=>+x.dataset.i!==q.k)).slice(0,2).forEach(x=>{x.disabled=true;x.style.visibility='hidden';});
  if(k==='time'){seconds+=15;$('time').textContent=seconds;document.querySelector('.timer').classList.remove('danger');}
  if(k==='swap'){
    const next=shuffle(BANK.filter(x=>x.d===q.d&&!questions.includes(x)))[0];
    if(!next)return;
    used.swap=true;questions[index]=next;showQuestion();return;
  }
  used[k]=true;lifeState();
},true);
const baseChoose=choose;
choose=function(i){
  if(secureMode||answered)return baseChoose(i);
  const q=questions[index];
  baseChoose(i);
  const answeredDuelTurn=duelTurn;
  if(mode==='duel'&&i===q.k)duelScores[answeredDuelTurn]++;
  const d=load(), wrong=new Set(d.wrong||[]);
  i===q.k?wrong.delete(q.q):wrong.add(q.q);
  d.wrong=[...wrong];save(d);
  if(mode==='pen'){
    kicks[index]=i===q.k?'⚽':'❌';
    shots.textContent=[0,1,2,3,4].map(n=>kicks[n]||'⚪').join('');
    $('feedback').textContent=(i===q.k?'جووول! ':'ضاعت الضربة. ')+(i===q.k?'':`الإجابة: ${q.a[q.k]}`);
  }
  if(mode==='duel')$('feedback').textContent+=(i===q.k?' · نقطة للاعب '+(answeredDuelTurn+1):' · لم تُحتسب نقطة للاعب '+(answeredDuelTurn+1));
  if(mode==='duel'&&index<questions.length-1){duelTurn=1-answeredDuelTurn;$('roundLabel').textContent=`⚔️ مواجهة 1 ضد 1 · دور اللاعب ${duelTurn+1} · السؤال ${index+1}/10`;}
  lifeState();
};
const baseFinish=finish;
finish=function(){
  const stage=currentStage, ratio=correct/questions.length;
  const finishedMode=mode, finishedCorrect=correct, finishedTotal=questions.length, finishedScore=score;
  baseFinish();
  const dHist=load();dHist.recentRounds=Array.isArray(dHist.recentRounds)?dHist.recentRounds:[];
  const modeNames={blitz:'تحدي السرعة',daily:'تحدي اليوم',pen:'ضربات الترجيح',review:'مراجعة الأخطاء',duel:'مواجهة 1 ضد 1',weekly:'بطولة الأسبوع'};
  dHist.recentRounds.unshift({label:modeNames[finishedMode]||(stage?'المرحلة '+stage:'جولة عادية'),correct:finishedCorrect,total:finishedTotal,score:finishedScore,date:new Date().toLocaleDateString('ar-EG')});dHist.recentRounds=dHist.recentRounds.slice(0,10);save(dHist);
  if(finishedMode==='duel'){$('resultTitle').textContent=duelScores[0]===duelScores[1]?'تعادل مثير!':duelScores[0]>duelScores[1]?'اللاعب الأول فاز!':'اللاعب الثاني فاز!';$('resultText').textContent=`نتيجة المواجهة: اللاعب الأول ${duelScores[0]} – ${duelScores[1]} اللاعب الثاني. كل لاعب جاوب 5 أسئلة.`;}
  if(finishedMode==='weekly'){const d=load(),key=weekId();d.weeklyTournamentHistory=Array.isArray(d.weeklyTournamentHistory)?d.weeklyTournamentHistory:[];let entry=d.weeklyTournamentHistory.find(x=>x.week===key);const previous=entry?.correct||0;const badge=finishedCorrect>=9?'🏆 بطل الأسبوع':finishedCorrect>=7?'🥇 نجم الأسبوع':finishedCorrect>=5?'🥈 مشارك متميز':'مشارك';if(!entry){entry={week:key,correct:finishedCorrect,attempts:1,badge};d.weeklyTournamentHistory.unshift(entry);}else{entry.attempts=(entry.attempts||0)+1;if(finishedCorrect>previous){entry.correct=finishedCorrect;entry.badge=badge;}}d.weeklyTournamentHistory=d.weeklyTournamentHistory.slice(0,12);save(d);$('resultTitle').textContent=finishedCorrect>=9?'🏆 بطل الأسبوع!':finishedCorrect>=7?'🥇 أداء رائع!':'انتهت بطولة الأسبوع';$('resultText').textContent=`نتيجتك ${finishedCorrect}/10. أفضل نتيجة لك هذا الأسبوع: ${entry.correct}/10. ${entry.badge}. النتيجة محفوظة على هذا الجهاز.`;}
  if(stage){
    const s=ratio>=.9?3:ratio>=.8?2:ratio>=.7?1:0, d=load();
    d.stars={...d.stars,[stage]:Math.max(d.stars?.[stage]||0,s)};save(d);
    $('resultText').textContent+=` نجومك: ${'★'.repeat(s)}${'☆'.repeat(3-s)}`;
  }
  if(mode==='pen'){$('resultTitle').textContent=correct>=3?'كسبت الترجيحات!':'الحارس كسب المرة دي';$('resultText').textContent=`سجلت ${correct} من 5 ${kicks.join('')}`;}
  if(mode==='review'){$('resultTitle').textContent='خلصت المراجعة';$('resultText').textContent=`صححت ${correct} من ${questions.length}، وباقي ${reviewPool().length} للمراجعة.`;}
  label();map.classList.add('hidden');
};
$('secureRoundBtn')?.addEventListener('click',()=>{life.classList.add('hidden');noAssistBadge.classList.add('hidden');shots.textContent='';});
new MutationObserver(()=>{if(!home.classList.contains('hidden'))label();}).observe(home,{attributes:true});
label();
})();
