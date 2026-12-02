import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));const manifest=JSON.parse(readFileSync(new URL('../runtime.json',import.meta.url)));
test('portable example, external files, no overwrite, recovery and machine exit status',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'review-'));const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8',maxBuffer:48*1024*1024});
 try{assert.equal(run('demo','case.json').status,0);assert.equal(run('demo','case.json').status,2);
 const source=readFileSync(path.join(dir,'case.json'),'utf8'),c=JSON.parse(source);
 const control=run('audit','case.json');assert.equal(control.status,0,control.stderr);const result=JSON.parse(control.stdout);assert.ok(result.rows.length);
 for(const [name,type] of Object.entries(manifest.fileFields)){if(!Object.hasOwn(c,name))continue;const f=name+'.input';writeFileSync(path.join(dir,f),type==='json'?JSON.stringify(c[name]):c[name]);delete c[name];c[name+'File']=f}
 writeFileSync(path.join(dir,'files.json'),JSON.stringify(c));
 const ext=run('audit','files.json','--out','evidence.json','--fail-on-findings');assert.equal(ext.status,3,ext.stderr);assert.deepEqual(JSON.parse(readFileSync(path.join(dir,'evidence.json'))),result);
 assert.equal(run('audit','case.json','--out','case.json').status,2);assert.equal(readFileSync(path.join(dir,'case.json'),'utf8'),source);
 writeFileSync(path.join(dir,'bad.json'),'{');assert.equal(run('audit','bad.json').status,2);assert.equal(run('audit','case.json').status,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
});
