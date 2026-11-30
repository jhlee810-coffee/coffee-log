// slim.js — Sheets 한 칸(5만 자)에 올라가는 "클라우드용 얇은 사본" 만들기/되돌리기 (2026-11-30)
//
// 앱 안(메모리·localStorage)의 db 는 예전과 똑같이 "꽉 찬" 모양이고, Sheets 로 보낼 때만 slimDB(db) 로 얇게 만든다.
// Sheets 에서 받을 때는 fatDB(얇은 것) 로 같은 모양으로 되돌린다. 그래서 화면 코드는 하나도 안 바뀐다.
//
// 얇게 만드는 규칙 — 전부 "다시 계산했을 때 저장된 값과 똑같을 때만" 뺀다 (다르면 그대로 둠 → 잃는 값 없음):
//  ① roasts      : pop_elapsed · total_time · roast_level · loss_pct · dtr_pct(시간 계산분) · dtr_target(=dtr_pct) · bean_name · shop
//  ② dailycups   : bean_info 의 bean · roast_date · mode · dtr · loss · batch_no · bean_id · decaf  (roast_id 로 로스팅 기록이 있을 때만)
//  ③ easycups    : A/B/C 칸의 bean · roast_date · mode · dtr · loss · batch (roast_id 가 있을 때만), 줄글 summary
//  ④ 빈 값       : '' · null · false · [] · {} 인 칸 (한 가지 빈 값뿐인 칸만, 되돌릴 때 같은 빈 값으로 채움)
//  ⑤ 계획        : 계획 칸의 bean_name (bean_id 로 찾을 수 있을 때)
//  ⑥ 보관 기록   : archive.js 가 읽어 온 보관 기록(_arch)은 클라우드 사본에 안 넣음
// PC 에서 Sheets 를 읽을 땐 tools/read_db.js 가 같은 코드를 써서 꽉 찬 모양으로 되돌려 준다.

const SLIM_V=1;
const SL_COLL=['beans','roasts','dailycups','roasted_beans','easycups'];
// 빼면 안 되는(비어 있어도 의미가 있는) 칸은 없지만, 아래 칸은 "계산해서 같을 때만" 빼므로 빈 값 규칙에서 제외
const SL_DERIVED={roasts:['pop_elapsed','total_time','roast_level','loss_pct','dtr_pct','dtr_target','bean_name','shop']};

function slEmpty(v){return v===''||v==null||v===false||(Array.isArray(v)&&!v.length)||(v&&typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).length);}
function slClone(o){return JSON.parse(JSON.stringify(o));}
function slStr(v){return v==null?'':String(v);}

/* ── 로스팅 기록에서 다시 계산하는 값들 (앱 코드와 같은 식) ── */
function slBeanMap(db){const m={};(db.beans||[]).forEach(b=>m[b.id]=b);return m;}
function slRoastDtrStr(r){   // 시간으로 계산한 DTR 문자열 (저장 규칙: 소수 1자리, 끝의 .0 은 뺌)
  const v=roastDTRValue({...r,dtr_pct:''});return v==null?'':String(+v.toFixed(1));
}
function slLoss(r){const i=parseFloat(r.input_g),o=parseFloat(r.output_g);return i>0&&o>0?((i-o)/i*100).toFixed(1):'';}
function slLossNoRound(r){return r.loss_pct||(r.input_g&&r.output_g?((+r.input_g-+r.output_g)/+r.input_g*100).toFixed(1):'');}
function slDcDTR(r){   // dailycup.js dcRoastDTR 와 같음
  let dtr=r.dtr_pct;
  if(!dtr&&r.pop_time&&r.eject_time&&r.mode){
    const ae=BINBON_MODES[+r.mode];
    if(ae){const ps=toSec(r.pop_time),es=toSec(r.eject_time);if(ps>es&&(ae-es)>0)dtr=((ps-es)/(ae-es)*100).toFixed(1);}
  }
  return dtr?String(+(+dtr).toFixed(1)):'';
}
function slDcLoss(r){   // dailycup.js dcRoastLoss 와 같음
  if(r.loss_pct)return String(r.loss_pct);
  if(r.input_g&&r.output_g)return ((+r.input_g - +r.output_g)/+r.input_g*100).toFixed(1);
  return '';
}
/* 커피 한 잔 bean_info 에서 로스팅 기록으로 다시 알 수 있는 값들 (dailycup.js dcSnapFromRoast 와 같은 값) */
function slCupDerived(r,bean){
  return {bean_id:bean?bean.id:'',decaf:!!(bean&&bean.decaf),bean:r.bean_name||'',roast_date:r.date||'',mode:r.mode?String(r.mode):'',
    dtr:slDcDTR(r),loss:slDcLoss(r),batch_no:r.batch_no||''};
}
const SL_CUP_KEYS=['bean_id','decaf','bean','roast_date','mode','dtr','loss','batch_no'];
/* 쉬운 커핑 칸 (easycup.js 의 snap 값): bean · roast_date · mode · dtr · loss · batch(숫자) */
function slEcDerived(r,cntMap){
  return {bean:r.bean_name||'',roast_date:r.date||'',mode:r.mode?String(r.mode):'',dtr:slDcDTR(r),loss:slDcLoss(r),batch:+r.batch_no||cntMap[r.id]||''};
}
const SL_EC_KEYS=['bean','roast_date','mode','dtr','loss','batch'];
function slBatchCnt(db){const m={},cnt={};(db.roasts||[]).forEach(r=>{cnt[r.date]=(cnt[r.date]||0)+1;m[r.id]=+r.batch_no||cnt[r.date];});return m;}

/* ═══ 얇게 ═══ */
function slimDB(db,opt){
  opt=opt||{};
  const on=k=>!opt.only||opt.only.includes(k);
  const out={};
  Object.keys(db).forEach(k=>{if(!SL_COLL.includes(k))out[k]=db[k];});
  const bm=slBeanMap(db),rm={};(db.roasts||[]).forEach(r=>rm[r.id]=r);
  const cnt=slBatchCnt(db);
  const arch=r=>r&&r._arch;
  // 빈 값 규칙: 칸마다 "빈 값이 한 가지뿐"인 칸만 뺄 수 있음 → 먼저 모아서 판단
  const defs={};
  if(on('empty')){
    SL_COLL.forEach(c=>{
      const seen={};
      (db[c]||[]).forEach(rec=>{if(arch(rec))return;Object.keys(rec).forEach(k=>{
        if((SL_DERIVED[c]||[]).includes(k))return;
        const v=rec[k];if(slEmpty(v))(seen[k]=seen[k]||new Set()).add(JSON.stringify(v));});});
      defs[c]={};Object.keys(seen).forEach(k=>{if(seen[k].size===1)defs[c][k]=JSON.parse([...seen[k]][0]);});
    });
  }
  const emptyDrop=(c,rec)=>{Object.keys(defs[c]||{}).forEach(k=>{if(k in rec&&JSON.stringify(rec[k])===JSON.stringify(defs[c][k]))delete rec[k];});};
  SL_COLL.forEach(c=>{
    if(!(c in db))return;
    const list=[];
    (db[c]||[]).forEach(src=>{
      if(arch(src))return;
      const rec=slClone(src);
      if(c==='roasts'&&on('roasts')){
        const t=roastTimes(src);
        if(rec.pop_elapsed===t.pop_elapsed)delete rec.pop_elapsed;
        if(rec.total_time===t.total_time)delete rec.total_time;
        const dv=roastDTRValue(src);
        if(rec.roast_level&&dv!=null&&dtrToLevel(dv)===rec.roast_level)delete rec.roast_level;
        if(rec.loss_pct===slLoss(src)&&slLoss(src)!=='')delete rec.loss_pct;
        if(rec.dtr_source==='time'&&rec.dtr_pct&&rec.dtr_pct===slRoastDtrStr(src))delete rec.dtr_pct;
        if(rec.dtr_source==='target'&&rec.dtr_target&&rec.dtr_target===rec.dtr_pct)delete rec.dtr_target;
        const b=src.bean_id?bm[src.bean_id]:null;
        if(b&&rec.bean_name===b.name)delete rec.bean_name;
        if(b&&rec.shop&&rec.shop===b.shop)delete rec.shop;
      }
      if(c==='dailycups'&&on('cups')){
        const bi=rec.bean_info,r=bi&&bi.roast_id?rm[bi.roast_id]:null;
        if(r){const dv=slCupDerived(r,r.bean_id?bm[r.bean_id]:null);
          SL_CUP_KEYS.forEach(k=>{if(k in bi&&slStr(bi[k])===slStr(dv[k])&&slStr(dv[k])!==''&&bi[k]!==false)delete bi[k];
            else if(k in bi&&slEmpty(bi[k])&&slEmpty(dv[k]))delete bi[k];});
          // decaf: true 로 저장돼 있고 생두도 디카페인이면 뺌
          if(bi.decaf===true&&dv.decaf===true)delete bi.decaf;}
      }
      if(c==='easycups'&&on('cups')){
        ['A','B','C'].forEach(k=>{
          const s=rec[k],r=s&&s.roast_id?rm[s.roast_id]:null;
          if(!r)return;const dv=slEcDerived(r,cnt);
          SL_EC_KEYS.forEach(f=>{if(f in s&&slStr(s[f])===slStr(dv[f])&&slStr(dv[f])!=='')delete s[f];});
        });
        delete rec.summary;
      }
      if(on('empty'))emptyDrop(c,rec);
      list.push(rec);
    });
    out[c]=list;
  });
  // 계획: bean_id 로 생두를 찾을 수 있으면 bean_name 뺌
  if(on('plans')&&db.roast_plans){
    const rp=slClone(db.roast_plans);
    Object.values(rp).forEach(p=>(p.items||[]).forEach(it=>{const b=it.bean_id?bm[it.bean_id]:null;if(b&&it.bean_name===b.name)delete it.bean_name;
      if(it.orig){const ob=it.orig.bean_id?bm[it.orig.bean_id]:null;if(ob&&it.orig.bean_name===ob.name)delete it.orig.bean_name;}}));
    out.roast_plans=rp;
  }
  out._slim=SLIM_V;
  out._def=defs;
  return out;
}

/* ═══ 꽉 차게 (제자리에서 되돌림) ═══ */
function fatDB(sl){
  if(!sl||!sl._slim)return sl;
  const defs=sl._def||{};
  SL_COLL.forEach(c=>{(sl[c]||[]).forEach(rec=>{Object.keys(defs[c]||{}).forEach(k=>{if(!(k in rec))rec[k]=slClone(defs[c][k]);});});});
  const bm=slBeanMap(sl),rm={};(sl.roasts||[]).forEach(r=>rm[r.id]=r);
  (sl.roasts||[]).forEach(r=>{
    const b=r.bean_id?bm[r.bean_id]:null;
    // 칸이 아예 없을 때(= 계산해서 같아서 뺀 것)만 다시 채움. 빈 글자로 저장돼 있던 칸은 그대로 둠
    if(b){if(!('bean_name' in r))r.bean_name=b.name;if(!('shop' in r)&&b.shop)r.shop=b.shop;}
    if(r.dtr_source==='time'&&!('dtr_pct' in r)){const v=slRoastDtrStr(r);if(v)r.dtr_pct=v;}
    if(r.dtr_source==='target'&&!('dtr_target' in r)&&r.dtr_pct)r.dtr_target=r.dtr_pct;
    const t=roastTimes(r);
    if(!('pop_elapsed' in r)&&t.pop_elapsed)r.pop_elapsed=t.pop_elapsed;
    if(!('total_time' in r)&&t.total_time)r.total_time=t.total_time;
    if(!('loss_pct' in r)){const l=slLoss(r);if(l!=='')r.loss_pct=l;}
    if(!('roast_level' in r)){const dv=roastDTRValue(r);if(dv!=null)r.roast_level=dtrToLevel(dv);}
  });
  const cnt=slBatchCnt(sl);
  (sl.dailycups||[]).forEach(c=>{
    const bi=c.bean_info,r=bi&&bi.roast_id?rm[bi.roast_id]:null;
    if(!r)return;const dv=slCupDerived(r,r.bean_id?bm[r.bean_id]:null);
    SL_CUP_KEYS.forEach(k=>{if(!(k in bi)&&!slEmpty(dv[k]))bi[k]=dv[k];});
  });
  (sl.easycups||[]).forEach(e=>{
    ['A','B','C'].forEach(k=>{const s=e[k],r=s&&s.roast_id?rm[s.roast_id]:null;if(!r)return;const dv=slEcDerived(r,cnt);
      SL_EC_KEYS.forEach(f=>{if(!(f in s)&&!slEmpty(dv[f]))s[f]=dv[f];});});
    if(typeof ecSummary==='function'&&e.summary==null){try{e.summary=ecSummary(e);}catch(x){}}
  });
  if(sl.roast_plans)Object.values(sl.roast_plans).forEach(p=>(p.items||[]).forEach(it=>{const b=it.bean_id?bm[it.bean_id]:null;if(b&&it.bean_name==null)it.bean_name=b.name;
    if(it.orig){const ob=it.orig.bean_id?bm[it.orig.bean_id]:null;if(ob&&it.orig.bean_name==null)it.orig.bean_name=ob.name;}}));
  delete sl._slim;delete sl._def;
  return sl;
}

/* ═══ 한글 13비트 문자 인코딩 (2026-11-30) ═══
   Sheets 한 칸은 "글자 수" 5만 자까지. 압축한 바이트를 base64(글자 하나에 6비트)로 넣으면 글자가 많이 드는데,
   한글 음절(U+AC00~, 11,172자 중 8,192개 사용)에는 글자 하나에 13비트를 담을 수 있어 글자 수가 절반 아래로 줄어든다. */
function han13Encode(u8){
  const out=[];let acc=0,bits=0;
  for(let i=0;i<u8.length;i++){
    acc=(acc<<8)|u8[i];bits+=8;
    while(bits>=13){bits-=13;out.push(0xAC00+((acc>>bits)&8191));acc&=(1<<bits)-1;}
  }
  if(bits>0)out.push(0xAC00+((acc<<(13-bits))&8191));
  let s='';for(let i=0;i<out.length;i+=0x4000)s+=String.fromCharCode.apply(null,out.slice(i,i+0x4000));
  return s;
}
function han13Decode(s,n){
  const out=new Uint8Array(n);let acc=0,bits=0,k=0;
  for(let i=0;i<s.length&&k<n;i++){
    const v=s.charCodeAt(i)-0xAC00;if(v<0||v>8191)throw new Error('han13: 잘못된 글자');
    acc=(acc<<13)|v;bits+=13;
    while(bits>=8&&k<n){bits-=8;out[k++]=(acc>>bits)&255;acc&=(1<<bits)-1;}
  }
  if(k!==n)throw new Error('han13: 길이가 안 맞음');
  return out;
}

/* ═══ 같은지 비교 (얇게 → 되돌린 것이 원래 것과 같은지) — 빈 값끼리는 같다고 봄. 다른 곳 목록을 돌려줌 ═══ */
function slCompare(a,b,skip){
  const diffs=[],isE=v=>v===''||v==null||v===false||(Array.isArray(v)&&!v.length)||(v&&typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).length);
  const go=(x,y,p)=>{
    if(x&&typeof x==='object'){for(const k of Object.keys(x)){if(['_slim','_def'].includes(k)||(skip&&skip.includes(k)))continue;go(x[k],y==null?undefined:y[k],p+'.'+k);}}
    else if(x!==y&&!(isE(x)&&isE(y)))diffs.push(p+': '+JSON.stringify(x)+' → '+JSON.stringify(y));
  };
  go(a,b,'db');
  return diffs;
}
