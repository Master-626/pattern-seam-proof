#!/usr/bin/env node
// Shared transport is deliberately small. All domain logic lives in this product's engine.
import {createServer} from 'node:http';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';import {analyze} from './src/engine.mjs';
import {openProbesCsv} from './src/report.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const manifest=JSON.parse(await readFile(path.join(root,'runtime.json'),'utf8'));
const help=manifest.title+' 1.0.0\n  node cli.mjs serve [--port 0]\n  node cli.mjs demo <new-case.json>\n  node cli.mjs audit <case.json> [--format json|csv] [--out new-report] [--fail-on-findings]\n  JSON is the default; CSV exports probes that are not signed.\n'+manifest.use;
import {loadCase} from './src/inputs.mjs';
async function run(){const args=process.argv.slice(2),cmd=args.shift()||'serve';if(cmd==='--help'||cmd==='help'||cmd==='-h'){console.log(help);return}
 if(cmd==='--version'){console.log('1.0.0');return}
 if(cmd==='demo'&&args.length===1){await writeFile(args[0],await readFile(path.join(root,'examples/case.json')),{flag:'wx'});return}
 if(cmd==='audit'){
   const f=args.shift();if(!f)throw Error(help);
   let out,format='json',fail=false;
   const seen=new Set();
   while(args.length){
     const option=args.shift();
     if(option==='--fail-on-findings'){fail=true;continue;}
     if(!['--out','--format'].includes(option)||seen.has(option))throw Error('Invalid or repeated argument: '+option);
     const value=args.shift();
     if(!value?.trim()||value.startsWith('-'))throw Error('Expected a value for '+option);
     seen.add(option);
     if(option==='--out')out=value;
     else{
       if(!['json','csv'].includes(value))throw Error('Unsupported output format: '+value+' (expected json or csv)');
       format=value;
     }
   }
   const result=analyze(await loadCase(f));
   const blob=format==='csv'?openProbesCsv(result):JSON.stringify(result,null,2)+'\n';
   if(out)await writeFile(out,blob,{flag:'wx'});else process.stdout.write(blob);
   if(fail&&result.rows.some(r=>!manifest.clearStatuses.includes(r.status)))process.exitCode=3;
   return;
 }
 if(cmd!=='serve')throw Error(help);let port=manifest.port;
 if(args.length){if(args.length!==2||args[0]!=='--port'||!/^\d+$/.test(args[1])||Number(args[1])>65535)throw Error(help);port=Number(args[1])}
 const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.csv':'text/csv; charset=utf-8','.ini':'text/plain; charset=utf-8'};
 const allowed=new Set(manifest.publicFiles);const server=createServer(async(q,r)=>{const port=server.address().port;if(!['127.0.0.1:'+port,'localhost:'+port].includes(q.headers.host)){r.writeHead(403).end();return}
 if(!['HEAD','GET'].includes(q.method)){r.writeHead(405).end();return}const name=q.url.split('?')[0].slice(1)||'index.html';if(name==='favicon.ico'){r.writeHead(204).end();return}if(!allowed.has(name)){r.writeHead(404).end();return}
 try{const data=await readFile(path.join(root,name));r.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream','Content-Length':data.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"});r.end(q.method==='HEAD'?undefined:data)}catch{r.writeHead(404).end()}});
 server.on('error',e=>{console.error(e.message);process.exitCode=2});server.listen(port,'127.0.0.1',()=>console.log(manifest.title+': http://127.0.0.1:'+server.address().port+'/'))}
run().catch(e=>{console.error(manifest.title+': '+e.message);process.exitCode=2});
