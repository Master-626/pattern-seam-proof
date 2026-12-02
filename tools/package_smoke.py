import hashlib,json,subprocess,tempfile,zipfile
from pathlib import Path
from package import build
with tempfile.TemporaryDirectory() as d:
    root=Path(d)
    a,b=build(root/'a'),build(root/'b')
    assert a.read_bytes()==b.read_bytes()
    installed=root/'installed'
    with zipfile.ZipFile(a) as z:
        assert z.testzip() is None
        z.extractall(installed)
    cmd=['node','cli.mjs']+['audit', 'examples/case.json']
    run=subprocess.run(cmd,cwd=installed,capture_output=True,check=True)
    obj=json.loads(run.stdout)
    assert len(obj['rows'])>=2
    print('Two byte-identical distributions; extracted product passed:',cmd)
