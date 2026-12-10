// board.js — 생두 보드 (2026-11-30): 한 생두의 모든 기록을 한 화면(아래에서 올라오는 창)에 모아 봄.
// 목적: 내 생두의 ① 로스팅 포인트(배전 구간별) ② 추출 레시피 ③ 디게싱 일자를 찾는 것.
// 저장하는 값은 없음 — 전부 db 에서 그때그때 계산. 앱이 최적기를 추정하지 않고 기록된 사실만 보여 줌.
// 열기: openBoardBean(생두id) / openBoardRoast(로스팅id) / openBoardRb(산 원두id) — bdLink(html,'b'|'r'|'rb',id) 로 이름을 눌러 열리게 함

let _bd=null;   // {kind,id,sort:'dated'|'loss'|'lossd',open:{rid:true},allRecipes:false}
const BD_ZONES=['울트라 라이트','라이트','라이트 미디엄','미디엄','미디엄 다크','다크'];

function bdLink(html,kind,id){return `<span class="bd-lnk" onclick="event.stopPropagation();${kind==='b'?'openBoardBean':kind==='r'?'openBoardRoast':'openBoardRb'}('${id}')">${html}</span>`;}
function openBoardBean(id){if(!(db.beans||[]).some(b=>b.id===id))return;_bd={kind:'b',id,sort:'dated',open:{},allRecipes:false};bdRender();openMo('moBoard');const m=document.querySelector('#moBoard .mbox');if(m)m.scrollTop=0;}
function openBoardRoast(rid){const r=(db.roasts||[]).find(x=>x.id===rid);const b=r&&beanOfRoast(r);if(!b)return;openBoardBean(b.id);_bd.open[rid]=true;bdRender();}
function openBoardRb(id){if(!(db.roasted_beans||[]).some(b=>b.id===id))return;_bd={kind:'rb',id,sort:'dated',open:{},allRecipes:false};bdRender();openMo('moBoard');const m=document.querySelector('#moBoard .mbox');if(m)m.scrollTop=0;}
function bdSort(s){   // 같은 버튼을 다시 누르면 방향이 뒤집힘: date(과거 위) ↔ dated(최신 위) / loss(낮은 순) ↔ lossd(높은 순). 처음엔 날짜순은 최신 위·손실률순은 낮은 순
  const cur=_bd.sort,flip={date:'dated',dated:'date',loss:'lossd',lossd:'loss'};
  _bd.sort=(cur===s||cur===s+'d')?flip[cur]:(s==='date'?'dated':s);bdRender(true);   // 처음엔 날짜순 = 최신 위(기본), 다시 누르면 과거 위
}
const bdCupsNewest=a=>a.slice().sort((x,y)=>(y.date||'').localeCompare(x.date||'')||((y.created_at||0)-(x.created_at||0)));   // 펼친 마신 기록은 최신이 맨 위
function bdToggle(rid){_bd.open[rid]=!_bd.open[rid];bdRender(true);}

/* ── 계산 ── */
const bdAvg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const bdF=v=>v==null?'-':(Math.round(v*10)/10).toFixed(1);
const bdE=s=>alEsc(s);
function bdFamily(b){return b.group_name?(db.beans||[]).filter(x=>x.group_name===b.group_name):[b];}
function bdRoastsOf(fam){const ids=new Set(fam.map(x=>x.id)),nm=new Set(fam.map(x=>x.name));return (db.roasts||[]).filter(r=>r.bean_id?ids.has(r.bean_id):nm.has(r.bean_name));}
function bdCupMap(){const m={};(db.dailycups||[]).forEach(c=>{const id=c.bean_info&&c.bean_info.roast_id;if(id)(m[id]=m[id]||[]).push(c);});Object.values(m).forEach(a=>a.sort((x,y)=>(x.date||'').localeCompare(y.date||'')));return m;}
const bdStars=a=>a.map(c=>+c.stars).filter(v=>v>0);
function bdBatchTxt(r){return [alMD(r.date),r.batch_no?'#'+r.batch_no:''].filter(Boolean).join(' · ');}   // 이름 줄: M/D · N번 (구간·모드·DTR·손실은 정보 줄)

/* ── 그림 조각 ── */
function bdBar(v,max){return `<span class="bd-bar"><i style="width:${v==null?0:Math.round(v/(max||5)*100)}%"></i></span>`;}
function bdStarTxt(c){return '★'+(c.stars||0);}
function bdCupLine(c){   // 한 줄: 마신 날짜 · N일째 · 별점 · 단맛 · 산미 · 향 · 레시피 요약
  const ac=(typeof DC_ACID_SHORT!=='undefined'&&DC_ACID_SHORT[c.acidity])||c.acidity||'';
  const ar=typeof dcAromaTxt==='function'?dcAromaTxt(c):'';
  const rc=typeof dcBrewBrief==='function'?dcBrewBrief(c.brew):'';
  const p=[alMD(c.date)+' 마신 잔',c.degas_days!=null?c.degas_days+'일째':'',bdStarTxt(c),c.sweet?'단맛'+c.sweet:'',ac,ar,rc].filter(Boolean);
  return `<div class="bd-cup${cupEarly(c)?' early':''}">${bdE(p.join(' · '))}${earlyBadge(c)}</div>`;
}
function bdEasyLines(rid){   // 쉬운 커핑: "이 배치 승(단맛)" 한 줄씩
  const out=[];
  (db.easycups||[]).forEach(rec=>{
    const ks=['A','B','C'].filter(k=>rec[k]&&rec[k].roast_id===rid);if(!ks.length)return;
    const k=ks[0],pk=rec.picks||{},fin=pk.final;
    if(rec.kind==='brew'){const ch=(rec.changed||[]).join('·');out.push(`쉬운 커핑(브루잉 비교 ${alMD(rec.date)}): ${fin==='same'?'비슷함':'최종 '+fin+' 잔'}${ch?' · 바꾼 것 '+ch:''}`);return;}
    const o=k==='A'?'B':'A',res=fin===k?'이 배치 승':fin==='same'?'비김':'이 배치 패';
    const wins=(typeof EC_QS!=='undefined'?EC_QS:[]).filter(q=>q.key!=='final'&&!q.flaw&&pk[q.key]===k).map(q=>q.label);
    const otherName=rec[o]?ecAl(rec[o])+(rec[o].roast_id?(()=>{const r2=(db.roasts||[]).find(x=>x.id===rec[o].roast_id);return r2?' '+alMD(r2.date)+(r2.batch_no?' · #'+r2.batch_no:''):'';})():''):'';
    out.push(`쉬운 커핑 ${alMD(rec.date)}: ${res}${wins.length?`(${wins.join('·')})`:''}${otherName?' · 상대 '+otherName:''}`);
  });
  return out;
}

/* ── 본문 ── */
function bdRender(keepScroll){
  const box=document.querySelector('#moBoard .mbox'),y=box?box.scrollTop:0;
  document.getElementById('bdBody').innerHTML=_bd.kind==='rb'?bdRbHtml():bdBeanHtml();
  if(keepScroll&&box)box.scrollTop=y;
}
function bdTopHtml(alias,sub,extra,aliasHtml){
  return `<div class="bd-top"><div class="bd-al">${aliasHtml||bdE(alias)}</div><button class="bd-x" onclick="closeMo('moBoard')" aria-label="닫기">✕</button></div>${sub?`<div class="bd-nm">${bdE(sub)}</div>`:''}${extra||''}`;
}
function bdBeanHtml(){
  const b=(db.beans||[]).find(x=>x.id===_bd.id);if(!b)return '<div class="bd-empty">생두를 찾을 수 없어요</div>';
  const fam=bdFamily(b),roasts=bdRoastsOf(fam),cm=bdCupMap();
  // ① 맨 위: 별칭 · 전체 이름 · 노트 4줄 · 남은 양 · 구매차수
  const notes=(typeof ntBN==='function'?ntBN():{});const n=notes[b.id]||fam.map(x=>notes[x.id]).find(x=>x&&(x.status||x.direction||x.next||x.reason))||null;
  const STC={'탐색 중':'s0','기준 잡는 중':'s1','확정':'s2','정리':'s3'};
  const nline=(k,v)=>v?`<div class="bd-nl"><b>${k}</b>${bdE(v)}</div>`:'';
  const noteH=n&&(n.status||n.direction||n.next||n.reason)?`<div class="bd-note">${n.status?`<span class="nt-bdg ${STC[n.status]||'s3'}">${bdE(n.status)}</span>`:''}${nline('방향',n.direction)}${nline('다음',n.next)}${nline('근거',n.reason)}</div>`:`<div class="bd-note dim">생두 노트 없음</div>`;
  const rem=fam.map(x=>{const u=beanUsage(x);return u.remaining==null?null:Math.max(0,Math.round(u.remaining));});
  const totalRem=rem.every(v=>v==null)?null:rem.reduce((a,v)=>a+(v||0),0);
  const lots=fam.slice().sort((a,c)=>(a.stock_date||'').localeCompare(c.stock_date||'')).map(x=>{
    const u=beanUsage(x);
    return `<div class="bd-lot"><b>구매</b><span>${bdE([x.stock_date?alMD(x.stock_date)+' 첫 구매':'',x.stock_initial?'합계 '+x.stock_initial+'g':'',u.remaining!=null?'잔량 ≈ '+Math.max(0,Math.round(u.remaining))+'g':'',x.status==='소진'?'소진':''].filter(Boolean).join(' · '))}</span></div>`;}).join('');
  let h=bdTopHtml(beanAlias(b),b.name,noteH+`<div class="bd-sum">남은 생두 <b>${totalRem==null?'-':totalRem+'g'}</b> · 로스팅 ${roasts.length}배치 · 마신 ${roasts.reduce((s,r)=>s+(cm[r.id]||[]).length,0)}잔</div><div class="bd-lots">${lots}</div>`);
  if(!roasts.length)return h+'<div class="bd-empty">아직 로스팅 기록이 없어요</div>';
  // ② 로스팅 포인트: 배전 구간별 표
  const allCups=[].concat(...roasts.map(r=>cm[r.id]||[]));
  const zones=[...BD_ZONES,''];
  const zrows=zones.map(z=>{
    const rs=roasts.filter(r=>(roastZone(r)||'')===z);if(!rs.length)return null;
    const cups=[].concat(...rs.map(r=>cm[r.id]||[])),ok=cups.filter(c=>!cupEarly(c));
    let best=null;rs.forEach(r=>{const a=bdAvg(bdStars(cm[r.id]||[]));if(a==null)return;const n=(cm[r.id]||[]).length;
      if(!best||a>best.a||(a===best.a&&(n>best.n||(n===best.n&&(r.date||'')>(best.r.date||'')))))best={r,a,n};});
    return {z,nb:rs.length,nc:cups.length,all:bdAvg(bdStars(cups)),ok:bdAvg(bdStars(ok)),nok:ok.length,best};
  }).filter(Boolean);
  const top=zrows.filter(x=>x.ok!=null).sort((a,c)=>c.ok-a.ok||c.nok-a.nok)[0];
  h+=`<div class="bd-sec">🎯 로스팅 포인트 <span>배전 구간별 · 굵은 테두리 = 이른 시음 빼고 평균이 가장 높은 구간</span></div>
    <div class="bd-zt"><div class="bd-zh"><span>구간</span><span>배치</span><span>시음</span><span>평균 ★</span><span>이른 시음 뺀 ★</span><span>가장 좋은 배치</span></div>${
    zrows.map(x=>{const lc=typeof levelColor==='function'?levelColor(x.z):'#999';
      return `<div class="bd-zr${top&&top.z===x.z?' top':''}"><span class="zn" style="color:${lc}">${bdE(zoneDisp(x.z)||'구간 없음')}</span><span>${x.nb}</span><span>${x.nc}</span><span>${bdF(x.all)}</span><span>${bdF(x.ok)}${x.ok!=null?bdBar(x.ok):''}</span><span class="bd-best">${x.best?bdE(bdBatchTxt(x.best.r))+' ★'+bdF(x.best.a):'-'}</span></div>`;}).join('')}</div>`;
  // ③ 배치 목록
  const loss=r=>{const L=alLoss(r);return L?+L.v:null;};
  const list=roasts.slice().sort((a,c)=>{
    if(_bd.sort==='loss'||_bd.sort==='lossd'){const x=loss(a),y=loss(c);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return _bd.sort==='loss'?x-y:y-x;}
    const dd=(a.date||'').localeCompare(c.date||'')||(+a.batch_no||0)-(+c.batch_no||0);return _bd.sort==='dated'?-dd:dd;});
  h+=`<div class="bd-sec">🔥 배치 목록 <span>누르면 마신 기록이 펼쳐져요</span></div>
    <div class="bd-sort"><button class="${_bd.sort==='date'||_bd.sort==='dated'?'on':''}" onclick="bdSort('date')">날짜순${_bd.sort==='dated'?' ↓ 최신 위':_bd.sort==='date'?' ↑ 과거 위':''}</button><button class="${_bd.sort==='loss'||_bd.sort==='lossd'?'on':''}" onclick="bdSort('loss')">손실률순${_bd.sort==='lossd'?' ↓ 높은 순':_bd.sort==='loss'?' ↑ 낮은 순':''}</button></div>`;
  h+=list.map(r=>{
    const cups=cm[r.id]||[],st=bdStars(cups),avg=bdAvg(st),open=!!_bd.open[r.id];
    const z=roastZone(r),lc=typeof levelColor==='function'?levelColor(z):'#999';
    const tt=r.total_time?r.total_time+(r.eject_time?`(잔여 ${r.eject_time})`:''):'';
    const l2=[roastInfoHtml(r),tt?bdE(tt):''].filter(Boolean).join(' · ');   // 구간 · 모드 · DTR · 손실 (통일 정보 줄) · 시간
    const easy=open?bdEasyLines(r.id):[];
    return `<div class="bd-b${open?' open':''}"><div class="bd-b1" onclick="bdToggle('${r.id}')"><div class="bd-bt"><b>${bdE([alMD(r.date),r.batch_no?'#'+r.batch_no:''].filter(Boolean).join(' · '))}</b>${roastHeld(r)?ageHtml(r):`<span class="rst-bdg">${roastStateLabel(r.stock_state)}</span>`}</div>
      <div class="bd-bd">${l2}</div>
      <div class="bd-bc">${cups.length?`☕ ${cups.length}잔 · ★${bdF(avg)} <span class="bd-dots">${st.map(v=>'<i class="s'+v+'">'+v+'</i>').join('')}</span>${roastHeld(r)?'':` <span class="dim">· ${roastStateLabel(r.stock_state)}</span>`}`:(roastHeld(r)?'<span class="dim">아직 안 마셨어요</span>':`<span class="dim">${roastStateLabel(r.stock_state)} · 마신 기록 없음</span>`)}</div></div>
      ${open?`<div class="bd-bx">${bdCupsNewest(cups).map(bdCupLine).join('')||'<div class="bd-cup dim">시음 기록 없음</div>'}${easy.map(t=>`<div class="bd-easy">⚖️ ${bdE(t)}</div>`).join('')}</div>`:''}</div>`;}).join('');
  // ④ 추출 레시피
  const withBrew=allCups.filter(c=>c.brew&&(c.brew.recipe||c.brew.dripper||c.brew.grinder||c.brew.coffee_g));
  if(withBrew.length){
    const gr={};withBrew.forEach(c=>{const k=c.brew.recipe||'(레시피 이름 없음)';(gr[k]=gr[k]||[]).push(+c.stars||0);});
    const grows=Object.entries(gr).map(([k,a])=>({k,n:a.length,avg:bdAvg(a.filter(v=>v>0))})).sort((a,c)=>(c.avg||0)-(a.avg||0)||c.n-a.n);
    const sorted=withBrew.slice().sort((a,c)=>(+c.stars||0)-(+a.stars||0)||(c.date||'').localeCompare(a.date||''));
    const shown=_bd.allRecipes?sorted:sorted.slice(0,8);
    const rline=c=>{const b=c.brew,G=typeof dcGrinder==='function'?b.grinder:'';
      const grind=b.grinder?b.grinder+(b.clicks?' '+dcClickLabel(b.grinder,b.clicks):''):'';
      const l2=[b.dripper,grind,dcTempLabel(b.temp),(b.coffee_g||b.water_g)?`${b.coffee_g||'?'}g→${b.water_g||'?'}g`:'',b.time?'⏱ '+b.time:'',b.dilute_g!==''&&b.dilute_g!=null?'가수 '+b.dilute_g+'g':''].filter(Boolean).join(' · ');
      const r=(db.roasts||[]).find(x=>x.id===(c.bean_info||{}).roast_id);
      return `<div class="bd-rc${cupEarly(c)?' early':''}"><div class="bd-rc1"><b>${bdStarTxt(c)}</b> ${bdE(b.recipe||'레시피 이름 없음')}${earlyBadge(c)}</div><div class="bd-rc2">${bdE(l2)}</div><div class="bd-rc3">${bdE([r?bdBatchTxt(r):'',c.degas_days!=null?c.degas_days+'일째':''].filter(Boolean).join(' · '))}</div></div>`;};
    h+=`<div class="bd-sec">☕ 추출 레시피 <span>별점 높은 순 · 같은 레시피끼리 평균</span></div>
      <div class="bd-gr">${grows.map(g=>`<div class="bd-gr1"><span>${bdE(g.k)}</span><span>${g.n}잔</span><span>★${bdF(g.avg)}</span>${bdBar(g.avg)}</div>`).join('')}</div>
      ${shown.map(rline).join('')}${sorted.length>8?`<button class="bd-more" onclick="_bd.allRecipes=!_bd.allRecipes;bdRender(true)">${_bd.allRecipes?'접기':`전체 ${sorted.length}잔 보기`}</button>`:''}`;
  }
  // ⑤ 디게싱: 구간별 일째-별점 점 그래프 (기록 사실만)
  const dz=zones.map(z=>{const cs=[].concat(...roasts.filter(r=>(roastZone(r)||'')===z).map(r=>cm[r.id]||[])).filter(c=>c.degas_days!=null&&+c.stars>0);return cs.length?{z,cs}:null;}).filter(Boolean);
  if(dz.length){
    const maxD=Math.max(30,...dz.flatMap(x=>x.cs.map(c=>+c.degas_days)));
    h+=`<div class="bd-sec">🌫 디게싱 <span>점 하나 = 한 잔 · 흐린 점 = 이른 시음 · 가로 = 며칠째 · 세로 = 별점</span></div>`+dz.map(x=>bdDotPlot(x.z,x.cs,maxD)).join('');
  }
  return h;
}
function bdDotPlot(z,cs,maxD){
  const W=320,H=84,L=22,R=6,T=6,B=18,pw=W-L-R,ph=H-T-B;
  const X=d=>L+pw*(Math.min(+d,maxD)/maxD),Y=s=>T+ph*(1-(s-1)/4);
  const lc=typeof levelColor==='function'?levelColor(z):'#999';
  let g='';
  for(let s=1;s<=5;s++)g+=`<line x1="${L}" x2="${W-R}" y1="${Y(s)}" y2="${Y(s)}" class="bd-gl"/><text x="${L-5}" y="${Y(s)+3}" class="bd-gt" text-anchor="end">${s}</text>`;
  for(let d=0;d<=maxD;d+=5)g+=`<text x="${X(d)}" y="${H-4}" class="bd-gt" text-anchor="middle">${d}</text>`;
  // 같은 일째·별점이 겹치면 살짝 옆으로 밀어 겹침 방지
  const seen={};
  cs.forEach(c=>{const k=c.degas_days+'|'+c.stars,n=seen[k]=(seen[k]||0)+1;const dx=(n-1)*3.2*(n%2?1:-1)*Math.ceil((n-1)/2);
    g+=`<circle cx="${X(c.degas_days)+dx}" cy="${Y(+c.stars)}" r="3.6" fill="${lc}" opacity="${cupEarly(c)?0.3:0.95}"/>`;});
  return `<div class="bd-dz"><div class="bd-dzt"><b class="zn" style="color:${lc}">${bdE(zoneDisp(z)||'구간 없음')}</b> · ${cs.length}잔</div><svg viewBox="0 0 ${W} ${H}" class="bd-svg" role="img" aria-label="${bdE(zoneDisp(z))} 일째별 별점">${g}</svg></div>`;
}
/* ── 산 원두: 그 원두의 시음 기록만 간단히 ── */
function bdRbHtml(){
  const b=(db.roasted_beans||[]).find(x=>x.id===_bd.id);if(!b)return '<div class="bd-empty">원두를 찾을 수 없어요</div>';
  const cups=(db.dailycups||[]).filter(c=>c.bean_info&&c.bean_info.rb_id===b.id).sort((x,y)=>(x.date||'').localeCompare(y.date||''));
  const st=bdStars(cups);
  const age=ageHtml(b);
  return bdTopHtml(rbAlias(b),b.name,`<div class="bd-sum">${age}</div><div class="bd-sum">마신 ${cups.length}잔${st.length?' · 평균 ★'+bdF(bdAvg(st)):''}</div>`,rbNameHtml(b))
    +`<div class="bd-sec">☕ 시음 기록 <span>최신이 위</span></div>`+(bdCupsNewest(cups).map(bdCupLine).join('')||'<div class="bd-empty">아직 마신 기록이 없어요</div>');
}
