(function(root){
  'use strict';
  const columns=[
    ['mode','Режим КПП',1,999],['percent','Время, %',.0001,100],
    ['rpm','n, об/мин',-1e5,1e5],['torque','T, Н·м',-1e7,1e7],
    ['fr','Fᵣ, кН',0,1e6],['fa','Fₐ, кН',-1e6,1e6]
  ];
  const sample=()=>[
    {mode:1,percent:80,rpm:1500,torque:100,fr:2,fa:.3},
    {mode:1,percent:20,rpm:750,torque:180,fr:5,fa:1}
  ];
  function normalize(rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>32)throw Error('Для общего цикла задайте от 1 до 32 режимов.');
    const clean=rows.map((row,i)=>Object.fromEntries(columns.map(([key,title,min,max])=>{
      const v=row?.[key];
      if(!Number.isFinite(v)||v<min||v>max||(key==='mode'&&!Number.isInteger(v)))
        throw Error('Строка '+(i+1)+' · '+title+' вне диапазона '+min+' … '+max+'.');
      return [key,v];
    })));
    if(Math.abs(clean.reduce((s,r)=>s+r.percent,0)-100)>1e-7)throw Error('Суммарная доля времени должна составлять 100 %.');
    return clean;
  }
  const header='mode;percent;rpm;torque_nm;fr_kn;fa_kn';
  function parse(csv){
    const lines=csv.trim().split(/\r?\n/);
    if(lines.shift().trim().toLowerCase()!==header)throw Error('Нужны столбцы '+header);
    return normalize(lines.map(line=>{
      const cells=line.split(';');
      if(cells.length!==6)throw Error('В каждой строке должно быть 6 столбцов.');
      return Object.fromEntries(columns.map(([k],i)=>[k,cells[i].trim()?Number(cells[i].replace(',','.')):NaN]));
    }));
  }
  function csv(rows){
    return [header,...normalize(rows).map(row=>columns.map(([k])=>row[k]).join(';'))].join('\r\n');
  }
  function series(rows){
    const data=normalize(rows);
    let elapsed=0;
    const records=[...data,data.at(-1)].map(r=>{
      const line=[Number(elapsed.toFixed(7)),r.torque,r.rpm].join(';');
      elapsed+=r.percent*36;
      return line;
    });
    return ['time_s;torque_nm;rpm',...records].join('\n');
  }
  function patch(id,rows){
    const data=normalize(rows);
    if(id==='assembly'){
      const cycle=data.map(({mode,percent,torque,rpm},i)=>{
        if(torque*rpm<=0)throw Error('Строка '+(i+1)+' · сборка принимает только приводные режимы с положительной мощностью. Проверьте знаки и остановки.');
        return [mode,percent,(torque*rpm*Math.PI/30000).toFixed(10),rpm].join(' / ');
      }).join('\n');
      return {cycle};
    }
    if(id==='gearlife'||id==='spectrum')return {series:series(data)};
    const peak=Math.max(...data.map(r=>Math.abs(r.torque)));
    if(id==='involuteSpline')return {T:peak};
    if(id==='spline')return {torque:peak};
    throw Error('Нет преобразования цикла для выбранного расчёта.');
  }
  function mount(host,{read,write,download,announce,transfer}){
    let rows=read('duty')||sample();
    host.innerHTML=`<section class="panel dc">
      <div class="dc-head"><h2>Режимы работы</h2><button class="button" id="dc-add">＋ Строка</button>
      <button class="button" id="dc-import">Открыть CSV</button><input id="dc-file" type="file" accept=".csv" hidden>
      <button class="button" id="dc-export">Сохранить CSV</button></div>
      <div class="table-wrap"><table><thead><tr><th>№</th>${columns.map(([,t])=>'<th>'+t+'</th>').join('')}<th></th></tr></thead><tbody></tbody></table></div>
      <div class="dc-head"><button class="button primary" id="dc-save">Сохранить цикл</button><span role="status" id="dc-status"></span></div>
      <div id="dc-chart"></div>
      <p>Один блок длится 1 ч. Строки идут по порядку, без интерполяции. Режим выбирает передачу в КПП. Для отдельной опоры задавайте силы и обороты именно этой опоры. Силы в сборке рассчитываются заново по мощности и компоновке.</p>
      <div class="dc-head"><h2>Использовать в расчёте</h2></div>
      <div class="dc-head" id="dc-links">
      ${Object.entries({assembly:'КПП · режимы',bearing:'Подшипник · Fᵣ и Fₐ',spectrum:'Спектр · T и n',gearlife:'Ресурс зубьев · T и n',involuteSpline:'Шлицы · пик |T|'}).map(([id,t])=>'<button class="button" data-duty="'+id+'">'+t+' →</button>').join('')}
      </div>
      <p>Сначала сохраните цикл. Для подшипника включите общий цикл в каталоге. В остальных расчётах кнопка заменит указанные параметры копией данных. Ресурс зубьев относится к одной паре. Для смены передач считайте пары отдельно.</p>
      <details><summary>Формат CSV</summary><pre>${csv(sample())}</pre>Радиальная сила задаётся по модулю. Знаки момента, частоты и осевой силы сохраняются.</details>
    </section>`;
    const q=s=>host.querySelector(s);
    const status=q('#dc-status');
    function note(s,error=false){
      status.textContent=s;status.classList.toggle('dc-error',error);
    }
    function collect(){
      return normalize([...host.querySelectorAll('tbody tr')].map(tr=>Object.fromEntries(columns.map(([k],i)=>{
        const value=tr.cells[i+1].firstChild.value.trim();
        return [k,value?Number(value.replace(',','.')):NaN];
      }))));
    }
    function refresh(){
      let valid;
      try{valid=collect();}catch(e){note(e.message,true);}
      const saved=valid&&JSON.stringify(valid)===JSON.stringify(read('duty'));
      q('#dc-save').disabled=!valid||saved;
      q('#dc-export').disabled=!valid;
      q('#dc-add').disabled=rows.length>=32;
      for(const b of host.querySelectorAll('[data-duty]'))b.disabled=!saved;
      if(!valid){q('#dc-chart').replaceChildren();return;}
      const total=valid.reduce((s,r)=>s+r.percent*Math.abs(r.rpm)*.6,0);
      note('100 %   ·   '+total.toLocaleString('ru-RU')+' об/блок   ·   '+(saved?'Цикл сохранён':read('duty')?'Есть несохранённые правки':'Черновик'));
      const peak=Math.max(1,...valid.map(r=>Math.abs(r.torque)));
      let x=0;
      const path=valid.map(r=>{
        const start=x;x+=r.percent*8;
        return (start===0?'M':'L')+start+' '+(75-r.torque*60/peak)+' H'+x;
      }).join(' ');
      q('#dc-chart').innerHTML=`<b>Момент · Н·м</b>　±${peak.toLocaleString('ru-RU')}
      <svg viewBox="0 0 800 150" preserveAspectRatio="none" aria-label="График момента по времени"><path d="M0 75H800 M200 0V150 M400 0V150 M600 0V150" stroke="#ced9dd" stroke-dasharray="4 4"/><path d="${path}" fill="none" stroke="#006d68" stroke-width="2.5"/></svg><div><span>0</span><span>15</span><span>30</span><span>45</span><span>60 мин</span></div>`;
    }
    function render(){
      q('tbody').innerHTML=rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+columns.map(([k,t])=>'<td><input aria-label="'+t+' · '+(i+1)+'" inputmode="decimal" value="'+r[k]+'"></td>').join('')+'<td><button class="button" aria-label="Удалить строку '+(i+1)+'" data-remove="'+i+'" '+(rows.length===1?'disabled':'')+'>×</button></td></tr>').join('');
      refresh();
    }
    function change(index){
      const values=[...host.querySelectorAll('tbody tr')].map(tr=>[...tr.querySelectorAll('input')].map(i=>i.value));
      if(index===undefined)values.push(['1','0','0','0','0','0']);else values.splice(index,1);
      rows=values.map(()=>sample()[0]);render();
      host.querySelectorAll('tbody input').forEach((el,i)=>el.value=values[Math.floor(i/6)][i%6]);
      refresh();
    }
    q('tbody').oninput=refresh;
    q('tbody').onclick=e=>{if(e.target.dataset.remove!=null)change(+e.target.dataset.remove);};
    q('#dc-add').onclick=()=>change();
    q('#dc-save').onclick=()=>{write('duty',collect());refresh();};
    q('#dc-export').onclick=()=>download('\ufeff'+csv(collect()),'duty.csv','text/csv');
    q('#dc-import').onclick=()=>q('#dc-file').click();
    q('#dc-file').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      try{
        if(file.size>32768)throw Error('Файл цикла больше 32 КБ.');
        rows=parse(await file.text());render();
      }catch(err){announce(err.message);}
    };
    q('#dc-links').onclick=e=>{
      const id=e.target.dataset.duty;if(!id)return;
      try{
        if(id==='bearing'){location.hash='bearing';return;}
        const data=collect();
        if(id==='gearlife'&&new Set(data.map(r=>r.mode)).size>1)throw Error('Для ресурса одной пары оставьте один режим КПП.');
        transfer(id,patch(id,data));
      }catch(err){note(err.message,true);}
    };
    render();
  }
  const api={normalize,patch,series,parse,csv,sample,mount};
  if(typeof module==='object')module.exports=api;else root.SoftneerDuty=api;
})(globalThis);
