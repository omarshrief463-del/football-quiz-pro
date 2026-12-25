// Football Quiz Pro 16: map, lifelines, penalties, daily, mistake review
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
.v16-life.is-no-assist{display:none!important}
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
const menu=el('div','v16-menu','<button data-go="map">🗺️ مشوار البطولة</button><button data-go="pen">🥅 ضربات الترجيح</button><button data-go="daily">📅 تحدي اليوم</button><button data-go="review"></button>');
const map=el('div','v16-map hidden');
hero.after(menu,map);
const hub=$('fqpSeasonHub'); if(hub)$('stages').after(hub);
const life=el('div','v16-life','<button data-l="half">حذف إجابتين</button><button data-l="swap">تغيير السؤال</button><button data-l="time">+15 ثانية</button>');
const noAssistBadge=el('span','new-tag hidden','قفل المساعدات · NEW');
$('roundLabel').after(noAssistBadge);
const shots=el('div','v16-shots');
$('answers').before(shots); $('answers').after(life);
let round=null, used={}, kicks=[];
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
};
const isNoAssistRound=()=>mode==='blitz' || /تحدي السرعة|بدون مساعدات/.test($('roundLabel').textContent||'');
const lifeState=()=>{
  // Use the visible round label as a second source of truth: some embedded/PWA builds
  // can retain a stale mode binding while the speed round itself is already active.
  const noAssist=isNoAssistRound();
  const blocked=noAssist||mode==='pen'||secureMode;
  life.classList.toggle('is-no-assist',noAssist);
  life.classList.toggle('hidden',blocked);
  if(noAssist){
    life.hidden=true;
    life.setAttribute('aria-hidden','true');
    life.style.setProperty('display','none','important');
  }else{
    life.hidden=blocked;
    life.setAttribute('aria-hidden',String(blocked));
    if(blocked) life.style.setProperty('display','none','important');
    else life.style.removeProperty('display');
  }
  noAssistBadge.classList.toggle('hidden',!noAssist);
  life.querySelectorAll('button').forEach(b=>{
    const k=b.dataset.l;
    b.disabled=blocked||answered||used[k]||(k==='swap'&&mode==='daily');
  });
};
// Re-check whenever the round label changes. This covers embedded/PWA builds where
// the base quiz renderer updates the label after the first state pass.
const roundLabelObserver=new MutationObserver(()=>lifeState());
roundLabelObserver.observe($('roundLabel'),{childList:true,characterData:true,subtree:true});
lifeState();
const baseShow=showQuestion;
showQuestion=function(){
  if(round!==questions){round=questions;used={};}
  baseShow();
  if(mode==='pen'){seconds=8;$('time').textContent=seconds;$('roundLabel').textContent=`ضربة ${index+1} / 5`;}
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
  const d=load(), wrong=new Set(d.wrong||[]);
  i===q.k?wrong.delete(q.q):wrong.add(q.q);
  d.wrong=[...wrong];save(d);
  if(mode==='pen'){
    kicks[index]=i===q.k?'⚽':'❌';
    shots.textContent=[0,1,2,3,4].map(n=>kicks[n]||'⚪').join('');
    $('feedback').textContent=(i===q.k?'جووول! ':'ضاعت الضربة. ')+(i===q.k?'':`الإجابة: ${q.a[q.k]}`);
  }
  lifeState();
};
const baseFinish=finish;
finish=function(){
  const stage=currentStage, ratio=correct/questions.length;
  baseFinish();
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
