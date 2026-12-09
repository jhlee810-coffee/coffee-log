// freezer.js — 🧊 냉동고 화면 (2026-12-02)
// 냉동한 배치(내 로스팅·산 원두)를 모아 보는 곳. 냉동은 별점이 좋았을 때의 상태를 보관해 두고 먹고 싶을 때 그대로 다시 마시려는 용도라,
// 맛볼 계획을 세우는 원두 메뉴와 분리함. 저장하는 데이터는 없고 전부 db 에서 그때그때 계산.
// 들어가는 길: 홈 "🧊 냉동고" 칸·"🧊 냉동 중" 칩 / 기타 ▾ 메뉴.
let _frzView='ori';   // 'ori' 원산지별 | 'old' 로스팅 오래된 순
let _frzKind='all';   // 'all' | 'own' | 'rb'
let _frzOpen={};      // 레시피를 펼친 칸 {배치 id:true} (냉동고 화면을 보는 동안만 기억)

const frzEsc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* 냉동 중인 배치 (보유 상태인 것만 — 다 마심·나눔은 제외) */
function frzItems(){
  const out=[];
  (db.roasts||[]).forEach(r=>{if(r.frozen&&roastHeld(r)){const bean=beanOfRoast(r)||{};out.push({kind:'own',id:r.id,rec:r,bean,origin:bean.origin||'',date:r.date||''});}});
  rbList().forEach(b=>{if(b.frozen&&b.status!==RB_STATUS_DONE)out.push({kind:'rb',id:b.id,rec:b,bean:b,origin:b.origin||'',date:b.roast_date||''});});
  return out;
}
/* 냉동 직전 별점: 이 배치의 한 잔 기록 중 냉동한 날 이전(같은 날 포함)에서 별점이 가장 높은 잔, 같으면 가장 최근 잔 (냉동 봉지에서 꺼내 마신 잔은 제외) */
function frzBestCup(it){
  const cups=(db.dailycups||[]).filter(c=>{const b=c.bean_info||{};
    return (it.kind==='own'?b.roast_id===it.id:b.rb_id===it.id)&&!b.frozen&&(c.date||'')<=it.rec.frozen&&+c.stars>0;});
  cups.sort((a,b)=>(b.stars-a.stars)||((a.date||'')<(b.date||'')?1:(a.date||'')>(b.date||'')?-1:(b.created_at||0)-(a.created_at||0)));
  return cups[0]||null;
}
/* 그 잔의 레시피 전체: 이름·드리퍼·필터·그라인더·원두g·물g·온도·불림·붓기 순서·총 시간·가수·물 */
function frzRecipeHtml(b){
  b=b||{};
  const p=typeof DC_PRESETS!=='undefined'?DC_PRESETS.find(x=>x.name===b.recipe):null;
  const grind=b.grinder?b.grinder+(b.clicks?' '+dcClickLabel(b.grinder,b.clicks):''):'';
  const num=(v,u)=>v!==''&&v!=null&&!isNaN(parseFloat(v))?fmtG1(v)+u:'';
  const rows=[['레시피',b.recipe],['드리퍼',b.dripper],['필터',b.filter],['그라인더·분쇄도',grind],['원두',num(b.coffee_g,'g')],['물',num(b.water_g,'g')],
    ['온도',dcTempLabel(b.temp)],['불림',b.bloom],['총 시간',b.time],['가수',num(b.dilute_g,'g')],['물 종류',b.water]];
  const steps=p?p.steps:'';   // 프리셋의 붓기 순서 설명 그대로 (레시피는 고정값이라 숫자를 비율로 바꿔 쓰지 않음)
  return `<div class="frz-rec"><div class="frz-rg">${rows.map(([k,v])=>`<div class="frz-rr"><span>${k}</span><b>${v?frzEsc(v):'—'}</b></div>`).join('')}</div>
    <div class="frz-steps"><span>붓기 순서</span> ${steps?frzEsc(steps):'—'}</div></div>`;
}
function frzRecipeSum(b){   // 접힌 상태의 한 줄 요약: 레시피 · 원두g→물g · 온도 · 그라인더
  b=b||{};const g=b.grinder?b.grinder+(b.clicks?' '+dcClickLabel(b.grinder,b.clicks):''):'';
  return [b.recipe||b.dripper,b.coffee_g&&b.water_g?`${fmtG1(b.coffee_g)}g→${fmtG1(b.water_g)}g`:'',dcTempLabel(b.temp),g].filter(Boolean).join(' · ')||'레시피 기록';
}
function frzToggle(id){_frzOpen[id]=!_frzOpen[id];renderFreezer();}
function frzToggleAll(){const its=frzItems(),all=its.length&&its.every(i=>_frzOpen[i.id]);its.forEach(i=>{_frzOpen[i.id]=!all;});renderFreezer();}
function frzCardHtml(it){
  const own=it.kind==='own',r=it.rec,t=frozenText(r),w=frozenWeightG(r),best=frzBestCup(it);
  // 통일 표기: 내 로스팅 = 이름 M/D · N번 / 산 원두 = [로스터리 칩] 이름 M/D, 정보 줄 = 구간 · 모드 · DTR · 손실
  const name=own?bdLink(frzEsc(batchLabel(r)),'r',r.id):`<span class="rb-shop">${frzEsc(r.roastery||'구매')}</span> ${bdLink(frzEsc(rbAlias(r)+(r.roast_date?' '+alMD(r.roast_date):'')),'rb',r.id)}`;
  const meta=own?roastInfoHtml(r):'';
  const rate=best?`냉동 직전 <b class="frz-star">★${best.stars}</b>${best.sweet?' · 단맛'+best.sweet:''} <span>· ${frzEsc(alMD(best.date))} 마신 잔${best.degas_days!=null?' ('+best.degas_days+'일째)':''}</span>`:'<span>평가 기록 없음</span>';
  return `<div class="frz-card" onclick="frzOpen('${it.kind}','${it.id}')">
    <div class="frz-top"><b>${name}</b></div>
    ${meta?`<div class="frz-meta">${meta}</div>`:''}
    <div class="frz-bags">${frzEsc(t)}${w!=null?` · ≈ ${fmtG1(w)}g`:''} <span>· ${frzEsc(alMD(r.frozen))} 냉동</span></div>
    <div class="frz-rate">${rate}</div>
    ${best?`<div class="frz-rsum" onclick="event.stopPropagation();frzToggle('${it.id}')">☕ ${frzEsc(frzRecipeSum(best.brew))} <i>${_frzOpen[it.id]?'▴':'▾'}</i></div>${_frzOpen[it.id]?frzRecipeHtml(best.brew):''}`:''}
    <div class="frz-go"><span onclick="event.stopPropagation();lbVacFrz('${it.kind==='own'?'roast':'rb'}','${it.id}')">🧊 수정 · ➕ 봉지 추가${r.frozen_more?' (냉동 진행 중)':''}</span> <span>☕ 이 배치로 한 잔 기록 ▸</span></div></div>`;
}
function frzOpen(kind,id){if(kind==='own')openDailyCupRoast(id);else openDailyCupRb(id);}
function frzSet(k,v){if(k==='view')_frzView=v;else _frzKind=v;renderFreezer();}
function renderFreezer(){
  const el=document.getElementById('frzRoot');if(!el)return;
  const all=frzItems(),list=all.filter(it=>_frzKind==='all'||it.kind===_frzKind);
  const byDate=(a,b)=>{const x=a.date||'',y=b.date||'';if(!x!==!y)return x?-1:1;return x.localeCompare(y)||((+a.rec.batch_no||0)-(+b.rec.batch_no||0));};   // 먼저 볶은 것부터, 날짜 없는 건 맨 뒤
  const chip=(on,fn,l)=>`<div class="fc${on?' on':''}" onclick="${fn}">${l}</div>`;
  const bags=list.reduce((a,it)=>a+(frozenLeft(it.rec)||0),0),wt=list.reduce((a,it)=>a+(frozenWeightG(it.rec)||0),0);
  let body='';
  if(!list.length)body=`<div class="empty"><div class="empty-icon">🧊</div><div class="empty-text">${all.length?'이 종류는 냉동한 게 없어요':'냉동한 배치가 없어요'}</div></div>`;
  else if(_frzView==='old')body=list.slice().sort(byDate).map(frzCardHtml).join('');
  else{
    const g={};list.forEach(it=>{(g[it.origin||'']=g[it.origin||'']||[]).push(it);});
    body=Object.keys(g).sort((a,b)=>!a!==!b?(a?-1:1):a.localeCompare(b,'ko')).map(o=>`<div class="frz-gh">${frzEsc(o||'원산지 미입력')} <span>${g[o].length}배치</span></div>`+g[o].sort(byDate).map(frzCardHtml).join('')).join('');
  }
  el.innerHTML=`<div class="sh"><div class="stl">🧊 냉동고</div></div>
    <div class="rb-sum">🧊 <b>${list.length}배치</b> · ${bags}봉${wt?` · ≈ ${fmtG1(wt)}g`:''} <span class="frz-hint">냉동한 날 숙성이 멈춘 상태로 보관해요</span></div>
    <div class="filters"><div class="frow">${chip(_frzView==='ori',"frzSet('view','ori')",'원산지별')}${chip(_frzView==='old',"frzSet('view','old')",'로스팅 오래된 순')}</div>
    <div class="frow">${chip(_frzKind==='all',"frzSet('kind','all')",'모두')}${chip(_frzKind==='own',"frzSet('kind','own')",'🔥 내 로스팅')}${chip(_frzKind==='rb',"frzSet('kind','rb')",'🛒 구매 원두')}</div>
    <div class="frow">${chip(false,'frzToggleAll()',all.length&&all.every(i=>_frzOpen[i.id])?'레시피 모두 접기 ▴':'레시피 모두 펼치기 ▾')}</div></div>
    <div class="frz-list">${body}</div>`;
}
