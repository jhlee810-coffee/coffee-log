# 로스팅 계획 글 → plans/YYYY-MM-DD.json (생두 ID 자동 연결) · 2026-11-07
# 사용법: python make_plan.py 2026-11-08 plan.txt raw.json [version]
#   plan.txt 한 줄에 한 배치: "1. 카구모 AA 3-13 120g 🎁 / 메모"  (g·🎁·메모 생략 가능)
#   raw.json: curl -sL "<GAS_URL>?t=$(date +%s)" -o raw.json  (읽기 전용 GET)
import json,re,sys,zlib,base64,os
date,txt,rawp=sys.argv[1],sys.argv[2],sys.argv[3]; ver=int(sys.argv[4]) if len(sys.argv)>4 else 1
raw=json.load(open(rawp,encoding='utf-8'))['data']
d=json.loads(zlib.decompress(base64.b64decode(raw['_z']),-15).decode()) if raw.get('_z') else raw
norm=lambda s:re.sub(r'[\s\[\]().,·_\-#]','',str(s or '').lower())
beans=sorted(d['beans'],key=lambda b:(b.get('status')=='소진',-(int(str(b.get('stock_date') or '0').replace('-','') or 0))))
def find(name):
    q=norm(name)
    for b in beans:
        if norm(b['name'])==q: return b
    for b in beans:
        if q and q in norm(b['name']): return b
    toks=[norm(t) for t in name.split() if len(norm(t))>=2]
    for b in beans:
        if toks and all(t in norm(b['name']) for t in toks): return b
    return None
items=[];miss=[]
for line in open(txt,encoding='utf-8'):
    s=line.strip()
    if not s: continue
    s=re.sub(r'^\s*\d+\s*[.)]\s*','',s)
    gift=bool(re.search('🎁|나눔',s)); s=re.sub('🎁|나눔','',s)
    g=re.search(r'(\d{2,4})\s*g\b',s,re.I); ig=int(g.group(1)) if g else 120
    if g: s=s.replace(g.group(0),'')
    cp=re.search(r'팝\s*(\d{1,3})\s*초',s); cap_pop=int(cp.group(1)) if cp else None
    if cp: s=s.replace(cp.group(0),'')
    ce=re.search(r'경과\s*(\d{1,2}):(\d{2})',s); cap_el=int(ce.group(1))*60+int(ce.group(2)) if ce else None
    if ce: s=s.replace(ce.group(0),'')
    ej=None; em=re.search(r'(?:([1-8])\s*[-–번]\s*)?배출\s*(\d{1,2}):(\d{2})',s)
    if em: ej=int(em.group(2))*60+int(em.group(3)); s=s.replace(em.group(0),'')
    md=re.search(r'([1-8])\s*[-–번]\s*(\d{1,2})',s); mode,dtr=(int(md.group(1)),int(md.group(2))) if md else ((int(em.group(1)) if em and em.group(1) else 3),12)
    if md: s=s.replace(md.group(0),'')
    note=''
    if '/' in s: s,note=s.split('/',1); note=note.strip()
    name=' '.join(s.split()); b=find(name)
    if not b: miss.append(name)
    items.append({'bean_id':b['id'] if b else '','bean':b['name'] if b else name,'mode':mode,'dtr':dtr,'ej':ej,'input_g':ig,'gift':gift,'note':note,**({'cap_pop':cap_pop} if cap_pop is not None else {}),**({'cap_el':cap_el} if cap_el is not None else {})})
out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','plans',date+'.json')
json.dump({'date':date,'version':ver,'items':items},open(out,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
print('saved',out,len(items),'batches; not found:',miss)
for i,x in enumerate(items,1): print(i,x['bean'],f"{x['mode']}-"+(f"배출{x['ej']//60}:{x['ej']%60:02d}" if x['ej'] is not None else str(x['dtr'])),x['input_g'],'(나눔)' if x['gift'] else '',x['note'])
