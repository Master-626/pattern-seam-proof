"""Real PDFium integration. From the repository: python -m unittest discover -s tests -p test_pdf_native.py"""
import copy
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"tools"))
import pypdfium2 as pdf
from make_fixture import specimens
from prepare_pdf import InputError,load_reg,prepare,render

master,tiles,regfile=[ROOT/"examples"/f for f in ("master.pdf","tiles.pdf","registration.json")]
def run(*args):
    return subprocess.run([str(a) for a in args],capture_output=True,text=True,encoding="utf-8",cwd=ROOT)
def audit(case):
    with TemporaryDirectory() as d:
        path=Path(d)/"case.json";path.write_text(json.dumps(case),encoding="utf-8")
        r=run("node","cli.mjs","audit",path)
        if r.returncode:raise AssertionError(r.stderr)
        return {p["id"]:p for p in json.loads(r.stdout)["rows"]}
def rawstats(p,id_=None):
    a="".join(p["masterMask"]);ts={k:"".join(v) for k,v in p["tileMasks"].items()}
    b=ts[id_] if id_ else "".join("1" if "1" in v else "0" for v in zip(*ts.values()))
    return sum(x=="1" and y=="0" for x,y in zip(a,b)),sum(x=="0" and y=="1" for x,y in zip(a,b))
class NativePDF(unittest.TestCase):
    def setUp(self):self.reg=load_reg(regfile)
    def test_original_source_generator_and_repeatable_local_render(self):
        for name,data in specimens().items():self.assertEqual((ROOT/"examples"/name).read_bytes(),data)
        one=prepare(master,tiles,self.reg)
        self.assertEqual(prepare(master,tiles,self.reg),one)
        shipped=json.loads((ROOT/"examples/case.json").read_bytes())
        ref=one["master"];self.assertEqual((ref["width"],ref["height"]),(312,216))
        self.assertLessEqual(max(ref["overview"]["width"],ref["overview"]["height"]),128)
        self.assertEqual(len(ref["overview"]["mask"]),ref["overview"]["height"])
        self.assertEqual((ref["sha256"],one["tiles"]["sha256"]),(shipped["master"]["sha256"],shipped["tiles"]["sha256"]))
        self.assertTrue(ref["calibration"]["ok"] and one["tiles"]["calibration"]["ok"])
        expected={"fold-join":"unsigned","rim-notch":"open","overlap-dart":"open","left-notch":"unsigned"}
        for c in [one,shipped]:self.assertEqual({k:r["status"] for k,r in audit(c).items()},expected)
        pairs={p["id"]:p for p in one["probes"]}
        self.assertEqual(rawstats(pairs["fold-join"]),(0,0))
        self.assertGreater(rawstats(pairs["rim-notch"])[0],85)
        self.assertEqual(rawstats(pairs["overlap-dart"]),(0,0))
        self.assertGreater(rawstats(pairs["overlap-dart"],"A1")[0],35)
        self.assertEqual(rawstats(pairs["overlap-dart"],"A2"),(0,0))
    def test_missing_tile_keeps_real_coverage_holes_even_on_overlap(self):
        self.reg["tiles"][0]["page"]=None
        c=prepare(master,tiles,self.reg);p=next(p for p in c["probes"] if p["id"]=="overlap-dart")
        self.assertEqual(set("".join(p["tileMasks"]["A1"])),{"."})
        self.assertIsNone(c["tiles"]["calibration"])
        self.assertIsNone(c["tiles"]["pages"][0]["bbox"])
        self.assertEqual(audit(c)["overlap-dart"]["finding"],"insufficient")
    def test_absent_misscaled_or_blank_ruler_is_not_a_calibration(self):
        self.reg["calibration"]["tiles"]=None
        self.assertIsNone(prepare(master,tiles,self.reg)["tiles"]["calibration"])
        for change in [dict(lengthMm=30),dict(a=[0,0],b=[72,0])]:
            r=load_reg(regfile);r["calibration"]["tiles"].update(change)
            c=prepare(master,tiles,r)
            self.assertFalse(c["tiles"]["calibration"]["ok"])
            self.assertEqual(audit(c)["fold-join"]["finding"],"insufficient")
    def test_post_rotation_crop_and_placement_are_not_reversed(self):
        # Trim 8 from the left + 5 from the top, then offset the tile by the same amounts.
        # Required probe geometry is unchanged (including the clipped right mark).
        self.reg["tiles"][0].update(crop=[8,5,164,216],at=[8,5])
        self.reg["tiles"][1].update(crop=[2,3,164,214],at=[150,3])
        c=prepare(master,tiles,self.reg)
        states=audit(c)
        self.assertEqual(states["fold-join"]["status"],"unsigned")
        self.assertEqual(states["rim-notch"]["status"],"open")
        self.assertEqual(states["overlap-dart"]["status"],"open")
        # Absorb the 90-degree rotation into page metadata in a private extra copy.
        with TemporaryDirectory() as d:
            f=Path(d)/"intrinsic.pdf"
            with pdf.PdfDocument(tiles) as doc:
                pg=doc[1];pg.set_rotation(90);pg.close();doc.save(f)
            self.reg["tiles"][1]["rotate"]=0
            intrinsic=prepare(master,f,self.reg)
            self.assertEqual(intrinsic["tiles"]["pages"][1]["intrinsicRotation"],90)
            self.assertEqual([p["tileMasks"] for p in intrinsic["probes"]],[p["tileMasks"] for p in c["probes"]])
    def test_decimal_pdf_origins_keep_rendered_frames_through_audit(self):
        # Native float32 bbox coordinates can differ by slightly more than an
        # integer even though PDFium's float32 page width is that exact integer.
        # Keep a genuinely fractional width as a control: it must still ceil up.
        for fraction in (0,0.125):
            for intrinsic in (False,True):
                with self.subTest(fraction=fraction,intrinsic=intrinsic),TemporaryDirectory() as d:
                    d=Path(d);mp=d/"master.pdf";tp=d/"tiles.pdf"
                    for source,dest in ((master,mp),(tiles,tp)):
                        with pdf.PdfDocument(source) as doc:
                            for i in range(len(doc)):
                                page=doc[i];w,h=page.get_size()
                                page.set_mediabox(0.1,0.1,w+0.1+(fraction if source==master else 0),h+0.1)
                                if source==tiles and i==1 and intrinsic:page.set_rotation(90)
                                page.close()
                            doc.save(dest)
                    reg=copy.deepcopy(self.reg)
                    if intrinsic:reg["tiles"][1]["rotate"]=0
                    c=prepare(mp,tp,reg)
                    self.assertEqual((c["master"]["width"],c["master"]["height"]),(313 if fraction else 312,216))
                    expected={"fold-join":"unsigned","rim-notch":"open","overlap-dart":"open","left-notch":"unsigned"}
                    self.assertEqual({k:r["status"] for k,r in audit(c).items()},expected)
                    # An actual extra raster column is not swallowed by the fix.
                    c["master"]["width"]-=1
                    with self.assertRaisesRegex(AssertionError,"Master raster dimensions disagree"):
                        audit(c)
    def test_bad_registration_and_overwrite_recovery(self):
        cli=[sys.executable,"tools/prepare_pdf.py",master,tiles]
        with TemporaryDirectory() as d:
            d=Path(d);r=d/"input.json";out=d/"proof.json"
            self.reg["tiles"][1]["rotate"]=0 # unrotated 216 x 164 cannot support [0,0,164,216]
            r.write_text(json.dumps(self.reg),encoding="utf-8")
            failed=run(*cli,r,out)
            self.assertEqual(failed.returncode,2);self.assertIn("crop outside",failed.stderr);self.assertFalse(out.exists())
            self.assertEqual(run(*cli,regfile,out).returncode,0);saved=out.read_bytes()
            self.assertEqual(run(*cli,regfile,out).returncode,2);self.assertEqual(saved,out.read_bytes())
            r.write_bytes(b'{"masterPage":1,"masterPage":2}')
            self.assertIn("Repeated JSON field",run(*cli,r,d/"another.json").stderr)
            inspected=run(sys.executable,"tools/prepare_pdf.py","--inspect",tiles)
            self.assertEqual(inspected.returncode,0)
            self.assertEqual([(x["visibleWidth"],x["visibleHeight"]) for x in json.loads(inspected.stdout)["pages"]],[(164,216),(216,164)])
    def test_malformed_budget_never_partial(self):
        for edit in ("extent","required","outsize"):
            r=copy.deepcopy(self.reg)
            if edit=="extent":r["probes"][0]["rect"]=[0,0,300,216]
            elif edit=="required":r["probes"][0]["required"][0]["rect"]=[0,0,64,64]
            else:r["tiles"][0]["crop"]=[0,0,500,500]
            with self.assertRaises(InputError):prepare(master,tiles,r)
    @unittest.skipUnless(os.environ.get("PATTERN_GRID_PDF"),"optional upstream native control")
    def test_public_grid_is_nine_identical_drawings_not_one_reconstruction(self):
        f=Path(os.environ["PATTERN_GRID_PDF"]);b=f.read_bytes()
        self.assertEqual(len(b),6699)
        self.assertEqual(hashlib.sha256(b).hexdigest(),"50b9d11f62d4f365927a4dc53098d31054e9be380dbb083fd52f7c80059fe8fb")
        with pdf.PdfDocument(b) as doc:
            self.assertEqual(len(doc),9)
            ref=None
            for i in range(1,10):
                (w,h,ink),g=render(doc,i,0,[0])
                self.assertEqual((w,h,g["intrinsicRotation"]),(612,792,0))
                self.assertEqual(ink.count(b"1"),17408)
                self.assertTrue(ref is None or ink==ref);ref=ink
        self.assertEqual(f.read_bytes(),b)
if __name__=="__main__":unittest.main()
