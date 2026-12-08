/** Pattern Seam Proof: registered 72 dpi windows; no pattern or PDF mutation. */
const K = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const rotr = (x,n) => (x >>> n) | (x << (32-n));

/** Synchronous SHA-256 over UTF-8; used identically in file://, workers & Node. */
export function sha256(text) {
  const src = new TextEncoder().encode(text);
  const bytes = new Uint8Array(Math.ceil((src.length+9)/64)*64);
  bytes.set(src); bytes[src.length]=128;
  const dv=new DataView(bytes.buffer);
  dv.setUint32(bytes.length-8,Math.floor(src.length/2**29));
  dv.setUint32(bytes.length-4,src.length*8);
  const h=Uint32Array.from([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const w=new Uint32Array(64);
  for (let offset=0; offset<bytes.length; offset+=64) {
    for(let i=0;i<16;i++) w[i]=dv.getUint32(offset+i*4);
    for(let i=16;i<64;i++){
      const a=w[i-15], b=w[i-2];
      w[i]=(rotr(a,7)^rotr(a,18)^(a>>>3))+w[i-16]+(rotr(b,17)^rotr(b,19)^(b>>>10))+w[i-7];
    }
    let [a,b,c,d,e,f,g,q]=h;
    for(let i=0;i<64;i++){
      const t1=q+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^((~e)&g))+K[i]+w[i];
      const t2=(rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c));
      q=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
    }
    const v=[a,b,c,d,e,f,g,q];
    for(let i=0;i<8;i++) h[i]+=v[i];
  }
  return Array.from(h,n=>n.toString(16).padStart(8,'0')).join('');
}

const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x); const bad=s=>{throw new Error(s)};
function canonical(v){
  let visits=0,bytes=0;
  function walk(x,d){if(d>64||++visits>200000)bad('Metadata exceeds supported JSON nesting or element count');
    if(x===null||typeof x==='boolean')return JSON.stringify(x);
    if(typeof x==='number'){if(!Number.isFinite(x))bad('Non-finite metadata number');return JSON.stringify(x);}
    if(typeof x==='string'){if((bytes+=x.length)>4*1024*1024)bad('Metadata exceeds supported text size');return JSON.stringify(x);}
    if(Array.isArray(x))return '['+x.map(a=>walk(a,d+1)).join(',')+']';
    if(!obj(x))bad('Expected JSON data only');
    return '{'+Object.keys(x).sort().map(k=>walk(k,d+1)+':'+walk(x[k],d+1)).join(',')+'}';
  }return walk(v,0);
}

// 72 dpi, top-left origin, integer half-open rectangles, no registration inference.
const MAX_PIX=12_000_000,MAX_CELLS=2_000_000;
const i=n=>Number.isSafeInteger(n)&&Math.abs(n)<=200000;
const pos=n=>i(n)&&n>0;
const pnt=p=>Array.isArray(p)&&p.length===2&&p.every(i);
const rect=r=>Array.isArray(r)&&r.length===4&&r.every(i)&&r[2]>r[0]&&r[3]>r[1];
const w=r=>r[2]-r[0],h=r=>r[3]-r[1];
const inside=(outer,r)=>r[0]>=outer[0]&&r[1]>=outer[1]&&r[2]<=outer[2]&&r[3]<=outer[3];
const intersects=(a,b)=>Math.max(a[0],b[0])<Math.min(a[2],b[2])&&Math.max(a[1],b[1])<Math.min(a[3],b[3]);
const turn=n=>[0,90,180,270].includes(n);
const hash=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const note=(s,max=256)=>typeof s==='string'&&s.length>0&&s.length<=max&&s===s.trim()&&!s.includes('\0');
const validId=s=>note(s,128)&&s!=='__proto__'&&s!=='constructor'&&s!=='prototype';
const arr=(a,max)=>Array.isArray(a)&&a.length<=max;
const own=(x,k)=>Object.hasOwn(x,k);
function frame(b,rotation){
  if(!Array.isArray(b)||b.length!==4||!b.every(n=>Number.isFinite(n)&&Math.abs(n)<=200000)||b[2]<=b[0]||b[3]<=b[1]||!turn(rotation))bad('Malformed PDF visible box or intrinsic rotation');
  // PDFium reports float32 bounds and subtracts them in float32 for page size.
  // Match that arithmetic before the renderer's ceil; a double-precision
  // subtraction can invent an extra pixel when the PDF has a decimal origin.
  const v=[Math.ceil(Math.fround(b[2]-b[0])),Math.ceil(Math.fround(b[3]-b[1]))];if(!v.every(pos)||v[0]*v[1]>MAX_PIX)bad('PDF page exceeds the 12M pixel bound');
  return rotation%180?[v[1],v[0]]:v;
}
function mask(m,ww,hh,tile=false){const pattern=tile?/^[.01]+$/:/^[01]+$/;
  if(!Array.isArray(m)||m.length!==hh||!m.every(r=>typeof r==='string'&&r.length===ww&&pattern.test(r)))bad('Invalid dimensions or characters in '+(tile?'tile':'master')+' probe mask');
}
function getPages(c){
  const a=c.master,t=c.tiles;
  if(!obj(a)||!obj(t)||!hash(a.sha256)||!hash(t.sha256)||!pos(a.page)||!pos(a.width)||!pos(a.height)||a.width*a.height>MAX_PIX)bad('Malformed master frame, page or PDF digests');
  const [mw,mh]=frame(a.bbox,a.rotation);
  if(a.width!==mw||a.height!==mh)bad('Master raster dimensions disagree with the upright PDF visible frame at 72 dpi');
  if(a.overview!=null){const o=a.overview;if(!obj(o)||!pos(o.width)||!pos(o.height)||Math.max(o.width,o.height)>128)bad('Invalid master overview');mask(o.mask,o.width,o.height);}
  if(!arr(t.pages,256)||!t.pages.length)bad('Declare 1–256 named tiles, including any known missing pages');
  const map=new Map();
  for(const tile of t.pages){
    if(!obj(tile)||!validId(tile.id)||map.has(tile.id))bad('Missing, duplicate or invalid tile identifier');
    if(tile.page!==null&&!pos(tile.page)||!turn(tile.rotate)||!rect(tile.crop)||tile.crop[0]<0||tile.crop[1]<0||!pnt(tile.at)||
      tile.width!==w(tile.crop)||tile.height!==h(tile.crop)||tile.width*tile.height>MAX_PIX)bad('Invalid tile page, explicit rotation/crop, placement or dimensions: '+tile.id);
    let full=null;
    if(tile.page!==null){
      full=frame(tile.bbox,tile.intrinsicRotation);if(tile.rotate%180)full.reverse();
      if(!inside([0,0,...full],tile.crop))bad('Crop outside rotated visible PDF page: '+tile.id);
    }else if(tile.intrinsicRotation!=null||tile.bbox!=null){bad('A missing tile must not claim native PDF geometry');}
    map.set(tile.id,{tile,full,foot:[...tile.at,tile.at[0]+tile.width,tile.at[1]+tile.height]});
  }return map;
}
function scale(c,pages,side){
  const cal=c[side].calibration;
  const problem=s=>side+': '+s;
  if(!obj(cal))return problem('Digital scale observation absent');
  let full;if(side==='master'){full=[c.master.width,c.master.height];if(cal.page!==c.master.page)return problem('Scale belongs to a different master page');}
  else{const p=pages.get(cal.tileId);if(!p||p.tile.page===null||cal.page!==p.tile.page)return problem('Scale tile or page is missing or inconsistent');full=p.full;}
  if(!note(cal.label,256)||!pnt(cal.a)||!pnt(cal.b)||[cal.a,cal.b].some(([x,y])=>x<0||y<0||x>=full[0]||y>=full[1]))
    return problem('Scale mark needs a label and two on-page endpoints');
  const observed=Math.hypot(cal.a[0]-cal.b[0],cal.a[1]-cal.b[1])*25.4/72;
  if(!Number.isFinite(cal.lengthMm)||cal.lengthMm<=0||!Number.isFinite(cal.measuredMm)||observed===0||
    Math.abs(cal.measuredMm-observed)>0.01 || Math.abs(observed-cal.lengthMm)>0.5+1e-9||
    cal.ok!==true||!Array.isArray(cal.inkAtEnds)||cal.inkAtEnds.length!==2||!cal.inkAtEnds.every(b=>b===true))
    return problem('Scale mark missing endpoint ink or outside the 0.5 mm digital tolerance');
  return null;
}
function checkProbe(p){
  if(!obj(p)||!validId(p.id)||!note(p.label,512)||!['seam','perimeter'].includes(p.kind)||!rect(p.rect)||w(p.rect)>160||h(p.rect)>160)bad('Invalid probe: expected named 1–160 px wide/high seam or perimeter');
  mask(p.masterMask,w(p.rect),h(p.rect));
  if(!obj(p.tileMasks)||Object.keys(p.tileMasks).length>256)bad('Invalid named tile mask collection');
  const entries=Object.entries(p.tileMasks);
  if(w(p.rect)*h(p.rect)*(1+entries.length)>MAX_CELLS)bad('Probe exceeds 2M mask cells');
  for(const [id,m] of entries){if(!validId(id))bad('Invalid mask tile name');mask(m,w(p.rect),h(p.rect),true);}
  if(!arr(p.required,256))bad('Expected up to 256 explicit required tile windows');
  for(const r of p.required)if(!obj(r)||!validId(r.tileId)||!rect(r.rect)||!inside(p.rect,r.rect))bad('Required tile window not inside probe: '+p.id);
  return entries;
}
function composed(p,tileId,entries){
  const ww=w(p.rect),hh=h(p.rect);
  if(tileId!=null)return own(p.tileMasks,tileId)?p.tileMasks[tileId]:Array(hh).fill('.'.repeat(ww));
  // Mark ink if any page carries ink; preserve unknown wherever no page covers the point.
  const lines=[];for(let y=0;y<hh;y++){let out='';for(let x=0;x<ww;x++){
    let v='.';for(const [,m] of entries){const k=m[y][x];if(k==='1'){v='1';break;}if(k==='0')v='0';}out+=v;
  }lines.push(out);}return lines;
}
const template=()=>({pixels:0,covered:0,uncovered:0,expectedInk:0,actualInk:0,missing:0,extra:0,tolerated:0});
function evaluate(p,actual,r,wantImage=false){
  const [x0,y0,x1,y1]=[r[0]-p.rect[0],r[1]-p.rect[1],r[2]-p.rect[0],r[3]-p.rect[1]];
  const m=template(),image=[],ref=p.masterMask;
  const near=(a,x,y)=>(x>x0&&a[y][x-1]==='1')||(x+1<x1&&a[y][x+1]==='1')||(y>y0&&a[y-1][x]==='1')||(y+1<y1&&a[y+1][x]==='1');
  for(let y=y0;y<y1;y++){let line='';for(let x=x0;x<x1;x++){
    const b=ref[y][x],a=actual[y][x];let color;m.pixels++;
    if(b==='1')m.expectedInk++;
    if(a==='.'){m.uncovered++;color='?';}
    else{m.covered++;if(a==='1')m.actualInk++;
      if(a===b)color=b==='1'?'=':'.';
      else if((a==='1'&&near(ref,x,y))||(b==='1'&&near(actual,x,y))){color='~';m.tolerated++;}
      else if(b==='1'){color='-';m.missing++;}
      else {color='+';m.extra++;}
    }if(wantImage)line+=color;
  }if(wantImage)image.push(line);}return {metrics:m,image};
}
/** Full-ROI legend: . paper, = shared ink, - missing, + extra, ~ within one orthogonal pixel, ? not covered. */
export function overlay(probe,tileId=null,window=null){
  const entries=checkProbe(probe),r=window??probe.rect;if(!rect(r)||!inside(probe.rect,r))bad('Invalid overlay subwindow');
  return evaluate(probe,composed(probe,tileId,entries),r,true).image;
}
const unique=a=>[...new Set(a)];
export function analyze(c){
  if(!obj(c)||c.format!=='pattern-seam-proof/v1'||!note(c.title,512))bad('Expected a named pattern-seam-proof/v1 prepared case');
  const pages=getPages(c),scaleIssues=['master','tiles'].map(k=>scale(c,pages,k)).filter(Boolean);
  if(!arr(c.probes,256)||!c.probes.length)bad('Declare 1–256 inspection probes');
  const ids=new Set,rows=[];let cells=0,work=0;
  for(const p of c.probes){
    const entries=checkProbe(p);if(ids.has(p.id))bad('Duplicate probe '+p.id);ids.add(p.id);
    if(!inside([0,0,c.master.width,c.master.height],p.rect))bad('Probe outside master page: '+p.id);
    cells+=(1+entries.length)*w(p.rect)*h(p.rect);
    work+=p.required.reduce((n,r)=>n+w(r.rect)*h(r.rect),0);
    if(cells>MAX_CELLS||work>MAX_CELLS)bad('Case exceeds 2M mask cells or declared required comparison cells');
    const issues=[...scaleIssues];
    if(!p.required.length)issues.push('No named required tile checks for this probe');
    if(p.kind==='seam'&&new Set(p.required.map(r=>r.tileId)).size<2)issues.push('A seam needs required ink windows on two distinct named tiles');
    for(const [id,m] of entries){
      const page=pages.get(id);if(!page)bad('Mask references undeclared tile '+id);
      const [left,top,right,bottom]=page.foot;
      let short=false;for(let y=0;y<h(p.rect);y++)for(let x=0;x<w(p.rect);x++){
        const px=p.rect[0]+x,py=p.rect[1]+y,k=m[y][x],seen=page.tile.page!==null&&px>=left&&py>=top&&px<right&&py<bottom;
        if(!seen&&k!=='.')bad('Covered pixels outside declared page footprint: '+p.id+' / '+id);
        if(seen&&k==='.')short=true;
      }if(short)issues.push(id+': incomplete raster inside a declared page footprint');
    }
    for(const [id,pg] of pages)if(intersects(pg.foot,p.rect)){
      if(!own(p.tileMasks,id))issues.push(id+': intersecting declared tile mask absent');
      if(pg.tile.page===null)issues.push(id+': intersecting tile declared missing');
    }
    const union=composed(p,null,entries),combined=evaluate(p,union,p.rect).metrics,required=[];
    const all=[['Combined',combined]],diff=[];
    for(const r of p.required){
      if(!pages.has(r.tileId)||pages.get(r.tileId).tile.page===null)issues.push(r.tileId+': required tile not present in the source PDF');
      const data=composed(p,r.tileId,entries),m=evaluate(p,data,r.rect).metrics;
      required.push({tileId:r.tileId,rect:[...r.rect],...m});all.push(['Required '+r.tileId,m]);
    }
    for(const [name,m] of all){
      if(!m.expectedInk)issues.push(name+': no master ink in the comparison window');
      if(m.uncovered)issues.push(name+': '+m.uncovered+' pixels have no observed coverage');
      if(m.missing||m.extra)diff.push(name+': '+m.missing+' missing and '+m.extra+' extra ink pixels');
    }
    const finding=issues.length?'insufficient':diff.length?'different':'matches';
    const details=unique([...issues,...diff]);const reason=details.join('; ')||'Registered ink matches within the selected windows at 72 dpi (one orthogonal pixel tolerance).';
    rows.push({id:p.id,label:p.label,kind:p.kind,rect:[...p.rect],required:p.required.map(r=>({tileId:r.tileId,rect:[...r.rect]})),finding,
      status:finding==='matches'?'unsigned':'open',reason,issues:details,review:null,metrics:{combined,required}});
  }
  const sourceId=sha256(canonical(['pattern-proof-v1',c.title,c.master,c.tiles,c.probes]));
  const reviews=c.reviews??[];if(!arr(reviews,1024))bad('Expected up to 1024 review records');
  const map=new Map();for(const r of reviews){
    if(!obj(r)||!validId(r.id)||!ids.has(r.id))bad('Review does not identify a current probe; re-open the original case or remove the orphan review');
    const a=map.get(r.id)||[];a.push(r);map.set(r.id,a);
  }
  const auditId=sha256(canonical([sourceId,reviews])),counts={signed:0,unsigned:0,open:0,flagged:0,stale:0,blocked:0};
  for(const row of rows){const rs=map.get(row.id)||[];
    row.reviews=rs;row.review=rs.length===1?rs[0]:null;
    let msg='';if(rs.length>1){row.status='blocked';msg='Conflicting duplicate review records; no review wins.';}
    else if(row.review){const r=row.review;
      if(r.sourceId!==sourceId){row.status='stale';msg='Review belongs to different source evidence or registration.';}
      else if(!note(r.reviewer,256)||!note(r.note,2048)||!['sign','flag'].includes(r.decision)){row.status='blocked';msg='Named reviewer, note and explicit sign/flag decision required.';}
      else if(r.decision==='flag'){row.status='flagged';msg='Operator flagged this probe; it remains open.';}
      else if(row.finding==='matches'){row.status='signed';msg='Named operator signed this matching probe only.';}
      else{row.status='blocked';msg='A mismatched or insufficient probe cannot be signed.';}
    }if(msg)row.reason+=' '+msg;counts[row.status]++;
  }
  return {format:c.format,title:c.title,sourceId,auditId,counts,rows,calibrationIssues:scaleIssues,
    basis:'Only the registered windows were compared. Prepared raster testimony does not establish whole-pattern continuity, print scale on paper, or garment fit.'};
}
