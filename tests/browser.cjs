'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
async function localServer(){
  const child=spawn(process.execPath,['cli.mjs','serve','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
  let log='';child.stderr.on('data',b=>{log+=String(b).slice(0,400)});
  try{const url=await new Promise((resolve,reject)=>{
    const rl=createInterface({input:child.stdout}),timer=setTimeout(()=>done(reject,Error('Local server timeout: '+log)),15000);
    function done(fn,value){clearTimeout(timer);rl.close();fn(value);}
    rl.on('line',line=>{const m=line.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m)done(resolve,m[0]);});
    child.once('error',e=>done(reject,e));child.once('exit',()=>done(reject,Error('Server exited: '+log)));
  });return {child,url};}catch(e){child.kill();throw e;}
}
(async()=>{
  const {child,url}=await localServer();let browser;
  try{
    browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
    const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),p=await ctx.newPage();
    p.setDefaultTimeout(8500);
    const errors=[],bad=[],remote=[],dialogs=[];let accept=true;
    p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)bad.push(r.url())});
    p.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))remote.push(r.url())});
    p.on('dialog',async d=>{dialogs.push(d.message());if(accept)await d.accept();else await d.dismiss()});
    const l=s=>p.locator(s),click=s=>l(s).click(),fill=(s,v)=>l(s).fill(v),pick=(s,v)=>l(s).selectOption(v);
    const msg=t=>p.waitForFunction(t=>document.getElementById('feedback').textContent.includes(t),t);
    const probe=id=>click('#probe-list [data-probe="'+id+'"]'),up=(sel,name,data)=>l(sel).setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(data)});
    const dl=async sel=>{const [d]=await Promise.all([p.waitForEvent('download'),click(sel)]);assert.equal(await d.failure(),null);return fs.readFile(await d.path(),'utf8');};
    const nowGroup=()=>l('#zoom > g[data-view]:not(#reveal-before)'),inkCount=async k=>{
      const path=nowGroup().locator('[data-ink="'+k+'"]');if(!await path.count())return 0;
      return [...(await path.getAttribute('d')).matchAll(/h(\d+)v1h-/g)].reduce((n,m)=>n+Number(m[1]),0);};
    const note=async(dec,name,txt)=>{await pick('#decision',dec);await fill('#reviewer',name);await fill('#note',txt);await click('#save-review');await msg('Review recorded');};
    const raw=JSON.parse(await fs.readFile(path.join(root,'examples/case.json'),'utf8'));
    await p.goto(url);await l('#probe-list button').first().waitFor();assert.equal(await l('#probe-list button').count(),4);
    assert.equal(await l('#map [data-probe]').count(),4);assert.match(await l('#map-scale').innerText(),/128 × 89/);assert.match(await l('#probe-kicker').innerText(),/rim-notch/);
    assert.equal(await inkCount('-'),98);assert.equal(await inkCount('~'),3);assert.equal(await l('#decision option[value=sign]').evaluate(o=>o.disabled),true);
    if(process.env.PATTERN_QA_SCREENSHOT)await p.screenshot({path:process.env.PATTERN_QA_SCREENSHOT});
    await click('#layer-master');assert.equal(await inkCount('1'),132);await l('#layer-proof').focus();await p.keyboard.press('Enter');
    assert(await l('#reveal-before').evaluate(x=>x.getAnimations().some(a=>a.effect.getTiming().iterations===1)));assert.equal(await inkCount('1'),31);
    const fact=await l('#layer-fact').innerText();await p.emulateMedia({reducedMotion:'reduce'});await click('#layer-master');await click('#layer-proof');
    assert.equal(await l('#reveal-before').count(),0);assert.equal(await l('#layer-fact').innerText(),fact);assert.equal(await inkCount('1'),31);
    await click('#layer-overlay');await probe('overlap-dart');assert.equal(await inkCount('-'),0);assert.equal(await inkCount('='),44);assert.equal(await l('#finding').innerText(),'Ink differs');
    await pick('#tile-layer','A1');assert.equal(await inkCount('-'),44);assert.match(await l('#layer-fact').innerText(),/tile A1 · required subwindow/);assert.match(await l('#tile-metrics [data-audit-tile="A1"]').innerText(),/44 lost/);
    await note('flag','Mara','A2 hides the missing dart on the A1 leaf.');assert.equal(await l('#review-status').innerText(),'Flagged');
    await l('#tile-metrics [data-audit-tile="A2"]').focus();await p.keyboard.press('Space');assert.equal(await p.evaluate(()=>document.activeElement.dataset.auditTile),'A2');assert.equal(await inkCount('='),44);assert.equal(await inkCount('-'),0);
    console.log('ok - master and tiled ink path pixels match native figures; explicit layer reveal, reduced-motion parity; individual A1 defect not cleared by intact overlap union/A2');
    const current=l('#probe-list button[aria-pressed=true]');await current.focus();await p.keyboard.press('Home');assert.match(await l('#probe-kicker').innerText(),/fold-join/);
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.probe),'fold-join');await p.keyboard.press('ArrowDown');assert.equal(await p.evaluate(()=>document.activeElement.dataset.probe),'rim-notch');
    await p.keyboard.press('Home');await pick('#tile-layer','A2');assert.match(await l('#layer-fact').innerText(),/156, 74, 172, 89/);
    await note('sign','Mara','Registered fold crosses both required tiles.');assert.equal(await l('#review-status').innerText(),'Signed');
    await click('#raw summary');await p.waitForFunction(()=>document.getElementById('raw-json').textContent.length>0);assert.match(await l('#raw-json').innerText(),/"sourceId"/);await click('#tab-packet');const packet=JSON.parse(await dl('#export-report')),cas=JSON.parse(await dl('#export-case')),session=JSON.parse(await dl('#save-session')),csv=await dl('#export-open');
    assert.equal(packet.counts.signed,1);assert.equal(packet.counts.flagged,1);assert.deepEqual(session.case,cas);assert.equal(cas.reviews.length,2);assert(!csv.includes('"fold-join"'));assert(csv.includes('"overlap-dart"'));assert.match(await l('#open-count').innerText(),/3 open/);
    await up('#session-file','bad-session.json',JSON.stringify({...session,auditId:'wrong'}));await msg('fingerprint mismatch');await up('#session-file','raw.json',JSON.stringify(cas));await msg('Not a version 1');assert.deepEqual(JSON.parse(await dl('#export-report')),packet);
    await click('#tab-intake');await up('#case-file','invalid.json','{');await msg('Invalid UTF-8 proof JSON');await up('#case-file','external.json',JSON.stringify({...cas,masterFile:'https://invalid.example/master.pdf'}));await msg('External file references');
    await click('#tab-packet');assert.deepEqual(JSON.parse(await dl('#export-report')),packet);await click('#tab-intake');
    const revised=structuredClone(cas);revised.master.sha256='a'.repeat(64);await up('#case-file','new-master.json',JSON.stringify(revised));await msg('Prepared case opened');
    await probe('fold-join');assert.equal(await l('#review-status').innerText(),'Stale review');assert.match(await l('#prior').innerText(),/Mara/);await note('sign','Kai','Rechecked this source and both margins.');assert.equal(await l('#review-status').innerText(),'Signed');
    await click('#clear-review');await msg('Review cleared');assert.equal(await l('#review-status').innerText(),'Unsigned');
    await click('#tab-packet');accept=false;await up('#session-file','intake.json',JSON.stringify(session));assert.notEqual((JSON.parse(await dl('#export-report'))).sourceId,packet.sourceId);accept=true;
    await up('#session-file','intake.json',JSON.stringify(session));await msg('Session restored');await click('#tab-packet');assert.deepEqual(JSON.parse(await dl('#export-report')),packet);
    console.log('ok - keyboard index focus, tile subrect origin, valid sign/flag with residue, raw/CSV/session exports; invalid file rollback, stale sign re-review and unsaved-cancel recovery');
    // Inherited object names are valid tile IDs; an absent mask remains uncovered.
    const absent=structuredClone(raw);absent.tiles.pages.find(t=>t.id==='A1').id='toString';
    if(absent.tiles.calibration?.tileId==='A1')absent.tiles.calibration.tileId='toString';
    for(const q of absent.probes){for(const r of q.required)if(r.tileId==='A1')r.tileId='toString';delete q.tileMasks.A1;}
    await click('#tab-intake');await up('#case-file','absent-mask.json',JSON.stringify(absent));await msg('Prepared case opened');
    await probe('overlap-dart');await pick('#tile-layer','toString');assert.equal(await l('#finding').innerText(),'Insufficient');
    const missingWindow=absent.probes.find(q=>q.id==='overlap-dart').required.find(r=>r.tileId==='toString').rect;
    const missingPixels=(missingWindow[2]-missingWindow[0])*(missingWindow[3]-missingWindow[1]);
    await click('#layer-proof');assert.equal(await inkCount('?'),missingPixels);assert.equal(await inkCount('1'),0);
    await click('#layer-overlay');assert.equal(await inkCount('?'),missingPixels);assert.deepEqual(errors,[]);
    await pick('#tile-layer','A2');await click('#layer-proof');assert.equal(await inkCount('1'),44);await click('#layer-overlay');
    console.log('ok - absent mask with inherited tile ID renders uncovered in proof and overlay; other tile remains inspectable');
    await click('#tab-intake');await click('#demo');await msg('Sample pocket proof loaded');
    await click('#tab-intake');const insufficient=structuredClone(raw);insufficient.master.calibration=null;await up('#case-file','no-scale.json',JSON.stringify(insufficient));await msg('Prepared case opened');
    assert.equal(await l('#finding').innerText(),'Insufficient');assert(await l('#decision option[value=sign]').evaluate(o=>o.disabled));await pick('#filter','matches');assert.equal(await l('#probe-list button').count(),0);assert(await l('#lens-content').isHidden());
    await pick('#filter','');await click('#tab-intake');await click('#demo');await msg('Sample pocket proof loaded');await probe('overlap-dart');await pick('#tile-layer','A1');
    for(const w of [320,375,1024,320]){await p.setViewportSize({width:w,height:812});for(const tab of ['table','intake','packet']){await click('#tab-'+tab);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow '+w+' '+tab);}}
    await click('#tab-table');if(process.env.PATTERN_NARROW_SCREENSHOT)await p.screenshot({path:process.env.PATTERN_NARROW_SCREENSHOT,fullPage:true});
    assert.equal(await l('#tile-layer').inputValue(),'A1');assert.equal(await inkCount('-'),44);assert.deepEqual(remote,[]);assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);
    console.log('ok - no digital calibration cannot be signed, no-result filter restores; 320px desktop ⇄ phone reflow, offline requests only and no browser errors');
  }finally{if(browser)await browser.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
