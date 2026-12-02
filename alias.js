// alias.js — 별칭 · 배전 구간 표기 · 일째 · 이른 시음 · 배치 표기 (2026-11-30)
// 저장하는 값은 사용자가 직접 고친 별칭(alias)과 한 잔 기록의 rest_ok 뿐. 나머지는 전부 화면에서 그때그때 계산한다.
// 브라우저에서는 전역 db 를 쓰고, PC 에서는 tools/alias_dump.js 가 db 를 만들어 이 파일을 그대로 불러다 쓴다.

/* ═══ ✏️ 설정 (바꾸고 싶으면 여기 숫자만) ═══ */
// 이른 시음 기준 일째: 이 날수보다 일찍 마신 한 잔은 흐리게 + "이른 시음" 배지 (구간 이름은 roasts.js ROAST_LEVELS 와 같아야 함)
const EARLY_DAYS={'아주 라이트':14,'라이트':10,'미디엄':7,'미디엄 다크':5,'다크':3};
// 옛 기록(DTR 없이 직접 고른 옛 이름) → 새 구간 이름
const OLD_LEVEL_MAP={'울트라 라이트':'아주 라이트','라이트-미디엄':'미디엄','미디엄-다크':'미디엄 다크'};

/* ═══ 1. 배전 구간 · DTR · 손실 한 줄 ═══ */
function alRoastDtr(r){
  if(!r)return null;
  let d=null;
  try{if(typeof roastDTRValue==='function')d=roastDTRValue(r);}catch(e){}
  if(d==null||isNaN(d)){const p=parseFloat(r.dtr_pct);d=p>0?p:null;}
  return d;
}
function roastZone(r){   // 구간 이름 (DTR 로 그때그때 계산, DTR 이 없으면 저장된 이름)
  const d=alRoastDtr(r);
  if(d!=null&&typeof dtrToLevel==='function'){const z=dtrToLevel(d);if(z)return z;}
  const s=(r&&r.roast_level)||'';return OLD_LEVEL_MAP[s]||s;
}
function roastDtrUncertain(r){return !!(r&&(r.false_pop||r.weak_pop||(r.false_pop_times&&r.false_pop_times.length)));}
function alEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function alMD(d){if(!d)return '';const p=String(d).split('-');return p.length===3?(+p[1])+'/'+(+p[2]):String(d);}
function alNum(v){return String(+(+v).toFixed(1));}
function alLoss(r){   // 손실률 {v,bad}  (정전기로 무게가 부정확한 옛 기록은 ⚠)
  if(!r)return null;let v=r.loss_pct;
  if(!v&&r.input_g&&r.output_g)v=((+r.input_g-+r.output_g)/+r.input_g*100).toFixed(1);
  return v&&!isNaN(+v)?{v:alNum(v),bad:!!r.weight_unreliable}:null;
}
/* ═══ 통일 표기 규칙 (2026-12-02) — 원두가 나오는 모든 화면이 같은 순서·모양을 씀 ═══
   · 날짜: 설명 없이 적힌 날짜 = 로스팅 날짜 ("11/7", "로스팅"이라는 말 안 붙임). 그 밖의 날짜는 꼭 설명: "구매 11/9" "냉동 12/2" "12/2 마신 잔"
   · 산 원두 이름 줄: [로스터리 칩] 원두 이름 11/7 / 내 로스팅 이름 줄: 원두 이름 11/4 · 3번 (칩이 없는 것 자체가 내 로스팅)
   · 내 로스팅 정보 줄(고정 순서): 구간(색 글씨) · 모드 2 · DTR 12% · 손실 11.3%  ← roastInfoHtml / roastInfoTxt 하나만 씀
   · 구간 글자: '아주 라이트'는 화면 글자만 '라이트'(zoneDisp), 색은 원래 구간 색(연두) 그대로. 내부 값·계산은 두 단계 그대로 */
function zoneDisp(z){return z==='아주 라이트'?'라이트':(z||'');}
function zoneHtml(z){if(!z)return '';const lc=typeof levelColor==='function'?levelColor(z):'inherit';return `<b class="zn" style="color:${lc}">${alEsc(zoneDisp(z))}</b>`;}
function roastModeTxt(r){return r&&r.mode?'모드 '+r.mode:'';}
/* 한 군데에서 만드는 정보 줄. p = {zone, mode, dtr(숫자), unc(DTR 불확실), L({v,bad})} — 기록이 지워진 스냅샷도 같은 모양으로 */
function roastInfoPartsHtml(p,opt){
  const o=Object.assign({zone:true},opt||{}),out=[];
  if(o.zone&&p.zone)out.push(zoneHtml(p.zone));
  if(p.mode)out.push('모드 '+alEsc(p.mode));
  if(p.dtr!=null&&p.dtr!=='')out.push(`DTR ${alNum(p.dtr)}%`+(p.unc?' <small class="dtr-unc">DTR 불확실</small>':''));
  if(p.L)out.push(`<span class="lossv${p.L.bad?' bad':''}">손실 ${p.L.v}%${p.L.bad?'⚠':''}</span>`);
  return out.join(' · ');
}
function roastInfoPartsTxt(p,opt){
  const o=Object.assign({zone:true},opt||{}),out=[];
  if(o.zone&&p.zone)out.push(zoneDisp(p.zone));
  if(p.mode)out.push('모드 '+p.mode);
  if(p.dtr!=null&&p.dtr!=='')out.push(`DTR ${alNum(p.dtr)}%`+(p.unc?'(불확실)':''));
  if(p.L)out.push(`손실 ${p.L.v}%${p.L.bad?'⚠':''}`);
  return out.join(' · ');
}
function roastInfoOf(r){return r?{zone:roastZone(r),mode:r.mode||'',dtr:alRoastDtr(r),unc:roastDtrUncertain(r),L:alLoss(r)}:{};}
function roastInfoHtml(r,opt){return r?roastInfoPartsHtml(roastInfoOf(r),opt):'';}
function roastInfoTxt(r,opt){return r?roastInfoPartsTxt(roastInfoOf(r),opt):'';}
function roastDescHtml(r,withZone){return roastInfoHtml(r,{zone:withZone!==false});}   // 옛 이름 (모드까지 한 줄에 같이 나옴)
function roastDescTxt(r){return roastInfoTxt(r);}

/* ═══ 2. 일째 ═══ */
function alToday(){try{return typeof today==='function'?today():new Date().toISOString().slice(0,10);}catch(e){return new Date().toISOString().slice(0,10);}}
function alDays(a,b){
  if(!a||!b)return null;const p=s=>{const [y,m,d]=String(s).split('-').map(Number);return Date.UTC(y,m-1,d);};
  const v=Math.round((p(b)-p(a))/86400000);return isNaN(v)?null:v;
}
/* 오늘 몇 일째인지. 냉동한 배치는 냉동한 날 일째에서 멈춤. {n, frozen} */
function roastAge(x,onDate){   // x: 로스팅 기록 또는 산 원두 (roast_date | date, frozen)
  if(!x)return null;
  const rd=x.roast_date||x.date;if(!rd)return null;
  let end=onDate||alToday(),fz=false;
  if(x.frozen&&x.frozen<end){end=x.frozen;fz=true;}
  const n=alDays(rd,end);return n==null||n<0?null:{n,frozen:fz};
}
function ageTxt(x){const a=roastAge(x);return a?(a.frozen?`🧊 ${a.n}일째에 멈춤`:`오늘 ${a.n}일째`):'';}
function ageHtml(x){const t=ageTxt(x);return t?`<span class="age-chip${roastAge(x).frozen?' frz':''}">${alEsc(t)}</span>`:'';}

/* ═══ 3. 이른 시음 ═══ */
function cupRoast(c){const s=(c&&c.bean_info)||{};return s.roast_id&&typeof db!=='undefined'?(db.roasts||[]).find(r=>r.id===s.roast_id):null;}
function cupEarly(c){   // 이른 시음이면 true (rest_ok 가 있으면 그게 우선, 없으면 구간 기준 일째)
  if(!c||c.degas_days==null||c.degas_days==='')return false;
  if(c.rest_ok==='ok')return false;
  if(c.rest_ok==='less')return true;
  const r=cupRoast(c);if(!r)return false;
  const lim=EARLY_DAYS[roastZone(r)];
  return lim!=null&&+c.degas_days<lim;
}
function earlyBadge(c){return cupEarly(c)?'<span class="early-bdg">이른 시음</span>':'';}
function cupDrunkTxt(c){return c&&c.degas_days!=null&&c.degas_days!==''?`${c.degas_days}일째에 마심`:'';}

/* ═══ 4. 별칭 ═══ */
const AL_ORIGIN={'에티오피아':'에티','케냐':'케냐','콜롬비아':'콜롬','과테말라':'과테','파나마':'파나마','페루':'페루','코스타리카':'코스타','온두라스':'온두','에콰도르':'에콰'};
const AL_ORIGINS=['에티오피아','케냐','콜롬비아','과테말라','파나마','페루','코스타리카','온두라스','에콰도르','브라질','르완다','부룬디','탄자니아','우간다','예멘','인도네시아','엘살바도르','니카라과','볼리비아','멕시코','중국','인도','태국','베트남','자메이카','하와이','도미니카','쿠바','리베리아'];
// 이름에서 뺄 말들 (지역·스테이션·농장, 품종, 가공, 대회·등급, 랏·연도)
const AL_REGION=new Set(['예가체프','시다모','시다마','구지','게뎁','와테','나리뇨','우일라','안티구아','키리냐가','니에리','무랑가','보케테','치리키','알로','메인스테이션','바샤','베켈레','페카두','아가','고로','함벨라','아르베고나','하마','헤일룸','사사라','리무','짐마','하라','예가','카파','윈튼','칼라카','추알락','밀키웨이']);
const AL_FARM=new Set(['엘인헤르또','인헤르또','파라이소','핀카','베르헬','노갈레스','세로아술','엘리다']);
const AL_VARIETY=new Set(['게이샤','게샤','카투라','카투아이','버본','부르봉','핑크버본','핑크','티피카','마라고지페','sl28','sl34','sl-28','sl-34','루이루11','루이루','pacamara','geisha','bourbon','시드라','sidra','우슈','웨라','다양종']);
const AL_PROC=new Set(['워시드','washed','fully','풀리','내추럴','natural','허니','블랙허니','레드허니','옐로허니','클래식허니','화이트허니','honey','black','red','yellow','white','classic','무산소','더블','발효','더블발효','연장발효','연장','3단','슬로우드라이','써멀쇼크','세미워시드','semi','디카페인','프리미엄','유산소+무산소','유산소','저산소','asd','anaerobic','double','fermentation','thermal','shock','cascada','카스카다','슬로우','드라이','&','+']);
const AL_CONTEST=/^(AFCA|TOH|COE|레지오날|내셔널|national|regional|project|프로젝트|옥션랏|옥션|auction|\d+위|#\S*|lot\S*|lote|랏|\d{3,4}m?|20\d\d|\d{4,}|[A-Z]{1,2}-?\d+|no\.?\d*|\d+kg)$/i;
const AL_GRADE=/^(AAA|AA|AB|PB|TOP|G[1-5])$/i;
const AL_LATIN_KO={'kwami':'콰미'};
const AL_ARTICLE=new Set(['엘','라','로스','레스','델','라스']);
const AL_JOIN=new Set(['산타','산','벤사','산토','산후안','리치']);

function alStrip(s){return String(s||'').replace(/\([^)]*\)|\[[^\]]*\]/g,' ').replace(/[,·]/g,' ');}
function alOriginOf(x,toks){   // 원산지 (필드가 우선, 없으면 이름 앞부분)
  let o=x.origin||'';
  if(!o)for(const t of toks)if(AL_ORIGINS.includes(t)){o=t;break;}
  return o;
}
function alProcCode(x){
  const t=(String(x.name||'')+' '+String(x.process||'')).toLowerCase().replace(/\s+/g,'');
  const dec=!!x.decaf||/디카페인|decaf/.test(t);
  let c='';
  if(/블랙허니|blackhoney/.test(t))c='BH';
  else if(/레드허니|redhoney/.test(t))c='RH';
  else if(/옐로허니|옐로우허니|yellowhoney/.test(t))c='YH';
  else if(/클래식허니|classichoney/.test(t))c='CH';
  else if(/허니|honey/.test(t))c='H';
  else if(/더블|발효|써멀쇼크|thermal|fermentation|무산소|anaerobic|asd/.test(t)){
    const plain=!/더블|써멀쇼크|thermal|fermentation|asd|\+/.test(t);
    c=plain&&/무산소워시드|anaerobicwashed/.test(t)?'AW':plain&&/무산소내추럴|anaerobicnatural/.test(t)?'AN':'A';
  }
  else if(/세미워시드|semiwashed/.test(t))c='SW';
  else if(/내추럴|natural/.test(t))c='N';
  else if(/워시드|washed/.test(t))c='W';
  return (dec?'D':'')+c;
}
function alIsSample(x){
  const g=parseFloat(x.stock_initial);
  return /샘플/.test(x.name||'')||x.status==='샘플'||(g>0&&g<=150);
}
/* 이름 → {origin(짧게), core, grade} */
function alParse(x,isRb){
  let toks=alStrip(x.name).split(/\s+/).filter(Boolean);
  const rost=String(x.roastery||'').replace(/\s+/g,'');
  const origin=alOriginOf(x,toks);
  toks=toks.filter(t=>t!==origin&&!/^디카페인$/.test(t)&&!(isRb&&rost&&t.replace(/\s+/g,'')===rost));
  let grade='';
  const pass=(strict)=>{
    const out=[];
    for(let t of toks){
      const k=t.toLowerCase();
      if(AL_GRADE.test(t)){if(!grade)grade=t.toUpperCase();continue;}
      if(AL_PROC.has(k)||AL_CONTEST.test(t)||/랏$/.test(t))continue;
      if(strict&&(AL_REGION.has(t)||AL_FARM.has(t)||AL_VARIETY.has(k)))continue;
      if(!strict&&(AL_REGION.has(t)&&!AL_FARM.has(t)&&!AL_VARIETY.has(k)))continue;
      if(/^핀카.+/.test(t)&&t.length>2){out.push(t.slice(2));continue;}   // 핀카레리다 → 레리다
      out.push(t);
    }
    return out;
  };
  const noArt=a=>{const o=a.slice();while(o.length&&AL_ARTICLE.has(o[0]))o.shift();return o;};
  let w=pass(true);
  if(!noArt(w).length){grade='';w=pass(false);}   // 지역·농장·품종을 빼면 남는 게 없을 때만 농장·품종 이름을 씀
  const ko=w.filter(t=>/[가-힣]/.test(t));
  if(ko.length)w=ko;
  else w=w.map(t=>AL_LATIN_KO[t.toLowerCase()]||t);
  // 관사(엘·라·로스…)는 뗌, 산타·벤사 같은 짧은 앞말은 다음 낱말과 붙임
  while(w.length>1&&AL_ARTICLE.has(w[0])){
    if(w[0]==='엘'&&/^라/.test(w[1])){w=[w[0]+w[1]].concat(w.slice(2));break;}   // 엘 라우렐 → 엘라우렐 (사용자 예시. 라우렐만 남으면 관사처럼 보여서)
    w.shift();
  }
  let core=w[0]||'';
  if(w.length>1&&AL_JOIN.has(w[0]))core=w[0]+w[1];
  return {origin,core,grade};
}
function alShortOrigin(o){return o?(AL_ORIGIN[o]||String(o).slice(0,2)):'';}
function alBuild(p,code,sample,gradeToo){
  return [alShortOrigin(p.origin),p.core+(gradeToo?p.grade:'')].filter(Boolean).join('-')+(code?'-'+code:'')+(sample?'-샘플':'');
}
/* 목록 전체에 대해 자동 별칭을 만든다. 같은 이름·가공인데 등급만 다른 게 있으면 등급을 남김. → {id: 별칭} */
function alAutoMap(list,isRb){
  const items=(list||[]).map(x=>{const p=alParse(x,isRb);return {x,p,code:alProcCode(x),sample:isRb?false:alIsSample(x)};});
  const grp={};
  items.forEach(it=>{const k=[it.p.origin,it.p.core,it.code].join('|');(grp[k]=grp[k]||new Set());if(it.p.grade)grp[k].add(it.p.grade);});
  const out={};
  items.forEach(it=>{const k=[it.p.origin,it.p.core,it.code].join('|');out[it.x.id]=alBuild(it.p,it.code,it.sample,grp[k].size>1);});
  return out;
}
let _alCache=null;
function alSig(){
  if(typeof db==='undefined'||!db)return '';
  const f=x=>[x.id,x.name,x.alias||'',x.origin||'',x.process||'',x.decaf?1:0,x.status||'',x.stock_initial||'',x.roastery||''].join('~');
  return (db.beans||[]).map(f).join('|')+'##'+(db.roasted_beans||[]).map(f).join('|');
}
function alMaps(){
  const sig=alSig();if(_alCache&&_alCache.sig===sig)return _alCache;
  const b=alAutoMap((typeof db!=='undefined'&&db&&db.beans)||[],false),r=alAutoMap((typeof db!=='undefined'&&db&&db.roasted_beans)||[],true);
  return _alCache={sig,b,r};
}
function beanAlias(b){   // 생두 별칭 (내가 고친 게 있으면 그대로, 없으면 자동)
  if(!b)return '';
  const s=String(b.alias||'').trim();if(s)return s;
  return alMaps().b[b.id]||alBuild(alParse(b,false),alProcCode(b),alIsSample(b),false);
}
function beanAliasFull(b){return beanAlias(b);}   // 구매차수(1차·2차)는 2026-11-30에 없앰 — 같은 생두는 하나로 합침
function rbAlias(b){
  if(!b)return '';
  const s=String(b.alias||'').trim();if(s)return s;
  return alMaps().r[b.id]||alBuild(alParse(b,true),alProcCode(b),false,false);
}
function roastBean(r){
  if(!r)return null;
  try{if(typeof beanOfRoast==='function')return beanOfRoast(r)||null;}catch(e){}
  return null;
}
function roastAlias(r){   // 로스팅 기록 → 별칭 (생두를 못 찾으면 기록의 생두 이름으로 계산)
  const b=roastBean(r);
  if(b)return beanAliasFull(b);
  if(!r)return '';
  const x={name:r.bean_name||''};return alBuild(alParse(x,false),alProcCode(x),false,false);
}
/* 이름 문자열(옛 스냅샷·계획 등)만 있을 때: 생두 목록에서 같은 이름을 찾아 별칭, 없으면 이름으로 계산 */
function nameAlias(name,beanId){
  if(typeof db!=='undefined'&&db){
    let b=beanId?(db.beans||[]).find(x=>x.id===beanId):null;
    if(!b)b=(db.beans||[]).find(x=>x.name===name);
    if(b)return beanAliasFull(b);
  }
  const x={name:name||''};return alBuild(alParse(x,false),alProcCode(x),false,false);
}
/* 배치 이름 줄: "별칭 M/D · N번" (구간·모드·DTR·손실은 정보 줄 roastInfoHtml) — 배치 번호(#3)는 안 씀. 산 원두: rbNameHtml */
function batchLabel(r){
  if(!r)return '';
  return [roastAlias(r)+(r.date?' '+alMD(r.date):''),r.batch_no?r.batch_no+'번':''].filter(Boolean).join(' · ');
}
function batchLabelHtml(r){return alEsc(batchLabel(r));}
function batchFullTxt(r){const i=roastInfoTxt(r);return batchLabel(r)+(i?' · '+i:'');}   // 한 줄로 써야 하는 곳(선택 목록 등): 이름 줄 + 정보 줄
/* 산 원두 이름 줄: [로스터리 칩] 별칭 M/D */
function rbChipHtml(b){return `<span class="rb-shop">${alEsc((b&&b.roastery)||'구매')}</span>`;}
function rbNameHtml(b){return b?`${rbChipHtml(b)} ${alEsc(rbAlias(b)+(b.roast_date?' '+alMD(b.roast_date):''))}`:'';}
function rbNameTxt(b){return b?((b.roastery||'구매')+' · '+rbAlias(b)+(b.roast_date?' '+alMD(b.roast_date):'')):'';}

/* 빈본 타이머(iframe)로 보내는 생두·로스팅 목록 — 별칭·구간을 미리 계산해서 붙임 (타이머는 따로 계산하지 않음) */
function timerPayload(){
  return {beans:(db.beans||[]).map(b=>({...b,_alias:beanAliasFull(b)})),
    roasts:(db.roasts||[]).map(r=>({...r,_zone:roastZone(r)})),
    levels:typeof ROAST_LEVELS!=='undefined'?ROAST_LEVELS.map(l=>({min:l.min,label:l.label})):[],
    ops:timerOps()};
}

/* 커피 한잔의 '로스팅 의견' → 타이머 시작 화면용 (배치 번호 대신 날짜·모드·손실. 의견만 보여 줌) */
function timerOps(){
  const out=[];
  (db.dailycups||[]).forEach(c=>{
    const op=c.roast_op,id=c.bean_info&&c.bean_info.roast_id;
    if(!op||!id||!(op.dir||(op.why&&op.why.length)))return;
    const r=(db.roasts||[]).find(x=>x.id===id);if(!r)return;
    const L=alLoss(r);
    out.push({bean_id:r.bean_id||'',bean_name:r.bean_name||'',cup:c.date||'',t:c.created_at||0,rdate:alMD(r.date),mode:r.mode||'',loss:L?L.v:'',dir:op.dir||'',lv:op.lv||'',why:(op.why||[]).slice(),less:c.rest_ok==='less'});
  });
  return out.sort((a,b)=>a.cup<b.cup?1:a.cup>b.cup?-1:b.t-a.t);
}
