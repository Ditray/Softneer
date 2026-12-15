(function(root){
'use strict';
const pi=Math.PI, rad=pi/180;
function check(ok,msg){if(!ok)throw new RangeError(msg)}
// Ignore round-off at a limit, not a physical design allowance.
function delta(a,b){
  const d=a-b;
  return Math.abs(d)<=32*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b)) ? 0 : d;
}
function exceeds(value,limit){return delta(value,limit)>0;}
function positive(...xs){check(xs.every(x=>Number.isFinite(x)&&x>0),'Проверьте положительные размеры, нагрузки и свойства материала.')}
function integer(...xs){check(xs.every(x=>Number.isSafeInteger(x)&&x>0),'Количество должно быть целым положительным числом.')}
function elastic(a,b){check([a,b].every(v=>v>=0&&v<.5),'Коэффициент Пуассона должен быть от 0 до 0,5 (исключая 0,5).')}
const field=([key,label,value,unit='',options])=>({key,label,value,unit,options});
const grid=(headings,rows,title)=>({headings,rows,title});
const pairs=rows=>grid(['Параметр','Значение'],rows);
const bars=(y,entries)=>({y,bars:entries.map(([label,value])=>({label,value}))});
const curve=(x,y,name,f,end,start=0)=>({x,y,series:[[name,Array.from({length:101},(_,i)=>{const a=start+(end-start)*i/100;return [a,f(a)]})]]});
const result=(metrics,details,plot,warnings=[])=>({metrics:metrics.map(([label,value,unit='',digits=3])=>({label,value,unit,digits,icon:'chart'})),details,plot,warnings});
// Walk the numerical output without serializing every chart or shaft mesh.
function validateResult(value){
  if(typeof value==='number') {
    check(Number.isFinite(value),'Результат вне числового диапазона. Проверьте исходные данные.');
  } else if (Array.isArray(value)) {
    for(let i=0;i<value.length;i++) validateResult(value[i]);
  } else if(value && typeof value==='object') {
    for(const key of Object.keys(value))validateResult(value[key]);
  }
}
function buildModels(){
const tools={};
function add(id,nav,group,subtitle,fields,method,note,plot,calc,extra={}){
 tools[id]={nav,name:nav,group,subtitle,fields:fields.map(field),method,note,plot:[plot,'РАСЧЁТНАЯ МОДЕЛЬ'],icon:'gear',sources:[],
 calc(input){
  for(const f of tools[id].fields)check(f.multiline?typeof input[f.key]==='string':f.options?f.options.some(([v])=>v===input[f.key]):Number.isFinite(input[f.key]),'Проверьте поле «'+f.label+'».');
  const schema = tools[id].rows;
  if(schema){
   const validSize = Array.isArray(input.rows) && (schema.fixed ? input.rows.length===schema.defaults.length : input.rows.length>=schema.min && input.rows.length<=schema.max);
   check(validSize && input.rows.every(row=>row && schema.fields.every(f=>Number.isFinite(row[f.key]))),'Проверьте число строк и значения в таблице.');
  }
  const r=calc(input);
  validateResult(r);
  return r;
 },metrics:r=>r.metrics,detail:r=>r.details,chart:r=>r.plot,...extra};
}
function rows(defs,values,min=1,max=24){
 const fields=defs.map(field);
 return {fields,labels:defs.map(d=>d[1]),defaults:values.map(row=>Object.fromEntries(fields.map((f,i)=>[f.key,row[i]]))),min,max};
}
const joint='Соединения',drive='Системы передач',spring='Пружины',solid='Прочность и опоры';
const torque=['T','Момент',120,'Н·м'],rpm=['n','Частота вращения',1450,'об/мин'],shaft=['d','Диаметр вала',40,'мм'];
return {pi,rad,check,delta,exceeds,positive,integer,elastic,grid,pairs,bars,curve,result,tools,add,rows,joint,drive,spring,solid,torque,rpm,shaft};
}
if(typeof module==="object")module.exports=buildModels;else root.SoftneerModels=buildModels;
})(globalThis);
