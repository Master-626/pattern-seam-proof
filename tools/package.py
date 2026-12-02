"""Build a byte-identical offline kit with an audited member list; no build dependencies."""
import hashlib,io,json,sys,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
cfg=json.loads((root/'kit-members.json').read_bytes())
def build(dest):
    dest.mkdir(parents=True,exist_ok=True)
    name=cfg['slug']+'-'+cfg['version']+'-offline.zip';f=dest/name
    with zipfile.ZipFile(f,'w') as z:
        for member in sorted(cfg['members']):
            p=(root/member).resolve()
            if not p.is_relative_to(root) or not p.is_file() or p.is_symlink():raise ValueError(member)
            b=p.read_bytes()
            if p.suffix not in ('.png','.zip','.mp4','.xlsx','.pdf','.ttf','.woff2'):b=b.replace(b'\r\n',b'\n')
            info=zipfile.ZipInfo(member,(2020,1,1,0,0,0));info.create_system=3;info.external_attr=0o100644<<16
            z.writestr(info,b)
    digest=hashlib.sha256(f.read_bytes()).hexdigest()
    (dest/'SHA256SUMS.txt').write_bytes((digest+'  '+name+'\n').encode())
    return f
if __name__=='__main__':print(build(Path(sys.argv[1]) if len(sys.argv)>1 else root/'dist'))
