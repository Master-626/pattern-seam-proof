"""Read registered, local PDF pages and write a bounded Pattern Seam Proof raster witness.
All positions in registration are upright, top-left display canvas units at scale 1.
Only the new output file is created. See docs/pdf-control.md for the geometry and limits.
"""
import hashlib
import json
import math
from pathlib import Path
import re
import sys
try:
    import pypdfium2 as pdfium
except ImportError:
    raise SystemExit("PDF preparation needs pypdfium2. Install tools/pdf-requirements.txt in a local environment.")

MAX_PAGE = 12_000_000
MAX_TOTAL = 48_000_000
MAX_MASK = 2_000_000
INK = bytes(49 if x < 160 else 48 for x in range(256))
class InputError(ValueError): pass
def need(condition,message):
    if not condition: raise InputError(message)
def mapping(v,k):
    need(isinstance(v,dict),k+" must be an object");return v
def items(v,k,limit,minimum=0):
    need(isinstance(v,list) and minimum<=len(v)<=limit,f"{k}: expected {minimum}–{limit} entries");return v
def integer(v,k,lo,hi):
    need(type(v) is int and lo<=v<=hi,f"{k}: expected integer in {lo}..{hi}");return v
def label(v,k):
    need(isinstance(v,str) and 0<len(v.strip())<=256 and v==v.strip() and "\0" not in v,k+": expected nonempty trimmed text");return v
def identifier(v,k):
    need(isinstance(v,str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}",v) and v not in {"prototype","constructor"},k+": expected a unique ASCII identifier");return v
def point(v,k,lo=0):
    return [integer(n,k,lo,100_000) for n in items(v,k,2,2)]
def rect(v,k):
    b=[integer(n,k,0,100_000) for n in items(v,k,4,4)]
    need(b[0]<b[2] and b[1]<b[3],k+": expected nonempty [left,top,right,bottom]");return b
def inside(a,b):return a[0]>=b[0] and a[1]>=b[1] and a[2]<=b[2] and a[3]<=b[3]
def intersects(a,b):return max(a[0],b[0])<min(a[2],b[2]) and max(a[1],b[1])<min(a[3],b[3])
def read(path,cap):
    p=Path(path);need(p.stat().st_size<=cap,f"{p.name}: input too large")
    with p.open("rb") as f:b=f.read(cap+1)
    need(len(b)<=cap,f"{p.name}: input too large");return b
def distinct(pairs):
    out={}
    for k,v in pairs:
        need(k not in out,"Repeated JSON field: "+k);out[k]=v
    return out
def load_reg(path):
    return mapping(json.loads(read(path,2_000_000).decode("utf-8-sig"),object_pairs_hook=distinct),"Registration")
def page_info(pg):
    box=list(pg.get_bbox());w,h=pg.get_size()
    need(all(math.isfinite(v) and abs(v)<=200_000 for v in [*box,w,h]) and w>0 and h>0,"Invalid PDF visible bounds")
    return {"intrinsicRotation":pg.get_rotation(),"bbox":box,"visibleWidth":w,"visibleHeight":h}
def render(doc,index,rotate,budget):
    page=doc[index-1]
    try:
        geom=page_info(page)
        w=math.ceil(geom["visibleWidth"]);h=math.ceil(geom["visibleHeight"])
        need(0<w<=16_384 and 0<h<=16_384 and w*h<=MAX_PAGE and budget[0]+w*h<=MAX_TOTAL,"PDF raster pixel budget exceeded before rendering")
        budget[0]+=w*h
        bm=page.render(scale=1,rotation=rotate,grayscale=True,fill_color=(255,255,255,255),draw_annots=False,may_draw_forms=False,limit_image_cache=True)
        try:
            w,h=bm.width,bm.height
            need(bm.mode=="L" and w*h<=MAX_PAGE,"Unsupported PDFium raster mode or extent")
            view=memoryview(bm.buffer).cast("B")
            pixels=b"".join(view[y*bm.stride:y*bm.stride+w] for y in range(h)).translate(INK)
            del view
        finally: bm.close()
        return (w,h,pixels),geom
    finally:page.close()
def get_overview(raster):
    w,h,b=raster;f=min(1,128/max(w,h));ow,oh=max(1,round(w*f)),max(1,round(h*f))
    # Any dark pixel makes the corresponding bin dark. Overview never feeds measurements.
    cols=tuple(x*w//ow for x in range(ow+1));rows=[]
    for j in range(oh):
        row=bytearray(b"0"*ow); a=j*h//oh;z=(j+1)*h//oh
        for y in range(a,z):
            offset=y*w
            for i in range(ow):
                if row[i]==48 and b.find(b"1",offset+cols[i],offset+cols[i+1])!=-1:row[i]=49
        rows.append(row.decode("ascii"))
    return {"width":ow,"height":oh,"mask":rows}
def calibration(entry,k,raster,page,tile=None):
    if entry is None or raster is None:return None
    d=mapping(entry,k);a=point(d.get("a"),k+".a");b=point(d.get("b"),k+".b");target=d.get("lengthMm")
    need(type(target) in (float,int) and 0<target<=4000 and math.isfinite(target),k+": invalid known mark length")
    name=label(d.get("label"),k+".label");w,h,pixels=raster
    def near(p):
        x,y=p
        if not(0<=x<w and 0<=y<h):return False
        return any(49 in pixels[yy*w+max(0,x-2):yy*w+min(w,x+3)] for yy in range(max(0,y-2),min(h,y+3)))
    measured=math.hypot(a[0]-b[0],a[1]-b[1])*25.4/72;ends=[near(a),near(b)]
    return dict(label=name,page=page,**({"tileId":tile} if tile is not None else {}),a=a,b=b,
                lengthMm=target,measuredMm=round(measured,6),inkAtEnds=ends,
                ok=bool(a!=b and all(ends) and abs(measured-target)<=0.5))
def prepare(master_path,tiles_path,reg):
    reg=mapping(reg,"Registration");title=label(reg.get("title"),"title")
    b1=read(master_path,32_000_000);b2=read(tiles_path,32_000_000);budget=[0];maskcells=0;checkcells=0
    H=lambda b:hashlib.sha256(b).hexdigest()
    with pdfium.PdfDocument(b1) as md, pdfium.PdfDocument(b2) as td:
        need(1<=len(md)<=512 and 1<=len(td)<=512,"Each PDF must contain 1..512 pages")
        mp=integer(reg.get("masterPage"),"masterPage",1,len(md));ref,g=render(md,mp,0,budget);mw,mh,bits=ref
        cal=mapping(reg.get("calibration") or {},"calibration")
        if cal.get("master") is not None:
            need(integer(mapping(cal["master"],"calibration.master").get("page"),"calibration.master.page",1,len(md))==mp,"Master calibration belongs to a different page")
        master=dict(sha256=H(b1),page=mp,width=mw,height=mh,rotation=g["intrinsicRotation"],bbox=g["bbox"],
                    calibration=calibration(cal.get("master"),"calibration.master",ref,mp),overview=get_overview(ref))
        pages=[];ids=set()
        for raw in items(reg.get("tiles"),"tiles",64,1):
            t=mapping(raw,"tile");id_=identifier(t.get("id"),"tile.id");need(id_ not in ids,"Repeated tile id: "+id_);ids.add(id_)
            need("page" in t,"Use page:null for a missing tile");page=t["page"] if t["page"] is None else integer(t["page"],"tile.page",1,len(td))
            rotate=integer(t.get("rotate"),"tile.rotate",0,270);need(rotate in (0,90,180,270),"Tile rotation must be 0/90/180/270")
            crop=rect(t.get("crop"),"tile.crop");at=point(t.get("at"),"tile.at",-100_000)
            need((crop[2]-crop[0])*(crop[3]-crop[1])<=MAX_PAGE,"Declared tile area above 12M pixels")
            pages.append(dict(id=id_,page=page,rotate=rotate,crop=crop,at=at,width=crop[2]-crop[0],
                              height=crop[3]-crop[1],intrinsicRotation=None,bbox=None))
        tile_cal=cal.get("tiles");tilecal=None
        if tile_cal is not None:
            tc=mapping(tile_cal,"calibration.tiles");need(tc.get("tileId") in ids,"Calibration references unknown tile")
        probes=[];pids=set()
        for raw in items(reg.get("probes"),"probes",256,1):
            p=mapping(raw,"probe");id_=identifier(p.get("id"),"probe.id");need(id_ not in pids,"Repeated probe ID: "+id_);pids.add(id_)
            name=label(p.get("label"),"probe.label");kind=p.get("kind");need(kind in ("seam","perimeter"),"Unknown probe kind")
            r=rect(p.get("rect"),"probe.rect"); x,y,x2,y2=r;rw,rh=x2-x,y2-y
            need(inside(r,[0,0,mw,mh]) and rw<=160 and rh<=160,"Probe outside master or larger than 160 per axis")
            req=[];checkcells+=rw*rh
            for raw_req in items(p.get("required"),"probe.required",64):
                q=mapping(raw_req,"required area");ti=identifier(q.get("tileId"),"required.tileId");need(ti in ids,"Required unknown tile: "+ti)
                rr=rect(q.get("rect"),"required.rect");need(inside(rr,r),"Required rectangle outside probe")
                req.append(dict(tileId=ti,rect=rr));checkcells+=(rr[2]-rr[0])*(rr[3]-rr[1])
            need(checkcells<=MAX_MASK,"Combined required comparison budget exceeded")
            maskcells+=rw*rh;need(maskcells<=MAX_MASK,"Combined probe mask budget exceeded")
            probes.append(dict(id=id_,label=name,kind=kind,rect=r,required=req,
                               masterMask=[bits[v*mw+x:v*mw+x2].decode("ascii") for v in range(y,y2)],tileMasks={}))
        for t in pages:
            ti=t["id"];page=t["page"];x0,y0=t["at"];cw,ch=t["width"],t["height"];cl,ct,cr,cb=t["crop"]
            a=[x0,y0,x0+cw,y0+ch];ras=None
            if page is not None:
                ras,g=render(td,page,t["rotate"],budget);w,h,ink=ras
                need(inside(t["crop"],[0,0,w,h]),f"{ti}: crop outside rotated visible page {w}x{h}")
                t["bbox"]=g["bbox"];t["intrinsicRotation"]=g["intrinsicRotation"]
            if tile_cal and tile_cal["tileId"]==ti:tilecal=calibration(tile_cal,"calibration.tiles",ras,page,ti)
            for p in probes:
                r=p["rect"];x,y,z,v=r
                if not intersects(r,a) and not any(rr["tileId"]==ti for rr in p["required"]):continue
                maskcells+=(v-y)*(z-x);need(maskcells<=MAX_MASK,"Combined probe mask budget exceeded")
                blank="."*(z-x);rows=[]
                for yy in range(y,v):
                    start=max(x,a[0]);end=min(z,a[2])
                    if ras is None or not a[1]<=yy<a[3] or start>=end:rows.append(blank);continue
                    idx=(yy-y0+ct)*w+(start-x0+cl)
                    rows.append("."*(start-x)+ink[idx:idx+end-start].decode("ascii")+"."*(z-end))
                p["tileMasks"][ti]=rows
        return {"format":"pattern-seam-proof/v1","title":title,"master":master,
                "tiles":{"sha256":H(b2),"pages":pages,"calibration":tilecal},"probes":probes,"reviews":[]}
def main(args):
    if len(args)==2 and args[0]=="--inspect":
        data=read(args[1],32_000_000);pages=[]
        with pdfium.PdfDocument(data) as doc:
            need(1<=len(doc)<=512,"Page count limit exceeded")
            for i in range(len(doc)):
                page=doc[i]
                try:pages.append({"page":i+1,**page_info(page)})
                finally:page.close()
        print(json.dumps(dict(sha256=hashlib.sha256(data).hexdigest(),pages=pages),indent=2));return
    if len(args)!=4:raise InputError("Use: prepare_pdf.py MASTER.pdf TILES.pdf registration.json NEW-CASE.json | --inspect FILE.pdf")
    m,t,r,out=args;case=prepare(m,t,load_reg(r))
    data=(json.dumps(case,ensure_ascii=False,allow_nan=False,indent=2)+"\n").encode("utf-8")
    with Path(out).open("xb") as f:f.write(data)
    print(f"Prepared {len(case['probes'])} registered probes from {len(case['tiles']['pages'])} tile declarations.")
if __name__=="__main__":
    try:main(sys.argv[1:])
    except (ValueError,TypeError,OSError,RuntimeError,RecursionError,pdfium.PdfiumError) as e:
        print(f"Pattern Seam Proof: {e}",file=sys.stderr);sys.exit(2)
