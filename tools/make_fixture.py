"""Generate the original Mallow pocket teaching PDFs and registration into a new directory.
No external assets, fonts, libraries or upstream documents. Coordinates below are top-left canvas units.
"""
import json
from pathlib import Path
import sys

def pdf(pages):
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>"]
    kids = " ".join(f"{3 + 2*i} 0 R" for i in range(len(pages)))
    objs.append(f"<< /Type /Pages /Count {len(pages)} /Kids [{kids}] >>".encode("ascii"))
    for i, (width, height, drawing) in enumerate(pages):
        stream = drawing.encode("ascii")
        objs.extend([f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {width} {height}] /Resources << >> /Contents {4+2*i} 0 R >>".encode("ascii"),
                     f"<< /Length {len(stream)} >>\nstream\n".encode("ascii")+stream+b"\nendstream"])
    buf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for i, obj in enumerate(objs, 1):
        offsets.append(len(buf))
        buf.extend(f"{i} 0 obj\n".encode("ascii")+obj+b"\nendobj\n")
    xref = len(buf)
    buf.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode("ascii"))
    for offset in offsets[1:]:
        buf.extend(f"{offset:010d} 00000 n \n".encode("ascii"))
    return bytes(buf)+f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode("ascii")

def drawing(which):
    # A2 was exported sideways. Rotation by the operator restores the master frame.
    transform = "0 1 1 0 0 -148 cm" if which=="A2" else "1 0 0 -1 0 216 cm"
    cmds=["q", transform, "0 G 0 g 1 J 1 j", "1.8 w"]
    if which=="A2":
        # The right export lost content to a documented clipping window.
        cmds.append("0 0 283 216 re W n")
    cmds += [
        # asymmetric outer cut line and curved pocket corner
        "29 25 m 278 25 l 288 61 l 273 120 l 253 147 217 156 180 162 c 103 174 l 66 170 48 157 37 135 c h S",
        # inset seam allowance and double turn at opening
        "0.8 w [4 3] 0 d 37 36 m 270 36 l 279 62 l 265 117 l 246 141 212 149 176 155 c 104 166 l 74 162 56 153 45 131 c h S [] 0 d",
        "1 w 34 45 m 275 45 l S",
        # horizontal fold guide inspected where two pages overlap
        "1.5 w 48 81 m 274 81 l S 48 78 m 48 84 l S 274 78 m 274 84 l S",
        # directional grain arrow away from all probes
        "1 w 102 109 m 200 92 l S 195 90 m 200 92 l 196 96 l S",
        # left registration notch and right registration notch intersect cut perimeter
        "1.8 w 19 95 m 33 90 l 23 102 l S 279 57 m 298 59 l 282 67 l S",
        # digitally drawn one inch scale; both end ticks straddle the exact endpoints
        "1.4 w 16 191 m 88 191 l S 16 187 m 16 195 l S 88 187 m 88 195 l S",
        "0.8 w 34 190 m 34 194 l S 52 188 m 52 194 l S 70 190 m 70 194 l S",
    ]
    if which!="A1":
        # Registration dart printed in the overlap. The left page lost only this mark.
        cmds.append("1.6 w 152 135 m 156 128 l 160 135 l h S")
    cmds.append("Q")
    return "\n".join(cmds)+"\n"

def probe(id_,label,kind,rect,required):
    return dict(id=id_,label=label,kind=kind,rect=rect,required=[dict(tileId=id_,rect=r) for id_,r in required])
def specimens():
    calibration = dict(a=[16,191],b=[88,191],lengthMm=25.4,label="One-inch scale / end ticks")
    left = [15,85,40,105]; rim = [276,49,303,72]; dart=[150,125,163,139]
    reg = dict(title="Mallow / pocket proof 02",masterPage=1,
        tiles=[dict(id="A1",page=1,rotate=0,crop=[0,0,164,216],at=[0,0]),
               dict(id="A2",page=2,rotate=90,crop=[0,0,164,216],at=[148,0])],
        calibration=dict(master=dict(page=1,**calibration),tiles=dict(tileId="A1",**calibration)),
        probes=[
            probe("fold-join","Fold line / page join","seam",[140,74,172,89],
                  [("A1",[140,74,156,89]),("A2",[156,74,172,89])]),
            probe("rim-notch","Right rim / registration notch","perimeter",rim,[("A2",rim)]),
            probe("overlap-dart","Overlap / missing dart","seam",dart,[("A1",dart),("A2",dart)]),
            probe("left-notch","Left rim / match notch","perimeter",left,[("A1",left)])])
    return {"master.pdf":pdf([(312,216,drawing("master"))]),
            "tiles.pdf":pdf([(164,216,drawing("A1")),(216,164,drawing("A2"))]),
            "registration.json":(json.dumps(reg,indent=2,ensure_ascii=False)+"\n").encode()}
if __name__=="__main__":
    if len(sys.argv)!=2:raise SystemExit("Use: python tools/make_fixture.py NEW_DIRECTORY")
    dest=Path(sys.argv[1]);dest.mkdir(parents=True,exist_ok=False)
    for name,data in specimens().items():
        with (dest/name).open("xb") as f:f.write(data)
