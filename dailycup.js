// dailycup.js — 오늘의 한 잔 (매일 마신 커피 간단 평가) · 2026-11-05
// 저장: db.dailycups (기존 항목과 분리된 새 배열, Google Sheets 동기화 포함 → PC에서 Claude가 읽어 분석 가능)
//
// ════════════════════════════════════════════════════════════════
//  ✏️ 바꾸고 싶으면 여기만 고치면 됨 (태그 · 선택지 · 힌트 문구)
// ════════════════════════════════════════════════════════════════
// 좋았던 점: 단맛·산미·향은 따로 고르므로 겹치는 것(향 또렷·꽃향·과일향·달다·상큼한 산미)은 뺌 (2026-11-06)
const DC_GOOD_TAGS=['깔끔','부드러움','달다','뒷맛 길다','식어도 맛있음'];   // 질감·인상. '초콜릿·견과'는 향 종류 '고소'로 대체(옛 기록 값은 그대로 보임) 2026-11-14
const DC_AROMA_LEVEL=['없음','스침','또렷','강함'];     // 향 세기 (하나만) — 기존 '향 남/안 남' 대체
const DC_AROMA_TYPES=['시트러스','핵과','베리','꽃','단향(카라멜·바닐라)','고소','차','채소·허브'];   // 향 종류 (여러 개). 예전 기록의 '과일'은 지우지 않고 그대로 보존·표시 (2026-12-01)
const DC_AROMA_WHERE=['원두(분쇄)','서버·잔','첫 모금','식은 뒤 코 안쪽'];   // 향 느낀 곳 (여러 개) → aroma_where
const DC_ISSUES=['문제 없음','풋내','떫음','목마름','탄향·연기','발효취','향 약함'];   // 문제 (여러 개, '문제 없음'과는 함께 못 고름)
const DC_ISSUE_OLD={'풋내':'풋내·곡물 냄새','탄향·연기':'탄맛·스모키','발효취':'발효취·술 냄새'};
/* 옛 bad 태그 + 새 issues를 합쳐 힌트 규칙(DC_HINTS)이 둘 다 보게 함 */
function dcBadAll(r){return [...(r.bad||[]),...(r.issues||[]).filter(x=>x!=='문제 없음').map(x=>DC_ISSUE_OLD[x]||x)];}
function dcAromaTxt(r){const a=[r.aroma_level,...(r.aroma_types||[])].filter(Boolean);return a.length?'향 '+a.join('·'):'';}
const DC_ACIDITY=['밝고 좋은 산미','부드럽고 좋은 산미','무거운 산미','신맛이 강해서 별로','날카롭고 뾰족한 산미','산미 거의 없음'];   // 하나만
const DC_AROMA=['향 안 남','향 남','좋은 향 또렷','★ 컵노트가 확 느껴짐'];                                  // 하나만
const DC_AROMA_NOTES='★ 컵노트가 확 느껴짐';   // 이걸 고르면 원두 컵노트 칩이 뜸
/* ═══ 2026-12-01 판별용 입력 (문제 세기 · 추출 느낌 · 로스팅 의견) ═══ */
const DC_LV={light:'살짝',strong:'분명'};                              // 문제·추출 세기 → issue_level / extraction.lv
const DC_EXTRACT=[{v:'under',l:'과소'},{v:'ok',l:'적당'},{v:'over',l:'과다'}];   // extraction.v
const DC_ROP_DIR=[{v:'more',l:'더 볶기'},{v:'good',l:'지금이 좋음'},{v:'less',l:'덜 볶기'}];   // roast_op.dir
const DC_ROP_LV={light:'살짝',strong:'많이'};                          // roast_op.lv
const DC_ROP_WHY=['언더 의심','단맛 부족','향 부족','탄향'];            // roast_op.why (여러 개)
/* 추천 별점 무게표 — 여기만 고치면 됨. 결과 = base + 아래 항목 합계를 1~5로 자름 (stars_auto 로 따로 저장, stars 는 내가 고른 값).
   로스팅 의견은 점수에 넣지 않음. 고른 항목이 하나도 없으면 추천 없음. */
const DC_STAR_W={
  base:3,
  sweetMid:3, sweetPer:0.5,                                           // 단맛: (단맛 − 3) × 0.5
  aromaLevel:{'없음':-0.5,'스침':0,'또렷':0.3,'강함':0.5},
  acidity:{'밝고 좋은 산미':0.3,'부드럽고 좋은 산미':0.3,'무거운 산미':-0.2,'신맛이 강해서 별로':-0.5,'날카롭고 뾰족한 산미':-0.3,'산미 거의 없음':-0.2},
  goodEach:0.15, goodMax:0.5,                                         // 질감·인상 칩 하나당, 합계 상한
  cool:{'더 좋아짐':0.3,'단맛 올라옴':0.2,'향 또렷해짐':0.2,'나빠짐':-0.4,'신맛 강해짐':-0.2,'비슷함':0},
  issue:{light:-0.3,strong:-0.7},                                     // 문제 하나당
  extract:{light:-0.2,strong:-0.5},                                   // 추출 과소·과다
  min:1, max:5
};
const DC_COOL=['더 좋아짐','비슷함','나빠짐','단맛 올라옴','신맛 강해짐','향 또렷해짐'];                     // 식었을 때 (여러 개)
const DC_BLOOM=['30초','45초','1분','1분 30초'];
const DC_DILUTE=['0','10','20','30','40'];
const DC_TIMES=['2:30','3:00','3:30','4:00','4:30'];
const DC_WATERS=['백산수10+딥스골드1','백산수','평창수'];   // 물 칩 (2026-11-17)
// 물 온도: 직접 쓰지 않고 고르기 (2026-11-12). 92도가 가장 많이 씀 → 처음 값(지난 기록이 없을 때)
const DC_TEMPS=['84','85','86','87','88','89','90','91','92','93','94','95','96','97','98'];   // 일반 추출
const DC_TEMP_COLD=['상온','45','50','75'];                                                      // 저온 추출
const DC_TEMP_DEFAULT='92';
// 화면·목록에 보일 때: 숫자면 92°C, 상온처럼 글자면 그대로
function dcTempLabel(t){t=String(t==null?'':t).trim();if(!t)return '';return /^\d+(\.\d+)?$/.test(t)?t+'°C':t;}
// 레시피 프리셋: 고르면 아래 값이 한 번에 채워짐 (디카페인 원두 자동 전환은 2026-11-28 없앰)
const DC_PRESETS=[
  {name:'펄사 미니 15',dripper:'펄사 미니',grinder:'ZP6',clicks:'75',coffee_g:'15',water_g:'250',dilute_g:'10',temp:'94',bloom:'1분',water:'백산수10+딥스골드1',
   steps:'스위치 닫고 블룸 50g → 1분 오픈 50g → 1:30 50g → 2:00 50g → 2:30 50g (총 250g) · 가수 10g'},
  {name:'펄사 미니 15 디카페인',dripper:'펄사 미니',grinder:'ZP6',clicks:'75',coffee_g:'15',water_g:'250',dilute_g:'10',temp:'90',bloom:'30초',water:'백산수10+딥스골드1',
   steps:'스위치 닫고 블룸 50g → 1분 오픈 50g → 1:30 50g → 2:00 50g → 2:30 50g (총 250g) · 가수 10g'},
  {name:'펄사 미니 20',dripper:'펄사 미니',grinder:'ZP6',clicks:'75',coffee_g:'20',water_g:'300',dilute_g:'50',temp:'94',bloom:'1분',water:'백산수10+딥스골드1',
   steps:'스위치 닫고 블룸 50g → 1분 오픈 50g → 1:30 50g → 2:00 50g → 2:30 50g → 3:00 50g (총 300g) · 가수 50g'},
  {name:'10푸어 코만',dripper:'하리오 네오',grinder:'코만단테 C40',clicks:'40',coffee_g:'20',water_g:'310',dilute_g:'30',temp:'90',bloom:'30초',time:'3:15~3:30',water:'백산수10+딥스골드1',
   filter:'TH2',steps:'블룸 40g → 0:30 60g → 1:00부터 약 15초 간격 센터 푸어 30g×7 (총 310g) → 3:15~3:30 다 떨어질 때까지 · 가수 30g · 하리오 V60도 가능'},
  {name:'10푸어 ZP6',dripper:'하리오 네오',grinder:'ZP6',clicks:'80',coffee_g:'20',water_g:'310',dilute_g:'30',temp:'92',bloom:'30초',time:'3:15~3:30',water:'백산수10+딥스골드1',   // ZP6 분쇄도 8.0 (저장값 80 = 화면 8.0)
   filter:'TH2',steps:'블룸 40g → 0:30 60g → 1:00부터 약 15초 간격 센터 푸어 30g×7 (총 310g) → 3:15~3:30 다 떨어질 때까지 · 가수 30g · 하리오 V60도 가능'},
  {name:'더블블룸',dripper:'하리오 V60',grinder:'ZP6',clicks:'60',coffee_g:'15',water_g:'225',dilute_g:'10',temp:'92',bloom:'30초',time:'2:00~2:30',water:'백산수10+딥스골드1',
   filter:'TH3',steps:'처음 45g 원 그리며 → 0:30 45g → 1:00 135g 강하게 푸어링 (총 225g) → 2:00~2:30에 끝 · 가수 10g'},
  {name:'더가비',dripper:'더가비',grinder:'ZP6',clicks:'55',coffee_g:'12',water_g:'215',dilute_g:'0',temp:'94',bloom:'',time:'3:00',water:'백산수10+딥스골드1',   // ZP6 분쇄도 5.5 (저장값 55 = 화면 5.5)
   filter:'하이플럭스 155',steps:'블룸 없이 처음부터 215g 붓기 → 3:00 추출 종료 (총 215g, 가수 없음)'},
];
const DC_RECIPE_RENAMED={'세이 더블블룸':'더블블룸','SEY 더블블룸':'더블블룸'};   // 옛 이름 → 새 이름 (2026-11-22). 저장된 기록의 레시피 이름도 앱 열 때 바꿈
function dcFixRecipeNames(){
  if(!db)return 0;let n=0;
  const fix=o=>{if(o&&DC_RECIPE_RENAMED[o.recipe]){o.recipe=DC_RECIPE_RENAMED[o.recipe];n++;}};
  (db.dailycups||[]).forEach(r=>fix(r.brew));
  (db.easycups||[]).forEach(r=>{if(r.brews)Object.values(r.brews).forEach(fix);});
  (db.brewlogs||[]).forEach(b=>{if(b&&DC_RECIPE_RENAMED[b.recipe]){b.recipe=DC_RECIPE_RENAMED[b.recipe];n++;}});
  if(n&&typeof saveDB==='function')saveDB();
  return n;
}
const DC_FILTERS=['TH1','TH2','TH3','아바카'];   // 커피 한잔 기록의 필터 칩 (brew.filter 에 저장, 2026-12-01)
const DC_MAIN_RECIPES=['10푸어 ZP6','더블블룸','펄사 미니 15','10푸어 코만'];   // 레시피 칩에 먼저 보일 5개 (나머지는 '기타'). 디카페인 원두는 짝 프리셋으로 자동 전환 (2026-11-17)
const DC_BAD_TAGS=['향 약함','발효취·술 냄새','단맛 없음','밋밋함','떫음','물 같음(얇음)','풋내·곡물 냄새','탄맛·스모키','텁텁함(구운 빵 맛)','오래된 맛(종이·눅눅)'];
/* 단맛 점수 (2026-12-02): 1 / 2 / 2.5 / 3 / 3.5 / 4 / 5 — 소수(2.5, 3.5)는 그대로 저장, 옛 정수 기록은 그대로. 5점은 거의 안 쓰지만 천장 기준으로 남김 */
const DC_SWEET=[{v:1,l:'거의 안 달다'},{v:2,l:'단맛이 약함'},{v:2.5,l:'약하진 않지만 적당하다고 하기엔 부족'},{v:3,l:'적당히 달다'},{v:3.5,l:'3보다 확실히 달지만 정말 달다까진 아님'},{v:4,l:'정말 달달함'},{v:5,l:'인생 커피급'}];
const DC_BALANCE=[
  {v:'sour2',  l:'많이 시다'},
  {v:'sour1',  l:'약간 시다'},
  {v:'good',   l:'딱 좋다'},
  {v:'bitter1',l:'약간 쓰다'},
  {v:'bitter2',l:'많이 쓰다'},
];
const DC_BALANCE_BOTH={v:'both',l:'시고 쓰다 (둘 다)'};
const DC_STRENGTH=[{v:'weak',l:'연하다'},{v:'ok',l:'적당'},{v:'strong',l:'진하다'}];
const DC_DRIPPERS=['하리오 V60','하리오 네오','하리오 알파','펄사 미니','옥소 래피드 브루어','더가비'];
const DC_GRINDERS=[
  {name:'코만단테 C40',min:5,max:50},
  {name:'ZP6',min:5,max:250,scale:10},   // ZP6는 화면에 1/10로 표시 (저장 75 → 7.5)
  {name:'A4Z',min:35,max:350},
];
// 힌트: 최근 7번 기록 중 조건에 맞는 게 3번 이상이면 화면 위에 표시
//   sameBean:true → 같은 생두 안에서 3번 이상일 때 (문구의 {bean}은 생두 이름으로 바뀜)
const DC_HINT_WINDOW=7, DC_HINT_MIN=3;
const DC_HINTS=[
  {id:'under',  match:r=>r.balance==='sour1'||r.balance==='sour2'||dcBadAll(r).includes('물 같음(얇음)'),
   text:'추출이 덜 된 것 같아요. 분쇄도를 조금 곱게, 또는 물 온도를 올려 보세요.'},
  {id:'over',   match:r=>r.balance==='bitter1'||r.balance==='bitter2'||dcBadAll(r).includes('떫음'),
   text:'추출이 너무 된 것 같아요. 분쇄도를 조금 굵게, 또는 물 온도를 내려 보세요.'},
  {id:'channel',match:r=>r.balance==='both',
   text:'물이 고르게 지나가지 않는 것 같아요. 분쇄도보다 물 붓는 방법과 원두 층을 고르게 펴는 걸 먼저 확인해 보세요.'},
  {id:'weak',   match:r=>r.strength==='weak',   text:'원두 양을 조금 늘리거나 물을 줄여 보세요.'},
  {id:'strong', match:r=>r.strength==='strong', text:'원두 양을 조금 줄이거나 물을 늘려 보세요.'},
  {id:'underroast',sameBean:true,match:r=>dcBadAll(r).includes('풋내·곡물 냄새'),
   text:'{bean}은(는) 덜 볶였을 수 있어요. DTR을 올리거나 다른 모드를 시도해 보세요.'},
  {id:'overroast', sameBean:true,match:r=>dcBadAll(r).includes('탄맛·스모키')||dcBadAll(r).includes('텁텁함(구운 빵 맛)'),
   text:'{bean}은(는) 너무 볶였을 수 있어요. DTR을 낮춰 보세요.'},
  {id:'ferment',   sameBean:true,match:r=>dcBadAll(r).includes('발효취·술 냄새'),
   text:'{bean}은(는) 숙성을 며칠 더 해 보세요.'},
  {id:'stale',  match:r=>dcBadAll(r).includes('오래된 맛(종이·눅눅)'),
   text:'원두 보관 상태를 확인해 보세요(밀봉, 소분 냉동).'},
];
// ════════════════════════════════════════════════════════════════

const DC_HINT_CLOSED_KEY='dailyCupHintClosed';  // 닫은 힌트 (이 기기 화면 상태만)
let _dc=null;          // 작성 중인 기록
let _dcTab='list';     // 'list' | 'ana'
/* 기록 보기: 기간('week'|'2w'|'all') · 종류('all'|'own'|'rb') · 원산지 칩 · 펼친 줄 / 분석: 기간('30'|'all') · 세로축 · 카테고리 · 손실률 그래프 (2026-12-01 개편, 저장하는 데이터 없음) */
let _dcP='2w', _dcKind='all', _dcOri='', _dcOpen={};
let _dcAP='all', _dcAY='stars', _dcACat='', _dcLY='stars', _dcLOri='all', _dcCatMore=false;
let _dcPickQ='';

/* ── 헬퍼 ── */
function dcList(){if(!Array.isArray(db.dailycups))db.dailycups=[];return db.dailycups;}
function dcEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function dcMD(d){if(!d)return '';const p=d.split('-');return p.length===3?(+p[1])+'/'+(+p[2]):d;}
function dcDays(drink,roast){
  if(!drink||!roast)return null;
  const p=s=>{const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d);};
  const v=Math.round((p(drink)-p(roast))/86400000);return isNaN(v)?null:v;
}
function dcShort(name){
  const w=String(name||'').trim().split(/\s+/);
  const origins=new Set((db.beans||[]).map(b=>b.origin).filter(Boolean));
  if(w.length>1&&origins.has(w[0]))w.shift();
  return w.slice(0,w[1]&&/^(AA|AB|PB|G1|G2)$/i.test(w[1])?2:1).join(' ')||String(name||'');
}
/* 2026-11-30: 이름은 별칭(alias.js)으로 통일. 배치 표기 = "별칭 M/D · N번 · 구간" */
function dcAlias(s){
  if(!s)return '';
  if(s.rb_id){const b=(db.roasted_beans||[]).find(x=>x.id===s.rb_id);return b?rbAlias(b):(s.bean||'');}
  if(s.manual)return s.bean||'';
  if(s.roast_id){const r=(db.roasts||[]).find(x=>x.id===s.roast_id);if(r)return roastAlias(r);}
  return nameAlias(s.bean,s.bean_id);
}
function dcName(s){return dcAlias(s);}
function dcLiveRoast(s){return s&&s.roast_id?(db.roasts||[]).find(x=>x.id===s.roast_id):null;}
/* 통일 표기(2026-12-02): 이름 줄 = 별칭 M/D · N번 (산 원두는 [로스터리 칩] 별칭 M/D), 정보 줄 = 구간 · 모드 2 · DTR 12% · 손실 11.3% (alias.js roastInfo*) */
function dcRoastDateOf(s){const r=dcLiveRoast(s);return (s&&s.roast_date)||(r&&r.date)||'';}
function dcBatchNo(s){const r=dcLiveRoast(s);return (r&&r.batch_no)||(s&&s.roast_id&&s.batch_no)||'';}
function dcSnapInfoParts(s){   // 내 로스팅 스냅샷 → 정보 줄 조각 (기록이 살아 있으면 기록에서, 지워졌으면 스냅샷 값)
  const r=dcLiveRoast(s);if(r)return roastInfoOf(r);
  if(!s||!s.roast_id)return null;
  const d=s.dtr&&!isNaN(+s.dtr)?+s.dtr:null,L=dcLossOfSnap(s);
  return {zone:L&&typeof levelOfLoss==='function'?levelOfLoss(L.v):'',mode:s.mode||'',dtr:d,unc:false,L};
}
function dcSnapInfoHtml(s,opt){const p=dcSnapInfoParts(s);return p?roastInfoPartsHtml(p,opt):'';}
function dcSnapInfoTxt(s,opt){const p=dcSnapInfoParts(s);return p?roastInfoPartsTxt(p,opt):'';}
function dcHeadParts(s){const d=dcRoastDateOf(s),n=dcBatchNo(s);return [d?dcMD(d):'',n?'#'+n:''].filter(Boolean).join(' · ');}   // "11/10 · 3번" (산 원두는 "11/7")
function dcBatchSuffix(s){   // 별칭 뒤에 붙는 말 (한 줄): "11/10 · 3번 · 미디엄 · 모드 2 · DTR 12% · 손실 11.3%"
  const i=dcSnapInfoTxt(s),h=dcHeadParts(s);return [h,i].filter(Boolean).join(' · ');
}
function dcBatchSuffixHtml(s){
  const i=dcSnapInfoHtml(s),h=dcHeadParts(s);return [dcEsc(h),i].filter(Boolean).join(' · ');
}
function dcHeadTxt(s){   // 이름 줄 글자: "에티-합타무-W 11/10 · 3번" / 산 원두 "커피리브레 · 페루-잉카와시-W 11/2"
  if(!s)return '';const h=dcHeadParts(s),nm=dcAlias(s);
  return (s.rb_id&&s.roastery?s.roastery+' · ':'')+nm+(h?' '+h:'');
}
function dcHeadHtml(s,link){   // 이름 줄 HTML: 산 원두는 [로스터리 칩] 이름 11/2, 내 로스팅은 이름 11/10 · 3번
  if(!s)return '';const h=dcHeadParts(s),nm=dcEsc(dcAlias(s));
  const nmH=link&&s.rb_id?bdLink(nm,'rb',s.rb_id):link&&s.roast_id?bdLink(nm,'r',s.roast_id):nm;
  return (s.rb_id?`<span class="rb-shop">${dcEsc(s.roastery||'구매')}</span> `:'')+nmH+(h?' '+dcEsc(h):'');
}
function dcBatchTxt(s){   // 한 줄 전체: 이름 줄 + 정보 줄
  if(!s)return '';const i=dcSnapInfoTxt(s),h=dcHeadTxt(s);return i?h+' · '+i:h;
}
function dcBatchHtml(s){const i=dcSnapInfoHtml(s);return dcHeadHtml(s)+(i?' · '+i:'');}
function dcRoastDTR(r){
  let dtr=r.dtr_pct;
  if(!dtr&&r.pop_time&&r.eject_time&&r.mode){
    const ae=BINBON_MODES[+r.mode];
    if(ae){const ps=toSec(r.pop_time),es=toSec(r.eject_time);if(ps>es&&(ae-es)>0)dtr=((ps-es)/(ae-es)*100).toFixed(1);}
  }
  return dtr?String(+(+dtr).toFixed(1)):'';
}
function dcRoastLoss(r){
  if(r.loss_pct)return String(r.loss_pct);
  if(r.input_g&&r.output_g)return ((+r.input_g - +r.output_g)/+r.input_g*100).toFixed(1);
  return '';
}
/* ── 내가 로스팅한 원두 구별 표기 (2026-11-17): 원두명 · 로스팅 날짜 · 모드-DTR · 손실률. 배치 순서는 화면에 안 보임.
   손실은 11/7 이전 배치(정전기로 무게 부정확, weight_unreliable)면 ⚠ 를 붙이고 흐리게 */
function dcLossOfRoast(r){if(!r)return null;const v=dcRoastLoss(r);return v&&!isNaN(+v)?{v:String(+(+v).toFixed(1)),bad:!!r.weight_unreliable}:null;}
function dcLossOfSnap(s){   // 스냅샷({roast_id,loss}) → 로스팅 기록에서 다시 읽음 (⚠ 판단 때문), 기록이 없으면 스냅샷 값
  if(!s||!s.roast_id)return null;
  const r=(db.roasts||[]).find(x=>x.id===s.roast_id);if(r)return dcLossOfRoast(r);
  return s.loss&&!isNaN(+s.loss)?{v:String(+(+s.loss).toFixed(1)),bad:false}:null;
}
function dcLossHtml(L,short){return L?`<span class="lossv${L.bad?' bad':''}">${short?'':'손실 '}${L.v}%${L.bad?'⚠':''}</span>`:'';}
function dcLossTxt(L,short){return L?(short?'':'손실 ')+L.v+'%'+(L.bad?'⚠':''):'';}
function dcSelMetaHtml(sel){   // 고른 원두 박스 정보 줄 (이름 줄은 dcHeadHtml): 구간 · 모드 2 · DTR 12% · 손실 11.8%
  const own=!!sel.roast_id;
  return [own?dcSnapInfoHtml(sel):(sel.rb_id?'':dcEsc(dcProfile(sel))),
    sel.manual?'직접 입력':'',sel.frozen?'🧊 냉동':''].filter(Boolean).join(' · ');
}
function dcProfile(s){ // "3-12" (구매 원두는 로스터리)
  if(s&&s.rb_id)return s.roastery||'구매';
  if(!s||!s.mode)return '';
  return s.dtr?`${s.mode}-${Math.round(+s.dtr)}`:`${s.mode}번`;
}
function dcBatchKey(s){return s.roast_id?s.roast_id:s.rb_id?`rb:${s.rb_id}`:`m:${s.bean}|${s.roast_date||''}`;}
function dcSnapFromRoast(r){
  const bn=typeof beanOfRoast==='function'?beanOfRoast(r):null;
  return {roast_id:r.id,bean_id:bn?bn.id:'',decaf:!!(bn&&bn.decaf),bean:r.bean_name||'',roast_date:r.date||'',mode:r.mode?String(r.mode):'',
    dtr:dcRoastDTR(r),loss:dcRoastLoss(r),batch_no:r.batch_no||'',frozen:r.frozen||''};
}
function dcStars(n){return '★'.repeat(n||0);}
function dcBeanNotes(sel){ // 고른 원두의 컵노트 (생두/원두 목록)
  if(!sel)return [];
  let txt='';
  if(sel.rb_id){const b=(db.roasted_beans||[]).find(x=>x.id===sel.rb_id);txt=b?b.cup_notes:'';}
  else if(sel.roast_id){const r=db.roasts.find(x=>x.id===sel.roast_id);const b=r?beanOfRoast(r):null;txt=b?b.cup_notes:'';}
  else{const b=db.beans.find(x=>x.name===sel.bean);txt=b?b.cup_notes:'';}
  txt=String(txt||'');
  return [...new Set((/[,·\/]/.test(txt)?txt.split(/[,·\/]/):txt.split(/\s+/)).map(x=>x.trim()).filter(x=>x&&x.length<=12))];
}
function dcBalLabel(v){if(v==='both')return DC_BALANCE_BOTH.l;const x=DC_BALANCE.find(b=>b.v===v);return x?x.l:'';}
function dcStrLabel(v){const x=DC_STRENGTH.find(b=>b.v===v);return x?x.l:'';}
/* 새 필드 짧게 보여 주기 (옛 기록엔 없어도 됨) */
const dcIssLv=(r,i)=>{const l=(r.issue_level||{})[i];return l&&DC_LV[l]?`${i}(${DC_LV[l]})`:i;};
function dcIssList(r){return (r.issues||[]).filter(x=>x!=='문제 없음').map(i=>dcIssLv(r,i));}   // ['떫음(살짝)','풋내']
function dcExtLabel(x){if(!x||!x.v)return '';const o=DC_EXTRACT.find(a=>a.v===x.v);return o?o.l+(x.v!=='ok'&&x.lv&&DC_LV[x.lv]?'('+DC_LV[x.lv]+')':''):'';}
function dcExtTxt(r){const x=r&&r.extraction&&r.extraction.v?r.extraction:null;if(!x)return '';const o=DC_EXTRACT.find(a=>a.v===x.v);return o?'추출 '+o.l+(x.v!=='ok'&&x.lv&&DC_LV[x.lv]?'·'+DC_LV[x.lv]:''):'';}   // "추출 과소·살짝"
function dcWhereTxt(r){return r&&r.aroma_where&&r.aroma_where.length?'향 느낀 곳 '+r.aroma_where.join('·'):'';}
function dcRopTxt(op){   // "로스팅 의견 더 볶기·살짝 · 단맛 부족"
  if(!op||(!op.dir&&!(op.why&&op.why.length)))return '';
  const d=DC_ROP_DIR.find(a=>a.v===op.dir);
  return '로스팅 의견 '+[d?d.l+(op.dir!=='good'&&op.lv&&DC_ROP_LV[op.lv]?'·'+DC_ROP_LV[op.lv]:''):'',(op.why||[]).join(', ')].filter(Boolean).join(' · ');
}
function dcRopHtml(r){   // 디게싱 '덜 됨' 기록의 의견은 흐리게
  const t=dcRopTxt(r&&r.roast_op);if(!t)return '';const less=r.rest_ok==='less';
  return `<div class="dc-rop${less?' dim':''}">🔥 ${dcEsc(t)}${less?' (디게싱 덜 됨)':''}</div>`;
}
function dcSummary(r){
  const s=r.bean_info||{};
  const head=`${dcHeadTxt(s)} · ${dcMD(r.date)} 마신 잔${r.degas_days!=null?` · ${r.degas_days}일째에 마심`:''}`;
  return head+' · '+dcEvalTxt(r);
}
function dcEvalTxt(r){   // 평가 부분만 (★ · 단맛 · 산미 · 향 · 문제 · 식으면 · 추출)
  const parts=[dcStars(r.stars)];
  if(r.sweet)parts.push('단맛'+r.sweet);
  if(r.acidity)parts.push(r.acidity);
  if(r.aroma)parts.push(r.aroma.replace('★ ','')+(r.notes_felt&&r.notes_felt.length?`(${r.notes_felt.join(', ')})`:''));
  if(dcAromaTxt(r))parts.push(dcAromaTxt(r));
  if(dcWhereTxt(r))parts.push(dcWhereTxt(r));
  if(r.balance)parts.push(dcBalLabel(r.balance));
  if(r.strength&&r.strength!=='ok')parts.push(dcStrLabel(r.strength));
  if(r.good&&r.good.length)parts.push(r.good.join(', '));
  if(r.bad&&r.bad.length)parts.push('아쉬움: '+r.bad.join(', '));
  if(r.issues&&r.issues.length)parts.push('문제: '+(r.issues.map(i=>i==='문제 없음'?i:dcIssLv(r,i))).join(', '));
  if(r.cool&&r.cool.length)parts.push('식으면 '+r.cool.join(', '));
  if(dcExtTxt(r))parts.push(dcExtTxt(r));
  return parts.join(' · ');
}
function dcHomeCupHtml(r){   // 홈 '커피 한 잔' 한 잔: [12/2 마신 잔 · 25일째] / 이름 11/7 · #1 / 구간 · 모드 · DTR · 손실 / ★ 평가(강조색) / "한 줄 평가"
  const s=r.bean_info||{},I=dcInfo(r),info=I.kind==='own'?dcSnapInfoHtml(s):'';
  const ev=dcEvalTxt(r),memo=String(r.memo||'').trim();
  return `<div class="dh-cup"><div class="dh-top"><span class="dh-date">${dcEsc(dcMD(r.date))} 마신 잔${r.degas_days!=null?' · '+r.degas_days+'일째':''}</span>${earlyBadge(r)}${r.rest_ok==='less'?' <small class="dc-less">(디게싱 덜 됨)</small>':''}</div>
    <div class="dh-name">${dcHeadHtml(s,true)}</div>${info?`<div class="dh-info">${info}</div>`:''}
    <div class="dh-eval">${dcEsc(ev)}</div>${memo?`<div class="dh-memo">“${dcEsc(memo)}”</div>`:''}</div>`;
}
function dcSortedRecords(){
  return dcList().slice().sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:(b.created_at||0)-(a.created_at||0));
}

/* ── 최근에 마신 평가를 간단히 (원두 고르기 · 고른 원두 아래 · 홈에서 보여 줌) — 2026-11-12 ── */
const DC_ACID_SHORT={'날카롭고 뾰족한 산미':'날카로운 산미','밝고 좋은 산미':'밝은 산미','부드럽고 좋은 산미':'부드러운 산미','무거운 산미':'무거운 산미','신맛이 강해서 별로':'신맛 강함','산미 거의 없음':'산미 없음'};
/* 한 줄 평가: ★4 · 단맛3 · 밝은 산미 · 딱 좋다 · ⚠ 떫음 (n개까지) */
function dcBrief(r,n){
  if(!r)return '';
  const p=['★'+(r.stars||0)];
  if(r.sweet)p.push('단맛'+r.sweet);
  if(r.acidity)p.push(DC_ACID_SHORT[r.acidity]||r.acidity);
  if(dcAromaTxt(r))p.push(dcAromaTxt(r));
  if(dcWhereTxt(r))p.push(dcWhereTxt(r));
  if(r.balance)p.push(dcBalLabel(r.balance));
  if(r.strength&&r.strength!=='ok')p.push(dcStrLabel(r.strength));
  {const pr=[...(r.bad||[]),...dcIssList(r)];if(pr.length)p.push('⚠ '+pr.slice(0,2).join(', '));}
  if(r.cool&&r.cool.length)p.push('식으면 '+r.cool.slice(0,2).join(', '));
  if(dcExtTxt(r))p.push(dcExtTxt(r));
  return p.slice(0,n||p.length).join(' · ');
}
/* 그때 쓴 추출: 레시피 · 그라인더 클릭 · 온도 · 원두g→물g · 불림 */
function dcBrewBrief(b){
  if(!b)return '';
  const g=b.grinder?b.grinder+(b.clicks?' '+dcClickLabel(b.grinder,b.clicks):''):'';
  return [b.recipe||b.dripper,b.filter,g,dcTempLabel(b.temp),b.coffee_g&&b.water_g?`${b.coffee_g}g→${b.water_g}g`:'',b.bloom?'불림 '+b.bloom:''].filter(Boolean).join(' · ');
}
/* 같은 배치로 마신 기록 / 같은 생두(다른 배치 포함)로 마신 기록 — 최근 순 */
function dcCupsFor(sel,recs){const k=dcBatchKey(sel||{});return (recs||dcSortedRecords()).filter(r=>dcBatchKey(r.bean_info||{})===k);}
function dcCupsOfBean(sel,recs){
  sel=sel||{};
  return (recs||dcSortedRecords()).filter(r=>{const s=r.bean_info||{};
    if(sel.rb_id)return s.rb_id===sel.rb_id;
    if(s.rb_id)return false;
    return (sel.bean_id&&s.bean_id===sel.bean_id)||(!!sel.bean&&s.bean===sel.bean);});
}
/* 고른 원두 아래 "최근 평가" 박스 (최근 3잔, 레시피 바꾸기 쉽게 그때 추출값 + [이 추출값 쓰기]) */
function dcRecentHtml(sel,excludeId){
  const all=dcCupsOfBean(sel).filter(r=>r.id!==excludeId);if(!all.length)return '';
  const key=dcBatchKey(sel);
  return `<div class="dc-recent"><div class="dc-recent-t">최근 평가 <span>이 원두 ${all.length}잔 중 최근 ${Math.min(3,all.length)}잔</span></div>`+all.slice(0,3).map(r=>{
    const s=r.bean_info||{},other=dcBatchKey(s)!==key,memo=[r.memo_hot,r.memo_cool,r.memo].filter(Boolean)[0],bb=dcBrewBrief(r.brew);
    return `<div class="dc-rc"><div class="dc-rc-h">${dcEsc(dcMD(r.date))} 마신 잔${r.degas_days!=null?` · ${r.degas_days}일째에 마심`:''} ${earlyBadge(r)}${other&&s.roast_date?` · ${dcBatchSuffixHtml(s)} 배치`:''}</div>
      <div class="dc-rc-b">${dcEsc(dcBrief(r))}</div>${dcRopHtml(r)}${memo?`<div class="dc-rc-m">“${dcEsc(memo)}”</div>`:''}
      ${bb?`<div class="dc-rc-r"><span>☕ ${dcEsc(bb)}</span><button onclick="dcUseBrew('${r.id}')">이 추출값 쓰기</button></div>`:''}</div>`;}).join('')+`</div>`;
}
/* ── 이 배치(또는 이 생두 전체)로 마신 기록 전체 — 최신 → 과거, 상세 (2026-11-23) ── */
let _dcHist=null;
function dcBrewFull(b){
  if(!b)return '';
  const g=b.grinder?b.grinder+(b.clicks?' '+dcClickLabel(b.grinder,b.clicks):''):'';
  return [b.recipe,b.dripper,b.filter?'필터 '+b.filter:'',g,dcTempLabel(b.temp),(b.coffee_g||b.water_g)?`${b.coffee_g||'?'}g→${b.water_g||'?'}g`:'',
    b.dilute_g!==''&&b.dilute_g!=null?'가수 '+b.dilute_g+'g':'',b.bloom?'불림 '+b.bloom:'',b.time?'⏱ '+b.time:'',b.water].filter(Boolean).join(' · ');
}
function dcHistOpen(kind,id){
  let snap=null;
  if(kind==='rb'){const b=(db.roasted_beans||[]).find(x=>x.id===id);snap=b&&rbSnap(b);}
  else{const r=(db.roasts||[]).find(x=>x.id===id);snap=r&&dcSnapFromRoast(r);}
  if(snap){_dcHist={snap,all:false};dcHistRender();openMo('moDcHist');}
}
function dcHistSel(){if(_dc&&_dc.sel){_dcHist={snap:_dc.sel,all:false};dcHistRender();openMo('moDcHist');}}
function dcHistCard(r,key){
  const s=r.bean_info||{},other=dcBatchKey(s)!==key,w=dcRestOf(s),deg=r.degas_days,st=(deg!=null&&w)?restStage(deg,w):null;
  const brief=dcBrief(r).replace(/^★\d+( · )?/,''),bf=dcBrewFull(r.brew);
  const tags=[...(r.good||[]),...(r.notes_felt||[])].join(', ');
  const memos=[['🔥',r.memo_hot],['🌡',r.memo_cool],['',r.memo]].filter(m=>m[1]).map(m=>`<div class="dc-rc-m">${m[0]} “${dcEsc(m[1])}”</div>`).join('');
  return `<div class="dc-hc${cupEarly(r)?' early':''}"><div class="dc-hc-h"><b>${dcEsc(dcMD(r.date))} 마신 잔</b>${deg!=null?` · <span style="color:${st?st.c:'inherit'}">${deg}일째에 마심${st&&st.l?' · '+dcEsc(st.l):''}</span>`:''} ${earlyBadge(r)} · <span class="dc-hc-s">${dcStars(r.stars)}</span>${other&&s.roast_date?`<span class="dc-hc-o">${dcBatchSuffixHtml(s)} 배치</span>`:''}</div>
    ${brief?`<div class="dc-rc-b">${dcEsc(brief)}</div>`:''}${dcRopHtml(r)}${tags?`<div class="dc-rc-b dim">${dcEsc(tags)}</div>`:''}${memos}
    ${bf?`<div class="dc-hc-r">☕ ${dcEsc(bf)}</div>`:''}</div>`;
}
function dcHistRender(){
  if(!_dcHist)return;
  const {snap,all}=_dcHist,recs=dcSortedRecords(),batch=dcCupsFor(snap,recs),bean=snap.rb_id?batch:dcCupsOfBean(snap,recs),list=all?bean:batch,key=dcBatchKey(snap);
  document.getElementById('dcHistTitle').textContent=dcHeadTxt(snap)||snap.bean;
  const tog=snap.rb_id?'':`<div class="dc-pfs two"><button class="dc-pf${!all?' on':''}" onclick="_dcHist.all=false;dcHistRender()">이 배치 ${batch.length}잔</button><button class="dc-pf${all?' on':''}" onclick="_dcHist.all=true;dcHistRender()">이 생두 전체 ${bean.length}잔</button></div>`;
  document.getElementById('dcHistBody').innerHTML=`<div class="dc-sel-meta">${dcSelMetaHtml(snap)}</div>${tog}`+(list.length?list.map(r=>dcHistCard(r,key)).join(''):'<div class="dc-empty">마신 기록이 없어요.</div>');
}
/* 배치의 숙성 일수: 냉동한 배치는 냉동한 날에서 멈춘 것으로 */
function dcAgeOf(s,on){return s&&s.frozen&&typeof frozenAgeDays==='function'?frozenAgeDays(s.roast_date,s.frozen,on):dcDays(on,s&&s.roast_date);}

/* ── 추천 원두 (2026-11-17 3차 개편, 커피 한 잔 추천 8개 = 홈 "지금 마실 원두" 앞부분 — 같은 함수 dcRanked) ──
   배치 하나 = 다른 원두. 내 로스팅은 배치당 약 100g(6~7잔)이라 평점이 몇 잔뿐이고 숙성 일수에 휘둘려서(이른 날의 낮은 점수) 순위에는 평점을 쓰지 않음.
   평점은 rest.js가 "이 원두의 최적기가 며칠인가"를 배우는 데만 씀 (이른 날 낮은 평가는 '아직 이르다'로 읽힘).
   점수 = 숙성 점수(0~100)
        + 시음 필요: 이 배치를 아직 "최적기 안에서" 마셔 본 적이 없으면(안 마신 배치 + 이른 날에만 마신 배치) 지금 최적기 +30 / 마셔도 되는 나이(시작~끝) +10, 한 번도 안 마신 배치는 +10 더
        + 소진 압박: 끝까지 5일 이내이고 잔량이 한 잔(15g) 이상이면 +10
        + 오래 안 마심: 같은 배치를 마신 지 하루당 +1, 최대 +5
        − 방금 마심(같은 배치): 당일 −15, 1일 전 −10, 2일 전 −5
   냉동 배치는 숙성 점수 최소 85. 잔량이 한 잔(15g) 미만이면 후보에서 뺌. 같은 생두는 앞(top)에 최대 2배치, 나머지는 뒤(rest) */
const DC_REC_N=8, DC_REC_PER_BEAN=2, DC_DOSE_G=15;
function dcRemainG(s){   // 배치 잔량(대략, g). 모르면 null
  if(s.roast_id&&typeof ownRemainG==='function'){const r=(db.roasts||[]).find(x=>x.id===s.roast_id);return r?ownRemainG(r):null;}
  if(s.rb_id&&typeof boughtRemainG==='function'){const b=(db.roasted_beans||[]).find(x=>x.id===s.rb_id);return b?boughtRemainG(b):null;}
  return null;
}
function dcScoreAll(t){
  t=t||((_dc&&_dc.date)||today());const recs=dcSortedRecords(),out=[];
  dcBatchChoices().forEach(c=>{
    const s=c.snap;if(c.held===false||!(s.roast_id||s.rb_id)||!s.roast_date)return;
    if(s.frozen)return;   // 냉동 배치는 추천에서 제외 (2026-12-02) — 🧊 냉동고에서 봄. 원두 고르기 창에서는 그대로 고를 수 있음
    const fz=s.frozen||'',age=dcAgeOf(s,t);if(age==null||age<0)return;
    const remain=dcRemainG(s);if(remain!=null&&remain<DC_DOSE_G)return;
    const w=dcRestOf(s),st=restStage(age,w);
    let base=restScore(age,w);if(fz)base=Math.max(base,85);
    const cups=dcCupsFor(s,recs),last=cups[0]?Math.max(0,dcDays(t,cups[0].date)):null;
    const tastedOpt=cups.some(r=>{const a=restCupAge(r);return a!=null&&a>=w.optMin&&a<=w.optMax;});
    const bonusNeed=tastedOpt?0:((age>=w.optMin&&age<=w.optMax)?30:(age>=w.start&&age<=w.end)?10:0)+(cups.length===0&&age>=w.start&&age<=w.end?10:0);   // 한 번도 안 마신 배치는 +10 더 (다시 마셔 볼 배치보다 살짝 위)
    const bonusEnd=(!fz&&age<=w.end&&w.end-age<=5&&remain!=null&&remain>=DC_DOSE_G)?10:0;
    const bonusOld=last==null?0:Math.min(5,last),cool=last==null?0:last===0?-15:last===1?-10:last===2?-5:0;
    const r3=cups.slice(0,3).map(restCupRating).filter(v=>v!=null),avg=r3.length?r3.reduce((a,b)=>a+b,0)/r3.length:null;   // 칩에 ★로 보여 주기만 함 (점수에는 안 씀)
    out.push({snap:s,fz:!!fz,age,st,w,avg,last,remain,score:base+bonusNeed+bonusEnd+bonusOld+cool,
      key:(s.rb_id?'rb:'+s.rb_id:(s.bean_id||s.bean))+'|'+(fz?'f':'')});
  });
  return out;
}
function dcRanked(t){   // {top: 생두당 최대 2배치(점수 순), rest: 나머지 배치(점수 순)}
  const cmp=(a,b)=>b.score-a.score||(a.snap.roast_date||'').localeCompare(b.snap.roast_date||'');
  const all=dcScoreAll(t).sort(cmp),cnt={},top=[],rest=[];
  all.forEach(o=>{cnt[o.key]=(cnt[o.key]||0)+1;(cnt[o.key]<=DC_REC_PER_BEAN?top:rest).push(o);});
  return {top,rest};
}
function dcRecommend(n){return dcRanked().top.slice(0,n||DC_REC_N);}
function dcUseBrew(id){   // 그때 쓴 추출값(레시피·그라인더·온도·g 등)을 지금 기록에 채움
  const r=dcList().find(x=>x.id===id);if(!r||!r.brew||!_dc)return;
  Object.entries(r.brew).forEach(([k,v])=>{if(v!==''&&v!=null)_dc.brew[k]=v;});
  _dc.more=true;dcRerender();
}
/* 고르기 목록: 최근에 마신 배치 먼저 → 나머지는 최근 로스팅 순 */
function dcBatchChoices(){
  const out=[],seen=new Set();
  dcSortedRecords().forEach(r=>{
    const s=r.bean_info||{};const k=dcBatchKey(s);if(seen.has(k))return;seen.add(k);
    const live=s.roast_id?db.roasts.find(x=>x.id===s.roast_id):null;
    const liveRb=s.rb_id&&typeof rbList==='function'?rbList().find(x=>x.id===s.rb_id):null;
    out.push({snap:live?dcSnapFromRoast(live):liveRb?rbSnap(liveRb):{...s},drunk:true,last:r.date,
      held:live?roastHeld(live):liveRb?liveRb.status!=='다 마심':true});
  });
  const rest=[];
  db.roasts.forEach((r,i)=>{if(!seen.has(r.id))rest.push({snap:dcSnapFromRoast(r),d:r.date||'',i,held:roastHeld(r)});});
  (db.roasted_beans||[]).forEach((b,i)=>{if(b.status!=='다 마심'&&!seen.has('rb:'+b.id))rest.push({snap:rbSnap(b),d:b.roast_date||'',i:1e6+i});});
  rest.sort((a,b)=>a.d<b.d?1:a.d>b.d?-1:b.i-a.i).forEach(x=>out.push({snap:x.snap,drunk:false,held:x.held!==false}));
  return out;
}
function dcLastBrew(){
  const r=dcSortedRecords().find(x=>x.brew&&Object.keys(x.brew).length);
  return r?{...r.brew}:{};
}
function dcClickLabel(gr,c){const G=dcGrinder(gr);if(c===''||c==null)return '';return G&&G.scale?(+c/G.scale).toFixed(1):String(c)+'클릭';}
function dcGrinder(name){return DC_GRINDERS.find(g=>g.name===name)||null;}
function dcAllRecipes(){
  const conv=r=>({name:r.name,coffee_g:r.coffee||r.coffee_g||'',water_g:r.water||r.water_g||'',temp:r.temp||''});
  return [...(db.recipes||[]).map(conv),...OFFICIAL_RECIPES.filter(r=>!DC_PRESETS.some(p=>p.name===r.name)).map(conv)];   // 같은 이름은 ⚡ 프리셋 칩만 (중복 방지)
}
function dcDrippers(){ // 기본 목록 + 직접 추가했던 드리퍼
  const extra=dcList().map(r=>r.brew&&r.brew.dripper).filter(d=>d&&!DC_DRIPPERS.includes(d));
  return [...DC_DRIPPERS,...new Set(extra)];
}

/* ── 상태 ── */
function dcNew(){
  const lb=dcLastBrew();
  _dc={editId:null,date:today(),sel:null,stars:0,balance:'',strength:'',good:[],bad:[],
       rest_ok:'',sweet:0,acidity:'',aroma:'',notes_felt:[],aroma_level:'',aroma_types:[],aroma_where:[],issues:[],issue_level:{},cool:[],memo_hot:'',memo_cool:'',
       extraction:{},roast_op:{dir:'',lv:'',why:[]},starsMan:false,
       brew:{recipe:lb.recipe||'',dripper:lb.dripper||'',filter:lb.filter||'',grinder:lb.grinder||'',clicks:lb.clicks||'',
             coffee_g:lb.coffee_g||'',water_g:lb.water_g||'',temp:lb.temp||DC_TEMP_DEFAULT,time:lb.time||'',
             bloom:lb.bloom||'',dilute_g:lb.dilute_g||'',water:lb.water||DC_WATERS[0]},
       memo:'',more:false};
}

/* ── 화면 ── */
function renderDailyCup(){
  if(!_dc)dcNew();
  const el=document.getElementById('dcRoot');if(!el)return;
  el.innerHTML=dcHintsHtml()+dcEntryHtml()+dcTabsHtml();
}
function dcRerender(){const y=window.scrollY;renderDailyCup();window.scrollTo(0,y);}

function dcHintsHtml(){
  const recent=dcSortedRecords().slice(0,DC_HINT_WINDOW);
  if(recent.length<DC_HINT_MIN)return '';
  let closed={};try{closed=JSON.parse(localStorage.getItem(DC_HINT_CLOSED_KEY)||'{}');}catch(e){}
  const stamp=recent[0].id;  // 새 기록이 생기면 닫았던 힌트도 다시 판단
  const out=[];
  DC_HINTS.forEach(h=>{
    if(h.sameBean){
      const byBean={};recent.filter(h.match).forEach(r=>{const b=(r.bean_info||{}).bean||'';byBean[b]=(byBean[b]||0)+1;});
      Object.entries(byBean).forEach(([b,n])=>{if(n>=DC_HINT_MIN)out.push({key:h.id+'|'+b,text:h.text.replace('{bean}',nameAlias(b))});});
    }else if(recent.filter(h.match).length>=DC_HINT_MIN)out.push({key:h.id,text:h.text});
  });
  return out.filter(x=>closed[x.key]!==stamp).map(x=>`<div class="dc-hint"><span>💡 ${dcEsc(x.text)}</span><button onclick="dcCloseHint('${dcEsc(x.key).replace(/'/g,"\\'")}','${stamp}')">✕</button></div>`).join('');
}
function dcCloseHint(key,stamp){
  let c={};try{c=JSON.parse(localStorage.getItem(DC_HINT_CLOSED_KEY)||'{}');}catch(e){}
  c[key]=stamp;localStorage.setItem(DC_HINT_CLOSED_KEY,JSON.stringify(c));dcRerender();
}

function dcLastExtHtml(sel,excl){   // 같은 원두로 추출 느낌을 적은 가장 최근 기록 한 줄 (가이드 문구는 넣지 않음)
  const r=dcCupsOfBean(sel).find(x=>x.id!==excl&&x.extraction&&x.extraction.v);
  return r?`<div class="dc-lastext">지난번 추출: ${dcEsc(dcExtLabel(r.extraction))} · ${dcEsc(dcMD(r.date))} 마신 잔</div>`:'';
}
function dcEntryHtml(){
  const e=_dc;
  const deg=e.sel?dcAgeOf(e.sel,e.date):null;
  // 추천 원두 8개 (두 줄): 최적기에 가깝고 · 최근에 안 마셨고 · 평점 좋았던 것 + 냉동 중인 것
  window._dcQuick=dcRecommend();
  const quick=window._dcQuick.map((x,i)=>{
    const s=x.snap,bn=s.bean_id?(db.beans||[]).find(b=>b.id===s.bean_id):null;
    const nm=dcAlias(s);
    const on=e.sel&&dcBatchKey(e.sel)===dcBatchKey(s);
    const stl=x.fz?'🧊 냉동':(x.st.short||x.st.l);
    return `<button class="dc-qbatch${on?' on':''}${x.fz?' frz':''}" onclick="dcSelect({...window._dcQuick[${i}].snap})">
      ${s.rb_id?`<span class="rb-shop">${dcEsc(s.roastery||'구매')}</span>`:''}<b class="dc-qname">${dcEsc(nm)}</b><span>${dcEsc(dcHeadParts(s))}</span>${s.roast_id&&dcSnapInfoHtml(s)?`<span class="dc-q-info">${dcSnapInfoHtml(s)}</span>`:''}<i class="dc-q-ev">${x.fz?'🧊 ':'오늘 '}${x.age}일째 · ${dcEsc(stl)}${x.avg!=null?' ★'+x.avg.toFixed(1):''}</i></button>`;
  }).join('');
  const selNotes=e.sel?dcBeanNotes(e.sel).join(', '):'';
  const selBox=e.sel?`<div class="dc-sel"><div class="dc-sel-name">${dcHeadHtml(e.sel,true)}</div>${e.sel.roast_id||e.sel.rb_id?`<div class="dc-sel-full">${dcEsc(e.sel.bean)}</div>`:''}${selNotes?`<div class="dc-notes">🍑 ${dcEsc(selNotes)}</div>`:''}
      <div class="dc-sel-meta">${dcSelMetaHtml(e.sel)}</div>
      <div class="dc-sel-deg" id="dcDegText">${dcDegHtml(e.sel,deg,e.date)}</div>${dcLastExtHtml(e.sel,e.editId)}
      ${dcRecentHtml(e.sel,e.editId)}${dcCupsFor(e.sel).length?`<button class="dc-histbtn" onclick="dcHistSel()">📜 이 배치 마신 기록 전체 (${dcCupsFor(e.sel).length}잔)</button>`:''}</div>`:'';
  const stars=[1,2,3,4,5].map(n=>`<button class="dc-star${e.stars>=n?' on':''}" onclick="dcSetStars(${n})" aria-label="별 ${n}개">★</button>`).join('');
  return `<div class="sh"><div class="stl">${e.editId?'기록 수정':'오늘의 한 잔'}</div>${e.editId?'<button class="btn2" onclick="dcCancelEdit()">수정 취소</button>':''}</div>
  <div class="dc-card">
    <div class="dc-lbl">원두 <span class="dc-req">필수</span></div>
    ${quick?`<div class="dc-qtitle">⭐ 추천 원두 <span>최적기에 가깝고 · 최근 안 마셨고 · 평점 좋은 순 (🧊 냉동 포함)</span></div><div class="dc-qbatches q8">${quick}</div>`:''}
    <button class="dc-pickbtn" onclick="dcOpenPick()">${e.sel?'다른 원두 고르기':'원두 고르기'} ▸</button>
    ${selBox}
    <div class="dc-date">마신 날짜 <input class="inp" type="date" value="${e.date}" onchange="dcDateChanged(this.value)"></div>
  </div>
  ${dcRecipeCardHtml()}
  ${dcZonesHtml()}
  <button class="dc-save" onclick="dcSave()">${e.editId?'수정 저장':'저장'}</button>`;
}
/* ── ① 레시피 카드 (2026-11-17): 물 → 레시피 칩(5개 + 기타) → 요약 한 줄 → [세부 수정] ── */
function dcRecipeList(){   // 프리셋 + 앱 레시피를 이름 기준으로 합침 (같은 이름은 프리셋 우선)
  const out=[],seen=new Set();
  DC_PRESETS.forEach((p,i)=>{if(!seen.has(p.name)){seen.add(p.name);out.push({name:p.name,kind:'p',i,p});}});
  dcAllRecipes().forEach((r,i)=>{if(!seen.has(r.name)){seen.add(r.name);out.push({name:r.name,kind:'r',i});}});
  return out;
}
function dcRecipePick(name){
  const b=_dc.brew,list=dcRecipeList();let it=list.find(x=>x.name===name);if(!it)return;
  if(b.recipe===name){b.recipe='';dcRerender();return;}   // 다시 누르면 해제
  if(it.kind==='p')dcApplyPreset(it.i);else dcSetRecipe(it.i);
}
function dcRecipeChipsHtml(){
  const b=_dc.brew,list=dcRecipeList(),q=t=>dcEsc(t).replace(/'/g,"\\'");
  const isOn=it=>b.recipe===it.name;
  const chip=it=>`<button class="dc-chip${isOn(it)?' on':''}" onclick="dcRecipePick('${q(it.name)}')">${dcEsc(it.name)}</button>`;
  const main=DC_MAIN_RECIPES.map(n=>list.find(x=>x.name===n)).filter(Boolean);
  const rest=list.filter(x=>!main.includes(x)),restOn=main.some(isOn)?null:rest.find(isOn);   // 디카페인 짝은 메인 칩이 대신 켜져 있으니 따로 안 보임
  const unknown=b.recipe&&!list.some(x=>x.name===b.recipe)?`<button class="dc-chip on" onclick="_dc.brew.recipe='';dcRerender()">${dcEsc(b.recipe)}</button>`:'';   // 목록에 없는 예전 레시피 이름
  return `<div class="dc-chips">${main.map(chip).join('')}${restOn&&!_dc.recMore?chip(restOn):''}${unknown}<button class="dc-chip add" onclick="_dc.recMore=!_dc.recMore;dcRerender()">${_dc.recMore?'기타 ▴':'기타 ▾'}</button></div>`+
    (_dc.recMore?`<div class="dc-chips dc-rec-more">${rest.map(chip).join('')||'<span class="dc-opt">다른 레시피가 없어요</span>'}</div>`:'');
}
function dcWaterChipsHtml(){
  const b=_dc.brew,q=t=>dcEsc(t).replace(/'/g,"\\'");
  const all=[...new Set([...DC_WATERS,...dcList().map(r=>r.brew&&r.brew.water).filter(Boolean),b.water].filter(Boolean))];
  return all.map(w=>`<button class="dc-chip${b.water===w?' on':''}" onclick="dcSetBrew('water','${q(w)}')">${dcEsc(w)}</button>`).join('')+`<button class="dc-chip add" onclick="dcAskBrew('water','물 이름 (예: 에비앙)')">+ 직접 추가</button>`;
}
function dcFilterChipsHtml(){
  const b=_dc.brew,q=t=>dcEsc(t).replace(/'/g,"\\'");
  const list=[...DC_FILTERS];if(b.filter&&!list.includes(b.filter))list.push(b.filter);   // 목록에 없는 값(예: 더가비의 하이플럭스)도 잃지 않게
  return list.map(f=>`<button class="dc-chip${b.filter===f?' on':''}" onclick="dcSetBrew('filter','${q(f)}')">${dcEsc(f)}</button>`).join('');
}
/* 레시피 요약 (2026-12-01): 고정 문장이 아니라 지금 입력된 원두g·물g·불림·가수·시간·필터로 그때그때 만듦 → 숫자를 바꾸면 요약도 바뀜 */
/* 기본 레시피(DC_PRESETS)는 고정값 — 브루잉 탭 '커피 한잔 기본 레시피'에 그대로 보이고, 커피 한잔에서 [기본값으로]로 불러올 수 있음 (2026-12-01) */
const DC_KEY_LABEL={dripper:'드리퍼',filter:'필터',grinder:'그라인더',clicks:'분쇄도',coffee_g:'원두',water_g:'물',dilute_g:'가수',temp:'온도',bloom:'불림',time:'시간'};
function dcFixedSteps(p){return (p.filter?'필터 '+p.filter+' · ':'')+p.steps;}   // 고정 문장 (숫자를 바꾸지 않은 원래 설명)
function dcDefShow(k,v,p){   // 화면용 값
  if(v===''||v==null)return '없음';
  if(k==='clicks')return dcClickLabel(p&&p.grinder,v);
  if(k==='coffee_g'||k==='water_g'||k==='dilute_g')return v+'g';
  if(k==='temp')return dcTempLabel(v);
  return String(v);
}
function dcDefaultDiffs(p,b){   // 지금 값 중 기본값과 다른 것들
  return DC_RECIPE_KEYS.filter(k=>p[k]!=null&&String(b[k]==null?'':b[k])!==String(p[k])).map(k=>({k,now:dcDefShow(k,b[k],p),def:dcDefShow(k,p[k],p)}));
}
function dcLoadDefaults(){   // 기본값 그대로 다시 채움 (지난번 값이 아니라 고정 기본값, 물은 그대로)
  const p=DC_PRESETS.find(x=>x.name===_dc.brew.recipe);if(!p)return;
  DC_RECIPE_KEYS.forEach(k=>{if(p[k]!=null)_dc.brew[k]=p[k];else if(k==='filter')_dc.brew.filter='';});
  dcRerender();
}
function dcPresetCardsHtml(){   // 브루잉 탭: 고정 기본 레시피 카드
  return DC_PRESETS.map(p=>`<div class="rc2 cu dc-fixed"><div class="rtype cu">기본 · 고정</div><div class="rname2">${dcEsc(p.name)}</div>
    <div class="rmeta">${[p.dripper,p.filter,p.grinder?p.grinder+(p.clicks?' '+dcClickLabel(p.grinder,p.clicks):''):'',p.coffee_g?p.coffee_g+'g':'',p.water_g?p.water_g+'g':'',p.dilute_g!=null&&p.dilute_g!==''?'가수 '+p.dilute_g+'g':'',dcTempLabel(p.temp),p.bloom?'불림 '+p.bloom:'',p.time?'⏱ '+p.time:''].filter(Boolean).map(x=>`<span>${dcEsc(x)}</span>`).join('')}</div>
    <div class="rdesc">${dcEsc(dcFixedSteps(p))}</div></div>`).join('');
}
const dcN=v=>{v=+v;return isNaN(v)?0:+(v.toFixed(1));};
function dcSecOf(t){t=String(t||'');let m;
  if(m=t.match(/(\d+):(\d+)/))return +m[1]*60+ +m[2];
  if(m=t.match(/(\d+)\s*분\s*(?:(\d+)\s*초)?/))return +m[1]*60+(m[2]?+m[2]:0);
  if(m=t.match(/(\d+)\s*초/))return +m[1];
  return 0;}
const dcFmtT=sec=>Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
function dcStepsBody(p,b){
  const num=(v,d)=>{const x=+v;return x>0?x:(+d||0);};
  const W=dcN(num(b.water_g,p.water_g)),C=dcN(num(b.coffee_g,p.coffee_g)),dl=+b.dilute_g>0?dcN(b.dilute_g):0;
  const dil=dl?` · 가수 ${dl}g`:'',tm=b.time||p.time||'';
  if(/^10푸어/.test(p.name)){
    const a=dcN(2*C),s2=dcN(3*C),rest=dcN(W-a-s2);if(rest<=0)return p.steps;
    const n=Math.max(1,Math.round(rest/30)),each=dcN(rest/n);
    return `블룸 ${a}g → 0:30 ${s2}g → 1:00부터 약 15초 간격 센터 푸어 ${each}g×${n} (총 ${W}g) → ${tm||'3:15~3:30'} 다 떨어질 때까지${dil} · 하리오 V60도 가능`;
  }
  if(/^더블블룸/.test(p.name)){
    const a=dcN(3*C),t3=dcN(W-2*a);if(t3<=0)return p.steps;
    return `처음 ${a}g 원 그리며 → 0:30 ${a}g → 1:00 ${t3}g 강하게 푸어링 (총 ${W}g) → ${tm||'2:00~2:30'}에 끝${dil}`;
  }
  if(/^펄사 미니/.test(p.name)){
    const n=Math.max(2,Math.round(W/50)),each=dcN(W/n),bl=dcSecOf(b.bloom)||60,parts=['스위치 닫고 블룸 '+each+'g'];
    for(let i=1;i<n;i++)parts.push(dcFmtT(bl+30*(i-1))+(i===1?' 오픈 ':' ')+each+'g');
    return parts.join(' → ')+` (총 ${W}g)${dil}`;
  }
  if(/^더가비/.test(p.name))return `블룸 없이 처음부터 ${W}g 붓기 → ${tm||'3:00'} 추출 종료 (총 ${W}g, 가수 ${dl?dl+'g':'없음'})`;
  return p.steps;
}
function dcStepsText(p){   // 앞에 지금 고른 필터를 붙임
  const f=_dc.brew.filter;return (f?'필터 '+f+' · ':'')+dcStepsBody(p,_dc.brew);
}
function dcBrewSummaryHtml(){   // 지금 저장될 추출값 한 줄 요약 (지난번 값이 채워져 있으니 눈으로 확인)
  const b=_dc.brew,g=b.grinder?b.grinder+(b.clicks?' '+dcClickLabel(b.grinder,b.clicks):''):'';
  const parts=[b.dripper,b.filter?'필터 '+b.filter:'',g,(b.coffee_g||b.water_g)?`${b.coffee_g||'?'}g → ${b.water_g||'?'}g`:'',b.dilute_g!==''&&b.dilute_g!=null?`가수 ${b.dilute_g}g`:'',dcTempLabel(b.temp),b.bloom?'불림 '+b.bloom:'',b.time?'⏱ '+b.time:''].filter(Boolean);
  return parts.length?parts.map(t=>`<span>${dcEsc(t)}</span>`).join(''):'<i>추출 정보가 비어 있어요 — 아래 세부 수정에서 입력하세요</i>';
}
function dcRecipeCardHtml(){
  const e=_dc,b=e.brew,preset=DC_PRESETS.find(p=>p.name===b.recipe);
  return `<div class="dc-zone recipe"><div class="dc-zt">① 레시피 <span class="dc-opt">어떻게 내렸는지 먼저 확인 · 지난번 값이 채워져 있어요</span></div>
    <div class="dc-mini">💧 물</div><div class="dc-chips">${dcWaterChipsHtml()}</div>
    <div class="dc-mini">레시피 <span class="dc-opt">누르면 그 레시피로 마지막에 쓴 값이 채워져요 (처음이면 기본값 · 물은 그대로)</span></div>${dcRecipeChipsHtml()}
    <div class="dc-mini">필터 <span class="dc-opt">고르면 아래 요약도 같이 바뀜 · 다시 누르면 해제</span></div><div class="dc-chips">${dcFilterChipsHtml()}</div>
    ${preset&&preset.steps?`<div class="dc-steps-note">${dcEsc(dcStepsText(preset))}</div>${(()=>{const df=dcDefaultDiffs(preset,b);return df.length?`<div class="dc-defdiff">기본값과 다름: ${df.map(x=>dcEsc(`${DC_KEY_LABEL[x.k]} ${x.now} (기본 ${x.def})`)).join(' · ')}<button onclick="dcLoadDefaults()">↺ 기본값으로</button></div>`:'<div class="dc-defdiff ok">✓ 기본값 그대로</div>';})()}`:''}
    <div class="dc-bsum">${dcBrewSummaryHtml()}</div>
    <button class="dc-more-btn" style="margin-top:8px" onclick="_dc.more=!_dc.more;dcRerender()">${e.more?'▴ 세부 접기':'▾ 세부 수정 (드리퍼 · 그라인더 · 온도 · 불림 · 시간)'}</button>
    ${e.more?dcMoreHtml():''}</div>`;
}
/* ── 입력 순서 (2026-12-01): 특징 → 문제 → 추출 느낌 → 로스팅 의견(내가 볶은 원두만) → 한 줄 평가 → 맨 아래 단맛·별점(추천 별점이 미리 채워짐) ── */
function dcZonesHtml(){
  const e=_dc;
  const q=t=>dcEsc(t).replace(/'/g,"\\'");
  const ch=(on,l,fn)=>`<button class="dc-chip dz${on?' on':''}" onclick="${fn}">${dcEsc(l)}</button>`;
  const seg=(cur,fn,opts)=>`<span class="dc-lvs">${opts.map(([v,l])=>`<button class="${cur===v?'on':''}" onclick="${typeof fn==='function'?fn(v):fn+"('"+v+"')"}">${l}</button>`).join('')}</span>`;
  const eff=dcEffStars(e),auto=dcAutoStars(e);
  const stars=[1,2,3,4,5].map(n=>`<button class="dc-star${eff>=n?' on':''}" onclick="dcSetStars(${n})" aria-label="별 ${n}개">★</button>`).join('');
  const sweet=DC_SWEET.map(x=>`<button class="dc-seg${+e.sweet===x.v?' on':''}" onclick="dcSetNum('sweet',${x.v})">${x.v}</button>`).join('');
  const sweetNow=DC_SWEET.find(x=>x.v===+e.sweet);
  const lvl=DC_AROMA_LEVEL.map(v=>ch(e.aroma_level===v,v,`dcSet('aroma_level','${q(v)}')`)).join('');
  const where=DC_AROMA_WHERE.map(v=>ch(e.aroma_where.includes(v),v,`dcToggle('aroma_where','${q(v)}')`)).join('');
  const typ=[...new Set([...DC_AROMA_TYPES,...e.aroma_types])].map(v=>ch(e.aroma_types.includes(v),v,`dcToggle('aroma_types','${q(v)}')`)).join('');   // 예전 '과일' 등은 고른 채로 그대로 보임
  const aci=DC_ACIDITY.map(v=>ch(e.acidity===v,v,`dcSet('acidity','${q(v)}')`)).join('');
  const good=[...new Set([...DC_GOOD_TAGS,...e.good])].map(v=>ch(e.good.includes(v),v,`dcToggle('good','${q(v)}')`)).join('');
  const lvOpts=[['light','살짝'],['strong','분명']];
  const iss=DC_ISSUES.map(v=>{
    const on=e.issues.includes(v),c=ch(on,v,`dcIssue('${q(v)}')`);
    return on&&v!=='문제 없음'?`<span class="dc-ichip">${c}${seg((e.issue_level||{})[v],x=>`dcIssueLv('${q(v)}','${x}')`,lvOpts)}</span>`:c;
  }).join('');
  const cool=DC_COOL.map(v=>ch(e.cool.includes(v),v,`dcToggle('cool','${q(v)}')`)).join('');
  const bal=DC_BALANCE.map(x=>`<button class="dc-bal${e.balance===x.v?' on':''}" onclick="dcSet('balance','${x.v}')">${x.l}</button>`).join('');
  const str=DC_STRENGTH.map(x=>`<button class="dc-seg${e.strength===x.v?' on':''}" onclick="dcSet('strength','${x.v}')">${x.l}</button>`).join('');
  const ext=DC_EXTRACT.map(x=>ch(e.extraction.v===x.v,x.l,`dcSetExt('${x.v}')`)).join('');
  const extLv=e.extraction.v&&e.extraction.v!=='ok'?`<div class="dc-lvrow">세기 ${seg(e.extraction.lv,'dcSetExtLv',lvOpts)}</div>`:'';
  const old=[e.aroma?'예전 향 표기 '+e.aroma.replace('★ ','')+(e.notes_felt.length?`(${e.notes_felt.join(', ')})`:''):'',e.bad.length?'아쉬움 '+e.bad.join(', '):''].filter(Boolean).join(' · ');
  // 로스팅 의견: 내가 볶은 원두(roast_id)일 때만 — 모드·DTR·손실은 입력받지 않고 로스팅 기록 값을 보여 주기만 함
  const own=!!(e.sel&&e.sel.roast_id),ro=e.roast_op;
  let ropZone='';
  if(own){
    const info=dcBatchSuffixHtml(e.sel);   // 11/10 · 3번 · 구간 · 모드 2 · DTR 12% · 손실 11.3%
    ropZone=`<div class="dc-zone ropz"><div class="dc-zt">@@N4@@ 로스팅 의견 <span class="dc-opt">이 배치를 다음엔 어떻게?</span></div>
      <div class="dc-ropinfo">${info}</div>
      <div class="dc-mini">방향 <span class="dc-opt">하나만</span></div><div class="dc-chips">${DC_ROP_DIR.map(x=>ch(ro.dir===x.v,x.l,`dcSetRop('${x.v}')`)).join('')}</div>
      ${ro.dir&&ro.dir!=='good'?`<div class="dc-lvrow">세기 ${seg(ro.lv,'dcSetRopLv',[['light','살짝'],['strong','많이']])}</div>`:''}
      <div class="dc-mini">이유 <span class="dc-opt">여러 개 · 선택</span></div><div class="dc-chips">${DC_ROP_WHY.map(v=>ch(ro.why.includes(v),v,`dcRopWhy('${q(v)}')`)).join('')}</div>
      ${e.rest_ok==='less'?'<div class="dc-legacy">디게싱을 ‘덜 됨’으로 체크해서, 이 의견은 저장은 되지만 기록·타이머에서 흐리게 보여요.</div>':''}</div>`;
  }
  const NUM='①②③④⑤⑥⑦⑧⑨';let ni=1;const nz=()=>NUM[ni++];
  const nF=nz(),nP=nz(),nE=nz(),nR=own?nz():'',nM=nz(),nS=nz();
  const featZone=`<div class="dc-zone feat"><div class="dc-zt">${nF} 특징 <span class="dc-opt">좋고 나쁨 없이 느낌 그대로</span></div>
      <div class="dc-sub2 first">🔥 따뜻할 때</div>
      <div class="dc-mini">향 세기 <span class="dc-opt">하나만</span></div><div class="dc-chips">${lvl}</div>
      <div class="dc-mini">향 느낀 곳 <span class="dc-opt">여러 개</span></div><div class="dc-chips">${where}</div>
      <div class="dc-mini">향 종류 <span class="dc-opt">여러 개</span></div><div class="dc-chips">${typ}</div>
      <div class="dc-mini">산미 <span class="dc-opt">하나만</span></div><div class="dc-chips">${aci}</div>
      <div class="dc-mini">질감·인상 <span class="dc-opt">여러 개</span></div><div class="dc-chips">${good}</div>
      <div class="dc-mini">맛 균형 · 농도</div><div class="dc-bals">${bal}</div>
      <button class="dc-both${e.balance==='both'?' on':''}" onclick="dcSet('balance','both')">${DC_BALANCE_BOTH.l}</button>
      <div class="dc-segs" style="margin-top:6px">${str}</div>
      ${old?`<div class="dc-legacy">예전 기록 값(그대로 보존) — ${dcEsc(old)}</div>`:''}
      <input class="inp" style="margin-top:10px" placeholder="따뜻할 때 메모 (짧게)" value="${dcEsc(e.memo_hot)}" oninput="_dc.memo_hot=this.value">
      <div class="dc-sub2">🌡 식었을 때</div>
      <div class="dc-mini" style="margin-top:6px">식으면 어땠나요? <span class="dc-opt">여러 개</span></div><div class="dc-chips">${cool}</div>
      <input class="inp" style="margin-top:10px" placeholder="식었을 때 메모 (짧게)" value="${dcEsc(e.memo_cool)}" oninput="_dc.memo_cool=this.value"></div>`;
  const probZone=`<div class="dc-zone prob"><div class="dc-zt">${nP} 문제 <span class="dc-opt">로스팅 고칠 때 보는 정보 · 여러 개 · 고르면 세기(기본 살짝)</span></div>
      <div class="dc-chips">${iss}</div></div>`;
  const extZone=`<div class="dc-zone extz"><div class="dc-zt">${nE} 추출 느낌 <span class="dc-opt">하나만 · 위 ‘맛 균형 · 농도’는 판단 근거</span></div>
      <div class="dc-chips">${ext}</div>${extLv}</div>`;
  const memoZone=`<div class="dc-zone memo"><div class="dc-zt">${nM} 한 줄 평가</div>
      <input class="inp" placeholder="예: 식으니 단맛이 올라옴" value="${dcEsc(e.memo)}" oninput="_dc.memo=this.value"></div>`;
  const scoreZone=`<div class="dc-zone score"><div class="dc-zt">${nS} 점수 <span class="dc-opt">마지막에 — 위에서 고른 걸로 추천 별점이 미리 채워져요</span></div>
      ${e.sel?(()=>{const dg=dcAgeOf(e.sel,e.date),w=dcRestOf(e.sel);   // 디게싱 판단은 마셔 본 뒤 (2026-12-05: 원두 박스 → 점수 칸)
        return `<div class="dc-restok"><span>디게싱</span><button class="${e.rest_ok==='ok'?'on':''}" onclick="dcSetRestOk('ok')">충분</button><button class="${e.rest_ok==='less'?'on less':''}" onclick="dcSetRestOk('less')">덜 됨</button></div>${dg!=null?`<div class="dc-restctx">${dg}일째${w?` · 숙성 추정 ${w.optMin}~${w.optMax}일`:''}</div>`:''}`;})():''}
      <div class="dc-mini">단맛</div><div class="dc-segs dc-segs7">${sweet}</div>
      <div class="dc-sweetnote${sweetNow?' on':''}">${sweetNow?`<b>${sweetNow.v}</b> ${dcEsc(sweetNow.l)}`:'눌러서 고르면 뜻이 나와요 · 3 적당히 달다 · 4 정말 달달함'}</div>
      <div class="dc-mini">만족도 <span class="dc-req">필수</span></div>
      <div class="dc-autostar${auto==null?' dim':''}">${auto==null?'고른 항목이 없어 추천 별점이 없어요':`추천 ★${auto.toFixed(1)} (자동)${e.starsMan?' · 내가 누른 별점이 우선':''}`}</div>
      <div class="dc-stars">${stars}</div></div>`;
  return featZone+probZone+extZone+ropZone.replace('@@N4@@',nR)+memoZone+scoreZone;
}
/* 세부 수정 (드리퍼 · 그라인더 · g · 온도 · 불림 · 가수 · 총 추출 시간) */
function dcMoreHtml(){
  const e=_dc,b=e.brew;
  const chip=(on,l,fn)=>`<button class="dc-chip${on?' on':''}" onclick="${fn}">${dcEsc(l)}</button>`;
  const q=s=>dcEsc(s).replace(/'/g,"\\'");
  const bloom=DC_BLOOM.map(v=>chip(b.bloom===v,v,`dcSetBrew('bloom','${v}')`)).join('')+chip(b.bloom&&!DC_BLOOM.includes(b.bloom),b.bloom&&!DC_BLOOM.includes(b.bloom)?b.bloom:'직접',`dcAskBrew('bloom','불림 시간 (예: 40초)')`);
  const dil=DC_DILUTE.map(v=>chip(String(b.dilute_g)===v,v+'g',`dcSetBrew('dilute_g','${v}')`)).join('')+chip(b.dilute_g!==''&&b.dilute_g!=null&&!DC_DILUTE.includes(String(b.dilute_g)),b.dilute_g!==''&&b.dilute_g!=null&&!DC_DILUTE.includes(String(b.dilute_g))?b.dilute_g+'g':'직접',`dcAskBrew('dilute_g','가수 (g)')`);
  const times=DC_TIMES.map(v=>chip(b.time===v,v,`dcSetBrew('time','${v}')`)).join('');
  const tcur=String(b.temp==null?'':b.temp);
  const tchip=v=>chip(tcur===v,v,`dcSetBrew('temp','${v}')`);
  // 목록에 없는 예전 값(예: 93.5)은 선택된 칩으로 하나 더 보여서 잃어버리지 않게
  const tempChips=DC_TEMPS.map(tchip).join('')+(tcur&&![...DC_TEMPS,...DC_TEMP_COLD].includes(tcur)?chip(true,tcur,`dcSetBrew('temp','${q(tcur)}')`):'');
  const tempCold=DC_TEMP_COLD.map(tchip).join('');
  const drs=dcDrippers().map(d=>chip(b.dripper===d,d,`dcSetBrew('dripper','${q(d)}')`)).join('')+`<button class="dc-chip add" onclick="dcAddDripper()">+ 직접 추가</button>`;
  const grs=DC_GRINDERS.map(g=>chip(b.grinder===g.name,g.name,`dcSetGrinder('${q(g.name)}')`)).join('');
  const G=dcGrinder(b.grinder);
  let clickSel='';
  if(G){let o='<option value="">클릭</option>';for(let c=G.min;c<=G.max;c++)o+=`<option value="${c}"${+b.clicks===c?' selected':''}>${dcClickLabel(G.name,c)}</option>`;
    clickSel=`<div class="dc-clicks"><button class="dc-adj" onclick="dcClick(-1)">${G.scale?'−0.1':'−1'}</button><select class="sel" onchange="_dc.brew.clicks=this.value">${o}</select><button class="dc-adj" onclick="dcClick(1)">${G.scale?'+0.1':'+1'}</button></div>`;}
  const inp=(k,ph,mode)=>`<input class="inp" ${mode?`inputmode="${mode}"`:''} placeholder="${ph}" value="${dcEsc(b[k])}" oninput="_dc.brew.${k}=this.value">`;
  return `<div class="dc-more">
    <div class="dc-mini">드리퍼</div><div class="dc-chips">${drs}</div>
    <div class="dc-mini">그라인더 · 클릭수</div><div class="dc-chips">${grs}</div>${clickSel}
    <div class="dc-grid4">
      <div><div class="dc-mini">원두 g</div>${inp('coffee_g','15','decimal')}</div>
      <div><div class="dc-mini">물 g</div>${inp('water_g','240','decimal')}</div>
      <div><div class="dc-mini">디카페인</div><div class="dc-dec">${e.sel&&e.sel.decaf?'☕ 디카페인 원두':'아님'}</div></div>
    </div>
    <div class="dc-mini">물 온도 ${b.temp!==''&&b.temp!=null?`<b class="dc-tval">${dcEsc(dcTempLabel(b.temp))}</b>`:''}</div>
    <div class="dc-chips">${tempChips}</div>
    <div class="dc-mini dc-opt" style="margin-top:6px">저온 추출</div>
    <div class="dc-chips">${tempCold}</div>
    <div class="dc-mini">불림</div><div class="dc-chips">${bloom}</div>
    <div class="dc-mini">가수</div><div class="dc-chips">${dil}</div>
    <div class="dc-mini">총 추출 시간 ${b.time?`<b class="dc-tval">${dcEsc(b.time)}</b>`:''}</div><div class="dc-chips">${times}<button class="dc-chip" onclick="dcTimeAdj(-5)">−5초</button><button class="dc-chip" onclick="dcTimeAdj(5)">+5초</button></div>
  </div>`;
}
function dcRestOf(sel){return typeof restForSel==='function'?restForSel(sel):null;}   // 배치별 3시점 (rest.js)
function dcDegHtml(sel,deg,on){
  if(deg==null)return '로스팅 날짜 없음';
  const fz=sel&&sel.frozen?`🧊 냉동 중 (숙성 멈춤) · 냉동한 날 기준 `:'';
  const day=`<span class="dc-bigday">${sel&&sel.frozen?'':(!on||on===today()?'오늘 ':dcEsc(dcMD(on))+' 기준 ')}${deg}일째</span>`;
  const w=dcRestOf(sel);if(!w)return `${fz}${day}`;
  const st=restStage(deg,w);
  return `${fz}${day} · <span style="color:${st.c}">${st.l}</span> <small style="color:var(--muted)">(시작·최적·끝 ${restText(w)} · ${w.src})</small>`;
}
function dcDateChanged(v){ // 달력을 닫지 않도록 화면 전체를 다시 그리지 않고 디개싱 글자만 바꿈
  _dc.date=v||today();
  const el=document.getElementById('dcDegText');
  if(el&&_dc.sel){el.innerHTML=dcDegHtml(_dc.sel,dcAgeOf(_dc.sel,_dc.date),_dc.date);}
}
function dcSelect(snap){_dc.sel=snap;closeMo('moDcPick');dcRerender();}
function dcSetNum(k,n){_dc[k]=_dc[k]===n?0:n;dcRerender();}
function dcAddNote(){const v=(prompt('느낀 컵노트')||'').trim();if(v&&!_dc.notes_felt.includes(v)){_dc.notes_felt.push(v);}dcRerender();}
function dcAskBrew(k,label){const v=(prompt(label,_dc.brew[k]||'')||'').trim();if(v){_dc.brew[k]=k==='dilute_g'?v.replace(/[^0-9.]/g,''):v;}dcRerender();}
function dcTimeAdj(d){
  const m=String(_dc.brew.time||'3:00').match(/(\d+):(\d{1,2})/);
  let sec=m?(+m[1])*60+(+m[2]):180;sec=Math.max(0,sec+d);
  _dc.brew.time=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');dcRerender();
}
function dcLastOfRecipe(name){   // 그 레시피로 가장 최근에 기록한 추출값 (수정 중인 기록은 제외)
  const r=dcSortedRecords().find(x=>x.id!==(_dc&&_dc.editId)&&x.brew&&x.brew.recipe===name);
  return r?r.brew:null;
}
const DC_RECIPE_KEYS=['dripper','filter','grinder','clicks','coffee_g','water_g','dilute_g','temp','bloom','time'];   // 물(water)은 레시피를 골라도 그대로
function dcApplyPreset(i){
  const p=DC_PRESETS[i];if(!p)return;
  if(_dc.brew.recipe===p.name){_dc.brew.recipe='';dcRerender();return;}
  const last=dcLastOfRecipe(p.name),has=v=>v!==''&&v!=null;
  DC_RECIPE_KEYS.forEach(k=>{if(last&&has(last[k]))_dc.brew[k]=last[k];else if(p[k]!=null)_dc.brew[k]=p[k];else if(k==='filter')_dc.brew.filter='';});   // 필터 정보가 전혀 없는 레시피는 앞 레시피의 필터를 끌고 오지 않음   // 지난번에 쓴 값 우선, 비어 있으면 프리셋 기본값
  _dc.brew.recipe=p.name;dcRerender();
}
function dcSetRestOk(v){_dc.rest_ok=_dc.rest_ok===v?'':v;dcRerender();}   // 같은 걸 다시 누르면 해제 (비워 둬도 됨)
function dcAutoStars(e){   // 추천 별점(소수) — 고른 항목이 없으면 null
  const W=DC_STAR_W;let any=false,v=W.base;
  if(e.sweet){any=true;v+=(e.sweet-W.sweetMid)*W.sweetPer;}
  if(e.aroma_level&&W.aromaLevel[e.aroma_level]!=null){any=true;v+=W.aromaLevel[e.aroma_level];}
  if(e.acidity&&W.acidity[e.acidity]!=null){any=true;v+=W.acidity[e.acidity];}
  if((e.good||[]).length){any=true;v+=Math.min(W.goodMax,e.good.length*W.goodEach);}
  (e.cool||[]).forEach(c=>{if(W.cool[c]!=null){any=true;v+=W.cool[c];}});
  (e.issues||[]).forEach(i=>{any=true;if(i!=='문제 없음')v+=W.issue[(e.issue_level||{})[i]||'light'];});
  if(e.extraction&&e.extraction.v){any=true;if(e.extraction.v!=='ok')v+=W.extract[e.extraction.lv||'light'];}
  return any?Math.max(W.min,Math.min(W.max,v)):null;
}
function dcEffStars(e){if(e.starsMan&&e.stars)return e.stars;const a=dcAutoStars(e);return a==null?0:Math.round(a);}   // 내가 누른 별점이 우선, 없으면 추천(반올림)
function dcSetStars(n){if(_dc.starsMan&&_dc.stars===n){_dc.starsMan=false;_dc.stars=0;}else{_dc.stars=n;_dc.starsMan=true;}dcRerender();}   // 같은 별 다시 누르면 추천으로 돌아감
function dcSet(k,v){_dc[k]=_dc[k]===v?'':v;if(k==='aroma'&&_dc.aroma!==DC_AROMA_NOTES)_dc.notes_felt=[];dcRerender();}   // 같은 걸 다시 누르면 해제 (맛 균형 막대/둘 다는 한 칸이라 하나만 선택됨)
function dcIssue(v){   // '문제 없음'을 누르면 나머지 해제, 다른 문제를 누르면 '문제 없음' 해제. 문제를 새로 고르면 세기는 '살짝'
  const a=_dc.issues,N='문제 없음';
  if(v===N){_dc.issues=a.includes(N)?[]:[N];_dc.issue_level={};}
  else{const b=a.filter(x=>x!==N),i=b.indexOf(v);if(i>=0){b.splice(i,1);delete _dc.issue_level[v];}else{b.push(v);_dc.issue_level[v]='light';}_dc.issues=b;}
  dcRerender();
}
function dcIssueLv(v,lv){_dc.issue_level[v]=lv;dcRerender();}
function dcSetExt(v){const x=_dc.extraction;_dc.extraction=x.v===v?{}:(v==='ok'?{v}:{v,lv:'light'});dcRerender();}   // 같은 걸 다시 누르면 해제
function dcSetExtLv(lv){if(_dc.extraction.v&&_dc.extraction.v!=='ok'){_dc.extraction.lv=lv;dcRerender();}}
function dcSetRop(v){const o=_dc.roast_op;if(o.dir===v){o.dir='';o.lv='';}else{o.dir=v;o.lv=v==='good'?'':'light';}dcRerender();}
function dcSetRopLv(lv){if(_dc.roast_op.dir&&_dc.roast_op.dir!=='good'){_dc.roast_op.lv=lv;dcRerender();}}
function dcRopWhy(v){const a=_dc.roast_op.why,i=a.indexOf(v);if(i>=0)a.splice(i,1);else a.push(v);dcRerender();}
function dcToggle(k,v){const a=_dc[k],i=a.indexOf(v);if(i>=0)a.splice(i,1);else a.push(v);dcRerender();}
function dcSetBrew(k,v){_dc.brew[k]=_dc.brew[k]===v?'':v;dcRerender();}
function dcSetRecipe(i){
  const r=dcAllRecipes()[i];if(!r)return;
  if(_dc.brew.recipe===r.name){_dc.brew.recipe='';dcRerender();return;}
  const last=dcLastOfRecipe(r.name),has=v=>v!==''&&v!=null;
  _dc.brew.filter='';if(last)DC_RECIPE_KEYS.forEach(k=>{if(has(last[k]))_dc.brew[k]=last[k];});
  Object.assign(_dc.brew,{recipe:r.name,coffee_g:(last&&has(last.coffee_g)?last.coffee_g:r.coffee_g)||_dc.brew.coffee_g,water_g:(last&&has(last.water_g)?last.water_g:r.water_g)||_dc.brew.water_g,temp:(last&&has(last.temp)?last.temp:r.temp)||_dc.brew.temp});
  dcRerender();
}
function dcAddDripper(){
  const v=(prompt('드리퍼 이름을 입력하세요')||'').trim();
  if(v){_dc.brew.dripper=v;dcRerender();}
}
function dcSetGrinder(name){
  if(_dc.brew.grinder===name){_dc.brew.grinder='';_dc.brew.clicks='';dcRerender();return;}
  _dc.brew.grinder=name;
  const prev=dcSortedRecords().find(r=>r.brew&&r.brew.grinder===name&&r.brew.clicks);
  _dc.brew.clicks=prev?prev.brew.clicks:'';
  dcRerender();
}
function dcClick(d){
  const G=dcGrinder(_dc.brew.grinder);if(!G)return;
  const base=+_dc.brew.clicks||Math.round((G.min+G.max)/4);
  _dc.brew.clicks=String(Math.min(G.max,Math.max(G.min,base+d)));dcRerender();
}

/* ── 원두 고르기 ── */
function dcOpenPick(filter,hook,date){   // hook: 브루잉 비교(brewcmp.js)가 같은 고르기 창을 쓸 때 고른 원두를 받을 함수
  window._dcPickHook=hook||null;window._dcPickDate=hook?date:null;
  _dcPickQ=filter||'';
  document.getElementById('dcPickSearch').value=_dcPickQ;
  dcRenderPick();openMo('moDcPick');
}
let _dcPickKind='all', _dcPickAll=false;
let _dcPickSort='new', _dcPickOS='';   // 정렬 'new'(로스팅 최신순) | 'old' | 'stage'(숙성 단계순) · 원산지/구매처 칩 '' | 'origin:x' | 'shop:x'
function dcPickOS(key){_dcPickOS=_dcPickOS===key?'':key;dcRenderPick();}
function dcOSOf(s){   // 고른 원두의 원산지·구매처(통합된 이름) — 생두 목록·원두 탭과 같은 기준
  const cs=n=>(typeof canonShop==='function'?canonShop(n):n)||'';
  if(s.rb_id){const b=(db.roasted_beans||[]).find(x=>x.id===s.rb_id);return {origin:(b&&b.origin)||'',shop:cs(b?b.roastery:s.roastery)};}
  const r=s.roast_id?(db.roasts||[]).find(x=>x.id===s.roast_id):null;
  const bn=r&&typeof beanOfRoast==='function'?beanOfRoast(r):(db.beans||[]).find(x=>x.name===s.bean||x.id===s.bean_id);
  return {origin:(bn&&bn.origin)||'',shop:cs(bn&&bn.shop)};
}
const DC_PICK_DAYS=60;   // '보유 중' 보기에서 이보다 오래된 로스팅은 숨김 (전체 보기에선 보임)
function dcRenderPick(){
  _dcPickQ=document.getElementById('dcPickSearch').value;
  const q=_dcPickQ.toLowerCase().replace(/\s+/g,'');
  const t=(window._dcPickHook&&window._dcPickDate)||_dc.date||today();
  // 위쪽: 종류 · 정렬 · (원산지 / 구매처 칩). 다 마심·나눔은 항상 숨김
  const seg=(v,l)=>`<button class="dc-pf${_dcPickKind===v?' on':''}" onclick="_dcPickKind='${v}';dcRenderPick()">${l}</button>`;
  const sseg=(v,l)=>`<button class="dc-pf${_dcPickSort===v?' on':''}" onclick="_dcPickSort='${v}';dcRenderPick()">${l}</button>`;
  const norm=x=>String(x||'').toLowerCase().replace(/\s+/g,'');
  const base=dcBatchChoices().filter(c=>{
    const s=c.snap;
    if(c.held===false)return false;   // 다 마심·나눔은 안 보임
    if(_dcPickKind==='mine'&&!s.roast_id)return false;
    if(_dcPickKind==='bought'&&!s.rb_id)return false;
    if(!_dcPickAll){const d=dcAgeOf(s,t);if(s.roast_id&&d!=null&&d>DC_PICK_DAYS&&!c.drunk&&!s.frozen)return false;}   // 냉동 중인 건 오래돼도 보임
    return true;
  });
  base.forEach(c=>{c.os=dcOSOf(c.snap);});
  const srt=a=>[...new Set(a.filter(Boolean))].sort((x,y)=>String(x).localeCompare(String(y),'ko'));
  const origins=srt(base.map(c=>c.os.origin)),shops=srt(base.map(c=>c.os.shop));
  if(_dcPickOS&&!(_dcPickOS.startsWith('origin:')?origins.includes(_dcPickOS.slice(7)):shops.includes(_dcPickOS.slice(5))))_dcPickOS='';
  const oc=(key,lbl)=>`<div class="fc${_dcPickOS===key?' on':''}" onclick="dcPickOS('${dcEsc(key).replace(/'/g,"\\'")}')">${dcEsc(lbl)}</div>`;
  document.getElementById('dcPickFilters').innerHTML=`<div class="dc-pfs">${seg('all','전체')}${seg('mine','내 로스팅')}${seg('bought','산 원두')}</div>
    <div class="dc-pfs sort">${sseg('new','로스팅 최신순')}${sseg('old','오래된 순')}${sseg('stage','숙성 단계순')}</div>
    ${(origins.length||shops.length)?`<div class="filters">${origins.length?`<div class="frow">${origins.map(o=>oc('origin:'+o,o)).join('')}</div>`:''}${shops.length?`<div class="frow">${shops.map(x=>oc('shop:'+x,x)).join('')}</div>`:''}</div>`:''}
    <label class="dc-pall"><input type="checkbox" ${_dcPickAll?'checked':''} onchange="_dcPickAll=this.checked;dcRenderPick()"> ${DC_PICK_DAYS}일 지난 것도 보기</label>`;
  let list=base.filter(c=>{
    const s=c.snap;
    if(_dcPickOS.startsWith('origin:')&&c.os.origin!==_dcPickOS.slice(7))return false;
    if(_dcPickOS.startsWith('shop:')&&c.os.shop!==_dcPickOS.slice(5))return false;
    if(q&&!norm([s.bean,dcAlias(s),s.roastery,c.os.origin,c.os.shop].join(' ')).includes(q))return false;   // 이름·로스터리·원산지·구매처
    return true;
  });
  const counts={};dcList().forEach(r=>{const k=dcBatchKey(r.bean_info||{});counts[k]=(counts[k]||0)+1;});
  // 원두별로 묶기 (최근에 마신/볶은 순서 그대로)
  const groups=[],gi={};
  list.forEach((c,i)=>{
    const s=c.snap;let k,title,sub;
    if(s.rb_id){k='rb:'+s.rb_id;title=dcAlias(s);sub='';}   // 산 원두: 로스터리는 제목 칩 한 번만
    else if(s.roast_id){const r=db.roasts.find(x=>x.id===s.roast_id);const b=r?beanOfRoast(r):null;k='b:'+(b?b.id:s.bean);title=b?beanAliasFull(b):dcAlias(s);sub=b?b.name:'';}
    else{k='m:'+s.bean;title=s.bean;sub='직접 입력';}
    if(!(k in gi)){gi[k]=groups.length;groups.push({title,sub,rb:!!s.rb_id,shop:s.rb_id?(s.roastery||''):'',items:[],notes:dcBeanNotes(s).join(', '),lk:s.rb_id?['rb',s.rb_id]:(s.roast_id&&dcLiveRoast(s)&&beanOfRoast(dcLiveRoast(s))?['b',beanOfRoast(dcLiveRoast(s)).id]:null)});}
    groups[gi[k]].items.push({c,i});
  });
  // 묶음마다 가장 최근 로스팅 배치의 숙성 단계로 정렬: 최적기 → 숙성 중(곧) → 지남
  const recsAll=dcSortedRecords();
  // 같은 생두의 배치는 먼저 볶은 것부터 (= 지금 마시기 가장 좋은 것이 맨 앞). 정리된(다 마심·나눔) 배치는 뒤로
  groups.forEach(g=>{g.items.sort((a,b)=>((a.c.held===false)-(b.c.held===false))||(a.c.snap.roast_date||'').localeCompare(b.c.snap.roast_date||'')||(+a.c.snap.batch_no||0)-(+b.c.snap.batch_no||0));
    g.w=dcRestOf(g.items[0].c.snap);g.st={o:9,l:''};g.d=null;
    g.cups=dcCupsOfBean(g.items[0].c.snap,recsAll);   // 이 생두로 마신 기록 (최근 순)
    g.items.forEach(({c})=>{if(c.held===false)return;const d=dcAgeOf(c.snap,t);if(d==null||!g.w)return;const st=restStage(d,dcRestOf(c.snap)||g.w);
      if(st.o<g.st.o||(st.o===g.st.o&&(st.wait??0)<(g.st.wait??0))){g.st=st;g.d=d;}});});   // 가장 마시기 좋은 배치 기준
  if(_dcPickSort==='stage')groups.sort((a,b)=>a.st.o-b.st.o||(a.st.wait??0)-(b.st.wait??0)||(a.d??999)-(b.d??999));
  else{   // 로스팅 날짜 기준: 원두 묶음은 (최신순이면 가장 최근 / 오래된 순이면 가장 오래된) 로스팅 날짜로, 묶음 안 배치도 같은 방향
    const dir=_dcPickSort==='old'?1:-1,dk=x=>x.c.snap.roast_date||'';
    groups.forEach(g=>{
      g.items.sort((a,b)=>{const x=dk(a),y=dk(b);if(!x!==!y)return x?-1:1;return dir*x.localeCompare(y)||dir*((+a.c.snap.batch_no||0)-(+b.c.snap.batch_no||0));});
      const ds=g.items.map(dk).filter(Boolean);g.dmax=ds.reduce((a,b)=>a>b?a:b,'');g.dmin=ds.reduce((a,b)=>a<b?a:b,ds[0]||'');
    });
    groups.sort((a,b)=>{const x=dir<0?a.dmax:a.dmin,y=dir<0?b.dmax:b.dmin;if(!x!==!y)return x?-1:1;return dir*x.localeCompare(y);});
  }
  const SEC={0:'🟢 지금 최적기',1:'🟡 최적기 전',2:'⚪ 최적기 후',3:'🔴 지남',9:'날짜 없음'};let lastSec=null;
  document.getElementById('dcPickList').innerHTML=groups.map(g=>{const head=_dcPickSort==='stage'&&g.st.o!==lastSec?`<div class="dc-psec">${SEC[g.st.o]||''}</div>`:'';lastSec=g.st.o;return head+`<div class="dc-pg">
    <div class="dc-pg-t">${g.rb?`<span class="rb-shop">${dcEsc(g.shop||'구매')}</span> `:''}${g.lk?bdLink(dcEsc(g.title),g.lk[0],g.lk[1]):dcEsc(g.title)}<span>${dcEsc([g.sub,g.w?`숙성 ${restText(g.w)}`:''].filter(Boolean).join(' · '))}</span>${g.notes?`<span class="dc-notes">🍑 ${dcEsc(g.notes)}</span>`:''}${(()=>{const r=g.cups&&g.cups[0];if(!r)return '';const bb=dcBrewBrief(r.brew),rs=(r.bean_info||{}).roast_date;
      return `<span class="dc-ev">최근 ${dcEsc(dcMD(r.date))} 마신 잔${rs?` (${dcEsc(dcMD(rs))} 배치)`:''} · ${dcEsc(dcBrief(r))}</span>${bb?`<span class="dc-ev dim">☕ ${dcEsc(bb)}</span>`:''}`;})()}</div>
    <div class="dc-pg-items">${g.items.map(({c,i})=>{const s=c.snap,d=dcAgeOf(s,t),n=counts[dcBatchKey(s)]||0,lc=dcCupsFor(s,recsAll)[0];
      return `<button class="dc-pb${c.drunk?' drunk':''}${c.held===false?' off':''}${s.frozen?' frz':''}" onclick="dcPickIdx(${i})"><b>${dcEsc(dcHeadParts(s)||'날짜 없음')}</b>${s.roast_id&&dcSnapInfoHtml(s)?`<span class="dc-pb-info">${dcSnapInfoHtml(s)}</span>`:''}<span>${[d!=null?(s.frozen?'🧊 ':'오늘 ')+d+'일째':'',n?n+'잔':'',c.held===false?'정리됨':''].filter(Boolean).join(' · ')}</span>${lc?`<span class="dc-pb-ev">최근 ${dcEsc(dcBrief(lc,3))}</span>`:''}</button>`;}).join('')}</div></div>`;}).join('')
    ||`<div class="dc-empty">맞는 원두가 없어요.${_dcPickAll?'':` 아래 체크로 ${DC_PICK_DAYS}일 지난 것도 볼 수 있어요.`}</div>`;
  window._dcPickList=list;
}
function dcPicked(snap){const h=window._dcPickHook;if(h){window._dcPickHook=null;closeMo('moDcPick');h(snap);}else dcSelect(snap);}   // 고르기 창에서 고른 원두
function dcPickIdx(i){const c=(window._dcPickList||[])[i];if(c)dcPicked({...c.snap});}
function dcPickManual(){
  const name=document.getElementById('dcManName').value.trim();
  if(!name){alert('원두 이름을 넣어 주세요.');return;}
  dcPicked({roast_id:'',bean:name,roast_date:document.getElementById('dcManDate').value,mode:'',dtr:'',loss:'',batch_no:'',manual:true});
}

/* ── 저장 ── */
function dcClean(o){ // 빈 값은 저장 안 함 (동기화 용량 절약)
  const out={};Object.entries(o).forEach(([k,v])=>{
    if(v===''||v==null||(Array.isArray(v)&&!v.length))return;
    if(typeof v==='object'&&!Array.isArray(v)){const c=dcClean(v);if(Object.keys(c).length)out[k]=c;return;}
    out[k]=v;});
  return out;
}
function dcSave(){
  const e=_dc;
  if(!e.sel){alert('원두를 골라 주세요.');return;}
  const effStars=dcEffStars(e);
  if(!effStars){alert('만족도(별)를 눌러 주세요. (위 항목을 고르면 추천 별점이 채워져요)');return;}
  const list=dcList(),selSnap=e.sel;
  const old=e.editId?list.find(x=>x.id===e.editId):null;
  const rec=dcClean({
    id:e.editId||('dc_'+genId()),
    date:e.date,
    bean_info:{roast_id:e.sel.roast_id,bean_id:e.sel.bean_id,rb_id:e.sel.rb_id,roastery:e.sel.roastery,decaf:e.sel.decaf||'',bean:e.sel.bean,roast_date:e.sel.roast_date,mode:e.sel.mode,dtr:e.sel.dtr,loss:e.sel.loss,batch_no:e.sel.batch_no,manual:e.sel.manual||'',frozen:e.sel.frozen||''},
    degas_days:dcDays(e.date,e.sel.roast_date),rest_ok:e.rest_ok||'',
    stars:effStars,stars_auto:(()=>{const a=dcAutoStars(e);return a==null?'':+a.toFixed(1);})(),stars_man:e.starsMan&&e.stars?1:'',   // 직접 누른 별점일 때만 1 (추천을 그대로 받아들였으면 저장 안 함)
    sweet:e.sweet||'',acidity:e.acidity,aroma:e.aroma,notes_felt:e.notes_felt.slice(),aroma_level:e.aroma_level,aroma_types:e.aroma_types.slice(),aroma_where:e.aroma_where.slice(),issues:e.issues.slice(),
    issue_level:Object.fromEntries(Object.entries(e.issue_level||{}).filter(([k])=>e.issues.includes(k)&&k!=='문제 없음')),
    extraction:e.extraction&&e.extraction.v?{...e.extraction}:'',
    roast_op:e.sel.roast_id&&(e.roast_op.dir||e.roast_op.why.length)?{dir:e.roast_op.dir,lv:e.roast_op.lv,why:e.roast_op.why.slice()}:'',
    balance:e.balance,strength:e.strength,good:e.good.slice(),bad:e.bad.slice(),
    cool:e.cool.slice(),memo_hot:(e.memo_hot||'').trim(),memo_cool:(e.memo_cool||'').trim(),
    brew:{...e.brew},memo:(e.memo||'').trim(),
    created_at:old?old.created_at:Date.now(),
    updated_at:old?Date.now():'',
  });
  if(old)list[list.indexOf(old)]=rec;else list.push(rec);
  saveDB();
  const wasEdit=!!old;
  dcNew();renderDailyCup();
  if(!wasEdit)window.scrollTo(0,0);
  if(!wasEdit&&typeof frozenAfterCup==='function')frozenAfterCup(selSnap);   // 냉동 봉지 수 안내 · 0봉이면 냉동 표시 해제
  document.getElementById('saveInd').textContent=wasEdit?'☕ 수정됨':'☕ 저장됨';
}
function dcCancelEdit(){dcNew();renderDailyCup();}

/* ── 기록 / 분석 탭 ── */
function dcTabsHtml(){
  return `<div class="dc-tabs"><button class="${_dcTab==='list'?'on':''}" onclick="_dcTab='list';dcRerender()">기록 보기</button>
    <button class="${_dcTab==='ana'?'on':''}" onclick="_dcTab='ana';dcRerender()">분석</button></div>`+
    (_dcTab==='ana'?dcAnaHtml():dcListHtml());
}
/* ── 공통 도우미 ── */
function dcCut(n){const d=new Date();d.setDate(d.getDate()-n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
const dcOriGroup=o=>/케냐|kenya/i.test(o||'')?'케냐':/에티오피아|ethiopia/i.test(o||'')?'에티오피아':'그 외';
function dcInfo(r){   // 기록 한 건의 원두 정보 (전부 db 에서 그때그때 찾음)
  const s=r.bean_info||{},roast=dcLiveRoast(s),rb=s.rb_id?(db.roasted_beans||[]).find(x=>x.id===s.rb_id):null;
  let bean=null;
  if(roast)bean=beanOfRoast(roast);
  else if(s.bean_id)bean=(db.beans||[]).find(b=>b.id===s.bean_id)||null;
  if(!bean&&s.bean&&!s.rb_id)bean=(db.beans||[]).find(b=>b.name===s.bean)||null;
  const kind=s.rb_id?'rb':s.roast_id?'own':'etc',src=kind==='rb'?rb:bean;
  const oriRaw=(src&&src.origin)||'',proc=((src&&src.process)||'')+' '+(s.bean||'');
  return {kind,roast,rb,bean,oriRaw,ori:dcOriGroup(oriRaw||s.bean),wash:/wash|워시드/i.test(proc),zone:roast?roastZone(roast):'',less:r.rest_ok==='less',frozen:!!s.frozen};
}
function dcNameTxt(r){const s=r.bean_info||{};return (s.rb_id&&s.roastery?s.roastery+' · ':'')+dcAlias(s);}
function dcNameHtml(r){const s=r.bean_info||{};return (s.rb_id?`<span class="rb-shop">${dcEsc(s.roastery||'구매')}</span> `:'')+dcEsc(dcAlias(s));}
function dcNameLink(r){   // [로스터리 칩] 이름 — 이름을 누르면 생두 보드(산 원두는 산 원두 보드)
  const s=r.bean_info||{},I=dcInfo(r),t=dcEsc(dcAlias(s)),chip=s.rb_id?`<span class="rb-shop">${dcEsc(s.roastery||'구매')}</span> `:'';
  if(I.kind==='rb'&&I.rb)return chip+bdLink(t,'rb',s.rb_id);
  if(I.kind==='own'&&I.roast)return bdLink(t,'r',s.roast_id);
  if(I.bean)return bdLink(t,'b',I.bean.id);
  return chip+t;
}
function dcAnaOpen(id){   // 점/이름을 누르면 그 잔의 원두 생두 보드
  const r=dcList().find(x=>x.id===id);if(!r)return;const s=r.bean_info||{},I=dcInfo(r);
  if(I.kind==='rb'&&I.rb)openBoardRb(s.rb_id);else if(I.kind==='own'&&I.roast)openBoardRoast(s.roast_id);else if(I.bean)openBoardBean(I.bean.id);
}
function dcSt(k,v){   // 칩 누름 (같은 원산지 칩을 다시 누르면 해제)
  if(k==='P')_dcP=v;else if(k==='K')_dcKind=v;else if(k==='O')_dcOri=_dcOri===v?'':v;
  else if(k==='AP')_dcAP=v;else if(k==='AY')_dcAY=v;else if(k==='ACat')_dcACat=v;else if(k==='LY')_dcLY=v;else if(k==='LOri')_dcLOri=v;
  dcRerender();
}
function dcChipRow(items,cur,key){return `<div class="dc-frow">${items.map(i=>`<div class="fc${cur===i.v?' on':''}${i.dim?' dim':''}" onclick="dcSt('${key}','${dcEsc(i.v).replace(/'/g,"\\'")}')">${i.h||dcEsc(i.l)}</div>`).join('')}</div>`;}
function dcToggleRow(id){_dcOpen[id]=!_dcOpen[id];dcRerender();}
function dcGoNow(){   // 홈의 '지금 마실 원두'로
  dashGoTab('dash');setTimeout(()=>{const e=document.getElementById('dashNow');if(e)e.scrollIntoView({block:'start'});},80);
}

/* ── 기록 보기: 최근에 뭘 마셨나 시간순 훑기 ── */
function dcListLine(r){
  const s=r.bean_info||{},I=dcInfo(r),rd=s.roast_date||(I.roast&&I.roast.date)||'';
  const ex=dcExtLabel(r.extraction),pr=[...(r.bad||[]),...dcIssList(r)];
  const rest=[r.degas_days!=null?r.degas_days+'일째':'',r.stars?'★'+r.stars:'',r.sweet?'단맛'+r.sweet:'',ex?'추출 '+ex:'',pr.length?'문제 '+pr.join(', '):''].filter(Boolean).join(' · ');
  const inf=I.kind==='own'?dcSnapInfoHtml(s,{zone:false}):'';   // 그날 마신 원두 상태: 모드 · DTR · 손실
  return `${dcNameLink(r)}${rd?' '+dcEsc(dcMD(rd)):''}${inf?' · '+inf:''}${rest?' · '+dcEsc(rest):''}${r.rest_ok==='less'?' <small class="dc-less">(디게싱 덜 됨)</small>':''}`;
}
function dcListDetail(r){
  const brief=dcBrief(r).replace(/^★\d+( · )?/,''),bf=dcBrewFull(r.brew);
  const tags=[...(r.good||[]),...(r.notes_felt||[])].join(', ');
  const memos=[['🔥',r.memo_hot],['🌡',r.memo_cool],['',r.memo]].filter(m=>m[1]).map(m=>`<div class="dc-rc-m">${m[0]} “${dcEsc(m[1])}”</div>`).join('');
  return `<div class="dc-tdet">${brief?`<div class="dc-rc-b">${dcEsc(brief)}</div>`:''}${tags?`<div class="dc-rc-b dim">${dcEsc(tags)}</div>`:''}${memos}${dcRopHtml(r)}${bf?`<div class="dc-hc-r">☕ ${dcEsc(bf)}</div>`:''}
    <div class="dc-row-btns"><button class="btn2" onclick="dcEdit('${r.id}')">수정</button><button class="btnd" onclick="dcDelete('${r.id}')">삭제</button></div></div>`;
}
function dcListHtml(){
  const all=dcSortedRecords();
  if(!all.length)return '<div class="dc-empty">아직 기록이 없어요. 위에서 원두와 별점만 넣고 저장해 보세요.</div>';
  const cut=_dcP==='week'?dcCut(6):_dcP==='2w'?dcCut(13):'';
  const base=all.filter(r=>(!cut||r.date>=cut)&&(_dcKind==='all'||dcInfo(r).kind===_dcKind));
  const origins=[...new Set(base.map(r=>dcInfo(r).oriRaw).filter(Boolean))].sort((x,y)=>x.localeCompare(y,'ko'));
  if(_dcOri&&!origins.includes(_dcOri))_dcOri='';
  const list=base.filter(r=>!_dcOri||dcInfo(r).oriRaw===_dcOri);
  const lab=_dcP==='week'?'이번 주':_dcP==='2w'?'최근 2주':'전체';
  const chips=`<div class="dc-frow">${[['week','이번 주'],['2w','2주'],['all','전체']].map(([v,l])=>`<div class="fc${_dcP===v?' on':''}" onclick="dcSt('P','${v}')">${l}</div>`).join('')}</div>
    <div class="dc-frow">${[['all','전체'],['own','내 로스팅'],['rb','산 원두']].map(([v,l])=>`<div class="fc${_dcKind===v?' on':''}" onclick="dcSt('K','${v}')">${l}</div>`).join('')}</div>
    ${origins.length?`<div class="dc-frow"><div class="fc${_dcOri===''?' on':''}" onclick="_dcOri='';dcRerender()">전체</div>${origins.map(o=>`<div class="fc${_dcOri===o?' on':''}" onclick="dcSt('O','${dcEsc(o).replace(/'/g,"\\'")}')">${dcEsc(o)}</div>`).join('')}</div>`:''}`;
  // 맨 위 요약
  const sv=list.map(r=>+r.stars).filter(v=>v>0),avg=sv.length?sv.reduce((x,y)=>x+y,0)/sv.length:null;
  const best=list.reduce((m,r)=>(!m||(+r.stars||0)>(+m.stars||0))?r:m,null);
  const bs=best&&best.bean_info?best.bean_info:{},bI=best?dcInfo(best):null,brd=best?(bs.roast_date||(bI.roast&&bI.roast.date)||''):'';
  const sum=list.length?`<div class="dc-sum">${lab} ${list.length}잔${avg!=null?` · 평균 ★${avg.toFixed(1)}`:''}${best&&best.stars?` · 가장 좋았던 잔: ${dcNameHtml(best)}${brd?' · '+dcEsc(dcMD(brd)):''} · ★${best.stars}`:''}</div>`:`<div class="dc-sum">${lab} 0잔</div>`;
  const unseen=dcBatchChoices().filter(c=>!c.drunk&&c.held!==false).length;
  const unseenLine=unseen?`<div class="dc-unseen" onclick="dcGoNow()">아직 안 마셔 본 원두 ${unseen}개 ▸</div>`:'';
  // 날짜별 묶음
  const days=[];list.forEach(r=>{const d=days.length&&days[days.length-1].d===r.date?days[days.length-1]:(days.push({d:r.date,rs:[]}),days[days.length-1]);d.rs.push(r);});
  const WD=['일','월','화','수','목','금','토'];
  const body=days.map(g=>{const wd=WD[new Date(g.d+'T00:00:00').getDay()]||'';
    return `<div class="dc-dh">${dcEsc(dcMD(g.d))} <span>${wd} · ${g.rs.length}잔</span></div>`+g.rs.map(r=>`<div class="dc-tr${cupEarly(r)?' early':''}"><div class="dc-tline" onclick="dcToggleRow('${r.id}')">${dcListLine(r)} <i class="dc-chev">${_dcOpen[r.id]?'▴':'▾'}</i></div>${_dcOpen[r.id]?dcListDetail(r):''}</div>`).join('');}).join('');
  return `${chips}${sum}${unseenLine}${body||'<div class="dc-empty">이 조건에 마신 기록이 없어요</div>'}`;
}
function dcEdit(id){
  const r=dcList().find(x=>x.id===id);if(!r)return;
  const s=r.bean_info||{};
  const live=s.roast_id?db.roasts.find(x=>x.id===s.roast_id):null;
  const liveRb=s.rb_id&&typeof rbList==='function'?rbList().find(x=>x.id===s.rb_id):null;
  _dc={editId:r.id,rest_ok:r.rest_ok||'',date:r.date,sel:live?dcSnapFromRoast(live):liveRb?rbSnap(liveRb):{...s},stars:r.stars||0,balance:r.balance||'',strength:r.strength||'',
       good:(r.good||[]).slice(),bad:(r.bad||[]).slice(),
       sweet:+r.sweet||0,acidity:r.acidity||'',aroma:r.aroma||'',notes_felt:(r.notes_felt||[]).slice(),aroma_level:r.aroma_level||'',aroma_types:(r.aroma_types||[]).slice(),aroma_where:(r.aroma_where||[]).slice(),issues:(r.issues||[]).slice(),issue_level:{...(r.issue_level||{})},cool:(r.cool||[]).slice(),memo_hot:r.memo_hot||'',memo_cool:r.memo_cool||'',
       extraction:{...(r.extraction||{})},roast_op:{dir:'',lv:'',why:[],...(r.roast_op||{}),why:((r.roast_op||{}).why||[]).slice()},starsMan:!!r.stars_man||(r.stars_auto==null&&!!r.stars),   // stars_man 있으면 직접 누른 별점 / 추천 별점만 있고 stars_man 없으면 추천을 받아들인 것 / 둘 다 없는 옛 기록은 직접 고른 것으로 취급
       brew:{recipe:'',dripper:'',grinder:'',clicks:'',coffee_g:'',water_g:'',temp:'',time:'',bloom:'',dilute_g:'',water:'',...(r.brew||{})},memo:r.memo||'',more:true};
  renderDailyCup();window.scrollTo(0,0);
}
function dcDelete(id){
  const r=dcList().find(x=>x.id===id);if(!r)return;
  if(!confirm(`이 기록을 삭제할까요? 되돌릴 수 없어요.\n\n${dcSummary(r)}`))return;
  db.dailycups=dcList().filter(x=>x.id!==id);
  saveDB();if(_dc&&_dc.editId===id)dcNew();dcRerender();
}

/* ── 분석 ── */
/* ═══ 분석: 여러 생두를 가로질러 패턴 찾기 — SVG 직접 그림, 저장 데이터 없음, 결론 문장 없이 그래프와 사실만 ═══ */
const dcAvg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
const DC_ORI_COLOR={'케냐':'#f5a524','에티오피아':'#7ed6a5','그 외':'#8fa3b8'};
function dcAnaRecs(){const cut=_dcAP==='30'?dcCut(29):'';return dcSortedRecords().filter(r=>!cut||r.date>=cut);}
function dcShapeSvg(shape,x,y,st){
  const a=`style="${st}"`;
  if(shape==='sq')return `<rect x="${x-4}" y="${y-4}" width="8" height="8" ${a}/>`;
  if(shape==='tri')return `<polygon points="${x},${y-5.5} ${x+5.5},${y+4} ${x-5.5},${y+4}" ${a}/>`;
  if(shape==='dia')return `<polygon points="${x},${y-6} ${x+6},${y} ${x},${y+6} ${x-6},${y}" ${a}/>`;
  return `<circle cx="${x}" cy="${y}" r="4.6" ${a}/>`;
}
function dcScatter(o){   // o:{pts:[{x,y,id,color,shape,hollow,faint}],xmin,xmax,ymin,ymax,xt,band,xlab,ylab,ytn}
  const W=340,H=230,L=34,R=10,T=10,B=30,pw=W-L-R,ph=H-T-B;
  const X=v=>L+(v-o.xmin)/(o.xmax-o.xmin)*pw,Y=v=>T+(1-(v-o.ymin)/(o.ymax-o.ymin))*ph;
  let g='';
  for(let v=Math.ceil(o.ymin);v<=o.ymax;v++)g+=`<line x1="${L}" y1="${Y(v)}" x2="${W-R}" y2="${Y(v)}" class="dc-gl"/><text x="${L-6}" y="${Y(v)+3.5}" text-anchor="end" class="dc-ax">${v}</text>`;
  o.xt.forEach(v=>{g+=`<line x1="${X(v)}" y1="${T}" x2="${X(v)}" y2="${T+ph}" class="dc-gl v"/><text x="${X(v)}" y="${T+ph+13}" text-anchor="middle" class="dc-ax">${o.xtf?o.xtf(v):v}</text>`;});
  if(o.band)g+=`<rect x="${X(o.band[0])}" y="${T}" width="${Math.max(2,X(o.band[1])-X(o.band[0]))}" height="${ph}" class="dc-band"/>`;
  g+=`<text x="${L+pw/2}" y="${H-3}" text-anchor="middle" class="dc-ax">${dcEsc(o.xlab||'')}</text><text x="9" y="${T+ph/2}" transform="rotate(-90 9 ${T+ph/2})" text-anchor="middle" class="dc-ax">${dcEsc(o.ylab||'')}</text>`;
  // 같은 자리에 겹치는 점은 옆으로 펼침(평균 내지 않음)
  const grp={};o.pts.forEach(p=>{const k=Math.round(X(p.x)/3)+','+Math.round(Y(p.y)/3);(grp[k]=grp[k]||[]).push(p);});
  Object.values(grp).forEach(a=>a.forEach((p,i)=>{p.px=X(p.x)+(i-(a.length-1)/2)*8;p.py=Y(p.y);}));
  const pts=[...o.pts.filter(p=>p.faint),...o.pts.filter(p=>!p.faint)];
  pts.forEach(p=>{
    const st=p.hollow?`fill:none;stroke:${p.color};stroke-width:1.7`:`fill:${p.color};fill-opacity:.88`;
    g+=`<g opacity="${p.faint?.2:1}">${dcShapeSvg(p.shape,p.px,p.py,st)}</g>`;
  });
  pts.forEach(p=>{g+=`<circle cx="${p.px}" cy="${p.py}" r="10" class="dc-hit" onclick="dcAnaOpen('${p.id}')"/>`;});
  return `<svg viewBox="0 0 ${W} ${H}" class="dc-svg" role="img">${g}</svg>`;
}
const dcYVal=(r,y)=>y==='sweet'?(+r.sweet||0):(+r.stars||0);
function dcYToggle(cur,key){return `<div class="dc-frow">${[['stars','별점'],['sweet','단맛']].map(([v,l])=>`<div class="fc${cur===v?' on':''}" onclick="dcSt('${key}','${v}')">${l}</div>`).join('')}</div>`;}

/* ① 카테고리별 디게싱 */
function dcCatKey(I){return I.kind==='rb'?'산 원두 · '+I.ori:`${I.ori} · ${I.wash?'워시드':'그 외 가공'} · ${I.zone||'구간 없음'}`;}
function dcAnaDegas(recs){
  const use=recs.filter(r=>{const I=dcInfo(r);return r.degas_days!=null&&r.degas_days!==''&&I.kind!=='etc'&&!I.frozen&&(_dcAY==='stars'?+r.stars>0:+r.sweet>0);});
  const cats={};use.forEach(r=>{(cats[dcCatKey(dcInfo(r))]=cats[dcCatKey(dcInfo(r))]||[]).push(r);});
  const keys=Object.keys(cats).sort((a,b)=>cats[b].length-cats[a].length);
  if(!keys.length)return `<div class="dc-card"><div class="dc-ana-t">① 카테고리별 디게싱 <span class="dc-opt">며칠째부터 맛있어지나</span></div><div class="dc-empty">이 기간에 그릴 기록이 없어요</div></div>`;
  if(!cats[_dcACat])_dcACat=keys[0];
  const sel=cats[_dcACat];
  const pts=[];Object.entries(cats).forEach(([k,rs])=>rs.forEach(r=>{pts.push({x:+r.degas_days,y:dcYVal(r,_dcAY),id:r.id,color:k===_dcACat?'#f5a524':'#8fa3b8',shape:'c',hollow:dcInfo(r).less,faint:k!==_dcACat});}));
  // 숙성 추정(rest.js) 띠: 카테고리 안에서 추정이 같을 때만
  const ws={};sel.forEach(r=>{const s=r.bean_info||{},k=dcBatchKey(s);if(!(k in ws)){const w=dcRestOf(s);ws[k]=w?w.optMin+'~'+w.optMax:null;}});
  const uq=[...new Set(Object.values(ws))];
  const band=uq.length===1&&uq[0]?uq[0].split('~').map(Number):null;
  const maxD=Math.max(14,...pts.map(p=>p.x),band?band[1]+2:0),xmax=Math.ceil(maxD/7)*7;
  const svg=dcScatter({pts,xmin:0,xmax,ymin:_dcAY==='sweet'?1:1,ymax:5,xt:Array.from({length:xmax/7+1},(_,i)=>i*7),xlab:'며칠째',ylab:_dcAY==='sweet'?'단맛':'별점',band});
  const hi=sel.filter(r=>+r.stars>=4),first=hi.length?Math.min(...hi.map(r=>+r.degas_days)):null;
  const fact=hi.length?`별 4 이상이 처음 나온 날: <b>${first}일째</b> (${sel.length}잔 중 ${hi.length}잔)`:`별 4 이상이 아직 없어요 (${sel.length}잔)`;
  const big=keys.filter(k=>cats[k].length>=3||k===_dcACat),small=keys.filter(k=>!big.includes(k));   // 기록 적은 카테고리는 접어 둠
  // 카테고리 칩: 구간 이름은 화면 글자 '라이트'(울트라 라이트 포함)로, 색은 원래 구간 색 (노랑/연두로 구분)
  const catHtml=k=>{const I=dcInfo(cats[k][0]);if(I.kind==='rb'||!I.zone)return dcEsc(k);return dcEsc(k.slice(0,k.lastIndexOf(' · ')+3))+zoneHtml(I.zone);};
  const chips=dcChipRow([...(_dcCatMore?keys:big).map(k=>({v:k,l:`${k} (${cats[k].length})`,h:`${catHtml(k)} (${cats[k].length})`,dim:cats[k].length<3}))],_dcACat,'ACat')+(small.length?`<div class="dc-frow"><div class="fc" onclick="_dcCatMore=!_dcCatMore;dcRerender()">${_dcCatMore?'기록 적은 카테고리 접기 ▴':`기록 적은 카테고리 ${small.length}개 ▾`}</div></div>`:'');
  return `<div class="dc-card"><div class="dc-ana-t">① 카테고리별 디게싱 <span class="dc-opt">며칠째부터 맛있어지나</span></div>
    ${dcYToggle(_dcAY,'AY')}${chips}${svg}
    <div class="dc-ana-note">진한 점 = 고른 카테고리, 옅은 점 = 나머지 · 속 빈 점 = 디게싱 덜 됨 · 냉동했다가 마신 잔 제외${band?` · 옅은 띠 = 숙성 추정 구간 ${band[0]}~${band[1]}일(rest.js)`:' · 배치마다 숙성 추정이 달라 띠는 그리지 않았어요'}</div>
    <div class="dc-fact">${fact}${sel.length<3?' <small class="dc-less">· 기록 적음</small>':''}</div></div>`;
}

/* ② 손실률과 맛 — 내 로스팅만 */
function dcAnaLoss(recs){
  const MS={'1':'c','2':'sq','3':'tri'};
  const all=[];recs.forEach(r=>{const I=dcInfo(r);if(I.kind!=='own'||!I.roast)return;const L=alLoss(I.roast);if(!L||L.bad)return;const y=dcYVal(r,_dcLY);if(!(y>0))return;all.push({r,I,x:+L.v,y,mode:String(I.roast.mode||'')});});
  const lst=_dcLOri==='all'?all:all.filter(a=>a.I.ori===_dcLOri);
  const head=`<div class="dc-ana-t">② 손실률과 맛 <span class="dc-opt">내 로스팅만</span></div>${dcYToggle(_dcLY,'LY')}${dcChipRow([['all','전체'],['케냐','케냐'],['에티오피아','에티오피아'],['그 외','그 외']].map(([v,l])=>({v,l})),_dcLOri,'LOri')}`;
  if(!lst.length)return `<div class="dc-card">${head}<div class="dc-empty">그릴 기록이 없어요</div></div>`;
  const xs=lst.map(a=>a.x),xmin=Math.floor(Math.min(...xs)-0.5),xmax=Math.max(xmin+3,Math.ceil(Math.max(...xs)+0.5));
  const pts=lst.map(a=>({x:a.x,y:a.y,id:a.r.id,color:DC_ORI_COLOR[a.I.ori],shape:MS[a.mode]||'dia',hollow:a.I.less}));
  const svg=dcScatter({pts,xmin,xmax,ymin:1,ymax:5,xt:Array.from({length:xmax-xmin+1},(_,i)=>xmin+i),xtf:v=>v+'%',xlab:'손실률',ylab:_dcLY==='sweet'?'단맛':'별점'});
  const lg=`<div class="dc-leg">${Object.entries(DC_ORI_COLOR).map(([k,c])=>`<span><i style="background:${c}"></i>${k}</span>`).join('')}<span>● 모드 1</span><span>■ 모드 2</span><span>▲ 모드 3</span><span>◆ 그 외</span><span>○ 디게싱 덜 됨</span></div>`;
  return `<div class="dc-card">${head}${svg}${lg}<div class="dc-ana-note">${lst.length}잔 · 같은 배치를 여러 번 마셨으면 점이 여러 개 · 무게가 부정확한 옛 기록(⚠)은 제외${lst.length<3?' · <b>기록 적음</b>':''}</div></div>`;
}

/* ③ 내 로스팅 vs 산 원두 */
function dcAnaCompare(recs){
  const less=recs.filter(r=>r.rest_ok==='less').length,ok=recs.filter(r=>r.rest_ok!=='less');
  const AL={'없음':0,'스침':1,'또렷':2,'강함':3};
  const grp={own:ok.filter(r=>dcInfo(r).kind==='own'),rb:ok.filter(r=>dcInfo(r).kind==='rb')};
  const met=[['평균 별점',r=>+r.stars>0?+r.stars:null,5],['평균 단맛',r=>+r.sweet>0?+r.sweet:null,5],['향 세기 평균 (없음0·스침1·또렷2·강함3)',r=>AL[r.aroma_level]!=null?AL[r.aroma_level]:null,3]];
  let y=6,g='';
  met.forEach(([t,f,mx])=>{
    g+=`<text x="0" y="${y+10}" class="dc-ax b">${dcEsc(t)}</text>`;y+=16;
    [['내 로스팅','own','#f5a524'],['산 원두','rb','#6fb1ff']].forEach(([l,k,c])=>{
      const v=grp[k].map(f).filter(x=>x!=null),n=v.length,a=n?dcAvg(v):null,w=a==null?0:a/mx*170;
      g+=`<g opacity="${n&&n<3?.45:1}"><text x="0" y="${y+11}" class="dc-ax">${l}</text><rect x="64" y="${y+2}" width="170" height="13" rx="3" class="dc-track"/><rect x="64" y="${y+2}" width="${w}" height="13" rx="3" style="fill:${c}"/><text x="240" y="${y+12}" class="dc-ax v">${a==null?'-':a.toFixed(1)} · ${n}잔${n&&n<3?' (기록 적음)':''}</text></g>`;y+=22;
    });
    y+=6;
  });
  return `<div class="dc-card"><div class="dc-ana-t">③ 내 로스팅 vs 산 원두</div><svg viewBox="0 0 340 ${y}" class="dc-svg">${g}</svg>
    <div class="dc-ana-note">디게싱 '덜 됨' 기록 ${less}잔은 빼고 계산했어요 · 직접 입력한 원두는 제외</div></div>`;
}

/* ④ 문제·추출 점검 */
const DC_ISS6=['떫음','목마름','풋내','탄향·연기','발효취','향 약함'];
const DC_ISS_COLOR=['#f5a524','#7ed6a5','#6fb1ff','#c792ea','#ff7864','#9aa5b1'];
const DC_BAD_TO_NEW={'풋내·곡물 냄새':'풋내','탄맛·스모키':'탄향·연기','발효취·술 냄새':'발효취'};
function dcIssueEvents(r){   // 문제 이름(옛 bad 태그도 같은 이름으로 합침) + 세기
  const seen=new Set(),out=[];
  dcBadAll(r).map(x=>DC_BAD_TO_NEW[x]||x).forEach(n=>{if(DC_ISS6.includes(n)&&!seen.has(n)){seen.add(n);out.push({n,lv:(r.issue_level||{})[n]==='strong'?'s':'l'});}});
  return out;
}
function dcStackRows(groups){   // groups:[{label,cups,ev:{이름:{s,l}}}]
  if(!groups.length)return '<div class="dc-empty">그릴 기록이 없어요</div>';
  const tot=g=>DC_ISS6.reduce((a,n)=>a+((g.ev[n]||{}).s||0)+((g.ev[n]||{}).l||0),0);
  const mx=Math.max(1,...groups.map(tot));let y=4,s='';
  groups.forEach(g=>{
    let x=104;const t=tot(g);
    s+=`<g opacity="${g.cups<3?.5:1}"><text x="0" y="${y+11}" class="dc-ax">${dcEsc(g.label.length>14?g.label.slice(0,13)+'…':g.label)}</text><rect x="104" y="${y+1}" width="170" height="14" rx="3" class="dc-track"/>`;
    DC_ISS6.forEach((n,i)=>{const e=g.ev[n]||{};[['s',1],['l',.38]].forEach(([k,op])=>{const c=e[k]||0;if(!c)return;const w=c/mx*170;s+=`<rect x="${x}" y="${y+1}" width="${w}" height="14" style="fill:${DC_ISS_COLOR[i]};fill-opacity:${op}"/>`;x+=w;});});
    s+=`<text x="${282}" y="${y+12}" class="dc-ax v">${t}회 · ${g.cups}잔${g.cups<3?' ·적음':''}</text></g>`;y+=22;
  });
  return `<svg viewBox="0 0 340 ${y}" class="dc-svg">${s}</svg>`;
}
function dcAnaIssues(recs){
  const build=keyf=>{const m={};recs.forEach(r=>{const k=keyf(r);if(k==null)return;const g=m[k]=m[k]||{label:k,cups:0,ev:{}};g.cups++;dcIssueEvents(r).forEach(e=>{const o=g.ev[e.n]=g.ev[e.n]||{s:0,l:0};o[e.lv]++;});});return Object.values(m);};
  const byRecipe=build(r=>(r.brew&&r.brew.recipe)||'레시피 없음').sort((a,b)=>b.cups-a.cups);
  const byTemp=build(r=>{const t=r.brew&&r.brew.temp;return /^\d+(\.\d+)?$/.test(String(t==null?'':t))?t+'°C':null;}).sort((a,b)=>parseFloat(a.label)-parseFloat(b.label));
  const ex={under:0,ok:0,over:0};recs.forEach(r=>{if(r.extraction&&ex[r.extraction.v]!=null)ex[r.extraction.v]++;});const en=ex.under+ex.ok+ex.over;
  const lg=`<div class="dc-leg">${DC_ISS6.map((n,i)=>`<span><i style="background:${DC_ISS_COLOR[i]}"></i>${n}</span>`).join('')}<span>진한 색 = 분명 · 옅은 색 = 살짝</span></div>`;
  return `<div class="dc-card"><div class="dc-ana-t">④ 문제·추출 점검 <span class="dc-opt">${_dcAP==='30'?'최근 30일':'전체 기간'}</span></div>${lg}
    <div class="dc-ana-sub">레시피별 문제 횟수</div>${dcStackRows(byRecipe)}
    <div class="dc-ana-sub">물 온도별 문제 횟수</div>${dcStackRows(byTemp)}
    <div class="dc-fact">${en?`추출 느낌: 과소 ${ex.under} · 적당 ${ex.ok} · 과다 ${ex.over} <small>(적은 기록 ${en}잔)</small>`:'추출 느낌을 적은 기록이 아직 없어요'}</div>
    <div class="dc-ana-note">옛 기록의 ‘아쉬움’ 태그도 같은 이름이면 합쳐서 셈 · 세기가 없는 옛 기록은 ‘살짝’으로 표시</div></div>`;
}
function dcAnaHtml(){
  const all=dcList();
  if(!all.length)return '<div class="dc-empty">기록이 쌓이면 여기서 분석을 볼 수 있어요.</div>';
  const recs=dcAnaRecs();
  const top=`<div class="dc-frow">${[['30','최근 30일'],['all','전체']].map(([v,l])=>`<div class="fc${_dcAP===v?' on':''}" onclick="dcSt('AP','${v}')">${l}</div>`).join('')}<span class="dc-opt">${recs.length}잔 · 3잔 미만 그룹은 흐리게</span></div>`;
  return top+dcAnaDegas(recs)+dcAnaLoss(recs)+dcAnaCompare(recs)+dcAnaIssues(recs);
}

/* 홈 "지금 마실 원두"에서 그 배치(로스팅 기록)가 골라진 채로 열기 (2026-11-17) */
function openDailyCupRoast(id){
  const r=db.roasts.find(x=>x.id===id);
  const tb=[...document.querySelectorAll('.tb')].find(t=>(t.getAttribute('onclick')||'').includes("'dailycup'"));
  if(tb)showTab('dailycup',tb);
  if(!r){window.scrollTo(0,0);return;}
  if(!_dc||_dc.editId)dcNew();
  _dc.sel=dcSnapFromRoast(r);
  renderDailyCup();window.scrollTo(0,0);
}
/* 생두 카드에서 바로 열기 (생두 목록 → ☕ 한 잔 기록) */
function openDailyCupFor(beanId){
  const b=db.beans.find(x=>x.id===beanId);const beanName=b?b.name:'';
  const tb=[...document.querySelectorAll('.tb')].find(t=>(t.getAttribute('onclick')||'').includes("'dailycup'"));
  if(tb)showTab('dailycup',tb);
  window.scrollTo(0,0);
  dcOpenPick(beanName);
}
