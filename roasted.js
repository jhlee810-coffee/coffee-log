// roasted.js — 원두 목록 (구매한 로스팅 원두) · 2026-11-05
// 저장: db.roasted_beans (Sheets 동기화). "☕ 한 잔 기록"으로 오늘의 한 잔(dailycup.js)과 연결
//
// ✏️ 고르는 항목 (바꾸고 싶으면 여기)
const RB_PROCESSES=['워시드','내추럴','허니','무산소','기타'];
const RB_LEVELS=['라이트','라이트 미디엄','미디엄','미디엄 다크','다크'];
const RB_WEIGHTS=[100,150,200,250,500];
const RB_STATUS_ON='마시는 중', RB_STATUS_DONE='다 마심';

let _rbFilter='on';   // 상태 줄: 'all' 전체 | 'on' 마시는 중(기본) | 'new' 안 마셔 본 것 | 'frz' 냉동 | 'done' 다 마심·나눔 (2026-12-09 순서·구성 개편. 'new' = 커피 한 잔 기록이 한 번도 없는 보유 배치·산 원두 — 먼저 마셔 볼 계획용)
let _rbSearch='';
let _rbSort='stage';   // 정렬: 'new' 로스팅 최신순 | 'old' 오래된 순 | 'stage' 숙성 단계순(기본)
let _rbOrg='';    // 원산지 칩(국가 단위) 선택 ('' = 전체)
let _rbShop='';   // 가게 칩 선택 — 띄어쓰기를 뺀 키 ('' = 전체)
let _rbForm=null;
// 항목의 원산지·구매처 (내 로스팅은 생두 정보, 산 원두는 직접 입력한 값 · 로스터리). 구매처 이름은 별칭을 하나로 합침
function rbCountry(o){return String(o||'').split('/')[0].trim();}   // "에티오피아 / 시다마(Sidama)" → "에티오피아" (국가 단위로만 묶음 — 2026-12-09)
function rbOriginOf(it){return rbCountry(it.kind==='own'?(it.bean&&it.bean.origin):it.rec.origin);}
const rbShopKey=s=>String(s||'').replace(/\s+/g,'').toLowerCase();   // "커피 마시는 고래" = "커피마시는고래" 한 칩으로 묶는 키
/* 냉동 상태 (2026-12-09): 냉동 봉지가 남아 있으면 '냉동' 필터에 나옴. 냉동 완료(frozen_all, 사용자가 직접 누름 = 남은 건 전부 냉동)면 '마시는 중'에서 빠지고 냉동에만,
   일부만 냉동(냉동 완료 안 누름)이면 두 곳 모두. 수량 없는 옛 냉동 기록은 통째로 냉동으로 침 */
function rbFrozenLeft(it){return !!(it.held&&it.frozen&&frozenLeft(it.rec)!==0);}
function rbRoomG(it){   // 요약 무게용: 냉동 봉지를 뺀 실온 잔량 (대략)
  const rec=it.rec,rem=it.kind==='own'?ownRemainG1(rec):boughtRemainG1(rec),fw=rbFrozenLeft(it)?frozenWeightG(rec):0;
  return Math.max(0,+(rem-(fw||0)).toFixed(1));
}
function rbAllFrozen(it){return rbFrozenLeft(it)&&(!!it.rec.frozen_all||frozenWeightG(it.rec)==null);}
const rbOnList=it=>it.held&&!rbAllFrozen(it);   // '마시는 중'
function rbShopOf(it){const s=it.kind==='own'?(it.bean&&it.bean.shop):it.rec.roastery;return (typeof canonShop==='function'?canonShop(s):s)||'';}

/* 원두 묶음 부제: 원산지 · 대표 품종 1개 · 가공 (예: "에티오피아 헤일룸 워시드") — 내 로스팅은 뒤에 구매처, 산 원두는 로스터리 칩이 따로 있어서 안 붙임 (2026-11-27) */
function rbVarietyOne(v){
  let p=String(v||'').split(/[,/·;|]/)[0].replace(/\(.*?\)/g,'').trim();if(!p)return '';
  const t=p.split(/\s+/);if(t.length>1&&/^[A-Za-z]+\s?\d+$/.test(t[0])&&!/[가-힣]/.test(p))p=t[0];
  return /^[a-z]+\d+$/i.test(p)?p.toUpperCase():p;
}
function rbProcKo(v){return String(v||'').split(/[,/]/)[0].replace(/Fully\s+/i,'').replace(/Washed/i,'워시드').replace(/Natural/i,'내추럴').replace(/Honey/i,'허니').trim();}
function rbGroupSub(own,bean,rec){
  const o=rbCountry(own?bean.origin:rec.origin),pr=rbProcKo(own?bean.process:rec.process);
  let v=rbVarietyOne(own?bean.variety:rec.variety);
  if(!v){const m=String(own?(bean.name||rec.bean_name):rec.name).match(/헤이룸|헤일룸|에어룸|게이샤|게샤|부르봉|버번|카투라|카투아이|파카마라|SL\d+|Heirloom|Gesha|Geisha|Bourbon|Pacamara|Typica|Caturra/i);if(m)v=m[0];}
  return [o,v,pr].filter(Boolean).join(' ');
}
function rbList(){if(!Array.isArray(db.roasted_beans))db.roasted_beans=[];return db.roasted_beans;}
function rbEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function rbDays(roastDate){
  if(!roastDate)return null;
  const p=s=>{const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d);};
  const v=Math.round((p(today())-p(roastDate))/86400000);return isNaN(v)?null:v;
}
function rbRoasteries(){ // 예전에 쓴 로스터리 — 최근 산 곳 먼저. 새 로스터리는 저장하면 다음부터 여기 나옴
  const t={};
  rbList().forEach(b=>{if(!b.roastery)return;const d=b.buy_date||b.roast_date||'';if(!(b.roastery in t)||d>t[b.roastery])t[b.roastery]=d;});
  (db.brewlogs||[]).forEach(b=>{if(b.ext_roastery&&!(b.ext_roastery in t))t[b.ext_roastery]=b.date||'';});
  return Object.entries(t).sort((a,b)=>b[1].localeCompare(a[1])).map(x=>x[0]);
}
function rbCups(b){return (db.dailycups||[]).filter(r=>r.bean_info&&r.bean_info.rb_id===b.id);}

/* ── 원두 목록 (2026-11-12 개편) ──
   산 원두 + 내가 로스팅한 원두(1배치 = 1항목)를 생두별로 묶어서 보여 줌.
   내 로스팅은 로스팅 기록(db.roasts)을 그대로 보여 주기만 함 (데이터를 따로 만들지 않음). 산 원두는 db.roasted_beans */
let _rbKind='all';   // 'all' | 'own' | 'bought'

/* 잔량(대략): 로스팅 배출 g(없으면 투입×0.85) − 그 배치로 마신 커피 원두 g 합(커피 한 잔 기록의 원두 g, 없으면 15g) */
function rbUsedG(match){return (db.dailycups||[]).filter(c=>match(c.bean_info||{})).reduce((s,c)=>s+(parseFloat((c.brew||{}).coffee_g)||15),0);}
function ownRemainRaw(r){
  const out=parseFloat(r.output_g)||(parseFloat(r.input_g)?parseFloat(r.input_g)*0.85:0);
  return Math.max(0,out-rbUsedG(s=>s.roast_id===r.id)-giftedG(r));
}
function boughtRemainRaw(b){return Math.max(0,(parseFloat(b.weight_g)||0)-rbUsedG(s=>s.rb_id===b.id)-giftedG(b));}
function ownRemainG(r){return Math.round(ownRemainRaw(r));}
function boughtRemainG(b){return Math.round(boughtRemainRaw(b));}
function ownRemainG1(r){return +ownRemainRaw(r).toFixed(1);}       // 0.1g 단위 (냉동·나눔 라벨 입력의 추정 남은 양)
function boughtRemainG1(b){return +boughtRemainRaw(b).toFixed(1);}
function fmtWeight(g){g=Math.round(g||0);return g>=1000?(g/1000).toFixed(1)+'kg':g+'g';}

/* 홈 요약·원두 탭 머리에 쓰는 재고 요약 (무게는 대략) */
function stockSummary(){
  const inStock=(db.beans||[]).filter(b=>b.status!=='소진'&&b.status!=='샘플');
  let green=0,unknown=0;
  inStock.forEach(b=>{const u=beanUsage(b);if(u.remaining==null)unknown++;else green+=Math.max(0,u.remaining);});
  const own=(db.roasts||[]).filter(r=>roastHeld(r)&&!r.frozen).map(r=>({r,g:ownRemainG(r),bean:beanOfRoast(r)}));      // 마시는 원두 = 냉동분 제외 (2026-12-02)
  const bought=rbList().filter(b=>b.status!==RB_STATUS_DONE&&!b.frozen).map(b=>({b,g:boughtRemainG(b)}));
  const frz=[...(db.roasts||[]).filter(r=>roastHeld(r)&&r.frozen).map(r=>({rec:r,name:roastAlias(r),g:ownRemainG(r)})),
             ...rbList().filter(b=>b.status!==RB_STATUS_DONE&&b.frozen).map(b=>({rec:b,name:rbAlias(b),g:boughtRemainG(b)}))];
  const sum=a=>a.reduce((s,x)=>s+x.g,0);
  const ownKinds=new Set(own.map(x=>x.bean?x.bean.id:x.r.bean_name));
  const boughtKinds=new Set(bought.map(x=>String(x.b.name).replace(/\s+/g,'')));
  return {greenG:green,greenKinds:inStock.length,greenUnknown:unknown,
    ownKinds:ownKinds.size,ownBatches:own.length,ownG:sum(own),
    boughtKinds:boughtKinds.size,boughtItems:bought.length,boughtG:sum(bought),
    frozenG:+frz.reduce((a,x)=>a+(frozenWeightG(x.rec)!=null?frozenWeightG(x.rec):x.g),0).toFixed(1),   // 냉동고: 남은 봉지 무게 합(수량 없는 옛 기록은 추정 남은 양)
    frozenBags:frz.reduce((a,x)=>a+(frozenLeft(x.rec)||0),0),frozenBatches:frz.length,frozenKinds:new Set(frz.map(x=>x.name)).size,
    roastCount:(db.roasts||[]).length,
    inputG:(db.roasts||[]).reduce((s,r)=>s+(parseFloat(r.input_g)||DEFAULT_INPUT_G),0)};
}

function rbItems(){
  const items=[];
  (db.roasts||[]).forEach(r=>{const bean=beanOfRoast(r)||{};items.push({kind:'own',id:r.id,rec:r,bean,date:r.date||'',state:r.stock_state||'',held:roastHeld(r),frozen:r.frozen||''});});
  rbList().forEach(b=>items.push({kind:'bought',id:b.id,rec:b,bean:b,date:b.roast_date||'',state:b.status===RB_STATUS_DONE?'done':'',held:b.status!==RB_STATUS_DONE,frozen:b.frozen||''}));
  return items;
}
function rbItemStage(it,t){
  const age=it.frozen?frozenAgeDays(it.date,it.frozen,t):rbDays(it.date);
  const w=it.kind==='own'?restForRoast(it.rec):restForRb(it.rec);
  return {age,w,st:restStage(age,w)};
}

function renderRoastedBeans(){
  const el=document.getElementById('rbRoot');if(!el)return;
  const t=today(),q=_rbSearch.toLowerCase().replace(/\s+/g,'');
  const all=rbItems();
  const inKind=it=>(_rbKind==='all'||(_rbKind==='own'?it.kind==='own':it.kind==='bought'));   // 냉동 배치도 원두 탭에 남김(표기만) — 원두 탭은 지금까지 마신 모든 원두의 장부 (2026-12-09)   // 냉동 배치는 🧊 냉동고 화면에서 (2026-12-02)
  const drunk=new Set();(db.dailycups||[]).forEach(c=>{const b=c.bean_info||{};if(b.roast_id)drunk.add(b.roast_id);if(b.rb_id)drunk.add(b.rb_id);});
  const unseen=it=>it.held&&!it.frozen&&!drunk.has(it.id);   // 지금 보유 중(다 마심·나눔·냉동 제외)인데 한 잔 기록이 한 번도 없음
  const nUnseen=all.filter(unseen).length;
  const inState=it=>_rbFilter==='on'?rbOnList(it):_rbFilter==='frz'?rbFrozenLeft(it):_rbFilter==='new'?unseen(it):_rbFilter==='done'?!it.held:true;
  const text=it=>it.kind==='own'
    ?[it.rec.bean_name,roastAlias(it.rec),it.bean.origin,it.bean.process,it.bean.cup_notes,it.bean.shop].join('')
    :[it.rec.name,rbAlias(it.rec),it.rec.roastery,it.rec.origin,it.rec.process,it.rec.cup_notes].join('');
  // 원산지(국가)·가게 칩: 지금 보이는 종류·상태 안에서만. 가게는 출처 선택에 따라 달라짐(산 원두=로스터리, 내 로스팅=생두 구매처, 전체=둘 다 — 항목마다 자기 가게라 자연히 그렇게 됨). 띄어쓰기만 다른 이름은 한 칩
  const base=all.filter(it=>inKind(it)&&inState(it));
  const origins=[...new Set(base.map(rbOriginOf).filter(Boolean))].sort((x,y)=>x.localeCompare(y,'ko'));
  const shopCnt={};base.forEach(it=>{const s=rbShopOf(it);if(!s)return;const k=rbShopKey(s);(shopCnt[k]=shopCnt[k]||{})[s]=(shopCnt[k][s]||0)+1;});
  const shops=Object.keys(shopCnt).map(k=>({k,l:Object.entries(shopCnt[k]).sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0],'ko'))[0][0]})).sort((x,y)=>x.l.localeCompare(y.l,'ko'));
  if(_rbOrg&&!origins.includes(_rbOrg))_rbOrg='';
  if(_rbShop&&!shops.some(s=>s.k===_rbShop))_rbShop='';
  const inOS=it=>(!_rbOrg||rbOriginOf(it)===_rbOrg)&&(!_rbShop||rbShopKey(rbShopOf(it))===_rbShop);
  const list=base.filter(it=>inOS(it)&&(!q||text(it).toLowerCase().replace(/\s+/g,'').includes(q)));
  // 생두별로 묶기 (숙성 단계순일 때만 — 로스팅 최신순·오래된 순은 배치 하나하나를 날짜순으로 쭉)
  const flatMode=_rbSort!=='stage';
  const groups=[],gi={};
  if(!flatMode)list.forEach(it=>{
    const own=it.kind==='own';
    const k=own?'b:'+(it.bean.id||it.rec.bean_name):'rb:'+String(it.rec.name).replace(/\s+/g,'');
    if(!(k in gi)){gi[k]=groups.length;groups.push({k,own,
      lk:own?(it.bean&&it.bean.id?['b',it.bean.id]:null):['rb',it.rec.id],title:own?(it.bean.id?beanAliasFull(it.bean):roastAlias(it.rec)):rbAlias(it.rec),
      sub:own?[it.bean.name||it.rec.bean_name,rbGroupSub(true,it.bean,it.rec),it.bean.shop].filter(Boolean).join(' · '):[it.rec.name,rbGroupSub(false,null,it.rec)].filter(Boolean).join(' · '),
      notes:own?(it.bean.cup_notes||''):(it.rec.cup_notes||''),shop:own?'':(it.rec.roastery||''),items:[]});}
    groups[gi[k]].items.push(it);
  });
  if(flatMode)list.forEach(it=>{it.s=rbItemStage(it,t);});
  groups.forEach(g=>{
    g.items.sort((a,b)=>((a.held?0:1)-(b.held?0:1))||(a.date||'').localeCompare(b.date||'')||(+a.rec.batch_no||0)-(+b.rec.batch_no||0));   // 먼저 볶은 것부터
    g.items.forEach(it=>{it.s=rbItemStage(it,t);});
    g.o=Math.min(...g.items.map(it=>it.held?(it.frozen?1.5:it.s.st.o):9));
    g.g=g.items.filter(it=>it.held).reduce((s,it)=>s+(it.kind==='own'?ownRemainG(it.rec):boughtRemainG(it.rec)),0);
    g.nh=g.items.filter(it=>it.held).length;
  });
  let flat=[];
  if(_rbSort==='stage')groups.sort((a,b)=>a.o-b.o||a.title.localeCompare(b.title,'ko'));
  else{   // 배치 하나하나를 볶은 날짜순으로 (묶지 않음). 날짜 없는 건 맨 뒤
    const dir=_rbSort==='old'?1:-1;
    flat=list.slice().sort((a,b)=>{const x=a.date||'',y=b.date||'';if(!x!==!y)return x?-1:1;return dir*x.localeCompare(y)||dir*((+a.rec.batch_no||0)-(+b.rec.batch_no||0));});
  }
  const S=stockSummary();
  const fc=(k,l)=>`<div class="fc ${k==='new'?'new ':''}${_rbFilter===k?'on':''}" onclick="rbSetFilter('${k}')">${l}</div>`;
  const kc=(k,l)=>`<div class="fc ${_rbKind===k?'on':''}" onclick="_rbKind='${k}';renderRoastedBeans()">${l}</div>`;
  const oc=(w,k,l)=>`<div class="fc ${(w==='org'?_rbOrg:_rbShop)===k?'on':''}" data-k="${rbEsc(k)}" onclick="${w==='org'?'_rbOrg':'_rbShop'}=this.dataset.k;renderRoastedBeans()">${rbEsc(l)}</div>`;
  // 맨 위 요약: 위 필터와 같은 기준 (마시는 중 = 실온 잔량이 있는 보유 배치, 냉동 = 냉동 봉지가 남은 배치). 무게는 냉동 봉지를 뺀 실온 잔량
  const onItems=all.filter(rbOnList),nHeld=onItems.length,nFrz=all.filter(rbFrozenLeft).length;
  const sumG=a=>a.reduce((s,i)=>s+rbRoomG(i),0),ownOn=onItems.filter(i=>i.kind==='own'),bOn=onItems.filter(i=>i.kind==='bought');
  const ownK=new Set(ownOn.map(i=>i.bean&&i.bean.id?i.bean.id:i.rec.bean_name)).size,bK=new Set(bOn.map(i=>String(i.rec.name).replace(/\s+/g,''))).size;
  el.innerHTML=`<div class="sh"><div class="stl">원두 목록</div><div class="sh-btns"><button class="btn2 ps-open" onclick="openPasteReg('roasted')">📥 붙여넣기로 등록</button><button class="btn btn-sm" onclick="openRbForm()">+ 원두 등록</button></div></div>
    <div class="rb-sum">마시는 중 <b>${nHeld}개</b> · 🧊 냉동 <b>${nFrz}개</b> · 🔥 내 로스팅 ${ownK}종 ≈ ${fmtWeight(sumG(ownOn))} · 🛒 산 원두 ${bK}종 ≈ ${fmtWeight(sumG(bOn))}</div>
    <input class="search" placeholder="원두 · 로스터리 · 원산지 · 컵노트 검색..." value="${rbEsc(_rbSearch)}" oninput="_rbSearch=this.value;renderRoastedBeans();const i=document.querySelector('#rbRoot .search');i.focus();i.setSelectionRange(i.value.length,i.value.length)">
    <div class="filters">${fc('all','전체')}${fc('on','마시는 중')}${fc('new',`🆕 안 마셔 본 것 (${nUnseen})`)}${fc('frz','🧊 냉동')}${fc('done','다 마심·나눔')}</div>
    <div class="filters">${[['new','로스팅 최신순'],['old','오래된 순'],['stage','숙성 단계순']].map(([k,l])=>`<div class="fc ${_rbSort===k?'on':''}" onclick="_rbSort='${k}';renderRoastedBeans()">${l}</div>`).join('')}</div>
    <div class="filters">${kc('all','전체')}${kc('own','🔥 내 로스팅')}${kc('bought','🛒 산 원두')}</div>
    <div class="filters">${origins.length?`<div class="frow">${oc('org','','전체')}${origins.map(o=>oc('org',o,o)).join('')}</div>`:''}${shops.length?`<div class="frow">${oc('shop','','전체')}${shops.map(x=>oc('shop',x.k,x.l)).join('')}</div>`:''}</div>
    <div class="rbg-list">${(flatMode?(flat.length?`<div class="rbg flat">${flat.map(it=>rbItemHtml(it,true)).join('')}</div>`:''):groups.map(rbGroupHtml).join(''))||
      `<div class="empty"><div class="empty-icon">🫘</div><div class="empty-text">${all.length?'맞는 원두가 없어요':'산 원두를 등록하거나 로스팅을 저장해 보세요'}</div></div>`}</div>`;
}
function rbGroupHtml(g){
  return `<div class="rbg ${g.own?'own':'bought'}">
    <div class="rbg-h"><div class="rbg-t">${g.own?'':`<span class="rb-shop">${rbEsc(g.shop||'구매')}</span> `}${g.lk?bdLink(rbEsc(g.title),g.lk[0],g.lk[1]):rbEsc(g.title)}</div>
      <div class="rbg-s">${rbEsc(g.sub)}${g.sub?' · ':''}${g.nh?`${g.nh}배치 · 잔량 ≈ ${fmtWeight(g.g)}`:'모두 정리됨'}</div>
      ${g.notes?`<div class="rbg-n">🍑 ${rbEsc(g.notes)}</div>`:''}</div>
    ${g.items.map(it=>{it.grpShop=g.own?'':(g.shop||'');return rbItemHtml(it);}).join('')}</div>`;
}
function rbSetFilter(k){_rbFilter=k;if(k==='new'&&_rbSort==='stage')_rbSort='old';renderRoastedBeans();}   // '안 마셔 본 것'을 켜면 로스팅 오래된 순으로 (오래된 것부터 먼저 마셔 볼 계획용)
function rbItemHtml(it,flat){
  const own=it.kind==='own',r=it.rec,s=it.s;
  const cups=(db.dailycups||[]).filter(c=>c.bean_info&&(own?c.bean_info.roast_id===r.id:c.bean_info.rb_id===r.id));
  const avg=cups.length?(cups.reduce((a,c)=>a+(+c.stars||0),0)/cups.length).toFixed(1):'';
  const md=d=>d?(+d.slice(5,7))+'/'+(+d.slice(8,10)):'';
  const dm=md(it.date)||'날짜 없음';   // 날짜는 로스팅 날짜 (설명 없이 날짜만)
  const grpShop=it.grpShop;           // 묶음 제목에 이미 로스터리 칩이 있으면 항목에서는 같은 로스터리 칩을 또 안 붙임
  const head=flat
    ?(own?roastAlias(r)+' '+dm+(r.batch_no?' · #'+r.batch_no:''):rbAlias(r)+' '+dm)   // 묶음 없이 보일 땐 원두 이름이 맨 앞
    :own?dm+(r.batch_no?' · #'+r.batch_no:''):dm;
  const remain=it.held?(own?ownRemainG(r):boughtRemainG(r)):0;
  const metaH=own
    ?[roastInfoHtml(r),r.input_g&&r.output_g?rbEsc(`${r.input_g}→${r.output_g}g`):'',cups.length?rbEsc(`${cups.length}잔 ★${avg}`):'',rbEsc(giftText(r)),it.held?rbEsc(`잔량 ≈ ${remain}g`):''].filter(Boolean).join(' · ')
    :[r.weight_g?r.weight_g+'g':'',r.price?Number(r.price).toLocaleString()+'원':'',r.buy_date?'구매 '+md(r.buy_date):'',cups.length?`${cups.length}잔 ★${avg}`:'',giftText(r),it.held?`잔량 ≈ ${remain}g`:''].filter(Boolean).map(rbEsc).join(' · ');
  const stBadge=!it.held?`<span class="rbi-st off">${own&&it.state==='gift'?'🎁 나눔':'다 마심'}</span>`
    :it.frozen?`<span class="rbi-st frz">${rbEsc((frozenText(r).replace(/ · .*$/,'')||'🧊 냉동')+(s.age!=null?' · '+s.age+'일째':''))}</span>`
    :`<span class="rbi-st" style="color:${s.st.c};border-color:${s.st.c}">${s.age!=null?'오늘 '+s.age+'일째 · ':''}${s.st.l||''}</span>`;
  const btn=(on,fn,l)=>`<button class="${on?'on':''}" onclick="${fn}">${l}</button>`;
  const kd=own?'roast':'rb';
  const frzBtn=btn(it.frozen,`lbVacFrz('${kd}','${r.id}')`,it.frozen?'🧊 '+(frozenLeft(r)==null?'냉동 중':frozenLeft(r)+'봉')+' · 수정':'🧊 진공·냉동');
  const hist=cups.length?btn(0,`dcHistOpen('${own?'roast':'rb'}','${r.id}')`,`📜 마신 기록 ${cups.length}`):'';
  const main=own
    ?btn(0,`roastToCup('${r.id}')`,'☕ 한 잔 기록')+frzBtn+btn(0,`lbRoastLabel('${r.id}')`,'🏷 로스팅 라벨')
      +btn(it.state==='gift',it.state?`setRoastState('${r.id}','gift')`:`lbVacOpen('roast','${r.id}','gift')`,'🎁 나눔')+btn(it.state==='done',`setRoastState('${r.id}','done')`,'다 마심')
    :btn(0,`openDailyCupRb('${r.id}')`,'☕ 한 잔 기록')+frzBtn+(it.held?btn(0,`lbVacOpen('rb','${r.id}','gift')`,'🎁 나눔'):'')
      +btn(!it.held,`rbToggleDone('${r.id}')`,'다 마심');
  // 다 마심·나눔으로 끝난 배치는 버튼을 접어 둠 — 작은 ⋯ 로 펼침 (마신 기록 보기만 그대로 보임)
  const acts=it.held?hist+main:hist+`<span class="rbi-fold">${main}</span><button class="rbi-more" title="더 보기" onclick="this.parentNode.classList.toggle('open')">⋯</button>`;
  return `<div class="rbi ${own?'own':'bought'}${it.held?'':' off'}" onclick="${own?`openRoastDetail('${r.id}')`:`openRbForm('${r.id}')`}">
    <div class="rbi-top">${own||(!flat&&grpShop===(r.roastery||''))?'':`<span class="rb-shop">${rbEsc(r.roastery||'구매')}</span>`}<b>${own?bdLink(rbEsc(head),'r',r.id):rbEsc(head)}</b>${stBadge}</div>
    ${metaH?`<div class="rbi-meta">${metaH}</div>`:''}
    ${it.frozen?`<div class="rb-frz">${rbEsc(frozenText(r))}${r.frozen_all?'':' · <span class="rb-part">일부만 냉동</span>'}</div>`:''}
    <div class="rbi-act${it.held?'':' ended'}" onclick="event.stopPropagation()">${acts}</div></div>`;
}
function rbToggleDone(id){
  const b=rbList().find(x=>x.id===id);if(!b)return;
  b.status=b.status===RB_STATUS_DONE?RB_STATUS_ON:RB_STATUS_DONE;
  saveDB();renderRoastedBeans();try{renderDash();}catch(e){}
}

/* ── 등록 / 수정 폼 ── */
function openRbForm(id){
  const b=id?rbList().find(x=>x.id===id):null;
  _rbForm=b?{...b,_autoAl:rbAlias({...b,alias:''})}:{name:'',roastery:(rbRoasteries()[0]||''),roast_date:'',buy_date:today(),origin:'',process:'',level:'',weight_g:200,price:'',cup_notes:'',memo:'',status:RB_STATUS_ON};
  _rbForm._id=id||'';
  rbRenderForm();openMo('moRbForm');
}
function rbRenderForm(){
  const f=_rbForm;
  const chip=(on,l,fn)=>`<button class="dc-chip${on?' on':''}" onclick="${fn}">${rbEsc(l)}</button>`;
  const q=s=>rbEsc(s).replace(/'/g,"\\'");
  const roasteries=allShops().map(r=>chip(f.roastery===r,r,`_rbForm.roastery='${q(r)}';rbRenderForm()`)).join('');
  const origins=Object.values(BEAN_ORIGINS).flat();
  document.getElementById('rbFormBody').innerHTML=`
    <div class="mtitle">${f._id?'원두 수정':'원두 등록'}</div>
    <div class="fg"><label class="fl">원두 이름 *</label><input class="inp" placeholder="예: 에티오피아 구지 함벨라" value="${rbEsc(f.name)}" oninput="_rbForm.name=this.value"></div>
    <div class="fg"><label class="fl">로스터리 *</label>
      ${roasteries?`<div class="dc-chips" style="margin-bottom:6px">${roasteries}</div>`:''}
      <input class="inp" placeholder="목록에 없으면 새로 입력 (다음부터 목록에 나옴)" value="${rbEsc(f.roastery)}" oninput="_rbForm.roastery=this.value"></div>
    <div class="fg"><label class="fl">별칭 <span class="fl-hint">비우면 자동 · 직접 고치면 그대로 둠</span></label>
      <input class="inp" placeholder="${f._autoAl?'비우면 자동':'예: 에티-야예-W'}" value="${rbEsc(f.alias||f._autoAl||'')}" oninput="_rbForm.alias=this.value"></div>
    <div class="fg"><label class="fl">로스팅 날짜 * <span class="fl-hint">봉투에 적힌 날짜</span></label>
      <input class="inp" type="date" value="${rbEsc(f.roast_date)}" oninput="_rbForm.roast_date=this.value" onchange="_rbForm.roast_date=this.value"></div>
    <div class="fg"><label class="fl">로스터리 권장 숙성 <span class="fl-hint">왼쪽 = 시음 시작일(비우면 7), 오른쪽 = 끝(비우면 28) · 최적기는 시작+5~7일 (내 기록으로 조정)</span></label>
      <div class="rest-row"><input class="inp" type="number" inputmode="numeric" placeholder="7" value="${rbEsc(f.rest_min||'')}" oninput="_rbForm.rest_min=this.value"><span>~</span>
        <input class="inp" type="number" inputmode="numeric" placeholder="28" value="${rbEsc(f.rest_max||'')}" oninput="_rbForm.rest_max=this.value"><span>일</span></div></div>
    <div class="fg"><label class="fl">용량</label><div class="dc-chips">${RB_WEIGHTS.map(w=>chip(+f.weight_g===w,w+'g',`_rbForm.weight_g=${w};rbRenderForm()`)).join('')}</div></div>
    <button class="dc-more-btn" style="margin-top:4px" onclick="_rbForm._more=!_rbForm._more;rbRenderForm()">${f._more?'▴ 접기':'▾ 더 입력하기 (원산지 · 가공 · 로스팅 정도 · 가격 · 컵노트)'}</button>
    ${f._more?`<div style="margin-top:10px">
      <div class="fg"><label class="fl">원산지</label><select class="sel" onchange="_rbForm.origin=this.value"><option value="">선택 안 함</option>${
        Object.entries(BEAN_ORIGINS).map(([g,l])=>`<optgroup label="${g}">${l.map(o=>`<option${f.origin===o?' selected':''}>${o}</option>`).join('')}</optgroup>`).join('')}
        ${f.origin&&!origins.includes(f.origin)?`<option selected>${rbEsc(f.origin)}</option>`:''}</select></div>
      <div class="fg"><label class="fl">지역 <span class="fl-hint">예: 시다마(Sidama) — 비워도 돼요</span></label><input class="inp" value="${rbEsc(f.region||'')}" oninput="_rbForm.region=this.value"></div>
      <div class="fg"><label class="fl">가공</label><div class="dc-chips">${RB_PROCESSES.map(p=>chip(f.process===p,p,`_rbForm.process=_rbForm.process==='${p}'?'':'${p}';rbRenderForm()`)).join('')}</div></div>
      <div class="fg"><label class="fl">로스팅 정도 <span class="fl-hint">로스터리 표기</span></label><div class="dc-chips">${RB_LEVELS.concat(f.level&&!RB_LEVELS.includes(f.level)?[f.level]:[]).map(p=>chip(f.level===p,p,`_rbForm.level=_rbForm.level==='${p}'?'':'${p}';rbRenderForm()`)).join('')}</div></div>
      <div class="fr"><div class="fg"><label class="fl">가격 (원)</label><input class="inp" inputmode="numeric" value="${rbEsc(f.price)}" oninput="_rbForm.price=this.value.replace(/[^0-9]/g,'')"></div>
        <div class="fg"><label class="fl">구매일</label><input class="inp" type="date" value="${rbEsc(f.buy_date)}" onchange="_rbForm.buy_date=this.value"></div></div>
      <div class="fg"><label class="fl">컵노트 <span class="fl-hint">탭해서 추가·제거</span></label><input class="inp" placeholder="예: 자스민, 복숭아, 꿀" value="${rbEsc(f.cup_notes)}" oninput="_rbForm.cup_notes=this.value">
        <div class="ctag-section cupnote-chips" style="margin-top:6px">${Object.entries(CUPNOTE_GROUPS).map(([g,l])=>`<div class="ctag-cat"><div class="ctag-cat-label">${g}</div><div class="ctag-list">${
          l.map(n=>`<span class="ctag cpos${hasPick(f.cup_notes||'',n)?' on':''}" onclick="rbToggleNote('${n}')">${n}</span>`).join('')}</div></div>`).join('')}</div></div>
      <div class="fg"><label class="fl">메모</label><input class="inp" value="${rbEsc(f.memo)}" oninput="_rbForm.memo=this.value"></div>
    </div>`:''}
    <label class="dec-row" style="margin-top:12px"><input type="checkbox" ${f.decaf?'checked':''} onchange="_rbForm.decaf=this.checked"> 디카페인 원두</label>
    ${f._id?`<div class="fg" style="margin-top:12px"><label class="fl">상태</label><div class="dc-segs" style="grid-template-columns:1fr 1fr">${
      [RB_STATUS_ON,RB_STATUS_DONE].map(s=>`<button class="dc-seg${f.status===s?' on':''}" onclick="_rbForm.status='${s}';rbRenderForm()">${s}</button>`).join('')}</div></div>`:''}
    <div class="fa">${f._id?`<button class="btnd" onclick="rbDelete()">삭제</button>`:''}<button class="btn2" onclick="closeMo('moRbForm')">취소</button><button class="btn btn-sm" onclick="rbSave()">저장</button></div>`;
}
function rbToggleNote(n){
  const f=_rbForm,box=document.querySelector('#rbFormBody .cupnote-chips'),st=box?box.scrollTop:0;
  const cur=(f.cup_notes||'').trim();
  if(hasPick(cur,n))f.cup_notes=cur.replace(new RegExp('(^|[\\s,]+)'+reEsc(n)+'(?=$|[\\s,])','i'),'').replace(/^[\s,]+|[\s,]+$/g,'').replace(/\s*,\s*(,\s*)+/g,', ');
  else f.cup_notes=cur?cur.replace(/[\s,]+$/,'')+', '+n:n;
  const mb=document.getElementById('rbFormBody'),y=mb.scrollTop;
  rbRenderForm();mb.scrollTop=y;const b2=document.querySelector('#rbFormBody .cupnote-chips');if(b2)b2.scrollTop=st;
}
function rbSave(){
  const f=_rbForm;
  if(!f.name.trim()){alert('원두 이름을 넣어 주세요.');return;}
  if(!f.roastery.trim()){alert('로스터리를 넣어 주세요.');return;}
  if(!f.roast_date){alert('로스팅 날짜를 넣어 주세요. (디개싱 일수 계산에 필요해요)');return;}
  const data={id:f._id||('rb_'+genId()),name:f.name.trim(),alias:(()=>{const v=(f.alias||'').trim();return v&&v!==(f._autoAl||'')?v:'';})(),roastery:canonShop(f.roastery),region:(f.region||'').trim(),roast_date:f.roast_date,buy_date:f.buy_date||'',
    origin:f.origin||'',process:f.process||'',level:f.level||'',weight_g:f.weight_g?String(f.weight_g):'',price:f.price||'',
    cup_notes:(f.cup_notes||'').trim(),memo:(f.memo||'').trim(),status:f.status||RB_STATUS_ON,decaf:!!f.decaf,rest_min:String(parseInt(f.rest_min)||''),rest_max:String(parseInt(f.rest_max)||'')};
  const list=rbList();const i=list.findIndex(x=>x.id===data.id);
  if(i>=0){list[i]={...list[i],...data};if(!list[i].alias)delete list[i].alias;if(!list[i].region)delete list[i].region;}else{if(!data.alias)delete data.alias;if(!data.region)delete data.region;list.push(data);}
  saveDB();closeMo('moRbForm');renderRoastedBeans();
}
function rbDelete(){
  const b=rbList().find(x=>x.id===_rbForm._id);if(!b)return;
  const n=rbCups(b).length;
  if(!confirm(`"${b.name}"을(를) 삭제할까요?${n?`\n\n마신 기록 ${n}건은 그대로 남아요.`:''}`))return;
  db.roasted_beans=rbList().filter(x=>x.id!==b.id);
  saveDB();closeMo('moRbForm');renderRoastedBeans();
}

/* 원두 카드 → 오늘의 한 잔 (이 원두가 골라진 상태로) */
function rbSnap(b){return {roast_id:'',rb_id:b.id,bean:b.name,roastery:b.roastery||'',roast_date:b.roast_date||'',mode:'',dtr:'',loss:'',batch_no:'',decaf:!!b.decaf,frozen:b.frozen||''};}
function openDailyCupRb(id){
  const b=rbList().find(x=>x.id===id);if(!b)return;
  const tb=[...document.querySelectorAll('.tb')].find(t=>(t.getAttribute('onclick')||'').includes("'dailycup'"));
  if(tb)showTab('dailycup',tb);
  if(typeof dcNew==='function'&&(!_dc||_dc.editId))dcNew();
  _dc.sel=rbSnap(b);renderDailyCup();window.scrollTo(0,0);
}
