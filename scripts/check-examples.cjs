'use strict';
// Developer-only regression run. Local files supply numeric fields, never code.
const fs=require('node:fs');
const path=require('node:path');
const machine={...require('../src/machine'),...require('../src/special')};
const guide=require('../src/guide');
const [folder,destination]=process.argv.slice(2);
if(!folder||!destination)throw Error('node scripts/check-examples.cjs <example> <results.html>');
const families=new Map(guide.list.map(row=>[row.code,0]));
const rows=[];
const angle=x=>x*180/Math.PI;
const checked=new Set();
for(const entry of fs.readdirSync(folder,{withFileTypes:true,recursive:true}).sort((a,b)=>a.name.localeCompare(b.name))){
  if(!entry.isFile())continue;
  const file=entry.name,ext=path.extname(file).slice(1).toUpperCase();
  if(!families.has(ext))continue;
  families.set(ext,families.get(ext)+1);
  if(!['Z12','Z14','F10','F20','F40','M2D','M2E','Z80'].includes(ext))continue;
  if(ext==='F10'&&!file.startsWith('01 '))continue;
  const b=fs.readFileSync(path.join(entry.parentPath,file));
  const fields=new Map();
  if(b.readUInt16LE(0)!==0xfeff)throw Error('Неизвестная кодировка '+file);
  for(const s of b.toString('utf16le').split(/\r?\n/)){
    const match=s.match(/^([.\w\[\]]+)=([-+\d.eE]+)¶?$/);
    if(match)fields.set(match[1],Number(match[2]));
  }
  const get=key=>{
    const v=fields.get(key);
    if(!Number.isFinite(v))throw Error(file+' / '+key);
    return v;
  };
  const gear=(i,k)=>get('ZR['+i+'].'+k);
  const model=(id,input)=>{
    const t=machine[id];
    return t.calc({...Object.fromEntries(t.fields.map(f=>[f.key,f.value])),...input});
  };
  function compare(quantity,expected,value,tolerance){
    const delta=value-expected;
    rows.push({file,quantity,expected,value,delta,tolerance,ok:Math.abs(delta)<=tolerance});
    checked.add(file);
  }
  try{
    if(ext==='Z12'){
      const alpha=angle(get('ZS.Geo.alfn'));
      const r=model('meshfit',{m:get('ZS.Geo.mn'),beta:angle(get('ZS.Geo.beta')),
        right:fields.has('ZS.Geo.alfnRight')?angle(get('ZS.Geo.alfnRight')):alpha,
        left:fields.has('ZS.Geo.alfnLeft')?angle(get('ZS.Geo.alfnLeft')):alpha,
        z:gear(0,'z'),Z:gear(1,'z'),x1:gear(0,'x.nul'),x2:gear(1,'x.nul'),center:0,n:gear(0,'nnominal')});
      compare('Межосевое, мм',Math.abs(get('ZP[0].a')),r.nominal,.0001);
      compare('Модуль частоты, об/мин',Math.abs(gear(1,'nnominal')),Math.abs(r.outputRpm),.0001);
    }else if(ext==='Z14'){
      if(gear(2,'nnominal')!==0)throw Error('Требуется неподвижный венец');
      const r=model('shiftplanet',{m:get('ZS.Geo.mn'),alpha:angle(get('ZS.Geo.alfn')),beta:angle(get('ZS.Geo.beta')),
        s:gear(0,'z'),p:gear(1,'z'),r:-gear(2,'z'),n:gear(0,'nnominal'),a:get('ZP[0].a'),xp:gear(1,'x.nul')});
      compare('Смещение солнца',gear(0,'x.nul'),r.metrics[1].value,.00001);
      compare('Смещение венца',gear(2,'x.nul'),r.metrics[2].value,.00001);
      compare('Водило, об/мин',get('ZS.Planet.nStegnominal'),r.metrics[3].value,.0001);
      compare('Сателлит относительно водила, об/мин',gear(1,'nnominal'),r.details[0].rows[5][1],.0001);
    }else if(ext==='Z80'){
      const z=gear(0,'z'),Z=gear(1,'z'),n=gear(0,'nnominal');
      const r=model('worm',{m:get('ZS.Geo.mt'),q:z/Math.tan(get('ZS.Geo.beta')),z,Z,n});
      compare('Обороты колеса, об/мин',Math.abs(gear(1,'nnominal')),r.metrics[2].value,.0001);
    }else if(ext==='F10'||ext==='F20'){
      const pull=ext==='F20',k=x=>get((pull?'f2.':'fd.')+x);
      const r=model(pull?'extension':'compression',{F1:k('F1'),F2:k('F2'),L:k('L0'),d:k('d'),D:k('D'),G:k('mat.G'),N:k('n'),...(pull?{pre:k('F0')}:{dead:k('nu')})});
      for(let j=1;j<=2;j++)compare('Деформация '+j+', мм',k('s'+j),r.details[0].rows[j-1][1],.00001);
    }else if(ext==='F40'){
      const k=x=>get('f4.'+x);
      for(let j=1;j<=2;j++){
        const r=model('disc',{D:k('De'),d:k('Di'),E:k('mat.E'),v:k('mat.ny'),t:k('T'),h:k('L0e')-k('T'),s:k('s'+j),n:k('is'),p:k('np')});
        compare('Сила '+j+', Н',k('F'+j),r.metrics[0].value,.0001);
      }
    }else if(ext==='M2D'){
      const r=model('polygon',{d:get('m02Dk.Dm'),e:get('m02Dk.e'),T:get('m02Da.Mnenn'),L:get('m02Da.ltr')});
      compare('Описанный диаметр, мм',get('m02Dk.da'),r.metrics[0].value,.00001);
      compare('Вписанный диаметр, мм',get('m02Dk.di'),r.metrics[1].value,.00001);
      compare('Окружная сила, Н',get('m02Da.Ft'),r.details[0].rows[1][1],.0001);
    }else if(ext==='M2E'){
      const r=model('woodruff',{D:get('m02Ek.DKeil'),h:get('m02Ek.hKeil'),b:get('m02Ek.bKeil'),depth:get('m02Ek.t1MaxKeil')});
      compare('Хорда, мм',get('m02Ea.L'),r.metrics[0].value,.00001);
    }
  }catch(error){rows.push({file,quantity:error.message,ok:false})}
}
const escaped=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const num=x=>x===undefined?'—':(Math.abs(x)<1e-10?'0':Number(x.toPrecision(10)).toString().replace('.',','));
const problems=rows.filter(r=>!r.ok);
const summary='В каталоге example собрано файлов — '+[...families.values()].reduce((a,b)=>a+b,0)+'. Число групп — '+families.size+'. Сверено файлов — '+checked.size+'. Совпадений в выбранных пределах — '+(rows.length-problems.length)+' из '+rows.length+'.';
const textRows=rows.sort((a,b)=>Number(a.ok)-Number(b.ok)).map(r=>'<tr class="'+(r.ok?'ok':'fail')+'"><td>'+escaped(r.file)+'</td><td>'+escaped(r.quantity)+'</td>'+[r.expected,r.value,r.delta,r.tolerance].map(x=>'<td>'+num(x)+'</td>').join('')+'<td>'+(r.ok?'Совпало':'Проверить')+'</td></tr>').join('');
const index=guide.list.map(r=>'<tr><td>'+r.code+'</td><td>'+families.get(r.code)+'</td><td>'+escaped(r.scope)+'</td></tr>').join('');
const known = problems.length===2 && problems.some(r=>r.file==='test_gears.Z12'&&Math.abs(r.delta+.1010201651)<1e-8) && problems.some(r=>r.file==='03 Helical Planetary (Annex E Shaft For Planet).Z14'&&Math.abs(r.delta-.0000144343)<1e-9);
const comment=known?'<p>Для test_gears.Z12 в файле записано 27,99 мм, а модель без зазора даёт 27,88898 мм. Если подставить 27,99 мм как монтажное расстояние, расчётный окружной зазор составит 72,29 мкм. Причина расхождения по данным файла не установлена. Для косозубого ряда Z14 смещение венца отличается примерно на 0,00001443. Эти две проверки требуют уточнения по исходным отчётам.</p>':'';
const html='<!doctype html><html lang="ru"><meta charset="utf-8"><title>Softneer 0.4 · сверка примеров</title><style>body{margin:3vw auto;width:94%;max-width:1400px;font:15px/1.5 system-ui;color:#162d44}h1{font-size:30px}h2{margin-top:32px}p{max-width:96ch}strong{color:#15634d}table{border-collapse:collapse;font-size:13px;width:100%;font-variant-numeric:tabular-nums}th{position:sticky;top:0;background:#173650;color:white}th,td{text-align:left;padding:9px;border-bottom:1px solid #dfe7ef}tr:nth-child(even){background:#f4f7fb}tr.fail{background:#ffefd6;color:#783700}.ok td:last-child{color:#12654f}div{overflow:auto;max-height:72vh}@media print{div{max-height:none;overflow:visible}th{position:static;color:black}tr{break-inside:avoid}}</style><h1>Softneer 0.4 · сверка с проектами KISSsoft 2025</h1><p><strong>'+summary+'</strong></p><p>Сопоставлены отдельные числовые поля из сохранённых проектов example. KISSsoft не запускался. Повторяющиеся варианты учитываются как отдельные файлы. Сравнение не подтверждает полную эквивалентность алгоритмов или соответствие стандартам.</p><p>Для Z12 использованы номинальные смещения x.nul и расчёт без бокового зазора. Для Z14 относительное вращение сателлита отсчитывается от водила. Для Z80 сверены только обороты. Остальные входные поля, не влияющие на сравниваемую величину, оставлены по умолчанию. Порог — абсолютная разность в единицах строки, выбранная для регрессионной проверки. Это не производственный допуск.</p>'+comment+'<h2>Числовая сверка</h2><div><table><thead><tr><th>Файл</th><th>Параметр</th><th>В файле</th><th>Softneer</th><th>Разность</th><th>Порог</th><th>Итог</th></tr></thead><tbody>'+textRows+'</tbody></table></div><h2>Что можно рассчитать в каждой группе</h2><p>В Softneer откройте «Задачи и примеры» и введите код из первого столбца. Число файлов характеризует исходную папку. Все виды расчётов, которые входят в каждый файл, отдельно не проверялись.</p><table><thead><tr><th>Код</th><th>Файлы</th><th>Охват и ограничения</th></tr></thead><tbody>'+index+'</tbody></table></html>';
fs.writeFileSync(destination,html);
console.log(summary);console.log(problems);
