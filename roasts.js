const BINBON_MODES={1:460,2:445,3:397,4:406,5:470,6:363,7:406,8:459};

let rFilterKey='all';
let rSortDir='desc'; // desc=최신순, asc=번호순(오래된것부터)

/* ✏️ 배전도 기준 — 앱 전체에서 이것 하나만 씀 (2026-12-10: DTR 기준 폐지, 손실률 기준)
   손실률 = (투입 g − 배출 g) ÷ 투입 g × 100 → 소수 첫째 자리로 반올림 → min 이상 ~ 다음 min 미만. 수분율 보정 안 함, DTR 은 안 씀.
   투입·배출 무게가 없는 기록만 저장된 이름(roast_level)을 씀. 화면 글자는 zoneDisp(alias.js): 울트라 라이트도 '라이트' (색으로 구분)
   color: 앱 안 배지·글자 색 (밝은색 → 어두운색) */
const ROAST_LEVELS=[
  {min:0,    label:'울트라 라이트', color:'#c9e7a0'},  // 연두
  {min:10.5, label:'라이트',       color:'#ffd966'},  // 밝은 노랑
  {min:11.5, label:'라이트 미디엄', color:'#ffb04d'},  // 호박색
  {min:12.5, label:'미디엄',       color:'#f9843a'},  // 주황
  {min:13.5, label:'미디엄 다크',   color:'#ec6350'},  // 붉은색
  {min:14.5, label:'다크',         color:'#bd8466'},  // 갈색
];
const LEVEL_RENAME={'아주 라이트':'울트라 라이트','라이트-미디엄':'라이트 미디엄','라이트미디엄':'라이트 미디엄','미디엄-다크':'미디엄 다크','미디엄다크':'미디엄 다크'};   // 옛 이름
function roastLossPct(r){
  const i=parseFloat(r&&r.input_g),o=parseFloat(r&&r.output_g);
  return i>0&&o>0&&o<=i?+((i-o)/i*100+1e-9).toFixed(1):null;
}
function levelOfLoss(l){
  if(l==null||l===''||isNaN(+l))return '';
  let out=ROAST_LEVELS[0].label;ROAST_LEVELS.forEach(x=>{if(+l>=x.min)out=x.label;});
  return out;
}
function levelFromWeights(r){return levelOfLoss(roastLossPct(r));}
function roastLevel(r){   // ★ 배전도 이름은 어디서나 이 함수 (alias.js roastZone 이 그대로 부름)
  const w=levelFromWeights(r);if(w)return w;
  const s=(r&&r.roast_level)||'';return LEVEL_RENAME[s]||s;
}
function levelColor(label){const l=ROAST_LEVELS.find(x=>x.label===label);return l?l.color:'#9aa0a6';}
/* 로스팅 폼: 단계 고르기 (DTR이 계산되면 자동 선택, 없을 때만 직접 고름) */
function renderLevelChips(){
  const el=document.getElementById('rlChips');if(!el)return;
  const cur=document.getElementById('f_rl').value,auto=el.dataset.auto==='1';
  el.innerHTML=ROAST_LEVELS.map(l=>`<span class="pchip lvl-chip${cur===l.label?' on':''}${auto?' auto':''}" style="--lc:${l.color}" onclick="pickLevel('${l.label}')">${zoneDisp(l.label)}</span>`).join('');
  const h=document.getElementById('rlHint');if(h)h.textContent=auto?'손실률로 자동 지정':'투입·배출 무게가 없으면 직접 고르기';
  const a=document.getElementById('ac_level');if(a){a.textContent='레벨 '+(cur?zoneDisp(cur):'—');a.style.color=cur?levelColor(cur):'';a.style.borderColor=cur?levelColor(cur):'';}
}
function renderRssChips(){
  const el=document.getElementById('rssChips');if(!el)return;const cur=document.getElementById('f_rss').value;
  el.innerHTML=ROAST_STOCK_STATES.map(x=>`<span class="pchip${cur===x.v?' on':''}" onclick="document.getElementById('f_rss').value='${x.v}';renderRssChips()">${x.l}</span>`).join('');
}
function pickLevel(label){
  const el=document.getElementById('rlChips');if(el&&el.dataset.auto==='1')return;
  const f=document.getElementById('f_rl');f.value=f.value===label?'':label;renderLevelChips();
}

/* ── 배치 순서 · 시작/끝 시간 (2026-11-04) ──
   batch_no: 같은 날짜 안에서 몇 번째 배치인지 (저장 순서 기준, 폼에서 수정 가능)
   start_time / end_time: "HH:MM" (빈본 타이머에서 자동, 폼에서 수정 가능) */
function hmToMin(t){if(!t)return null;const p=String(t).split(':');return p.length>=2?(+p[0])*60+(+p[1]):null;}
function sameDayRoasts(date,exceptId){return db.roasts.filter(r=>r.date===date&&r.id!==exceptId);}
function nextBatchNo(date,exceptId){
  const rs=sameDayRoasts(date,exceptId);
  return rs.reduce((m,r)=>Math.max(m,+r.batch_no||0),0)+1;
}
/* 직전 배치(같은 날, 배치 순서가 바로 앞) 와의 휴식 시간(분). 없으면 null */
function batchGap(r){
  const n=+r.batch_no;if(!n||!r.start_time)return null;
  const prev=sameDayRoasts(r.date,r.id).filter(o=>+o.batch_no<n).sort((a,b)=>b.batch_no-a.batch_no)[0];
  if(!prev||+prev.batch_no!==n-1)return null;
  const s=hmToMin(r.start_time),pe=hmToMin(prev.end_time),ps=hmToMin(prev.start_time);
  if(pe!=null&&s!=null)return {min:s-pe,from:'end',prev};
  if(ps!=null&&s!=null)return {min:s-ps,from:'start',prev};
  return null;
}
function batchLine(r){
  const parts=[];
  if(r.start_time||r.end_time)parts.push(`${r.start_time||'?'}~${r.end_time||'?'}`);
  const g=batchGap(r);
  if(g)parts.push(g.from==='end'?`직전 배치 후 ${g.min}분 휴식`:`직전 시작 후 ${g.min}분`);
  return parts.join(' · ');
}
/* 옛 기록에 배치 순서 채우기: 같은 날짜 안에서 저장된 순서대로 1,2,3… (이미 있는 번호는 그대로) */
function backfillBatchNo(){
  if(!db||!Array.isArray(db.roasts))return;
  const missing=db.roasts.some(r=>!r.batch_no);
  if(!missing)return;
  const byDate={};
  db.roasts.forEach(r=>{(byDate[r.date]=byDate[r.date]||[]).push(r);});
  let changed=0;
  Object.values(byDate).forEach(list=>{
    const used=new Set(list.map(r=>+r.batch_no).filter(Boolean));
    let n=1;
    list.forEach(r=>{
      if(r.batch_no)return;
      while(used.has(n))n++;
      r.batch_no=String(n);used.add(n);changed++;
    });
  });
  if(changed){saveDB();if(typeof renderRoasts==='function'&&document.getElementById('tab-roasts').classList.contains('on'))renderRoasts();}
}
function updateBatchHint(dateChanged){
  const id=document.getElementById('rfId').value;
  const date=document.getElementById('f_rd').value;
  const bnEl=document.getElementById('f_rbn');
  if(dateChanged&&!id)bnEl.value=nextBatchNo(date);
  const tmp={id:id||'__new',date,batch_no:bnEl.value,start_time:document.getElementById('f_rst').value,end_time:document.getElementById('f_ret').value};
  const g=batchGap(tmp);
  let txt='';
  if(g)txt=g.from==='end'?`직전 #${g.prev.batch_no} 배치 끝 ${g.prev.end_time} → 이번 시작 ${tmp.start_time} · <b>${g.min}분 휴식</b>`
                         :`직전 #${g.prev.batch_no} 배치 시작 ${g.prev.start_time} → 이번 시작 ${tmp.start_time} · <b>${g.min}분</b>`;
  const dup=sameDayRoasts(date,id).filter(o=>+o.batch_no===+bnEl.value&&bnEl.value);
  if(dup.length)txt+=(txt?'<br>':'')+`⚠ 같은 날 #${bnEl.value} 배치가 이미 있어요 (${roastAlias(dup[0])})`;
  document.getElementById('rf_gap').innerHTML=txt;
}

function toggleRSort(){
  rSortDir=rSortDir==='desc'?'asc':'desc';
  const btn=document.getElementById('rSortBtn');
  if(btn) btn.textContent=rSortDir==='desc'?'최신순↓':'번호순↑';
  renderRoasts();
}

function renderRoasts(){
  // 원산지·구매처·품종 필터 칩
  const origins=[...new Set(db.beans.map(b=>b.origin).filter(Boolean))];
  const shops=[...new Set(db.beans.map(b=>b.shop).filter(Boolean))];
  const varieties=[...new Set(db.beans.map(b=>b.variety).filter(Boolean))];
  const fc=(key,lbl)=>`<div class="fc ${rFilterKey===key?'on':''}" onclick="setRF('${key}')">${lbl}</div>`;
  document.getElementById('roastFilters').innerHTML=
    fc('all','전체')+
    (origins.length?`<span class="flabel">원산지</span>`+origins.map(o=>fc(`origin:${o}`,o)).join(''):'')+
    (shops.length?`<span class="flabel">구매처</span>`+shops.map(s=>fc(`shop:${s}`,s)).join(''):'')+
    (varieties.length?`<span class="flabel">품종</span>`+varieties.map(v=>fc(`variety:${v}`,v)).join(''):'');

  // 일련번호: 날짜 오름차순, 같은 날은 id 오름차순(저장순) → #1=가장 오래된 것
  const sorted=[...db.roasts].sort((a,b)=>a.date!==b.date?(a.date>b.date?1:-1):(a.id>b.id?1:-1));
  const serialMap={};
  sorted.forEach((r,i)=>serialMap[r.id]=i+1);

  // 필터 적용
  let list=[...sorted];
  if(rFilterKey!=='all'){
    list=list.filter(r=>{
      const bean=beanOfRoast(r);
      if(!bean) return false;
      if(rFilterKey.startsWith('origin:')) return bean.origin===rFilterKey.slice(7);
      if(rFilterKey.startsWith('shop:')) return bean.shop===rFilterKey.slice(5);
      if(rFilterKey.startsWith('variety:')) return bean.variety===rFilterKey.slice(8);
      return bean.origin===rFilterKey||bean.shop===rFilterKey;
    });
  }

  // 정렬 적용 (desc=최신순, asc=오래된순=번호순)
  if(rSortDir==='desc') list=[...list].reverse();

  document.getElementById('roastList').innerHTML=list.map(r=>{
    const serial=serialMap[r.id];
    const bean=beanOfRoast(r)||{};
    const beanMonth=bean.stock_date?bean.stock_date.slice(2,4)+'.'+bean.stock_date.slice(5,7):'';
    const beanPrice=bean.price?Math.round(parseFloat(bean.price)):'';

    // DTR 실시간 계산
    let dtr=r.dtr_pct;
    if(!dtr&&r.pop_time&&r.eject_time&&r.mode){
      const ae=BINBON_MODES[+r.mode];
      if(ae){const ps=toSec(r.pop_time),es=toSec(r.eject_time);if(ps>es&&(ae-es)>0)dtr=((ps-es)/(ae-es)*100).toFixed(1);}
    }
    const loss=r.loss_pct||(r.input_g&&r.output_g?((+r.input_g - +r.output_g)/+r.input_g*100).toFixed(1):'');

    // 브루잉 연계 — roast_id 직접 연결 + 같은 원두 미지정 브루잉 포함
    const brews=db.brewlogs.filter(b=>
      b.roast_id===r.id||
      (b.brew_type==='own'&&b.bean_name===r.bean_name&&!b.roast_id)
    );
    let brewHTML='';
    if(brews.length){
      const avg=field=>{const vals=brews.map(b=>+b[field]).filter(v=>v>0);return vals.length?(vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1):null;};
      const scores=[['산미',avg('score_acid')],['단맛',avg('score_sweet')],['향',avg('score_aroma')],['맛',avg('score_taste')]].filter(([,v])=>v!==null);
      const items=[...brews].reverse().map(b=>{
        const sc=[b.score_acid>0?`산${b.score_acid}`:'',b.score_sweet>0?`단${b.score_sweet}`:'',b.score_aroma>0?`향${b.score_aroma}`:'',b.score_taste>0?`맛${b.score_taste}`:''].filter(Boolean).join(' ');
        const neg=b.neg_tags&&b.neg_tags.length?b.neg_tags.slice(0,3).join(' · '):'';
        return`<div class="rbrew-item">
          <span class="rbrew-idate">${b.date}${b.recipe_name?` · ${b.recipe_name}`:''}</span>
          ${sc?`<span class="rbrew-iscores">${sc}</span>`:''}
          ${neg?`<div class="rbrew-ineg">⚠ ${neg}</div>`:''}
          ${b.memo?`<div class="rbrew-imemo">"${b.memo}"</div>`:''}
        </div>`;
      }).join('');
      brewHTML=`<div class="rbrew">
        <div class="rbrew-header">
          <span class="rbrew-lbl">브루잉 ${brews.length}회</span>
          ${scores.map(([l,v])=>`<span class="rbrew-score">${l} <b>${v}</b></span>`).join('')}
        </div>
        ${items}
      </div>`;
    }

    const lvn=roastZone(r),lc=levelColor(lvn);
    const metaParts=[bean.origin,bean.shop,beanPrice?String(beanPrice):'',beanMonth?'구매 '+beanMonth:''].filter(Boolean).join('  ·  ');
    const statsLine=[r.mode?`모드${r.mode}`:'',dtr?`DTR ${dtr}%`:'',loss?`손실율 ${loss}%`:'',r.input_g?`투입 ${r.input_g}g`:''].filter(Boolean).join('   ');

    const st=r.stock_state||'';
    return`<div class="rcard${st?' rcard-off':''}" onclick="openRoastDetail('${r.id}')" style="cursor:pointer;">
      <div class="rhead">
        <div class="rdate">${r.date}</div>
        ${st?`<span class="rst-bdg">${roastStateLabel(st)}</span>`:''}
        <div style="margin-left:auto"><button class="btn2" onclick="event.stopPropagation();editRoast('${r.id}')">수정</button></div>
      </div>
      <div class="rbean-name">${bdLink(batchLabelHtml(r),'r',r.id)}</div>
      <div class="rbean-full">${r.bean_name}</div>
      ${r.frozen?`<div class="rb-frz">${frozenText(r)}</div>`:''}
      ${(()=>{const bl=batchLine(r);return bl?`<div class="rbatch-line">${bl}</div>`:'';})()}
      ${metaParts?`<div class="rbean-meta">${metaParts}</div>`:''}
      ${statsLine?`<div class="rstats-line">${ageHtml(r)}${lvn?`<span class="rlv" style="color:${lc};border-color:${lc}66;background:${lc}1f">${zoneDisp(lvn)}</span>`:''}<span class="rdtr-inline">${roastInfoHtml(r,{zone:false})}</span>${r.input_g?`<span>투입 ${r.input_g}g</span>`:''}</div>`:''}
      ${bean.cup_notes?`<div class="rcupnotes">${bean.cup_notes}</div>`:''}
      ${r.notes?`<div class="rmemo">${r.notes}</div>`:''}
      ${brewHTML}
      <div class="ract-row" onclick="event.stopPropagation()">
        <button class="ract-cup" onclick="roastToCup('${r.id}')">☕ 한 잔 기록</button>
        <button class="ract-st${st==='gift'?' on':''}" onclick="setRoastState('${r.id}','gift')">🎁 나눔</button>
        <button class="ract-st${st==='done'?' on':''}" onclick="setRoastState('${r.id}','done')">다 마심</button>
      </div>
      <div class="ract-row lb-row" onclick="event.stopPropagation()">
        <button class="ract-st" onclick="lbRoastLabel('${r.id}')">🏷 로스팅 라벨 다시 출력</button>
        <button class="ract-st${r.frozen?' on':''}" onclick="lbVacFrz('roast','${r.id}')">🧊 ${r.frozen?(frozenLeft(r)==null?'냉동 중':frozenLeft(r)+'봉')+' · 수정':'진공·냉동'}</button>
      </div>
    </div>`;
  }).join('')||'<div class="empty"><div class="empty-icon">🔥</div><div class="empty-text">로스팅 기록이 없습니다</div></div>';
}

function setRF(key){rFilterKey=key;renderRoasts();}

function openRoastDetail(id){
  const r=db.roasts.find(x=>x.id===id);
  if(!r)return;
  const sorted=[...db.roasts].sort((a,b)=>a.date>b.date?1:-1);
  const serial=sorted.findIndex(x=>x.id===id)+1;
  const bean=beanOfRoast(r)||{};
  const lvn=roastZone(r),lc=levelColor(lvn);
  const ae2=BINBON_MODES[+r.mode];
  let popElapsedStr='',ejElapsedStr='',devSec=null;
  if(ae2&&r.pop_time) popElapsedStr=fmtMS(ae2-toSec(r.pop_time));
  if(ae2&&r.eject_time) ejElapsedStr=fmtMS(ae2-toSec(r.eject_time));
  if(r.pop_time&&r.eject_time){
    const ps=toSec(r.pop_time),es=toSec(r.eject_time);
    if(ps>es) devSec=ps-es;
  }
  const brews=db.brewlogs.filter(b=>
    b.roast_id===id||
    (b.brew_type==='own'&&b.bean_name===r.bean_name&&!b.roast_id)
  );
  const avgField=field=>{
    const vals=brews.map(b=>+b[field]).filter(v=>v>0);
    return vals.length?(vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1):null;
  };
  const brewScores=[['산미',avgField('score_acid')],['단맛',avgField('score_sweet')],['향',avgField('score_aroma')],['맛',avgField('score_taste')]].filter(([,v])=>v!==null);
  const ring=(l,v)=>{const c=v>=8?'var(--teal)':v>=6?'var(--amber)':'var(--coral)';return`<div class="scitem"><div class="scring" style="border-color:${c}">${v}</div><div class="sclbl">${l}</div></div>`;};
  const brewDetailHTML=[...brews].reverse().map(b=>{
    const sc=[b.score_acid>0?`산${b.score_acid}`:'',b.score_sweet>0?`단${b.score_sweet}`:'',b.score_aroma>0?`향${b.score_aroma}`:'',b.score_taste>0?`맛${b.score_taste}`:''].filter(Boolean).join('  ');
    const neg=b.neg_tags&&b.neg_tags.length?b.neg_tags.join(', '):'';
    const parts=[b.water_ratio,b.water_g?b.water_g+'ml':'',b.temp?b.temp+'°C':'',b.grind].filter(Boolean).join(' · ');
    return`<div class="rd-brew-item">
      <div class="rd-brew-head">
        <span class="rd-brew-date">${b.date}</span>
        ${b.recipe_name?`<span class="rd-brew-recipe">${b.recipe_name}</span>`:''}
        ${sc?`<span class="rd-brew-sc">${sc}</span>`:''}
      </div>
      ${parts?`<div class="rd-brew-params">${parts}</div>`:''}
      ${neg?`<div class="rd-brew-neg">⚠ ${neg}</div>`:''}
      ${b.memo?`<div class="rd-brew-memo">"${b.memo}"</div>`:''}
    </div>`;
  }).join('');
  document.getElementById('rdTitle').innerHTML=`<span style="font-size:12px;color:var(--muted);font-family:'DM Sans',sans-serif;font-weight:500;letter-spacing:.05em">${r.date}</span><br>${bdLink(batchLabelHtml(r),'r',r.id)}<div class="rbean-full">${r.bean_name}</div>`;
  document.getElementById('rdContent').innerHTML=`
    <div class="ds">
      <div class="dstitle">생두 정보</div>
      ${dr('원산지',bean.origin||'')}
      ${dr('구매처',bean.shop||'')}
    </div>
    ${(r.batch_no||r.start_time||r.end_time)?`<div class="ds">
      <div class="dstitle">시간 · 배치</div>
      ${dr('배치 순서',r.batch_no?`#${r.batch_no} (그날 ${r.batch_no}번째)`:'')}
      ${dr('시작 ~ 끝',(r.start_time||r.end_time)?`${r.start_time||'?'} ~ ${r.end_time||'?'}`:'')}
      ${(()=>{const g=batchGap(r);return g?dr(g.from==='end'?'직전 배치 후 휴식':'직전 배치 시작부터',`${g.min}분`):'';})()}
    </div>`:''}
    <div class="ds">
      <div class="dstitle">로스팅 수치</div>
      ${dr('경과',ageTxt(r))}
      ${lvn?dr('배전 구간',`<span style="color:${lc};font-weight:700">${zoneDisp(lvn)}</span>`):''}
      ${dr('빈본 모드',r.mode?`모드 ${r.mode}`:'')}
      ${dr('DTR',r.dtr_pct?r.dtr_pct+'%'+(roastDtrUncertain(r)?' <small class="dtr-unc">DTR 불확실</small>':''):'')}
      ${dr('손실율',r.loss_pct?r.loss_pct+'%'+(r.weight_unreliable?' <span style="color:var(--coral);font-size:12px">⚠ 정전기로 무게 부정확 가능</span>':''):'')}
      ${r.dtr_over_target?dr('자동배출 초과',`목표 ${r.dtr_over_target}% → 자동배출에 나옴`):''}
      ${dr('투입',r.input_g?r.input_g+'g':'')}
      ${dr('배출',r.output_g?r.output_g+'g':'')}
      ${dr('1팝 경과',popElapsedStr?`${popElapsedStr}${r.pop_time?`<span style="color:var(--muted);font-size:11px"> (잔여 ${r.pop_time})</span>`:''}`:(r.pop_time||''))}
      ${dr('배출 경과',ejElapsedStr?`${ejElapsedStr}${r.eject_time?`<span style="color:var(--muted);font-size:11px"> (잔여 ${r.eject_time})</span>`:''}`:(r.eject_time||''))}
      ${dr('디벨롭타임',devSec!==null?devSec+'초':'')}
    </div>
    ${bean.cup_notes?`<div class="ds"><div class="dstitle">컵노트</div><div style="font-family:'Playfair Display',serif;font-size:13px;color:var(--muted2);line-height:1.7;font-style:italic">${bean.cup_notes}</div></div>`:''}
    ${r.notes?`<div class="ds"><div class="dstitle">로스팅 메모</div><div style="font-size:13px;color:var(--text2);line-height:1.7;font-style:italic">${r.notes}</div></div>`:''}
    ${brews.length?`<div class="ds">
      <div class="dstitle">브루잉 ${brews.length}회${brewScores.length?` — 평균`:''}</div>
      ${brewScores.length?`<div class="scores" style="margin-top:8px;margin-bottom:10px">${brewScores.map(([l,v])=>ring(l,v)).join('')}</div>`:''}
      ${brewDetailHTML}
    </div>`:''}
    ${(()=>{const cs=getCuppingsForRoast(id,r.bean_name);return cs.length?`<div class="ds"><div class="dstitle">커핑 ${cs.length}회</div>${cuppingMiniHtml(cs,r.bean_name)}</div>`:''})()}
  `;
  document.getElementById('rdEditBtn').onclick=()=>{closeMo('moRoastDetail');editRoast(id);};
  openMo('moRoastDetail');
}

/* ── 폼 UX 헬퍼 (로스팅 전용) ── */
function setMode(m){
  document.getElementById('f_rm').value=m;
  document.querySelectorAll('#modeBtns .mbtn').forEach(b=>{
    b.classList.toggle('on',b.textContent==m);
  });
  calcRoastLive();
}

function setWt(fieldId,val,chip){
  document.getElementById(fieldId).value=val;
  if(chip){
    chip.closest('.preset-chips').querySelectorAll('.pchip').forEach(c=>c.classList.remove('on'));
    chip.classList.add('on');
  }
  if(fieldId==='f_ri') updateOutputPresets();
  calcRoastLive();
}
function adjWt(fieldId,delta){
  const el=document.getElementById(fieldId);
  el.value=Math.max(0,Math.round(((+el.value||0)+delta)*10)/10);
  if(fieldId==='f_ri') updateOutputPresets();
  calcRoastLive();
}
function setTm(fieldId,t){
  document.getElementById(fieldId).value=t;
  calcRoastLive();
}
function adjTm(fieldId,deltaSec){
  const el=document.getElementById(fieldId);
  const parts=(el.value||'0:00').split(':');
  let sec=+parts[0]*60+(+parts[1]||0)+deltaSec;
  if(sec<0)sec=0;
  const m=Math.floor(sec/60),s=sec%60;
  el.value=`${m}:${String(s).padStart(2,'0')}`;
  calcRoastLive();
}

/* ── 배출 조정 · DTR 규칙 (2026-11-07) ──
   기준 배출 = '배출 잔여시간' 칸(타이머가 넘겨준 값, 자동배출이면 0:00)
   실제로 뺀 때 = 기준 ± 초 (+ = 늦게). 자동배출 뒤로 늦으면 잔여가 음수 = 자동배출 후 n초
   DTR: 타이머 목표대로(기준 안 바꿈·조정 0·자동배출 아님) → 목표 DTR 그대로 / 그 밖은 시간으로 계산 */
function fmtSigned(s){const a=Math.abs(s);return (s<0?'-':'')+Math.floor(a/60)+':'+String(a%60).padStart(2,'0');}
function adjEject(d,reset){
  const el=document.getElementById('f_rad');
  el.value=reset?'0':String((parseInt(el.value)||0)+d);
  calcRoastLive();
}
function roastFormEject(){ // {base, adj, actual, auto}
  const ej=document.getElementById('f_re').value;
  if(!ej)return null;
  const base=toSec(ej),adj=parseInt(document.getElementById('f_rad').value)||0;
  return {base,adj,actual:base-adj};
}
function roastFormDTR(){ // {dtr, source} 또는 null
  const pop=document.getElementById('f_rp').value,mode=+document.getElementById('f_rm').value,ae=BINBON_MODES[mode];
  const e=roastFormEject();if(!pop||!e||!ae)return null;
  const ps=toSec(pop),tgt=parseFloat(document.getElementById('f_rdt').value);
  const baseSame=document.getElementById('f_rbase').value&&document.getElementById('f_rbase').value===document.getElementById('f_re').value;
  if(tgt>0&&baseSame&&e.adj===0&&e.base>0)return {dtr:tgt,source:'target'};
  if(!(ps>e.actual)||ae-e.actual<=0)return null;
  return {dtr:(ps-e.actual)/(ae-e.actual)*100,source:'time'};
}
function calcRoastLive(){
  const ig=parseFloat(document.getElementById('f_ri').value)||0;
  const og=parseFloat(document.getElementById('f_ro').value)||0;
  const mode=+document.getElementById('f_rm').value;
  let lossStr='—',dtrStr='—';
  const levelStr=levelFromWeights({input_g:ig,output_g:og});
  if(ig&&og)lossStr=((ig-og)/ig*100).toFixed(1)+'%';
  const e=roastFormEject();
  // 배출 조정 표시
  const adjT=document.getElementById('ejAdjText'),outT=document.getElementById('ejOutText');
  if(adjT){
    const a=e?e.adj:(parseInt(document.getElementById('f_rad').value)||0);
    adjT.textContent=a===0?'그대로':a>0?`${a}초 늦게`:`${-a}초 일찍`;
    adjT.className='ej-val'+(a>0?' late':a<0?' early':'');
    outT.textContent=!e?'':e.actual<0?`→ 자동배출 후 ${-e.actual}초에 뺌`:e.actual===0?'→ 자동배출 시점에 뺌':`→ 실제 배출: 잔여 ${fmtSigned(e.actual)}`;
  }
  if(document.getElementById('f_rp').value&&e&&!BINBON_MODES[mode])dtrStr='모드 선택 필요';
  const r=roastFormDTR();
  if(r){dtrStr=(r.source==='target'?String(r.dtr):r.dtr.toFixed(1))+'%'+(r.source==='target'?' (목표)':'');}
  const h=document.getElementById('ejBaseHint');
  if(h){const t=document.getElementById('f_rdt').value;const et=document.getElementById('f_rejt').value;h.textContent=t?`타이머 목표 DTR ${t}% 배출 시점`:et?`타이머 목표 배출 ${et} 시점`:'빈본 화면의 남은 시간 (자동배출은 0:00)';}
  document.getElementById('ac_loss').textContent='손실율 '+lossStr;
  document.getElementById('ac_dtr').textContent='DTR '+dtrStr;
  const chips=document.getElementById('rlChips');
  if(levelStr){document.getElementById('f_rl').value=levelStr;if(chips)chips.dataset.auto='1';}
  else if(chips&&chips.dataset.auto==='1'){chips.dataset.auto='';document.getElementById('f_rl').value='';}  // 무게가 없어지면 직접 고르게
  renderLevelChips();
}

/* ── 폼 열기/저장 ── */
function openRoastForm(id, prefill){
  const r=id?db.roasts.find(x=>x.id===id):{};
  const p=prefill||{};
  // 생두는 목록에서 고르기만 (값 = 생두 ID). 재고 있는 것 먼저, 소진은 아래
  const curB=id?beanOfRoast(r):((p.bean_id&&db.beans.find(b=>b.id===p.bean_id))||(p.bean_name?db.beans.find(b=>b.name===p.bean_name):null));
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  const on=db.beans.filter(b=>b.status!=='소진'),off=db.beans.filter(b=>b.status==='소진');
  document.getElementById('f_rb').innerHTML='<option value="">선택...</option>'+
    on.map(b=>`<option value="${b.id}">${esc(beanAliasFull(b))} · ${esc(b.name)}</option>`).join('')+
    (off.length?`<optgroup label="소진">${off.map(b=>`<option value="${b.id}">${esc(beanAliasFull(b))} · ${esc(b.name)}</option>`).join('')}</optgroup>`:'');
  document.getElementById('rfId').value=id||'';
  document.getElementById('f_rd').value=r.date||p.date||today();
  document.getElementById('f_rb').value=curB?curB.id:'';
  document.getElementById('f_rfp').checked=!!(r.false_pop||p.false_pop);
  document.getElementById('f_rwp').checked=!!r.weak_pop;
  document.getElementById('f_rovt').value=id?(r.dtr_over_target||''):(p.dtr_over_target||'');
  {const ft=(id?r.false_pop_times:p.false_pop_times)||[];document.getElementById('f_rfpt').value=JSON.stringify(ft);
   document.getElementById('rfFalseTimes').textContent=ft.length?`가짜 1팝 시점: 잔여 ${ft.join(', ')} (진짜 1팝 버튼으로 기록됨 · 단순 실수였으면 위 체크를 끄세요)`:'';}
  document.getElementById('f_rss').value=r.stock_state||'';renderRssChips();
  document.getElementById('f_rp').value=r.pop_time||p.pop_time||'';
  { // 배출: 기준(타이머 값) + 조정 복원
    let adj=0,base=r.eject_time||p.eject_time||'';
    if(id){adj=+r.eject_adjust_s||0;const actual=(r.eject_time?toSec(r.eject_time):0)-(+r.eject_over_s||0);if(r.eject_time||r.eject_over_s)base=fmtSigned(Math.max(0,actual+adj));}
    document.getElementById('f_re').value=base;
    document.getElementById('f_rad').value=String(adj);
    document.getElementById('f_rdt').value=id?(r.dtr_target||''):(p.dtr_target||'');
    document.getElementById('f_rejt').value=id?(r.eject_target||''):(p.eject_target||'');
    document.getElementById('f_rbase').value=(id?(r.dtr_target?base:''):(p.dtr_target?base:''));
  }
  document.getElementById('f_rn').value=r.notes||p.notes||'';
  document.getElementById('f_ri').value=r.input_g||p.input_g||(id?'':'120');
  document.getElementById('f_ro').value=r.output_g||p.output_g||'';   // 비워 둠: 배출 무게가 곧 배전도라 기본값을 넣지 않음
  document.getElementById('f_rl').value=roastLevel({roast_level:r.roast_level||p.roast_level||''});
  {const c=document.getElementById('rlChips');if(c)c.dataset.auto='';}
  document.getElementById('f_rb2').value=r.time_basis||'잔여';
  document.getElementById('f_rst').value=r.start_time||p.start_time||'';
  document.getElementById('f_ret').value=r.end_time||p.end_time||'';
  document.getElementById('f_rbn').value=r.batch_no||(id?'':nextBatchNo(document.getElementById('f_rd').value));
  updateBatchHint();

  document.querySelectorAll('#modeBtns .mbtn').forEach(b=>b.classList.remove('on'));
  const modeVal=r.mode||p.mode||'';
  if(modeVal){
    document.getElementById('f_rm').value=modeVal;
    document.querySelectorAll('#modeBtns .mbtn').forEach(b=>{
      b.classList.toggle('on',b.textContent==modeVal);
    });
  } else {
    document.getElementById('f_rm').value='';
  }

  document.querySelectorAll('#moRoastForm .preset-chips .pchip').forEach(c=>c.classList.remove('on'));
  // 투입량 기준으로 배출량 프리셋 동적 생성
  updateOutputPresets();
  calcRoastLive();
  openMo('moRoastForm');
}

/* 투입량 기준 배출량 프리셋 동적 생성 */
function updateOutputPresets(){
  const ig=parseFloat(document.getElementById('f_ri').value)||0;
  const chips=document.getElementById('roChips');
  if(!chips)return;
  if(ig>0){
    // 투입량 기준 83~88% 범위 5개 프리셋 (1g 단위)
    const base=Math.round(ig*0.845);
    const vals=[base-4,base-2,base,base+2,base+4].map(v=>Math.max(1,v));
    chips.innerHTML=vals.map(v=>`<span class="pchip" onclick="setWt('f_ro',${v},this)">${v}</span>`).join('');
  } else {
    chips.innerHTML=`
      <span class="pchip" onclick="setWt('f_ro',85,this)">85</span>
      <span class="pchip" onclick="setWt('f_ro',125,this)">125</span>
      <span class="pchip" onclick="setWt('f_ro',170,this)">170</span>
      <span class="pchip" onclick="setWt('f_ro',215,this)">215</span>
      <span class="pchip" onclick="setWt('f_ro',260,this)">260</span>`;
  }
}

function editRoast(id){openRoastForm(id);}

function saveRoast(){
  const id=document.getElementById('rfId').value;
  const bid=document.getElementById('f_rb').value;
  const bean=db.beans.find(b=>b.id===bid);
  if(!bean){alert('생두를 목록에서 선택하세요');return;}
  const bn=bean.name;
  const ig=parseFloat(document.getElementById('f_ri').value)||'';
  const og=parseFloat(document.getElementById('f_ro').value)||'';
  const lp=(ig&&og)?((ig-og)/ig*100).toFixed(1):'';
  const pop=document.getElementById('f_rp').value;
  const ejx=roastFormEject();
  const ej=ejx?fmtSigned(Math.max(0,ejx.actual)):'';
  const dr=roastFormDTR();
  const dtr=dr?(dr.source==='target'?String(dr.dtr):dr.dtr.toFixed(1)):'';
  const autoLevel=levelFromWeights({input_g:ig,output_g:og});
  const manualLevel=document.getElementById('f_rl').value;
  const data={
    id:id||genId(),
    date:document.getElementById('f_rd').value,
    bean_id:bean.id,
    bean_name:bn,
    shop:bean.shop||'',
    mode:document.getElementById('f_rm').value,
    input_g:ig.toString(),
    output_g:og.toString(),
    loss_pct:lp.toString(),
    pop_time:pop,
    eject_time:ej,
    time_basis:'잔여',
    dtr_pct:dtr.toString(),
    roast_level:autoLevel||manualLevel,
    notes:document.getElementById('f_rn').value.trim(),
    start_time:document.getElementById('f_rst').value,
    end_time:document.getElementById('f_ret').value,
    batch_no:String(parseInt(document.getElementById('f_rbn').value)||nextBatchNo(document.getElementById('f_rd').value,id)),
    false_pop:document.getElementById('f_rfp').checked,
    false_pop_times:document.getElementById('f_rfp').checked?(()=>{try{return JSON.parse(document.getElementById('f_rfpt').value||'[]');}catch(e){return [];}})():[],
    weak_pop:document.getElementById('f_rwp').checked,
    dtr_over_target:document.getElementById('f_rovt').value,
    dtr_target:document.getElementById('f_rdt').value,
    eject_target:document.getElementById('f_rejt').value,
    dtr_source:dr?dr.source:'',
    eject_adjust_s:ejx&&ejx.adj?ejx.adj:'',
    eject_over_s:ejx&&ejx.actual<0?-ejx.actual:'',
    stock_state:document.getElementById('f_rss').value,
  };
  Object.assign(data,roastTimes(data));  // 1팝 경과·총 로스팅시간 자동 저장
  if(typeof planDecorateRoast==='function')planDecorateRoast(data,!id);  // 오늘 계획 배치면 완료 처리·계획값 기록
  // 수정 시 폼에 없는 기존 항목(degas_days 등)은 유지
  if(id){const i=db.roasts.findIndex(r=>r.id===id);if(i>=0)db.roasts[i]={...db.roasts[i],...data};}
  else db.roasts.push(data);
  saveDB();closeMo('moRoastForm');renderRoasts();
  if(typeof planAfterSave==='function')planAfterSave();
  if(!id&&typeof lbAfterRoastSave==='function'){try{lbAfterRoastSave(data.id);}catch(e){}}   // 새 기록이면 로스팅 라벨 자동 출력 (저장과 별개로 따로 돌아감)
  const tb=document.querySelector('.tb[onclick*="roasts"]');
  if(tb) showTab('roasts',tb);
}
