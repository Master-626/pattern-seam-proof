import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,readFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
import {analyze} from '../src/engine.mjs';
import {openProbesCsv} from '../src/report.mjs';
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

test('CLI CSV matches the shared handoff, preserves JSON default and gates on the full report', () => {
 const dir=mkdtempSync(path.join(tmpdir(),'review-csv-'));
 const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8',maxBuffer:48*1024*1024});
 try {
  assert.equal(run('demo','case.json').status,0);
  const initial=run('audit','case.json'),report=JSON.parse(initial.stdout);
  assert.equal(initial.status,0,initial.stderr);
  assert.equal(run('audit','case.json','--format','json').stdout,initial.stdout);
  const expected=openProbesCsv(report);
  const csv=run('audit','case.json','--format','csv');
  assert.equal(csv.status,0,csv.stderr);assert.equal(csv.stdout,expected);
  const gated=run('audit','case.json','--fail-on-findings','--format','csv');
  assert.equal(gated.status,3,gated.stderr);assert.equal(gated.stdout,expected);
  const file=run('audit','case.json','--out','open.csv','--format','csv','--fail-on-findings');
  assert.equal(file.status,3,file.stderr);assert.equal(file.stdout,'');
  assert.equal(readFileSync(path.join(dir,'open.csv'),'utf8'),expected);
  assert.equal(run('audit','case.json','--format','csv','--out','open.csv').status,2);
  assert.equal(readFileSync(path.join(dir,'open.csv'),'utf8'),expected);

  // A genuinely signed matching subset is clear; an unsigned match still gates.
  const c=JSON.parse(readFileSync(path.join(dir,'case.json'),'utf8'));
  c.probes=c.probes.filter(probe=>report.rows.find(row=>row.id===probe.id).finding==='matches');
  c.reviews=[];
  const matching=analyze(c);
  writeFileSync(path.join(dir,'unsigned.json'),JSON.stringify(c));
  const unsigned=run('audit','unsigned.json','--format','csv','--fail-on-findings');
  assert.equal(unsigned.status,3,unsigned.stderr);
  assert.equal(unsigned.stdout,openProbesCsv(matching));
  c.reviews=matching.rows.map(row=>({id:row.id,sourceId:matching.sourceId,decision:'sign',reviewer:'QA',note:'Required tile windows checked.'}));
  const signedReport=analyze(c);assert.equal(signedReport.counts.signed,c.probes.length);
  writeFileSync(path.join(dir,'signed.json'),JSON.stringify(c));
  for(const format of ['json','csv']){
   const signed=run('audit','signed.json','--format',format,'--fail-on-findings');
   assert.equal(signed.status,0,signed.stderr);
   if(format==='csv'){
    assert.equal(signed.stdout,openProbesCsv(signedReport));
    assert.equal(signed.stdout.includes('\r\n'),false);
   }else assert.deepEqual(JSON.parse(signed.stdout),signedReport);
  }
 } finally {rmSync(dir,{recursive:true,force:true});}
});

test('missing, flag-shaped, duplicate and unsupported audit options fail before any file write', () => {
 const dir=mkdtempSync(path.join(tmpdir(),'review-options-'));
 const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8'});
 try {
  assert.equal(run('demo','case.json').status,0);
  writeFileSync(path.join(dir,'keep.csv'),'Existing output must survive.');
  const before=readdirSync(dir).sort();
  for(const args of [
   ['--out'],['--out',''],['--out','   '],['--out','--fail-on-findings'],['--out','-h'],
   ['--format'],['--format',''],['--format','--fail-on-findings'],['--format','yaml'],
   ['--out','new.csv','--format'],['--out','new.csv','--format','--fail-on-findings'],
   ['--out','new.csv','--format','yaml'],['--out','new.csv','--out','keep.csv'],
   ['--format','json','--format','csv'],['--out','new.csv','--unknown'],
   ['--out','keep.csv','--format','yaml']
  ]){
   const result=run('audit','case.json',...args);
   assert.equal(result.status,2,JSON.stringify(args)+' '+result.stderr);
   assert.equal(result.stdout,'');
   assert.match(result.stderr,/Expected a value|Unsupported output format|Invalid or repeated argument/);
   assert.deepEqual(readdirSync(dir).sort(),before,JSON.stringify(args)+' created a file');
   assert.equal(readFileSync(path.join(dir,'keep.csv'),'utf8'),'Existing output must survive.');
  }
  assert.match(run('--help').stdout,/--format json\|csv/);
 } finally {rmSync(dir,{recursive:true,force:true});}
});
