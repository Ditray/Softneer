'use strict';
// Run only from the isolated folder, against the local Softneer Windows binary.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const qa=__dirname, root=process.env.QA_SOFTNEER_PATH, exe=path.join(root,'Softneer.exe');
assert.equal(process.platform,'win32');
assert(root && path.isAbsolute(root));
const data=path.join(root,'SoftneerData'),out=path.join(qa,'results-'+process.env.QA_RUN),dl=path.join(out,'files');
fs.mkdirSync(dl,{recursive:true});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let errors=[],proc,socket,idx=0,pending=new Map(),session,checks=[];
const log=(...s)=>console.log(...s);
function passed(name,details){checks.push({name,details});log('OK',name,typeof details==='string'?details:'')}
async function until(fn,desc,ms=12000){
 const start=Date.now(); let last;
 do{try{const val=await fn();if(val)return val}catch(e){last=e}
 await pause(120)}while(Date.now()-start<ms);
 throw Error('Timeout: '+desc+' '+(last?.message||''));
}
function send(method,params={},sid=session){
 return new Promise((resolve,reject)=>{
  const id=++idx;
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('Timeout '+method))},15000);
  pending.set(id,m=>{clearTimeout(timer);if(m.error)reject(Error(method+': '+m.error.message));else resolve(m.result)});
  socket.send(JSON.stringify({id,method,params,...(sid?{sessionId:sid}:{})}));
 });
}
async function runJS(expression){
 const reply=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
 if(reply.exceptionDetails)throw Error(reply.exceptionDetails.exception?.description||reply.exceptionDetails.text);
 return reply.result.value;
}
async function start(){
 const portfile=path.join(data,'DevToolsActivePort');
 if(fs.existsSync(portfile))fs.unlinkSync(portfile);
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const fd=fs.openSync(path.join(qa,'desktop.log'),'a');
 proc=spawn(exe,['--remote-debugging-port=0','--remote-debugging-address=127.0.0.1'],{cwd:root,env,stdio:['ignore',fd,fd]});
 fs.closeSync(fd);
 fs.writeFileSync(path.join(qa,'pid.txt'),String(proc.pid));
 proc.on('error',e=>log(e.message));
 const port=await until(()=>{if(!fs.existsSync(portfile))return;const p=fs.readFileSync(portfile,'utf8').trim().split(/\r?\n/);return p[1]&&p},'devtools startup',30000);
 assert.match(port[0],/^\d+$/);assert.match(port[1],/^\/devtools\/browser\/[a-f0-9-]+$/i);
 socket=new WebSocket('ws://127.0.0.1:'+port[0]+port[1]);
 socket.onmessage=({data})=>{
  const msg=JSON.parse(data);
  if(pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id)}
  if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);
 };
 await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=()=>fail(Error('WebSocket connection'))});
 session=null;
 const target=await until(async()=> (await send('Target.getTargets')).targetInfos.find(t=>t.type==='page' && t.url.startsWith('softneer://app/index.html')),'app page',25000);
 session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
 await send('Runtime.enable');await send('Page.enable');
 await until(()=>runJS("document.readyState==='complete' && document.querySelectorAll('.nav-link').length>0"),'page ready');
 await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dl},null);
 const info=await runJS('({title:document.title,origin:location.origin,userAgent:navigator.userAgent,screen:[innerWidth,innerHeight],version:document.querySelector(".version").textContent})');
 assert.equal(info.version,'0.5');log('WINDOW',JSON.stringify(info));
 return info;
}
async function close(){
 if(socket?.readyState===1){
  try{await Promise.race([send('Browser.close',{},null),pause(1200)])}catch{}
  socket.close();
 }
 if(proc)await until(()=>proc.exitCode!==null||proc.signalCode,'app exit',12000);
}
async function go(id){
 await runJS('location.hash='+JSON.stringify(id));
 const selector=id.split('/')[0];
 await until(()=>runJS("document.querySelector('.nav-link[aria-current]')?.hash==='#"+selector+"'&&location.hash==='#"+id+"'&&"+(id.includes('/')?"!!document.querySelector('#check-results td')":"!document.querySelector('#check-results')")),'navigate '+id);
 await pause(55);
}
async function snap(name){
 await pause(320);
 const shot=await send('Page.captureScreenshot',{format:'png'});
 fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(shot.data,'base64'));
}
async function click(css){
 const selector=JSON.stringify(css);
 await runJS('(()=>{const e=document.querySelector('+selector+');if(!e||e.disabled)throw Error("Unavailable: "+'+selector+');e.click()})()');
 await pause(110);
}
async function edit(css,value){
 await runJS('(()=>{const e=document.querySelector('+JSON.stringify(css)+');e.value='+JSON.stringify(String(value))+';e.dispatchEvent(new Event("input",{bubbles:true}))})()');
}
async function save(css,name){
 const fname=path.join(dl,name);
 if(fs.existsSync(fname))fs.unlinkSync(fname);
 await click(css);
 await until(()=>fs.existsSync(fname)&&fs.statSync(fname).size>10,'save '+name,10000);
 await pause(100);return fs.readFileSync(fname,'utf8');
}
async function openFile(selector,filename){
 const {root}=await send('DOM.getDocument',{depth:0});
 const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector});
 await send('DOM.setFileInputFiles',{nodeId,files:[filename]});await pause(300);
}
async function details(){
 return runJS(`({title:document.querySelector('h1')?.textContent,
  ok:document.querySelector('[data-action=report]')?.disabled===false && !!document.querySelector('#details table') && document.querySelector('#plot').width>0,
  values:[...document.querySelectorAll('.metric-value')].map(e=>e.textContent),
  error:document.querySelector('#calc-notice.error')?.textContent||''})`);
}
async function main(){
 const info=await start();passed('Windows desktop launch',info);
 await go('guide');await snap('01-guide');
 assert.equal(await runJS("document.querySelectorAll('.tool-group a').length"),71);
 await click('[data-action=guide-tab][data-value=all]');
 assert.equal(await runJS("document.querySelectorAll('.guide-row').length"),47);
 await click('[data-action=guide-tab][data-value=cases]');
 const cases=await runJS("[...document.querySelectorAll('.guide-row > a')].map(a=>a.hash.slice(1))");assert.equal(cases.length,12);
 const ids=await runJS("[...document.querySelectorAll('.nav-link')].map(a=>a.hash.slice(1)).filter(s=>!['guide','catalog','handbook'].includes(s))");
 assert.equal(new Set(ids).size,71);
 const forms=[];
 for(const id of ids){
  await go(id);const data=await details();
  if(!data.ok||!data.values.length||data.error)throw Error(id+' '+JSON.stringify(data));
  forms.push({id,...data});
 }
 passed('71 calculator forms',forms);
 await go('joint');await click('[data-action=reset]');await snap('06-joint');
 await click('[data-joint=play]');await pause(110);await click('[data-action=study]');
 const locked=await runJS("document.querySelector('#field-load').value");await pause(250);
 assert.equal(await runJS("document.querySelector('#field-load').value"),locked);
 await click('[data-lab=close]');await click('[data-joint=nominal]');
 const motion=await runJS("(()=>{const r=document.getElementById('plot').getBoundingClientRect(),s=Math.min((r.width-52)/220,(r.height-130)/150);return {x:r.left+r.width/2-85*s,y:r.top+(r.height-24)/2-55*s,dx:s*10}})()");
 for(const [type,shift] of [['mousePressed',0],['mouseMoved',1],['mouseReleased',1]])await send('Input.dispatchMouseEvent',{type,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1,x:motion.x+shift*motion.dx,y:motion.y});
 await pause(250);assert.equal(await runJS("document.querySelector('#field-0-x').value"),'-75');
 await click('[data-joint=undo]');assert.equal(await runJS("document.querySelector('#field-0-x').value"),'-85');passed('Mouse drag and undo of a bolt in Windows');
 await click('[data-joint=gap]');await edit('[data-joint=slider]','150');
 assert.equal(await runJS("document.querySelector('#field-load').value"),'150');
 await click('[data-joint=nominal]');
 await click('[data-action=variants]');await click('[data-lab=save]');await click('[data-lab=close]');
 await edit('#field-load','126');await click('[data-action=variants]');await click('[data-variant]');
 assert.equal(await runJS("document.querySelector('#field-load').value"),'100');
 await click('[data-action=study]');
 await runJS("(()=>{const s=document.querySelector('#var-p');s.selectedIndex=[...s.options].findIndex(x=>x.text.includes('Доля нагрузки'));s.dispatchEvent(new Event('input',{bubbles:true}))})()");
 await edit('#var-start','0');await edit('#var-end','160');
 await click('[data-lab=run]');
 await until(()=>runJS("document.querySelectorAll('#var-output tbody tr').length===11"),'studio series');
 const runner=await runJS("document.querySelector('.lab-dialog').dataset.engine");
 passed('Study execution engine',runner);
 await snap('07-study');
 const sheet=await save('[data-lab=csv]','softneer-joint-series.csv');
 assert.equal(sheet.trim().split(/\r?\n/).length,12);
 await click('button[data-pick="5"]');
 assert.equal(await runJS("document.querySelector('#field-load').value"),'80');
 await click('[data-joint=nominal]');
 const html=await save('[data-action=html]','softneer-joint.html');
 assert.ok(html.includes('data:image/png')&&html.includes('Исходные данные'));
 passed('Joint, saved variant, load sweep, adoption, HTML and CSV');
 await go('assembly');await click('[data-action=reset]');await snap('08-gearbox');
 const choose=(selector,value)=>runJS("(()=>{const c=document.querySelector("+JSON.stringify(selector)+");c.value="+JSON.stringify(value)+";c.dispatchEvent(new Event('change',{bubbles:true}))})()");
 await choose('#assembly-view','mesh');await snap('11-mesh');
 await choose('#assembly-mode','2');await pause(150);
 assert.equal(await runJS("document.querySelector('#field-mode').value"),'2');
 await edit('#field-cycle','1 / 20\n2 / 30 / 6,5 / 960\n2 / 50 / 12 / -1800');
 assert.ok((await details()).ok);await snap('10-cycle');await edit('#field-cycle','');
 await click('#assembly-play');await pause(400);await click('#assembly-play');
 await choose('#assembly-view','shaft');await snap('09-shaft');
 await choose('#assembly-template','split');await click('#assembly-apply');assert.ok((await details()).ok);
 await click('[data-open=shaft]');await until(()=>runJS("location.hash==='#shaft'"),'assembly to shaft');
 assert.ok((await details()).ok);passed('Mode change, motion, shaft view, split and component transfer');
 await go('circuit');await edit('#field-maxPressure','100');
 assert.equal(await runJS("document.querySelector('[data-action=drive-open]').disabled"),true);
 await edit('#field-maxPressure','185');await click('[data-action=drive-open]');
 await until(()=>runJS("location.hash==='#assembly'"),'motor drives gearbox');
 assert.ok((await details()).ok);passed('Hydraulic drive pressure limit and motor to assembly');

 const casesRun=[];
 for(const id of cases){
  await go(id);
  const results=await runJS("[...document.querySelectorAll('#check-results tbody tr')].map(r=>[...r.cells].map(c=>c.textContent))");
  assert.ok(results.length>0);
  for(const row of results){
   const parse=s=>Number(s.replace(/\s+/g,'').replace(',','.').replace('−','-'));
   assert.ok(Math.abs(parse(row[1])-parse(row[2]))<=1e-5,JSON.stringify(row));
  }
  casesRun.push({id,results});
 }
 passed('12 reference cases',casesRun);
 await go('helical/helix');await snap('02-helical');
 await click('[data-action=use-example]');
 await until(()=>runJS("location.hash==='#helical'&&!document.querySelector('#check-results')"),'use example');
 assert.equal(await runJS("document.querySelector('#field-z1').value"),'27');
 await edit('#field-module','0');assert.ok((await details()).error);assert.equal((await details()).ok,false);
 await edit('#field-module','1,5');assert.equal((await details()).ok,true);
 const report=JSON.parse(await save('[data-action=report]','softneer-helical.json'));
 assert.ok(Math.abs(report.details.center-101.845)<1e-7);assert.equal(report.input.module,1.5);
 passed('Decimal comma, validation, JSON report',String(report.details.center));
 const dxf=await save('[data-action=dxf]','softneer-helical-pair-z27-104.dxf');
 assert.equal(dxf.split('LWPOLYLINE').length-1,2);assert.ok(dxf.trim().endsWith('EOF'));
 passed('Gear pair DXF',String(dxf.length));
 await click('[data-action=fit-transfer]');await until(()=>runJS("location.hash==='#meshfit'"),'geometry transfer');
 assert.equal(await runJS("document.querySelector('#field-z').value"),'27');
 await go('network');
 const systems=await runJS("[...document.querySelector('#system-select').options].map(x=>x.value).filter(Boolean)");
 assert.equal(systems.length,6);
 for(const id of systems){await edit('#system-select',id);await click('[data-action=load-system]');assert.ok((await details()).ok,id)}
 await snap('03-network');passed('6 linked transmission configurations',systems);
 await go('spectrum');
 const csv=path.join(qa,'sample.csv');
 fs.writeFileSync(csv,'time_s;torque_nm;rpm;load_kn\r\n0;30;1200;2,1\r\n10;95;1400;4,2\r\n20;30;1200;2,1\r\n');
 await openFile('#series-file',csv);
 assert.equal((await details()).values[0],'95');
 const spectrum=await save('[data-action=spectrum-csv]','softneer-spectrum.csv');
 assert.ok(spectrum.length>100);await click('[data-action=life-transfer]');
 await until(()=>runJS("location.hash==='#gearlife'&&document.querySelector('#field-series')?.value.includes('10;95')"),'life transfer');
 assert.ok((await details()).ok);passed('CSV load, spectrum export and gear life');
 await go('catalog');assert.equal(await runJS("document.querySelectorAll('[data-action=part-download]').length"),42);
 const step=await save('[data-action=part-download][data-value=washer-M3]','washer-M3.step');
 assert.ok(step.startsWith('ISO-10303-21;')&&step.trim().endsWith('END-ISO-10303-21;'));
 await openFile('#step-input',path.join(dl,'washer-M3.step'));
 await until(()=>runJS("!!document.querySelector('[data-action=own-download]')"),'STEP re-import');
 passed('42 catalogue items, STEP export and re-import');
 await go('variable');await snap('04-centrodes');
 const curves=await save('[data-action=centrodes]','softneer-centrodes.dxf');assert.equal(curves.split('LWPOLYLINE').length-1,2);
 passed('Variable transmission DXF');
 await go('motion');await edit('#motion-angle','92');
 await go('helical');await edit('#field-rpm','2777');
 const project=JSON.parse(await save('#project-save','project.softneer.json'));
 assert.equal(project.calculations.motion.theta,92);assert.equal(Object.keys(project.calculations).length,71);assert.equal(+project.calculations.helical.rpm,2777);
 await edit('#field-rpm','500');await openFile('#project-input',path.join(dl,'project.softneer.json'));
 await until(()=>runJS("document.querySelector('#field-rpm')?.value==='2777'"),'project import');
 passed('Project save and restore, 71 modules');
 await close();await pause(500);await start();
 await go('helical');assert.equal(await runJS("document.querySelector('#field-rpm').value"),'2777');
 await go('joint');await click('[data-action=variants]');assert.ok(await runJS("!!document.querySelector('[data-variant]')"));await click('[data-lab=close]');
 await go('network');assert.equal(await runJS("document.querySelector('#system-select').value"),'split');
 await go('catalog');await until(()=>runJS("!!document.querySelector('[data-action=own-download]')"),'durable STEP');await snap('05-durable');
 passed('Relaunch with saved rpm and STEP');
 const overflow=[];
 await send('Emulation.setDeviceMetricsOverride',{width:760,height:610,deviceScaleFactor:1,mobile:false});
 for(const id of ['guide','joint','assembly','helical','network','circuit','catalog']){
   await go(id);const px=await runJS("document.documentElement.scrollWidth-innerWidth");
   if(px>1)overflow.push([id,px]);
 }
 await send('Emulation.clearDeviceMetricsOverride');
 assert.deepEqual(overflow,[]);passed('Compact width 760 px',overflow);
 assert.deepEqual(errors,[]);
 await close();assert.equal(proc.exitCode,0);log('PASS');
}
main().then(()=>{fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({checks,errors},null,2));process.exit(0)}).catch(async e=>{
 log('FAIL',e.stack,errors);fs.writeFileSync(path.join(out,'partial.json'),JSON.stringify({checks,errors,exception:e.stack},null,2));
 try{await snap('error')}catch{}
 try{await close()}catch(e){log('CLOSE',e.message)}
 process.exit(1)
});
