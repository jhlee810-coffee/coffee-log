// datafix.js — 로스팅↔생두 ID 연결, 로스팅 계산값, 한 번만 하는 데이터 정리 · 2026-11-06

/* 로스팅 기록의 생두: bean_id(생두 목록 ID)가 기준. 옛 기록은 이름으로 찾음 */
function beanOfRoast(r){
  if(!r)return null;
  if(r.bean_id){const b=db.beans.find(x=>x.id===r.bean_id);if(b)return b;}
  return db.beans.find(x=>x.name===r.bean_name)||null;
}
/* 배치 보관 상태 (2026-11-07): '' = 내가 보유, 'gift' = 지인 나눔, 'done' = 다 마심 */
const ROAST_STOCK_STATES=[{v:'',l:'보유'},{v:'gift',l:'🎁 나눔'},{v:'done',l:'다 마심'}];
function roastHeld(r){return !r||!r.stock_state;}
function roastStateLabel(v){const x=ROAST_STOCK_STATES.find(s=>s.v===(v||''));return x?x.l:'';}
function setRoastState(id,v){
  const r=(db.roasts||[]).find(x=>x.id===id);if(!r)return;
  r.stock_state=r.stock_state===v?'':v;
  saveDB();
  try{if(document.getElementById('tab-roasts').classList.contains('on'))renderRoasts();}catch(e){}
  try{if(document.getElementById('tab-roasted').classList.contains('on'))renderRoastedBeans();}catch(e){}
  try{renderDash();}catch(e){}
}
/* ── 냉동 소포장 (2026-11-12, 같은 날 개편) ──
   진공·냉동은 "남은 양 전체"를 g씩 소분해 봉지로 얼림. 배치(로스팅 기록·산 원두)에 아래를 적음:
   frozen = 냉동한 날(화면엔 안 보임. 숙성이 멈춘 걸로 계산하고, 한 잔 기록에 표시를 남기는 데만 씀)
   frozen_g = 꽉 찬 한 봉지 g, frozen_qty = 처음 봉지 수(자투리 봉지 포함), frozen_last = 자투리(마지막) 봉지 g — 2026-12-02부터 자투리는 마지막 봉지에 합치지 않고
   별도 봉지 1개로 둠(예: 20g×2 + 14.5g → qty 3, last 14.5). 옛 기록(자투리를 마지막 봉지에 합친 것)도 같은 구조라 그대로 읽힘. 무게는 소수점 첫째 자리까지.
   봉지 구성(frozenBags): 마신 봉지는 꽉 찬 봉지부터 줄어든다고 보고, 자투리 봉지가 마지막에 남는다고 가정
   꺼내서 마신 봉지 수는 "그 배치로 저장한 커피 한 잔 기록 중 냉동 표시가 붙은 것"을 세서 계산(frozenLeft) → 기록을 고치거나 지우면 같이 맞춰짐.
   0봉이 되면 냉동 표시가 자동으로 풀림. 수량이 안 맞으면 openFrozenEdit 에서 직접 고침.
   보유 상태(stock_state)는 그대로라 "다 마심"이 아님. */
function frozenAgeDays(roastDate,frozen,onDate){
  if(!roastDate||!onDate)return null;
  const end=(frozen&&frozen<onDate)?frozen:onDate;
  const p=s=>{const [y,m,d]=String(s).split('-').map(Number);return Date.UTC(y,m-1,d);};
  const v=Math.round((p(end)-p(roastDate))/86400000);return isNaN(v)?null:v;
}
function frozenRec(kind,id){return kind==='rb'?(db.roasted_beans||[]).find(x=>x.id===id):(db.roasts||[]).find(x=>x.id===id);}
function frozenKind(rec){return rec&&rec.bean_name!=null?'roast':'rb';}
function frozenDrunk(rec){   // 냉동 뒤 이 배치로 저장한 한 잔 수
  if(!rec||!rec.frozen)return 0;const k=frozenKind(rec);
  return (db.dailycups||[]).filter(c=>{const b=c.bean_info||{};return b.frozen===rec.frozen&&(k==='rb'?b.rb_id===rec.id:b.roast_id===rec.id);}).length;
}
function frozenLeft(rec){   // 남은 냉동 봉지 수 (옛 방식으로 수량 없이 얼린 기록은 null)
  if(!rec||!rec.frozen||!(+rec.frozen_qty>0))return null;
  return Math.max(0,(+rec.frozen_qty)-frozenDrunk(rec));
}
function frozenRefresh(){
  try{if(document.getElementById('tab-roasts').classList.contains('on'))renderRoasts();}catch(e){}
  try{if(document.getElementById('tab-roasted').classList.contains('on'))renderRoastedBeans();}catch(e){}
  try{renderDash();}catch(e){}
  try{if(typeof renderDailyCup==='function'&&document.getElementById('tab-dailycup').classList.contains('on'))dcRerender();}catch(e){}
}
const fmtG1=v=>{const n=parseFloat(v);return isNaN(n)?'':String(+n.toFixed(1));};   // 무게는 소수점 첫째 자리까지 (20 → "20", 14.5 → "14.5")
function setFrozen(kind,id,on,info){
  const rec=frozenRec(kind,id);if(!rec)return false;
  if(on===undefined)on=!rec.frozen;
  if(on){rec.frozen=today();if(info&&info.g)rec.frozen_g=fmtG1(info.g);if(info&&info.qty)rec.frozen_qty=String(info.qty);delete rec.frozen_list;
    if(info&&info.all)rec.frozen_all=true;   // 남은 양 전부를 소분해 냉동 = 냉동 완료
    if(info&&+info.last>0)rec.frozen_last=fmtG1(info.last);else delete rec.frozen_last;}
  else{delete rec.frozen;delete rec.frozen_g;delete rec.frozen_qty;delete rec.frozen_last;delete rec.frozen_list;delete rec.frozen_all;}
  saveDB();frozenRefresh();
  return true;
}
/* 냉동 봉지 하나 추가 (2026-12-09): 한 봉지씩 재서 출력할 때마다 호출. 이미 냉동한 배치면 냉동한 날은 그대로 두고 봉지만 더함.
   저장 구조(한 봉지 g + 자투리 1봉)로 담을 수 있으면 그대로 (무게 1종류, 또는 2종류인데 한쪽이 1봉). 20.1g·20.2g처럼 무게가 여러 가지 섞여 담을 수 없으면
   `frozen_list`(봉지별 g를 쉼표로, 큰 것부터. 예 "20.2,20.1,20.1,5")에 전부 적고 frozen_qty=봉지 수, frozen_g=가장 많은 무게. frozen_list 가 있으면 그게 기준.
   '다 마심'·나눔으로 정리된 배치도 냉동 봉지가 생기면 다시 보유 중으로 돌림 */
function frozenList(rec){   // 처음 냉동한 봉지들의 g (큰 것부터)
  if(!rec||!rec.frozen)return [];
  if(rec.frozen_list)return String(rec.frozen_list).split(',').map(parseFloat).filter(x=>x>0).sort((a,b)=>b-a);
  const n=+rec.frozen_qty||0;if(!(n>0))return [];
  const last=parseFloat(rec.frozen_last)||0,fg=parseFloat(rec.frozen_g)||0,out=[];
  for(let i=0;i<n-(last>0?1:0);i++)out.push(fg);if(last>0)out.push(last);
  return out;
}
function frozenAddBag(kind,id,g){
  const rec=frozenRec(kind,id);g=parseFloat(fmtG1(g));if(!rec||!(g>0))return null;
  const m={},add=(x,c)=>{const k=fmtG1(x);if(k&&c>0)m[k]=(m[k]||0)+c;};
  frozenList(rec).forEach(x=>add(x,1));
  add(g,1);
  const keys=Object.keys(m).sort((a,b)=>m[b]-m[a]||(+b)-(+a)),qty=keys.reduce((s,k)=>s+m[k],0);let full,last=0,exact=true;
  if(keys.length===1)full=keys[0];
  else if(keys.length===2&&(m[keys[1]]===1||m[keys[0]]===1)){const one=m[keys[1]]===1?keys[1]:keys[0];last=one;full=keys.find(k=>k!==one);}
  else{exact=false;full=keys[0];}   // 담을 수 없는 구성 → frozen_list 로 기록
  if(!rec.frozen)rec.frozen=today();
  rec.frozen_g=full;rec.frozen_qty=String(qty);if(+last>0)rec.frozen_last=fmtG1(last);else delete rec.frozen_last;
  if(exact)delete rec.frozen_list;
  else rec.frozen_list=keys.flatMap(k=>Array(m[k]).fill(k)).sort((a,b)=>b-a).join(',');
  if(frozenKind(rec)==='roast'){if(rec.stock_state==='done'||rec.stock_state==='gift')rec.stock_state='';}
  else if(typeof RB_STATUS_DONE!=='undefined'&&rec.status===RB_STATUS_DONE)rec.status=RB_STATUS_ON;
  saveDB();frozenRefresh();
  return {exact:true,qty,text:frozenText(rec).replace('🧊 ','')};
}
/* 남은 냉동 봉지 구성 {fullLeft, fullG, lastLeft, lastG, left} — 수량 없이 얼린 옛 기록은 null */
function frozenBags(rec){
  const n=+(rec&&rec.frozen_qty)||0;if(!rec||!rec.frozen||!(n>0))return null;
  if(rec.frozen_list){   // 봉지별 무게가 다른 경우: 마신 봉지는 무거운 것부터 빠진다고 침
    const rest=frozenList(rec).slice(frozenDrunk(rec)),groups=[];
    rest.forEach(x=>{const k=fmtG1(x),gr=groups.find(y=>y[0]===k);if(gr)gr[1]++;else groups.push([k,1]);});
    return {fullLeft:rest.length,fullG:rest[0]||0,lastLeft:0,lastG:0,left:rest.length,groups,weight:+rest.reduce((s,x)=>s+x,0).toFixed(1)};
  }
  const lastG=parseFloat(rec.frozen_last)||0,hasLast=lastG>0,nFull=n-(hasLast?1:0),d=frozenDrunk(rec);
  const fullLeft=Math.max(0,nFull-d),lastLeft=hasLast&&d<=nFull?1:0;
  return {fullLeft,fullG:parseFloat(rec.frozen_g)||0,lastLeft,lastG,left:fullLeft+lastLeft};
}
function frozenWeightG(rec){const B=frozenBags(rec);return B?(B.weight!=null?B.weight:+(B.fullLeft*B.fullG+B.lastLeft*B.lastG).toFixed(1)):null;}   // 남은 냉동 봉지 무게 합
function frozenText(rec){   // "🧊 냉동 3봉 · 20g×2 + 14.5g×1"
  if(!rec||!rec.frozen)return '';
  const B=frozenBags(rec);if(!B)return '🧊 냉동 중';
  const parts=B.groups?B.groups.map(([g,c])=>`${g}g×${c}`):[];if(!B.groups){if(B.fullLeft>0)parts.push(`${fmtG1(B.fullG)}g×${B.fullLeft}`);if(B.lastLeft>0)parts.push(`${fmtG1(B.lastG)}g×1`);}
  return `🧊 냉동 ${B.left}봉`+(parts.length?' · '+parts.join(' + '):'');
}
/* 커피 한 잔을 새로 저장한 뒤 부름: 냉동 배치의 봉지가 다 떨어졌으면 냉동 표시를 자동으로 풀어 줌 */
function frozenAfterCup(sel){
  try{
    if(!sel||!sel.frozen)return;
    const rec=sel.rb_id?frozenRec('rb',sel.rb_id):frozenRec('roast',sel.roast_id);
    if(!rec||!rec.frozen)return;
    const left=frozenLeft(rec);
    if(left===0){setFrozen(frozenKind(rec),rec.id,false);if(typeof lbToast==='function')lbToast('🧊 냉동해 둔 봉지를 다 마셨어요 — 냉동 표시를 풀었어요');}
    else if(left>0&&typeof lbToast==='function')lbToast(`🧊 냉동 ${left}봉 남았어요`);
  }catch(e){}
}
/* 냉동 수량 고치기 (기록과 안 맞을 때): 한 봉지 g · 꽉 찬 봉지 수 · 자투리 g(−1/−0.1/+0.1/+1 버튼) */
let _fz=null;
function openFrozenEdit(kind,id){
  const rec=frozenRec(kind,id);if(!rec||!rec.frozen)return;
  const B=frozenBags(rec);
  _fz={kind,id,g:B?B.fullG||parseFloat(rec.frozen_g)||'':parseFloat(rec.frozen_g)||'',full:B?B.fullLeft:'',rem:B&&B.lastLeft?B.lastG:0};
  let mo=document.getElementById('moFrz');
  if(!mo){mo=document.createElement('div');mo.className='mo';mo.id='moFrz';mo.innerHTML='<div class="mbox" id="frzBody"></div>';document.body.appendChild(mo);}
  fzRender();
  if(typeof lbOpenMo==='function')lbOpenMo('moFrz');else openMo('moFrz');
}
function fzRender(){
  const f=_fz,rec=frozenRec(f.kind,f.id);if(!rec)return;
  const name=rec.bean_name||rec.name||'',esc=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const full=f.full===''?0:f.full,tot=+(full*(parseFloat(f.g)||0)+(f.rem||0)).toFixed(1);
  document.getElementById('frzBody').innerHTML=`<div class="mtitle">🧊 냉동 수정 · ${esc(name)}</div>
    <div class="lb-l">한 봉지 g</div><div class="lb-step lb-one"><input id="fzG" type="number" inputmode="decimal" step="0.1" value="${esc(f.g)}" placeholder="g" onchange="_fz.g=this.value;fzRender()"></div>
    <div class="lb-l" style="margin-top:8px">꽉 찬 봉지 수</div><div class="lb-step"><button onclick="fzFull(-1)">−</button><input id="fzFull" type="number" inputmode="numeric" min="0" value="${f.full}" placeholder="수" onchange="_fz.full=Math.max(0,parseInt(this.value)||0);fzRender()"><button onclick="fzFull(1)">+</button></div>
    <div class="lb-l" style="margin-top:8px">자투리 g <span>— 0이면 자투리 봉지 없음</span></div>
    <div class="lb-rem"><button onclick="fzRem(-1)">−1</button><button onclick="fzRem(-0.1)">−0.1</button><div class="lb-remv">${fmtG1(f.rem||0)||0}g</div><button onclick="fzRem(0.1)">+0.1</button><button onclick="fzRem(1)">+1</button></div>
    <div class="lb-sum">${full>0?fmtG1(f.g)+'g×'+full:''}${full>0&&f.rem>0?' + ':''}${f.rem>0?fmtG1(f.rem)+'g':''}${full>0||f.rem>0?`${full>0?' = '+fmtG1(tot)+'g':''} · 총 ${full+(f.rem>0?1:0)}봉`:'봉지를 넣어 주세요'}</div>
    ${rec.frozen_list?`<div class="lb-frz" style="margin-bottom:8px">봉지별 무게가 달라요: <b>${esc(frozenText(rec).replace(/^🧊 냉동 \d+봉 · /,''))}</b><br><span>숫자만 바꿔 저장하면 위 입력(한 봉지 g + 자투리) 구성으로 다시 기록돼요. 그대로 두려면 [닫기]. 봉지를 더하려면 ➕ 봉지 추가</span></div>`:''}
    <div class="lb-frz" style="margin-bottom:10px">한 잔 기록을 저장하면 남은 봉지가 자동으로 1씩 줄어요(꽉 찬 봉지부터). 숫자가 안 맞으면 여기서 고치세요. 모두 0으로 저장하면 냉동이 풀려요.</div>
    <div class="fa" style="flex-wrap:wrap"><button class="btn2" onclick="closeMo('moFrz')">닫기</button>
      <button class="btn2" onclick="fzAddBag('${f.kind}','${f.id}')">➕ 봉지 추가</button>
      ${fzCompleteBtn(f)}
      <button class="btn2" onclick="fzReprint('${f.kind}','${f.id}')">🏷 라벨 다시</button>
      <button class="btn2" onclick="fzRelease('${f.kind}','${f.id}')">냉동 해제</button>
      <button class="btn btn-sm" onclick="fzSave('${f.kind}','${f.id}')">저장</button></div>`;
}
function fzFull(d){_fz.full=Math.max(0,(parseInt(_fz.full)||0)+d);fzRender();}
function fzRem(d){_fz.rem=Math.max(0,+((_fz.rem||0)+d).toFixed(1));fzRender();}
function fzSave(kind,id){
  const rec=frozenRec(kind,id);if(!rec||!_fz)return;
  const g=parseFloat(_fz.g),full=parseInt(_fz.full)||0,rem=+(_fz.rem||0).toFixed(1),L=full+(rem>0?1:0);
  if(full>0&&!(g>0)){alert('한 봉지 g를 넣어 주세요.');return;}
  if(L===0){closeMo('moFrz');setFrozen(kind,id,false);return;}
  if(g>0)rec.frozen_g=fmtG1(g);
  delete rec.frozen_list;   // 여기서 저장하면 (한 봉지 g + 자투리) 구성으로 다시 기록
  rec.frozen_qty=String(frozenDrunk(rec)+L);   // 마신 만큼 더해 저장 → 남은 수가 입력값이 됨 (꽉 찬 봉지부터 마신 것으로 침)
  if(rem>0)rec.frozen_last=fmtG1(rem);else delete rec.frozen_last;
  saveDB();closeMo('moFrz');frozenRefresh();
}
function fzRelease(kind,id){closeMo('moFrz');setFrozen(kind,id,false);}
/* 냉동 완료 (2026-12-09): 켜면 "남은 건 전부 냉동" → 원두 탭 '마시는 중'에서 빠지고 '냉동'에만 나옴. 꺼져 있으면(일부만 냉동) 양쪽에 나옴. 봉투에서 꺼내 무게를 재지 않고 사용자가 직접 선언 */
function fzComplete(kind,id,on){const rec=frozenRec(kind,id);if(!rec||!rec.frozen)return;if(on)rec.frozen_all=true;else delete rec.frozen_all;saveDB();frozenRefresh();}
function fzCompleteBtn(f){const rec=frozenRec(f.kind,f.id);return rec&&rec.frozen?`<button class="btn2" onclick="fzComplete('${f.kind}','${f.id}',${rec.frozen_all?'false':'true'});fzRender()">${rec.frozen_all?'✔ 냉동 완료됨 · 일부만 냉동으로':'✔ 냉동 완료 (전량 냉동)'}</button>`:'';}
function fzAddBag(kind,id){closeMo('moFrz');if(typeof lbVacOpen==='function')lbVacOpen(kind,id,'frz',false);}   // 한 봉지씩 재서 라벨 뽑고 냉동 기록에 더함
function fzReprint(kind,id){closeMo('moFrz');if(typeof lbVacOpen==='function')lbVacOpen(kind,id,'frz',true);}
/* 나눔(일부) — 잔량에서 빼기 위한 기록. rec.gifts=[{d:날짜,g:총 g}] */
function giftedG(rec){return ((rec&&rec.gifts)||[]).reduce((s,x)=>s+(parseFloat(x.g)||0),0);}
function giftText(rec){const g=giftedG(rec);return g?`🎁 나눔 ${fmtG1(g)}g`:'';}   // 소수점 첫째 자리까지
/* 로스팅 기록 → 커피 한 잔 (이 배치가 골라진 상태로) */
function roastToCup(id){
  const r=(db.roasts||[]).find(x=>x.id===id);if(!r)return;
  const tb=[...document.querySelectorAll('.tb')].find(t=>(t.getAttribute('onclick')||'').includes("'dailycup'"));
  if(tb)showTab('dailycup',tb);
  if(!_dc||_dc.editId)dcNew();
  dcSelect(dcSnapFromRoast(r));window.scrollTo(0,0);
}
/* 디개싱 기간·단계·점수는 rest.js (2026-11-15)에서 계산 — 시작/최적기/끝 3시점, 내 평가로 학습 */
function roastOfBean(r,b){return r.bean_id?r.bean_id===b.id:r.bean_name===b.name;}

/* 1팝 경과·총 로스팅시간 (모드 자동배출 − 잔여) → "m:ss" */
function roastTimes(r){
  const ae=BINBON_MODES[+r.mode];
  const sec=t=>{if(!t)return null;const p=String(t).split(':');return p.length===2?(+p[0])*60+(+p[1]):null;};
  const f=s=>s==null||s<0?'':Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0');
  if(!ae)return {pop_elapsed:'',total_time:''};
  let pr=sec(r.pop_time),er=sec(r.eject_time);
  if(r.time_basis==='진행'){pr=pr!=null?ae-pr:null;er=er!=null?ae-er:null;}
  if(er!=null&&+r.eject_over_s)er-=+r.eject_over_s;   // 자동배출 뒤 n초에 뺀 경우
  return {pop_elapsed:pr!=null?f(ae-pr):'',total_time:er!=null?f(ae-er):''};
}
/* 계산값이 없는 로스팅 기록에 채우기 (바뀐 게 있으면 true) */
function backfillRoastTimes(){
  let n=0;
  (db.roasts||[]).forEach(r=>{
    const t=roastTimes(r);
    if(t.pop_elapsed&&r.pop_elapsed!==t.pop_elapsed){r.pop_elapsed=t.pop_elapsed;n++;}
    if(t.total_time&&r.total_time!==t.total_time){r.total_time=t.total_time;n++;}
    if(!r.bean_id){const b=db.beans.find(x=>x.name===r.bean_name);if(b){r.bean_id=b.id;n++;}}
  });
  return n>0;
}

/* ── 2026-11-06 한 번만: 사용자 요청 데이터 정리 ── */
const MIGRATION_20261106='fix-20261106';
function migrate20261106(){
  if(!db||!Array.isArray(db.beans))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261106))return false;
  const B=id=>db.beans.find(b=>b.id===id);
  const link=(roastPred,beanId)=>{const b=B(beanId);if(!b)return;db.roasts.filter(roastPred).forEach(r=>{r.bean_id=b.id;r.bean_name=b.name;if(!r.shop)r.shop=b.shop||'';});};
  // ① 레리다 카스카다 #0486: 100g 샘플(112) = 1차 샘플, 1kg(14) = 2차. 로스팅 "…카스카다 0486" → 샘플
  [['112','1차 샘플'],['14','2차']].forEach(([id,lot])=>{const b=B(id);if(b){b.group_name='파나마 핀카레리다 게이샤 내추럴 카스카다 #0486';b.lot_label=lot;}});
  link(r=>r.bean_name==='파나마 핀카레리다 게이샤 내추럴 카스카다 0486','112');
  // ② 카구모: 2026 = 1차, 10/9 구매 = 2차
  [['5','1차'],['mv1wir3tnhd','2차']].forEach(([id,lot])=>{const b=B(id);if(b){b.group_name='케냐 카구모 AA';b.lot_label=lot;}});
  // ③ 라 노리아 lot2 로스팅 → 생두 "에콰도르 라 노리아 그린 게샤 Lot2 더블발효 워시드", 원산지 에콰도르
  link(r=>r.bean_name==='에콰도르 라 노리아 게이샤 무산소 워시드 lot2','17');
  if(B('17')&&!B('17').origin)B('17').origin='에콰도르';
  // ④ 100g 봉투 가격 → 만원/kg (×10): 라 노리아, 라 살바헤, 칼라카, 레리다 블랙허니, 레리다 0486 샘플, 알로 타미루
  ['17','18','106','111','112','10'].forEach(id=>{const b=B(id);if(b&&parseFloat(b.price)>0){b.price=String(+(parseFloat(b.price)*10).toFixed(2));if(!b.stock_initial)b.stock_initial='100';}});
  // ⑤ 재고 있음으로
  ['mszyenvj8ll','mszyic8wko7','mszymug740d'].forEach(id=>{const b=B(id);if(b)b.status='재고있음';});
  db.migrations.push(MIGRATION_20261106);
  return true;
}

/* ── 2026-11-06 두 번째 (사용자 확인: 추정대로 연결) ──
   KWAMI 2025 허니(5/21) → 생두 9, 나리뇨 버번치로소(5/20) → 생두 11.
   "파나마 핀카레리다 게이샤 내추럴"(5/21)은 후보가 둘(14 / 112)이라 연결 안 함 */
const MIGRATION_20261106B='fix-20261106b';
function migrate20261106b(){
  if(!db||!Array.isArray(db.beans))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261106B))return false;
  const link=(name,beanId)=>{const b=db.beans.find(x=>x.id===beanId);if(!b)return;
    db.roasts.filter(r=>r.bean_name===name&&!r.bean_id).forEach(r=>{r.bean_id=b.id;r.bean_name=b.name;if(!r.shop)r.shop=b.shop||'';});};
  link('에티오피아 KWAMI 2025 허니','9');
  link('콜롬비아 나리뇨 버번치로소 워시드','11');
  db.migrations.push(MIGRATION_20261106B);
  return true;
}

/* ── 2026-11-06 세 번째 (사용자: 샘플과 1kg은 다른 생두로) ──
   레리다 카스카다 0486 샘플(112)과 카스카다 2025m #0486 1kg(14)의 묶음(group_name·lot_label)을 풂.
   로스팅 연결(샘플 로스팅 → 112)은 그대로 */
const MIGRATION_20261106C='fix-20261106c';
function migrate20261106c(){
  if(!db||!Array.isArray(db.beans))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261106C))return false;
  ['112','14'].forEach(id=>{const b=db.beans.find(x=>x.id===id);if(b){delete b.group_name;delete b.lot_label;}});
  db.migrations.push(MIGRATION_20261106C);
  return true;
}

/* ── 2026-11-06 네 번째: 기존 생두에 수분율 10.0 / 밀도 700 기본값 (입력 여부는 '안 함') ── */
const MIGRATION_20261106D='fix-20261106d';
function migrate20261106d(){
  if(!db||!Array.isArray(db.beans))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261106D))return false;
  db.beans.forEach(b=>{
    if(b.moisture==null||b.moisture===''){b.moisture=10.0;b.moisture_set=false;}
    if(b.density==null||b.density===''){b.density=700;b.density_set=false;}
  });
  db.migrations.push(MIGRATION_20261106D);
  return true;
}

function roastDTRValue(r){
  let d=parseFloat(r.dtr_pct);if(d>0)return d;
  const ae=BINBON_MODES[+r.mode];
  const sec=t=>{if(!t)return null;const p=String(t).split(':');return p.length===2?(+p[0])*60+(+p[1]):null;};
  let ps=sec(r.pop_time),es=sec(r.eject_time);
  if(!ae||ps==null||es==null)return null;
  if(r.time_basis==='진행'){ps=ae-ps;es=ae-es;}
  if(+r.eject_over_s)es-=+r.eject_over_s;
  return ps>es&&ae-es>0?(ps-es)/(ae-es)*100:null;
}
/* 구매량이 들어갔는데 상태가 '재고량미입력'으로 남은 생두 → '재고있음' (2026-11-07, 매번 확인) */
function fixStockStatus(){
  let n=0;
  (db.beans||[]).forEach(b=>{if(b.status==='재고량미입력'&&parseFloat(b.stock_initial)>0){b.status='재고있음';n++;}});
  return n>0;
}

/* ── 2026-11-07 한 번만: 알로 타미루(10)는 1kg 구매였음(사용자 확인) → 11/6에 ×10 한 가격 되돌림 (41.5 → 4.15) ── */
const MIGRATION_20261107B='fix-20261107b';
function migrate20261107b(){
  if(!db||!Array.isArray(db.beans))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261107B))return false;
  const b=db.beans.find(x=>x.id==='10');
  if(b&&Math.abs(parseFloat(b.price)-41.5)<0.001)b.price='4.15';   // 그 사이 직접 고친 값이면 건드리지 않음
  db.migrations.push(MIGRATION_20261107B);
  return true;
}

/* ── 2026-11-07 한 번만: 타이머 목표대로 뺀 기존 기록 → 목표 DTR 정수로 (사용자 요청) ──
   배출 시각이 '정수 DTR로 계산한 타이머 배출 시각'과 초 단위까지 같으면 목표대로 뺀 것으로 봄 */
const MIGRATION_20261107D='fix-20261107d';
function migrate20261107d(){
  if(!db||!Array.isArray(db.roasts))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261107D))return false;
  const sec=t=>{if(!t)return null;const p=String(t).split(':');return p.length===2?(+p[0])*60+(+p[1]):null;};
  db.roasts.forEach(r=>{
    if(r.dtr_source)return;
    const ae=BINBON_MODES[+r.mode];let pr=sec(r.pop_time),er=sec(r.eject_time);
    if(!ae||pr==null||er==null)return;
    if(r.time_basis==='진행'){pr=ae-pr;er=ae-er;}
    const pe=ae-pr,calc=(pr-er)/(ae-er)*100;
    let best=null;
    for(let t=5;t<=40;t++){const ej=Math.round(pe/(1-t/100));if(ae-ej===er&&(best==null||Math.abs(t-calc)<Math.abs(best-calc)))best=t;}
    if(best!=null){r.dtr_pct=String(best);r.dtr_target=String(best);r.dtr_source='target';}
    else r.dtr_source='time';
  });
  db.migrations.push(MIGRATION_20261107D);
  return true;
}

/* ── 2026-11-07 한 번만: 엘 오브라헤 옛 가짜 팝 3건 표시 (다시 볶을 때 주의용) ──
   5/29 #6: 기록된 1팝(2:13)이 가짜 → 가짜 시점으로, 예상 계산에서 뺌 / 5/29 #7: 2분 초반 가짜 팝 / 9/3 #9: 1차 팝 오류 → 예상 계산에서 뺌 */
const MIGRATION_20261107E='fix-20261107e';
function migrate20261107e(){
  if(!db||!Array.isArray(db.roasts))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261107E))return false;
  const f=(date,no)=>db.roasts.find(r=>r.date===date&&String(r.batch_no)===String(no)&&/오브라헤/.test(r.bean_name||''));
  const a=f('2026-05-29',6);if(a){a.false_pop=true;a.false_pop_times=a.false_pop_times||[a.pop_time||'2:13'];a.pop_unreliable=true;}
  const b=f('2026-05-29',7);if(b){b.false_pop=true;b.false_pop_note='2분 초반';}
  const c=f('2026-09-03',9);if(c){c.false_pop=true;c.pop_unreliable=true;c.false_pop_note='1차 팝 오류';}
  db.migrations.push(MIGRATION_20261107E);
  return true;
}

/* ── 2026-11-07 한 번만: 그 전 로스팅의 배출 무게는 정전기로 부정확했을 가능성 (사용자) ── */
const MIGRATION_20261107G='fix-20261107g';
function migrate20261107g(){
  if(!db||!Array.isArray(db.roasts))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261107G))return false;
  db.roasts.forEach(r=>{if((r.date||'')<'2026-11-07'&&r.output_g)r.weight_unreliable=true;});
  db.migrations.push(MIGRATION_20261107G);
  return true;
}

/* ── 2026-11-10 한 번만: Claude가 조사한 산 원두 6개 등록 (사용자 요청, 가격은 사용자가 직접 입력) ──
   커피 마시는 고래 3개(합타무 G1 · 사티마 AA TOP · 예가체프 게뎁 초르소) + 커피정경 3개(디카페인 콜롬비아 · 디카페인 두바 · 엘 인헤르또 게이샤).
   붙여넣기 등록(paste.js)과 같은 필드. 같은 이름+로스팅날짜가 이미 있으면(직접 붙여넣어 등록했으면) 건너뜀 */
const MIGRATION_20261110='fix-20261110-rb6';
function migrate20261110(){
  if(!db||!Array.isArray(db.beans))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261110))return false;
  const recs=[
    {"id":"rb_20261110_1","name":"에티오피아 합타무 페카두 아가 고로 G1","roastery":"커피 마시는 고래","roast_date":"2026-11-06","buy_date":"2026-11-09","origin":"에티오피아","process":"워시드","level":"","weight_g":"100","price":"","cup_notes":"플로럴, 자두, 레몬, 만다린, 캔디","memo":"품종: 74110 · 집에서 볶는 생두 '합타무 페카두 아가 고로 워시드'와 같은 콩. 로스터리 비교용. 로스터리 권장 상미기간 확인 필요","status":"마시는 중","decaf":false,"rest_min":"","rest_max":""},
    {"id":"rb_20261110_2","name":"케냐 사티마 AA TOP","roastery":"커피 마시는 고래","roast_date":"2026-11-07","buy_date":"2026-11-09","origin":"케냐","process":"워시드","level":"","weight_g":"100","price":"","cup_notes":"자몽, 백향과, 루바브, 황설탕, 홍차","memo":"품종: SL28, SL34 · 가공: 풀리 워시드 · 로스터리 권장 상미기간 확인 필요","status":"마시는 중","decaf":false,"rest_min":"","rest_max":""},
    {"id":"rb_20261110_3","name":"에티오피아 예가체프 게뎁 초르소","roastery":"커피 마시는 고래","roast_date":"2026-11-07","buy_date":"2026-11-09","origin":"에티오피아","process":"워시드","level":"","weight_g":"100","price":"","cup_notes":"플로럴, 사과, 베르가못, 청포도","memo":"지역: 예가체프 게뎁 · 품종: 74110, Kurume · 집에서 볶는 생두 '게뎁 초르소'와 같은 콩. 로스터리 비교용 (로스터리 손실 10.5%). 로스터리 권장 상미기간 확인 필요","status":"마시는 중","decaf":false,"rest_min":"","rest_max":""},
    {"id":"rb_20261110_4","name":"디카페인 콜롬비아 엘 파라이소 리치 & 피치","roastery":"커피정경","roast_date":"2026-11-04","buy_date":"2026-11-09","origin":"콜롬비아","process":"","level":"","weight_g":"100","price":"","cup_notes":"복숭아, 리치, 라즈베리, 요거트, 자두","memo":"농장: 엘 파라이소 (El Paraiso) · 로스터리 권장 상미기간 로스팅 후 10~60일 (11/14~1/3). 디카페인 방식 표기 없음","status":"마시는 중","decaf":true,"rest_min":"","rest_max":""},
    {"id":"rb_20261110_5","name":"디카페인 에티오피아 시다모 벤사 두바","roastery":"커피정경","roast_date":"2026-11-06","buy_date":"2026-11-09","origin":"에티오피아","process":"워시드","level":"","weight_g":"100","price":"","cup_notes":"레몬그라스, 라임, 캐모마일, 사탕수수, 당밀","memo":"지역: 시다모 벤사 · 농장: 두바 (Duba) · 가공: 워시드 + 마운틴워터 디카페인(MWP) · 로스터리 권장 상미기간 로스팅 후 10~70일 (11/16~1/15)","status":"마시는 중","decaf":true,"rest_min":"","rest_max":""},
    {"id":"rb_20261110_6","name":"과테말라 엘 인헤르또 게이샤 워시드","roastery":"커피정경","roast_date":"2026-11-04","buy_date":"2026-11-09","origin":"과테말라","process":"워시드","level":"","weight_g":"100","price":"","cup_notes":"라벤더, 아카시아, 인동꽃, 라임, 꽃꿀","memo":"지역: 후에후에테낭고 · 농장: 엘 인헤르또 (El Injerto) · 품종: 게이샤 · 로스터리 권장 상미기간 로스팅 후 10~70일 (11/14~1/13)","status":"마시는 중","decaf":false,"rest_min":"","rest_max":""}
  ];
  if(!Array.isArray(db.roasted_beans))db.roasted_beans=[];
  const norm=s=>String(s||'').toLowerCase().replace(/[\s().,·_\-#\/]/g,'');
  recs.forEach(r=>{
    if(db.roasted_beans.some(x=>x.id===r.id||(norm(x.name)===norm(r.name)&&x.roast_date===r.roast_date)))return;
    db.roasted_beans.push({...r});
  });
  db.migrations.push(MIGRATION_20261110);
  return true;
}

/* ── 2026-11-10 한 번만: "합티무" → "합타무" (사용자: 합타무가 맞음) ──
   생두 이름·로스팅 기록·커피 한 잔·계획·커핑 등 데이터의 모든 글자를 바꿈. 쉬운 커핑 원본(localStorage easyCuppingLog)도 같이 */
const MIGRATION_20261110B='fix-20261110b';
function migrate20261110b(){
  if(!db)return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261110B))return false;
  const FROM='합티무',TO='합타무';
  const fix=v=>v.split(FROM).join(TO);
  const walk=o=>{
    const keys=Array.isArray(o)?o.map((_,i)=>i):Object.keys(o);
    keys.forEach(k=>{const v=o[k];if(typeof v==='string'){if(v.includes(FROM))o[k]=fix(v);}else if(v&&typeof v==='object')walk(v);});
  };
  walk(db);
  try{const s=localStorage.getItem('easyCuppingLog');if(s&&s.includes(FROM))localStorage.setItem('easyCuppingLog',fix(s));}catch(e){}
  db.migrations.push(MIGRATION_20261110B);
  return true;
}

/* ── 2026-11-12 한 번만: 커피 한잔 레시피 이름 "10푸어" → "10푸어 코만" (사용자: 10푸어를 코만/ZP6 두 가지로 나눔) ──
   예전 기록의 레시피 이름만 바꿈 (그라인더가 코만단테였던 기존 10푸어와 같은 레시피) */
const MIGRATION_20261112='fix-20261112';
function migrate20261112(){
  if(!db)return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261112))return false;
  (db.dailycups||[]).forEach(r=>{if(r&&r.brew&&r.brew.recipe==='10푸어')r.brew.recipe='10푸어 코만';});
  db.migrations.push(MIGRATION_20261112);
  return true;
}

/* ── 2026-11-30 한 번만: ① 카구모 세 개를 한 묶음(1·2·3차)으로 ② 쉬운 커핑 기록의 원두 이름을 연결된 로스팅의 생두 이름으로 맞춤 ──
   ① 5(카구모 AA 2026, 소진)=1차 · mv1wir3tnhd(10월 구매)=2차 · mwiofn6rmsy(11월 구매)=3차. 모두 group_name '케냐 카구모 AA' + 별칭 케냐-카구모-W
   ② 쉬운 커핑 A·B(·C) 칸의 bean 이 roast_id 로 연결된 로스팅의 생두 이름과 다르면 고침(예: 합티무 → 합타무). 폰 원본(localStorage easyCuppingLog)과 동기화 사본(db.easycups) 둘 다.
      고친 기록 수는 localStorage 'fix20261130_info' 와 console 에 남김 */
const MIGRATION_20261130='fix-20261130';
function migrate20261130(){
  if(!db||!Array.isArray(db.beans))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261130))return false;
  [['5','1차'],['mv1wir3tnhd','2차'],['mwiofn6rmsy','3차']].forEach(([id,lot])=>{
    const b=db.beans.find(x=>x.id===id);if(b){b.group_name='케냐 카구모 AA';b.lot_label=lot;b.alias='케냐-카구모-W';}
  });
  const nameOf=r=>{const b=beanOfRoast(r);return b?b.name:(r.bean_name||'');};
  let recs=0,sides=0;
  const fixList=list=>{
    if(!Array.isArray(list))return;
    list.forEach(e=>{
      let hit=false;
      ['A','B','C'].forEach(k=>{
        const s=e&&e[k];if(!s||typeof s!=='object')return;
        let want=null;
        if(s.roast_id){const r=(db.roasts||[]).find(x=>x.id===s.roast_id);if(r)want=nameOf(r);}
        else if(typeof s.bean==='string'&&s.bean.includes('합티무'))want=s.bean.split('합티무').join('합타무');
        if(want&&s.bean!==want){s.bean=want;sides++;hit=true;}
      });
      if(hit)recs++;
    });
  };
  // 폰 원본이 있으면 그걸 기준으로 세고, 사본(db.easycups)도 같이 고침
  let ls=null;try{ls=JSON.parse(localStorage.getItem('easyCuppingLog')||'null');}catch(e){}
  fixList(db.easycups);
  const dbRecs=recs,dbSides=sides;
  if(Array.isArray(ls)&&ls.length){recs=0;sides=0;fixList(ls);try{localStorage.setItem('easyCuppingLog',JSON.stringify(ls));}catch(e){}}
  const info={easycup_records:recs||dbRecs,sides:sides||dbSides};
  try{localStorage.setItem('fix20261130_info',JSON.stringify(info));}catch(e){}
  console.log('2026-11-30 이름 정리: 쉬운 커핑 '+info.easycup_records+'건('+info.sides+'칸) 고침');
  db.migrations.push(MIGRATION_20261130);
  return true;
}

/* ── 2026-11-30 한 번만 (b): 별칭 세 개를 사용자 추천대로 고침 — 직접 고친 별칭으로 저장(이미 별칭이 있으면 건드리지 않음) ──
   애플 시나몬 샘플 · 핑크버본 샘플(같은 농장 샘플이 둘이라 특징을 이름에) · 파나마 엘 부로(가공을 몰라서 가공 코드 없이) */
const MIGRATION_20261130B='fix-20261130b';
function migrate20261130b(){
  if(!db||!Array.isArray(db.beans))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261130B))return false;
  const set=(list,id,alias)=>{const b=(list||[]).find(x=>x.id===id);if(b&&!String(b.alias||'').trim())b.alias=alias;};
  set(db.beans,'mx055sxyczo','콜롬-애플시나몬-A-샘플');
  set(db.beans,'mx054awbdnk','콜롬-핑크버본-H-샘플');
  set(db.roasted_beans,'rb_mwbejxo7zx5','파나마-엘부로');
  db.migrations.push(MIGRATION_20261130B);
  return true;
}

/* ── 2026-11-30 한 번만 (c): 카구모 세 개(id 5 · mv1wir3tnhd · mwiofn6rmsy)를 한 생두로 합침 ──
   남길 id = mv1wir3tnhd, 이름 "케냐 카구모 AA", 별칭 케냐-카구모-W, 구매차수(group_name·lot_label) 없음.
   구매량 = 세 개 합, 구매일 = 가장 이른 날, 결제 금액이 있으면 합해서 만원/kg 다시 계산. 비어 있는 칸은 나머지 두 개 값으로 채움(메모 등).
   나머지 두 개를 가리키던 로스팅·계획·시음·노트·쉬운 커핑 원본 이름은 모두 남길 생두로 바꾸고, 지운 두 생두 기록은 localStorage 'fix20261130c_removed'에 남김.
   전후 비교(생두 수·로스팅 수·카구모 배치 수·남은 양)는 localStorage 'fix20261130c_info' 와 console 에 남김. */
const MIGRATION_20261130C='fix-20261130c';
function migrate20261130c(){
  if(!db||!Array.isArray(db.beans))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261130C))return false;
  const KEEP='mv1wir3tnhd',GONE=['5','mwiofn6rmsy'],NAME='케냐 카구모 AA',OLDNAME='케냐 카구모 AA 2026';
  const keep=db.beans.find(b=>b.id===KEEP);
  if(!keep)return false;   // 남길 생두가 없으면(동기화 전 등) 아무것도 안 하고 다음에 다시
  const gone=db.beans.filter(b=>GONE.includes(b.id)),all=[keep,...gone];
  const ids=new Set(all.map(b=>b.id));
  const kagCount=()=>(db.roasts||[]).filter(r=>ids.has(r.bean_id)).length;
  const remain=bs=>Math.round(bs.reduce((s,b)=>{const u=beanUsage(b);return s+(u.remaining==null?0:u.remaining);},0)*10)/10;
  const before={beans:db.beans.length,roasts:(db.roasts||[]).length,kag_batches:kagCount(),kag_remaining_g:remain(all),kag_stock_initial:all.map(b=>b.stock_initial||'')};
  const num=v=>parseFloat(v)||0;
  // ① 값 합치기
  const stock=all.reduce((s,b)=>s+num(b.stock_initial),0);
  keep.stock_initial=stock>0?String(stock):keep.stock_initial;
  const dates=all.map(b=>b.stock_date).filter(Boolean).sort();
  if(dates.length)keep.stock_date=dates[0];
  const pay=all.reduce((s,b)=>s+num(b.pay_amount),0);
  if(pay>0){keep.pay_amount=String(Math.round(pay));if(stock>0)keep.price=String(+(pay/10000/(stock/1000)).toFixed(2));}
  ['memo','region','variety','altitude','cup_notes','origin','shop','process'].forEach(k=>{if(!String(keep[k]||'').trim()){const o=gone.find(b=>String(b[k]||'').trim());if(o)keep[k]=o[k];}});
  keep.name=NAME;keep.alias='케냐-카구모-W';
  delete keep.group_name;delete keep.lot_label;delete keep.soldout_skip_used;
  if(keep.status==='소진'||keep.status==='잔량부족')keep.status='재고있음';
  // ② 생두 노트는 하나만
  const bn=db.bean_notes;
  if(bn&&typeof bn==='object'){
    if(!bn[KEEP]){const o=GONE.find(g=>bn[g]);if(o)bn[KEEP]=bn[o];}
    GONE.forEach(g=>{delete bn[g];});
  }
  // ③ 모든 참조: bean_id → KEEP, 옛 이름(카구모 AA 2026) → 새 이름
  const walk=o=>{
    if(!o||typeof o!=='object')return;
    Object.keys(o).forEach(k=>{
      const v=o[k];
      if(k==='bean_id'&&GONE.includes(v))o[k]=KEEP;
      else if(typeof v==='string'){if(v===OLDNAME)o[k]=NAME;}
      else walk(v);
    });
  };
  walk(db.roasts);walk(db.roast_plans);walk(db.dailycups);walk(db.easycups);walk(db.cuppings);walk(db.brewlogs);walk(db.cupping_plans);walk(db.roasted_beans);
  try{const s=localStorage.getItem('easyCuppingLog');if(s&&s.includes(OLDNAME))localStorage.setItem('easyCuppingLog',s.split('"'+OLDNAME+'"').join('"'+NAME+'"'));}catch(e){}
  // ④ 지운 두 생두는 로컬에 사본을 남기고 목록에서 뺌
  try{localStorage.setItem('fix20261130c_removed',JSON.stringify(gone));}catch(e){}
  db.beans=db.beans.filter(b=>!GONE.includes(b.id));
  ids.clear();ids.add(KEEP);
  const after={beans:db.beans.length,roasts:(db.roasts||[]).length,kag_batches:kagCount(),kag_remaining_g:remain([keep]),kag_stock_initial:keep.stock_initial};
  const info={before,after,remaining_same:Math.abs(before.kag_remaining_g-after.kag_remaining_g)<0.5,roasts_same:before.roasts===after.roasts&&before.kag_batches===after.kag_batches};
  try{localStorage.setItem('fix20261130c_info',JSON.stringify(info));}catch(e){}
  console.log('카구모 합치기',JSON.stringify(info));
  db.migrations.push(MIGRATION_20261130C);
  return true;
}

/* 앱 열 때(동기화 뒤) 한 번 실행 — 바뀐 게 있으면 한 번만 저장 */
/* 2026-12-02: '다 마심'인데 냉동 표시가 남은 배치 3개의 냉동 표시만 풀기 (냉동 관련 4개 필드만 지움, 다른 값은 안 건드림).
   조건이 맞을 때만(stock_state==='done' 이고 frozen 이 남아 있을 때) 지우므로 폰의 실제 상태가 다르면 그 배치는 건너뜀 */
const MIGRATION_20261202='unfreeze-done-batches-20261202';
function migrate20261202(){
  if(!db||!Array.isArray(db.roasts))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261202))return false;
  const info=[];
  ['mw1gj19mqrh','mw1jpohbuma','mw5usocifdk'].forEach(id=>{
    const r=db.roasts.find(x=>x.id===id);if(!r)return;
    if(r.stock_state==='done'&&r.frozen){
      info.push({id,name:r.bean_name,date:r.date,was:{frozen:r.frozen,g:r.frozen_g||'',qty:r.frozen_qty||'',last:r.frozen_last||''}});
      delete r.frozen;delete r.frozen_g;delete r.frozen_qty;delete r.frozen_last;
    }
  });
  try{localStorage.setItem('fix20261202_info',JSON.stringify(info));}catch(e){}
  db.migrations.push(MIGRATION_20261202);
  return info.length>0||true;
}
/* 2026-12-02: 냉동 기록을 사용자가 알려 준 실제 구성에 맞춤 — 이아가즈 AB 20g×3(그대로), 예가체프(초르소) 20g×2 + 15g×1, 게뎁 단체 10g×1.
   조건이 맞을 때만 바꿈: 예가체프가 옛 값(20g×2, 자투리 없음)이면 자투리 15g 봉지 추가(qty 3, last 15).
   이아가즈는 잘못 넣었던 자투리 15g(이 정리의 앞 버전이 넣었을 수 있음)이 남아 있으면 지워 20g×3 으로 되돌림 */
const MIGRATION_20261202C='frozen-actual-bags-20261202c';
const MIGRATION_20261209='frozen-more-cleanup-20261209b';
const MIGRATION_20261209C='origin-country-20261209c';
const MIGRATION_20261209D='frozen-all-20261209d';
/* 12/9: 냉동 진행 중(frozen_more) 표시는 폐기 — 냉동 배치도 원두 탭에 그대로 두기로 해서 남아 있을 수 있는 표시만 지움 */
/* 12/9: 보유 중인 생두·원두의 원산지에 지역이 붙은 것("에티오피아 / 시다마(Sidama)")은 국가만 남기고 지역은 지역 칸(region)으로 — 원두 탭 원산지 칩을 국가 단위로 묶으려고.
   이미 다 마신(원두 다 마심·생두 소진) 오래된 기록은 데이터를 안 고침(화면에서 국가로 묶임). 이전 값은 localStorage fix20261209c_info 에 */
function migrate20261209c(){
  if(!db)return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261209C))return false;
  const info=[];
  const fix=(rec,held)=>{
    if(!rec||!held||!/\//.test(String(rec.origin||'')))return;
    const parts=String(rec.origin).split('/').map(s=>s.trim()),country=parts[0],reg=parts.slice(1).filter(Boolean).join(' / ');
    info.push({id:rec.id,origin:rec.origin,region:rec.region||''});
    rec.origin=country;
    if(reg){const cur=String(rec.region||'').trim();if(!cur)rec.region=reg;else if(!cur.includes(reg))rec.region=reg+' / '+cur;}
  };
  (db.beans||[]).forEach(b=>fix(b,b.status!=='소진'));
  (db.roasted_beans||[]).forEach(b=>fix(b,b.status!=='다 마심'));
  try{localStorage.setItem('fix20261209c_info',JSON.stringify(info));}catch(e){}
  db.migrations.push(MIGRATION_20261209C);
  return true;
}
/* 12/9: 이미 냉동한 배치는 전량 냉동(냉동 완료)으로 — 실온분이 같이 있는 합타무 11/8 (mw7aw7nz36g) 하나만 일부만 냉동으로 둠 (사용자 확인). 이후 새로 냉동하는 배치는 한 봉지씩 추가하면 일부만 냉동 상태에서 시작, ✔ 냉동 완료를 눌러야 전량 냉동 */
function migrate20261209d(){
  if(!db||!Array.isArray(db.roasts))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261209D))return false;
  const ids=[];
  [...db.roasts,...(db.roasted_beans||[])].forEach(r=>{if(r&&r.frozen&&!r.frozen_all&&r.id!=='mw7aw7nz36g'){r.frozen_all=true;ids.push(r.id);}});
  try{localStorage.setItem('fix20261209d_info',JSON.stringify(ids));}catch(e){}
  db.migrations.push(MIGRATION_20261209D);
  return true;
}
function migrate20261209(){
  if(!db||!Array.isArray(db.roasts))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261209))return false;
  const ids=[];
  [...db.roasts,...(db.roasted_beans||[])].forEach(r=>{if(r&&r.frozen_more){delete r.frozen_more;ids.push(r.id);}});
  try{localStorage.setItem('fix20261209_info',JSON.stringify(ids));}catch(e){}
  db.migrations.push(MIGRATION_20261209);
  return true;
}
function migrate20261202c(){
  if(!db||!Array.isArray(db.roasts))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261202C))return false;
  const info={};
  const ia=db.roasts.find(x=>x.id==='mw5sbe60kcf');   // 케냐 이아가즈 AB 11/7
  if(ia&&ia.frozen&&String(ia.frozen_g)==='20'&&String(ia.frozen_qty)==='3'&&String(ia.frozen_last||'')==='15'){info.iagaz={was:{last:ia.frozen_last}};delete ia.frozen_last;}
  const ye=db.roasts.find(x=>x.id==='mw5srw2suj6');   // 에티오피아 예가체프 게뎁 초르소 11/7
  if(ye&&ye.frozen&&String(ye.frozen_g)==='20'&&String(ye.frozen_qty)==='2'&&!ye.frozen_last){info.choreso={was:{g:ye.frozen_g,qty:ye.frozen_qty,last:''}};ye.frozen_qty='3';ye.frozen_last='15';}
  try{localStorage.setItem('fix20261202c_info',JSON.stringify(info));}catch(e){}
  db.migrations.push(MIGRATION_20261202C);
  return true;
}
/* ── 2026-12-10 한 번만: 배전도 기준을 손실률 하나로 (DTR 기준 폐지) — 저장된 roast_level 을 새 이름으로 다시 씀.
   무게가 없는 기록은 이름만 옮김(roasts.js LEVEL_RENAME). 바꾸기 전 값은 localStorage fix20261210_info */
const MIGRATION_20261210='roast-level-loss-20261210';
function migrate20261210(){
  if(!db||!Array.isArray(db.roasts))return false;
  db.migrations=db.migrations||[];
  if(db.migrations.includes(MIGRATION_20261210))return false;
  const prev={};
  db.roasts.forEach(r=>{const nw=roastLevel(r),old=r.roast_level||'';if(nw!==old){prev[r.id]=old;r.roast_level=nw;}});
  delete db.level_rule;
  try{localStorage.setItem('fix20261210_info',JSON.stringify(prev));}catch(e){}
  db.migrations.push(MIGRATION_20261210);
  return true;
}
function runDataFixes(){
  let changed=false;
  try{changed=migrate20261106()||changed;}catch(e){console.warn('데이터 정리 실패',e);}
  try{changed=migrate20261106b()||changed;}catch(e){console.warn('데이터 정리 2 실패',e);}
  try{changed=migrate20261106c()||changed;}catch(e){console.warn('데이터 정리 3 실패',e);}
  try{changed=migrate20261106d()||changed;}catch(e){console.warn('데이터 정리 4 실패',e);}
  try{changed=migrate20261107b()||changed;}catch(e){console.warn('알로 가격 되돌리기 실패',e);}
  try{changed=migrate20261107d()||changed;}catch(e){console.warn('목표 DTR 정리 실패',e);}
  try{changed=migrate20261107e()||changed;}catch(e){console.warn('가짜 팝 표시 실패',e);}
  try{changed=migrate20261107g()||changed;}catch(e){console.warn('무게 표시 실패',e);}
  try{changed=migrate20261110()||changed;}catch(e){console.warn('원두 6개 등록 실패',e);}
  try{changed=migrate20261110b()||changed;}catch(e){console.warn('합타무 이름 정리 실패',e);}
  try{changed=migrate20261112()||changed;}catch(e){console.warn('10푸어 이름 정리 실패',e);}
  try{changed=migrate20261130()||changed;}catch(e){console.warn('카구모 묶음·쉬운 커핑 이름 정리 실패',e);}
  try{changed=migrate20261130b()||changed;}catch(e){console.warn('별칭 3개 정리 실패',e);}
  try{changed=migrate20261130c()||changed;}catch(e){console.warn('카구모 합치기 실패',e);}
  try{changed=migrate20261202()||changed;}catch(e){console.warn('냉동 표시 정리 실패',e);}
  try{changed=migrate20261202c()||changed;}catch(e){console.warn('냉동 기록 정리 실패',e);}
  try{changed=migrate20261209()||changed;}catch(e){console.warn('냉동 진행 표시 실패',e);}
  try{changed=migrate20261209c()||changed;}catch(e){console.warn('원산지 국가 정리 실패',e);}
  try{changed=migrate20261209d()||changed;}catch(e){console.warn('냉동 완료 표시 실패',e);}
  try{changed=backfillRoastTimes()||changed;}catch(e){console.warn('로스팅 계산값 채우기 실패',e);}
  try{changed=migrate20261210()||changed;}catch(e){console.warn('배전도 새 기준 적용 실패',e);}
  try{changed=fixStockStatus()||changed;}catch(e){console.warn('재고 상태 정리 실패',e);}
  if(changed){saveDB();try{renderBeans();}catch(e){}try{renderDash();}catch(e){}}
}
