import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyze,overlay} from '../src/engine.mjs';
const ink=['00000','00100','00000'],white=['00000','00000','00000'],unknown=['.....','.....','.....'];
const clone=structuredClone;
function sample(){
  const cal={page:1,a:[5,5],b:[77,5],lengthMm:25.4,label:'One-inch tick',measuredMm:25.4,inkAtEnds:[true,true],ok:true};
  const area=[10,10,15,13],tile=(id,page)=>({id,page,rotate:0,crop:[0,0,90,90],at:[0,0],width:90,height:90,intrinsicRotation:0,bbox:[0,0,90,90]});
  return {format:'pattern-seam-proof/v1',title:'Apron edge witness', master:{sha256:'a'.repeat(64),page:1,width:90,height:90,rotation:0,bbox:[0,0,90,90],calibration:cal},
    tiles:{sha256:'b'.repeat(64),pages:[tile('L',1),tile('R',2)],calibration:{...clone(cal),tileId:'L'}},
    probes:[{id:'edge',label:'Edge / button mark',kind:'seam',rect:area,required:[{tileId:'L',rect:[...area]},{tileId:'R',rect:[...area]}],masterMask:[...ink],tileMasks:{L:[...ink],R:[...ink]}}],reviews:[]};
}
const r=c=>analyze(c).rows[0];
const review=(c,patch={})=>({id:'edge',decision:'sign',sourceId:analyze({...c,reviews:[]}).sourceId,reviewer:'Lo',note:'Inspected master and both paper edge windows.',...patch});
test('matching registered testimony remains unsigned; scope, audit and immutable source are separate',()=>{
  const c=sample(),serialized=JSON.stringify(c),q=analyze(c);assert.equal(q.counts.unsigned,1);
  assert.equal(r(c).finding,'matches');assert.equal(r(c).metrics.combined.covered,15);assert.equal(r(c).metrics.combined.expectedInk,1);
  assert.deepEqual(overlay(c.probes[0]),['.....','..=..','.....']);assert.equal(JSON.stringify(c),serialized);
  const d={...c,reviews:[review(c)]},s=analyze(d);assert.equal(s.counts.signed,1);assert.equal(s.sourceId,q.sourceId);assert.notEqual(s.auditId,q.auditId);
});
test('an intact overlap can conceal missing ink in one required page; either page may have an independent defect',()=>{
  for(const id of ['L','R']){
    const c=sample(),p=c.probes[0];p.tileMasks[id]=[...white];const x=r(c);
    assert.equal(x.finding,'different');assert.equal(x.metrics.combined.missing,0);assert.equal(x.metrics.required.find(r=>r.tileId===id).missing,1);
    assert.equal(overlay(p,id)[1][2],'-');assert.equal(overlay(p)[1][2],'=');
  }
});
test('symmetric missing/extra and strict one-orthogonal-pixel tolerance; diagonal or two pixels does not pass',()=>{
  for(const [mask,good] of [[['00000','00010','00000'],true],[['00000','00000','00010'],false],[['00000','00001','00000'],false]]){
    const c=sample(),p=c.probes[0];p.tileMasks={L:[...mask],R:[...mask]};const x=r(c),m=x.metrics.combined;
    assert.equal(x.finding,good?'matches':'different');assert.deepEqual([m.missing,m.extra,m.tolerated],good?[0,0,2]:[1,1,0]);
    assert.equal(overlay(p)[1][2],good?'~':'-');if(!good)assert.ok(overlay(p).join('').includes('+'));
  }
});
test('tolerance cannot borrow ink from outside the declared required subwindow',()=>{
  const c=sample(),p=c.probes[0];p.tileMasks.L=['00000','00010','00000'];p.required[0].rect=[10,10,13,13];
  const x=r(c);assert.equal(x.finding,'different');assert.equal(x.metrics.combined.missing,0);
  assert.equal(x.metrics.required[0].missing,1);assert.equal(overlay(p,'L',p.required[0].rect)[1][2],'-');
});
test('missing page, unknown coverage, undeclared side or no approved mark are not clean blank paper',()=>{
  for(const mod of [
    c=>{let t=c.tiles.pages[1];t.page=null;t.bbox=null;t.intrinsicRotation=null;c.probes[0].tileMasks.R=[...unknown]},
    c=>{c.probes[0].tileMasks.R=[...unknown]},
    c=>{delete c.probes[0].tileMasks.R},
    c=>{c.probes[0].required[1].tileId='absent'},
    c=>{c.probes[0].masterMask=[...white]},
    c=>{c.probes[0].required[1].rect=[10,10,11,11]},
    c=>{c.probes[0].required=[]},
    c=>{c.probes[0].required.pop()}
  ]){const c=sample();mod(c);const x=r(c);assert.equal(x.finding,'insufficient');assert.notEqual(x.status,'signed');assert.ok(x.issues.length);}
  const c=sample();c.probes[0].tileMasks.R=[...unknown];assert.equal(overlay(c.probes[0],'R')[1][2],'?');
});
test('scale validation independently checks page identity, endpoints, ink, positivity, distance and tolerance',()=>{
  for(const mod of [c=>{c.master.calibration=null},c=>{c.master.calibration.ok=false},c=>{c.master.calibration.inkAtEnds=[true,false]},
    c=>{c.master.calibration.lengthMm=27},c=>{c.master.calibration.measuredMm=24},c=>{c.master.calibration.b=[95,5]},
    c=>{c.tiles.calibration.tileId='missing'},c=>{c.tiles.calibration.page=2},c=>{c.master.calibration.lengthMm=0},
    c=>{c.master.calibration.b=[5,5];c.master.calibration.measuredMm=0}]){
    const c=sample();mod(c);assert.equal(r(c).finding,'insufficient');assert.ok(analyze(c).calibrationIssues.length);
  }
  const c=sample();c.master.calibration.lengthMm=25.9;assert.equal(r(c).finding,'matches');
});
test('explicit rotations, crop frames, offset media box and half-open placement; no crop-to-fit fallback',()=>{
  const c=sample();c.master.bbox=[-5,3,85,93];c.tiles.pages[1].bbox=[3,-5,63,85];c.tiles.pages[1].rotate=90;
  c.tiles.pages[1].crop=[0,0,80,55];c.tiles.pages[1].width=80;c.tiles.pages[1].height=55;
  assert.equal(r(c).finding,'matches');let d=clone(c);d.tiles.pages[1].rotate=0;assert.throws(()=>analyze(d),/Crop outside/);
  d=clone(c);d.tiles.pages[1].at=[15,10];assert.throws(()=>analyze(d),/outside declared page footprint/);
  d.probes[0].tileMasks.R=[...unknown];assert.equal(r(d).finding,'insufficient');
  d=clone(c);d.tiles.pages[1].intrinsicRotation=90;d.tiles.pages[1].rotate=0;assert.equal(r(d).finding,'matches');
});
// PDFium's actual float32 bounds for MediaBox [100.1, 100.1, 412.1, 316.1].
const decimalBox=[100.0999984741211,100.0999984741211,412.1000061035156,316.1000061035156];
test('decimal PDF origins retain the renderer dimensions through intrinsic and additional rotations',()=>{
  for(const intrinsic of [0,90,180,270])for(const extra of [0,90,180,270]){
    const c=sample(),masterSize=intrinsic%180?[216,312]:[312,216];
    Object.assign(c.master,{bbox:[...decimalBox],rotation:intrinsic,width:masterSize[0],height:masterSize[1]});
    const size=(intrinsic+extra)%180?[216,312]:[312,216];
    Object.assign(c.tiles.pages[0],{bbox:[...decimalBox],intrinsicRotation:intrinsic,rotate:extra,crop:[0,0,...size],width:size[0],height:size[1]});
    assert.equal(r(c).finding,'matches');assert.equal(r(c).status,'unsigned');
  }
});
test('decimal origin rounding does not grant an extra row or column of tile coverage',()=>{
  for(const [width,height] of [[313,216],[312,217]]){
    const c=sample();Object.assign(c.tiles.pages[0],{bbox:[...decimalBox],crop:[0,0,width,height],width,height});
    assert.throws(()=>analyze(c),/Crop outside rotated visible PDF page/);
  }
});
test('genuinely fractional PDF extents still round up and reject undersized master rasters',()=>{
  // Widths 312.125 and 312.0000305175781 survive PDFium's float32 arithmetic.
  for(const right of [412.2250061035156,412.10003662109375]){
    const c=sample();Object.assign(c.master,{bbox:[decimalBox[0],0,right,216],width:313,height:216});
    assert.equal(r(c).finding,'matches');
    c.master.width=312;assert.throws(()=>analyze(c),/Master raster dimensions disagree/);
  }
});
test('only a named source-bound matching probe is signable; flagged problems and stale or duplicate decisions stay open',()=>{
  const c=sample(),stale=review(c);c.probes[0].tileMasks.L=[...white];
  c.reviews=[stale];assert.equal(r(c).status,'stale');c.reviews=[review(c)];assert.equal(r(c).status,'blocked');
  c.reviews=[review(c,{decision:'flag'})];assert.equal(r(c).status,'flagged');assert.equal(r(c).finding,'different');
  let d=sample();d.reviews=[review(d,{reviewer:''})];assert.equal(r(d).status,'blocked');
  d=sample();d.reviews=[review(d,{note:''})];assert.equal(r(d).status,'blocked');
  d=sample();d.reviews=[review(d),review(d,{decision:'flag'})];assert.equal(r(d).status,'blocked');assert.equal(r(d).reviews.length,2);
  d=sample();d.reviews=[review(d,{id:'retired'})];assert.throws(()=>analyze(d),/orphan review/);
  d=sample();d.master.calibration=null;d.reviews=[review(d)];assert.equal(r(d).status,'blocked');
});
test('title, full source digests, registration, mask pixels and scale observations are bound; key ordering is not meaningful',()=>{
  const c=sample(),o=review(c);for(const mod of [
    x=>{x.title+=' edited'},x=>{x.master.sha256='c'.repeat(64)},x=>{x.tiles.sha256='f'.repeat(64)},
    x=>{x.tiles.pages[0].at=[1,0]},x=>{x.probes[0].tileMasks.R[0]='10000'},x=>{x.probes[0].required[0].rect[0]++},
    x=>{x.tiles.calibration.label='Reidentified mark'}]){
    const d=clone(c);mod(d);d.reviews=[o];assert.equal(r(d).status,'stale');
  }
  const d={...c,master:Object.fromEntries(Object.entries(c.master).reverse())};d.reviews=[o];assert.equal(r(d).status,'signed');
});
test('malformed snapshots fail closed before comparison, including extra geometry not backed by a declared page',()=>{
  for(const mod of [c=>{c.probes=[]},c=>{c.probes.push(clone(c.probes[0]))},c=>{c.probes[0].rect=[10.4,10,15,13]},
    c=>{c.probes[0].required[0].rect=[5,5,15,13]},c=>{c.probes[0].masterMask[0]='0..00'},
    c=>{c.probes[0].tileMasks.L[1]='00'},c=>{c.probes[0].tileMasks.ghost=[...ink]},
    c=>{c.tiles.pages[1].height++},c=>{c.tiles.pages[1].rotate=12},c=>{c.tiles.pages[1].id='L'},
    c=>{c.master.width++},c=>{c.master.page=0},c=>{c.master.sha256='not-a-digest'},
    c=>{c.tiles.pages[0].page=null}
  ]){const c=sample();mod(c);assert.throws(()=>analyze(c));}
});
