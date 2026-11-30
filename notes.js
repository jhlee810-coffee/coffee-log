// notes.js — 생두 노트 + 이번 주 할 일 (2026-11-29)
// 대화에서 Claude와 정한 생두별 로스팅 방향·할 일을 결론만 적어 두는 작은 칸. Sheets로 동기화돼서 새 대화의 Claude가 읽음.
//   db.bean_notes = { <생두 id>: {status, direction, next, reason, updated_at(ms), source:'claude'|'manual'} }
//   db.todos      = { file_version, updated_at(ms), items:[{id, text, due('YYYY-MM-DD'|''), done, done_at('YYYY-MM-DD'|'')}] }
//   db.notes_meta = { version, imported_at(ms) }   ← 마지막으로 불러온 notes.json 버전·시각 (내가 직접 고친 노트 판별용)
// Claude가 만든 노트: 사이트의 notes/notes.json (tools/make_notes.py) 을 홈의 할 일 카드에서 "불러오기"
//   {"version":3,"bean_notes":{"<생두id>":{"bean":"이름(참고용)","status":"확정","direction":"…","next":"…","reason":"…"}},
//    "todos":[{"text":"합타무 1:1:1 비교","due":"2026-11-30"}]}

const NT_STATUS=['탐색 중','기준 잡는 중','확정','정리'];
const NT_CLS={'탐색 중':'s0','기준 잡는 중':'s1','확정':'s2','정리':'s3'};
const NT_KEYS=['status','direction','next','reason'];
const NT_DONE_KEEP_DAYS=14;
let _ntRemote=null;       // 사이트의 notes/notes.json
let _ntEditId='';         // 노트 편집 중인 생두 id
let _ntEditStatus='';
let _ntTodoId='';         // 할 일 편집 중 id ('' = 새 항목)
let _ntPlan=null;         // 불러오기 확인 중인 변경 목록

function ntEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function ntBN(){if(!db.bean_notes||typeof db.bean_notes!=='object'||Array.isArray(db.bean_notes))db.bean_notes={};return db.bean_notes;}
function ntTD(){if(!db.todos||!Array.isArray(db.todos.items))db.todos={file_version:0,updated_at:0,items:[]};return db.todos;}
function ntMeta(){if(!db.notes_meta)db.notes_meta={version:0,imported_at:0};return db.notes_meta;}
function ntMD(d){if(!d)return '';const p=String(d).split('-');return p.length===3?(+p[1])+'/'+(+p[2]):d;}
function ntDays(a,b){const x=new Date(a),y=new Date(b);return isNaN(x)||isNaN(y)?null:Math.round((y-x)/864e5);}
function ntBadge(st){return st?`<span class="nt-bdg ${NT_CLS[st]||'s3'}">${ntEsc(st)}</span>`:'';}
function ntBeanName(id){const b=(db.beans||[]).find(x=>x.id===id);return b?beanAliasFull(b):'(없는 생두)';}
function ntHasText(n){return !!(n&&(n.status||n.direction||n.next||n.reason));}

/* ───────────── 생두 카드의 노트 (노트가 없으면 아무것도 안 보임) ───────────── */
function ntCardHtml(b){
  const n=ntBN()[b.id];if(!ntHasText(n))return '';
  const row=(l,v)=>v?`<div class="nt-l"><b>${l}</b>${ntEsc(v)}</div>`:'';
  return `<div class="nt-box" onclick="event.stopPropagation();ntEditNote('${b.id}')">
    <div class="nt-l nt-h">${ntBadge(n.status)}<span class="nt-ed">✎</span></div>${row('방향',n.direction)}${row('다음',n.next)}${row('근거',n.reason)}</div>`;
}
function ntDirMap(){   // 빈본 타이머용: 생두 이름 → {status, direction}
  const m={};(db.beans||[]).forEach(b=>{const n=ntBN()[b.id];if(n&&(n.direction||n.status))m[b.name]={status:n.status||'',direction:n.direction||''};});return m;
}

/* ───────────── 노트 수정 창 ───────────── */
function ntEditNote(id){
  const n=ntBN()[id]||{};_ntEditId=id;_ntEditStatus=n.status||'';
  document.getElementById('ntName').textContent='📝 '+ntBeanName(id);
  document.getElementById('ntDir').value=n.direction||'';
  document.getElementById('ntNext').value=n.next||'';
  document.getElementById('ntReason').value=n.reason||'';
  document.getElementById('ntDel').style.display=ntBN()[id]?'':'none';
  ntRenderChips();openMo('moBeanNote');
}
function ntRenderChips(){
  document.getElementById('ntChips').innerHTML=NT_STATUS.map(s=>`<button type="button" class="nt-chip ${NT_CLS[s]}${_ntEditStatus===s?' on':''}" onclick="ntPickStatus('${s}')">${s}</button>`).join('');
}
function ntPickStatus(s){_ntEditStatus=_ntEditStatus===s?'':s;ntRenderChips();}
function ntSaveNote(){
  const n={status:_ntEditStatus,direction:document.getElementById('ntDir').value.trim(),next:document.getElementById('ntNext').value.trim(),reason:document.getElementById('ntReason').value.trim()};
  if(!ntHasText(n)){ntDelNote(true);return;}
  ntBN()[_ntEditId]={...n,updated_at:Date.now(),source:'manual'};   // 직접 고치면 manual
  saveDB();closeMo('moBeanNote');ntRefresh();
}
function ntDelNote(silent){
  if(!silent&&!confirm('이 생두의 노트를 지울까요?'))return;
  delete ntBN()[_ntEditId];saveDB();closeMo('moBeanNote');ntRefresh();
}
function ntRefresh(){try{renderBeans();}catch(e){}try{renderDash();}catch(e){}}

/* ───────────── 생두 탭 위쪽: 상태로 거르는 칩 ───────────── */
let _ntFilter='';
function setNF(v){_ntFilter=_ntFilter===v?'':v;renderBeans();}
function ntFilterHtml(){
  const bn=ntBN();if(!Object.values(bn).some(ntHasText))return '';   // 노트가 하나도 없으면 칩도 안 보임
  const cnt=s=>(db.beans||[]).filter(b=>bn[b.id]&&bn[b.id].status===s).length;
  return `<div class="frow"><div class="fc ${_ntFilter?'':'on'}" onclick="setNF('')">노트 전체</div>${NT_STATUS.map(s=>`<div class="fc ${_ntFilter===s?'on':''}" onclick="setNF('${s}')">${s} ${cnt(s)}</div>`).join('')}</div>`;
}
function ntFilterBeans(beans){return _ntFilter?beans.filter(b=>(ntBN()[b.id]||{}).status===_ntFilter):beans;}

/* ───────────── 홈: 이번 주 할 일 카드 ───────────── */
function ntVisibleTodos(){
  const t=today();
  const keep=ntTD().items.filter(x=>!(x.done&&x.done_at&&(ntDays(x.done_at,t)||0)>NT_DONE_KEEP_DAYS));
  const open=keep.filter(x=>!x.done).map((x,i)=>({x,i}));
  open.sort((a,b)=>{const p=a.x.due||'9999',q=b.x.due||'9999';return p===q?a.i-b.i:p<q?-1:1;});
  const done=keep.filter(x=>x.done).sort((a,b)=>(b.done_at||'').localeCompare(a.done_at||''));
  return open.map(o=>o.x).concat(done);
}
function ntTodoCardHtml(){
  const items=ntVisibleTodos(),t=today(),left=items.filter(x=>!x.done).length;
  const newer=_ntRemote&&(+_ntRemote.version||0)>(ntMeta().version||0);
  const rows=items.map(x=>{
    const od=!x.done&&x.due&&x.due<t;
    return `<div class="nt-td${x.done?' done':''}" onclick="ntToggle('${x.id}')"><span class="nt-ck">${x.done?'✓':''}</span><span class="nt-tx">${ntEsc(x.text)}</span>${x.due?`<span class="nt-due${od?' over':''}">${ntMD(x.due)}</span>`:''}<button class="nt-te" onclick="event.stopPropagation();ntTodoEdit('${x.id}')">✎</button></div>`;
  }).join('');
  return `<div class="dash-card nt-card"><div class="dash-t">✅ 이번 주 할 일 <span>${items.length?`${left}개 남음 · 누르면 완료, 다시 누르면 해제`:'할 일이 없어요'}</span></div>
    ${newer?`<button class="nt-new" onclick="ntImport()">📝 새 노트 있음 · 불러오기</button>`:''}${rows}
    <button class="nt-add" onclick="ntTodoEdit('')">+ 할 일 추가</button></div>`;
}
function ntToggle(id){
  const it=ntTD().items.find(x=>x.id===id);if(!it)return;
  it.done=!it.done;it.done_at=it.done?today():'';ntTD().updated_at=Date.now();saveDB();renderDash();
}
function ntTodoEdit(id){
  _ntTodoId=id;const it=id?ntTD().items.find(x=>x.id===id):null;
  document.getElementById('ntTdTitle').textContent=it?'할 일 수정':'할 일 추가';
  document.getElementById('ntTdText').value=it?it.text:'';
  document.getElementById('ntTdDue').value=it?it.due||'':'';
  document.getElementById('ntTdDel').style.display=it?'':'none';
  openMo('moTodo');
}
function ntTodoSave(){
  const text=document.getElementById('ntTdText').value.trim(),due=document.getElementById('ntTdDue').value||'';
  if(!text){alert('할 일을 적어 주세요.');return;}
  const td=ntTD();
  if(_ntTodoId){const it=td.items.find(x=>x.id===_ntTodoId);if(it){it.text=text;it.due=due;}}
  else td.items.push({id:genId(),text,due,done:false,done_at:''});
  td.updated_at=Date.now();saveDB();closeMo('moTodo');renderDash();
}
function ntTodoDel(){
  if(!_ntTodoId)return;const td=ntTD();td.items=td.items.filter(x=>x.id!==_ntTodoId);td.updated_at=Date.now();saveDB();closeMo('moTodo');renderDash();
}

/* ───────────── Claude가 만든 notes/notes.json 불러오기 ───────────── */
async function ntCheckRemote(){
  try{
    const r=await fetch('notes/notes.json?nc='+Date.now(),{cache:'no-store'});
    if(!r.ok){_ntRemote=null;return;}
    const j=await r.json();
    _ntRemote=(j&&typeof j.version==='number'&&(j.bean_notes||j.todos))?j:null;
  }catch(e){_ntRemote=null;}
  try{if(window.curTab==='dash'||!window.curTab)renderDash();}catch(e){}
}
const ntSame=(a,b)=>NT_KEYS.every(k=>(a[k]||'')===(b[k]||''));
function ntClean(x){const st=NT_STATUS.includes(x.status)?x.status:'';return {status:st,direction:String(x.direction||'').trim(),next:String(x.next||'').trim(),reason:String(x.reason||'').trim()};}
function ntImport(){
  const j=_ntRemote;if(!j)return;
  const meta=ntMeta(),bn=ntBN(),changes=[];
  Object.entries(j.bean_notes||{}).forEach(([id,raw])=>{
    const nw=ntClean(raw||{}),cur=bn[id];
    if(cur&&ntSame(cur,nw))return;                       // 같으면 건너뜀
    const mine=!!cur&&cur.source==='manual'&&(cur.updated_at||0)>(meta.imported_at||0);   // 마지막 불러오기 뒤에 내가 직접 고친 것
    changes.push({id,nw,cur:cur||null,mine});
  });
  const conflicts=changes.filter(c=>c.mine);
  if(!conflicts.length){ntApply(changes,j);return;}
  _ntPlan={changes,j};
  document.getElementById('ntImpBody').innerHTML=
    `<div class="nt-imp-h">내가 직접 고친 노트 ${conflicts.length}개가 바뀌어요</div>`+
    conflicts.map(c=>`<div class="nt-imp"><b>${ntEsc(ntBeanName(c.id))}</b>
      <div class="nt-imp-o">지금: ${ntBadge(c.cur.status)} ${ntEsc(c.cur.direction||'')}</div>
      <div class="nt-imp-n">새로: ${ntBadge(c.nw.status)} ${ntEsc(c.nw.direction||'')}</div></div>`).join('')+
    `<div class="nt-imp-s">그 밖에 ${changes.length-conflicts.length}개 노트는 바로 바뀌어요.</div>`;
  openMo('moNoteImp');
}
function ntImportGo(keepMine){
  if(!_ntPlan)return;const {changes,j}=_ntPlan;_ntPlan=null;closeMo('moNoteImp');
  ntApply(keepMine?changes.filter(c=>!c.mine):changes,j);
}
function ntApply(changes,j){
  const bn=ntBN(),now=Date.now();
  changes.forEach(c=>{bn[c.id]={...c.nw,updated_at:now,source:'claude'};});
  // 할 일: 파일 내용으로 바꾸되, 이미 완료한 항목은 같은 글이면 완료 상태 유지
  const td=ntTD(),old=td.items,key=x=>String(x.text||'').trim();
  if(Array.isArray(j.todos)){
    td.items=j.todos.map(x=>{
      const text=String(x.text||'').trim(),due=x.due||'';
      const o=old.find(y=>y.done&&key(y)===text);
      return {id:o?o.id:genId(),text,due,done:!!o,done_at:o?o.done_at||'':''};
    }).filter(x=>x.text);
  }
  td.file_version=j.version;td.updated_at=now;
  const m=ntMeta();m.version=j.version;m.imported_at=now;
  saveDB();ntRefresh();
}
