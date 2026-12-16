(function(root) {
  'use strict';
  const study = root.SoftneerStudy;
  const $ = (el, selector) => el.querySelector(selector);
  const number = s => s.trim() === '' ? NaN : Number(s.replace(',', '.').replace('−', '-'));
  const tick = n => Number(n.toPrecision(5)).toLocaleString('ru-RU',{maximumSignificantDigits:5});
  const unit = m => m.label + (m.unit ? ', ' + m.unit : '');
  function plot(rows, y, x) {
    const valid = rows.filter(r=>r.y != null);
    if (!valid.length) return '<p class="empty">Среди выбранных точек нет допустимых значений.</p>';
    let lo = Math.min(...valid.map(r=>r.y)), hi = Math.max(...valid.map(r=>r.y));
    if (hi === lo) { const delta = Math.abs(hi*.03) || 1; lo-=delta; hi+=delta; }
    const px = v=>100+600*(v-rows[0].x)/(rows.at(-1).x-rows[0].x);
    const py = v=>190-148*(v-lo)/(hi-lo);
    const grid=Array.from({length:5}, (_,i)=>{
      const v=lo+(hi-lo)*i/4;
      return `<path d="M100 ${py(v)} H700" stroke="#36526d" stroke-dasharray="4 5"/><text x="88" y="${py(v)+4}" text-anchor="end">${tick(v)}</text>`;
    }).join('');
    let path='', cmd='M';
    rows.forEach(r=>{
      if(r.y==null) {cmd='M';return;}
      path+=`${cmd}${px(r.x)} ${py(r.y)} `;
      cmd='L';
    });
    const dots=rows.map(({x,y,note},i)=>y==null?'':`<circle class="curve-point" data-pick="${i}" cx="${px(x)}" cy="${py(y)}" r="${rows.length>40?3.5:5}" fill="${note?'#ffbf6b':'#6ddbd3'}"><title>${tick(x)} → ${tick(y)}</title></circle>`).join('');
    return `<svg viewBox="0 0 760 242" class="study-curve" role="img" aria-label="График расчётной серии"><g fill="#c5dbed" font-size="12">
      ${grid}<text x="100" y="24">${y}</text><text x="100" y="215">${tick(rows[0].x)}</text><text text-anchor="end" x="700" y="215">${tick(rows.at(-1).x)}</text><text x="400" y="232" text-anchor="middle">${x}</text>
      <path d="${path}" stroke="#62c8ee" stroke-width="2.4" fill="none"/>${dots}</g></svg>`;
  }

  function create(api) {
    const {text, format, download, get, update, read, write, announce} = api;
    const dialog = document.createElement('dialog');
    dialog.className='lab-dialog';
    document.body.append(dialog);
    let cancel=()=>{}, resultRows=[], selection;
    function header(name, body) {
      dialog.innerHTML=`<div class="panel-head"><h2>${name}</h2><button class="button" type="button" data-lab="close">Закрыть ×</button></div><div class="lab-body">${body}</div>`;
      if (!dialog.open) dialog.showModal();
    }
    function stop() {cancel(); cancel=()=>{};}
    dialog.addEventListener('close',stop);
    function options(items,label) {
      return items.map((item,i)=>`<option value="${i}">${text(label(item))}</option>`).join('');
    }
    function defaults() {
      const current=selection.params[+$(dialog,'#var-p').value].value;
      const span=Math.abs(current*.25)||1;
      $(dialog,'#var-start').value=+((current-span).toPrecision(8));
      $(dialog,'#var-end').value=+((current+span).toPrecision(8));
    }
    function series() {
      const {tool,input,metrics}=get();
      const params=study.parameters(tool,input);
      const outputs=metrics.filter(m=>Number.isFinite(m.value));
      if(!params.length || !outputs.length) return announce('Нет изменяемых числовых параметров или числовых результатов.');
      selection={params,outputs};
      header('Серия расчётов',`<p>${text(tool.name)} · изменяется только один параметр, остальные данные взяты из открытого расчёта.</p>
        <div class="lab-fields">
        <label>Изменять<select id="var-p">${options(params,p=>p.label)}</select></label>
        <label>Отслеживать<select id="var-m">${options(outputs,unit)}</select></label></div>
        <div class="lab-row"><label>От<input id="var-start" inputmode="decimal"></label>
        <label>До<input id="var-end" inputmode="decimal"></label>
        <label>Точек<input id="var-count" type="number" value="11" min="2" max="101"></label>
        <label class="integer"><input id="var-integer" type="checkbox">Целые</label>
        <button type="button" class="button primary" data-lab="run">Рассчитать</button></div>
        <p id="var-message" role="status"></p><div id="var-output"></div>`);
      defaults();
    }
    function showResults() {
      const {parameter,metric}=selection;
      const allowed=resultRows.filter(r=>r.y!=null);
      const min=allowed.reduce((a,b)=>a.y<b.y?a:b,allowed[0]);
      const max=allowed.reduce((a,b)=>a.y>b.y?a:b,allowed[0]);
      $(dialog,'#var-message').textContent=`Рассчитано ${allowed.length} из ${resultRows.length}`+
        (min?` · минимум ${tick(min.y)} при ${tick(min.x)} · максимум ${tick(max.y)} при ${tick(max.x)}`:'');
      $(dialog,'#var-output').innerHTML=plot(resultRows,text(unit(metric)),text(parameter.label))+
        `<div class="study-caption">Выберите точку или строку, чтобы подставить её в расчёт. <button class="button" data-lab="csv">Скачать CSV</button></div>
        <div class="table-wrap lab-table"><table class="data-table"><thead><tr><th>${text(parameter.label)}</th><th>${text(unit(metric))}</th><th>Проверка</th><th></th></tr></thead><tbody>`+
        resultRows.map((r,i)=>`<tr><td>${format(r.x,7)}</td><td>${r.y===null?'—':format(r.y,7)}</td><td class="lab-note">${text(r.note||'Пройдено')}</td>
          <td>${r.y==null?'':`<button class="button" data-pick="${i}">Применить</button>`}</td></tr>`).join('')+'</tbody></table></div>';
    }
    function run() {
      stop();
      const {id,input,tool}=get();
      const status=$(dialog,'#var-message');
      $(dialog,'#var-output').replaceChildren();
      let values;
      try {
        values=study.series({start:number($(dialog,'#var-start').value),end:number($(dialog,'#var-end').value),
          count:number($(dialog,'#var-count').value),integer:$(dialog,'#var-integer').checked});
      } catch(e) {status.textContent=e.message; return;}
      const parameter=selection.params[+$(dialog,'#var-p').value];
      const metric=selection.outputs[+$(dialog,'#var-m').value];
      Object.assign(selection,{parameter,metric,base:structuredClone(get().raw)});
      resultRows=[];
      status.textContent='Подготовка расчёта…';
      let alive=true, worker;
      cancel=()=>{alive=false;worker?.terminate();};
      const accept=pt=>{
        if(!alive) return;
        resultRows.push(pt);
        status.textContent=`Расчёт ${resultRows.length} / ${values.length}`;
        if(resultRows.length===values.length){stop();showResults();}
      };
      // Keep the interface responsive if the worker cannot be started.
      const chunk=()=>{
        dialog.dataset.engine='inline';
        if(!alive)return;
        const t=performance.now();
        do {
          accept(study.point(tool,input,parameter,values[resultRows.length],metric));
        } while(alive && performance.now()-t<12);
        if(alive)setTimeout(chunk,0);
      };
      if(location.protocol!=='softneer:' || !root.Worker) return chunk();
      try {
        worker=new Worker('src/worker.js');
        worker.onmessage=e=>{dialog.dataset.engine='worker';accept(e.data);};
        worker.onerror=e=>{e.preventDefault();worker.terminate();chunk();};
        worker.postMessage({id, input, parameter, metric, values});
      } catch { worker?.terminate();chunk(); }
    }
    function variants() {
      const {id,tool,metrics,result}=get();
      const saved=read('variants.'+id)||[];
      const cases=saved.map(v=>{
        try { const r=tool.calc(api.parse(tool,v.data,id));return {metrics:tool.metrics(r),note:r.warnings?.join(' ')}; }
        catch(e){return {metrics:[],note:e.message};}
      });
      const rows=metrics.map(m=>`<tr><td>${text(unit(m))}</td><td>${text(format(m.value,m.digits))}</td>`+
        cases.map(c=>{
          const b=c.metrics.find(n=>unit(n)===unit(m));
          const diff=Number.isFinite(b?.value)&&Number.isFinite(m.value)?b.value-m.value:null;
          return `<td>${b?text(format(b.value,b.digits)):'—'}${diff==null?'':`<small>Δ ${diff>0?'+':''}${format(diff,5)}</small>`}</td>`;
        }).join('')+'</tr>').join('');
      header('Сравнение вариантов',`<p>${text(tool.name)} · разность относительно текущего расчёта. Варианты хранятся вместе с проектом.</p>
        <div class="lab-row"><label class="variant-name">Название варианта<input id="variant-name" maxlength="60" placeholder="Например, усиленная плита" value="Вариант ${saved.length+1}"></label>
        <button type="button" class="button primary" data-lab="save" ${saved.length>=6 || !result?'disabled':''}>Сохранить текущий</button></div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>Параметр</th><th>Сейчас</th>${saved.map(v=>`<th>${text(v.name)}</th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody></table></div>`+
        saved.map((v,i)=>`<div class="variant-row"><span><strong>${text(v.name)}</strong> ${text(cases[i].note||'')}</span>
          <button class="button" data-variant="${i}">Открыть</button><button class="button" data-remove="${i}">Удалить</button></div>`).join('')+
        `<p class="muted">${saved.length} из 6 вариантов. Перед открытием другого варианта сохраните текущие изменения.</p>`);
    }
    dialog.addEventListener('input',e=>{
      if(!$(dialog,'#var-output'))return;
      stop();
      $(dialog,'#var-output').replaceChildren();
      $(dialog,'#var-message').textContent='';
      if(e.target.id==='var-p')defaults();
    });
    dialog.addEventListener('click',e=>{
      const ctl=e.target.closest('button,[data-pick]');
      if(!ctl)return;
      const {lab,pick,variant,remove}=ctl.dataset;
      const {raw,id}=get();
      if(lab==='close')dialog.close();
      if(lab==='run')run();
      if(lab==='csv')download(study.csv(resultRows,selection.parameter.label,unit(selection.metric)),`softneer-${id}-series.csv`,'text/csv;charset=utf-8');
      if(pick!==undefined && resultRows[pick]?.y!=null) {
        dialog.close();
        update(study.change(selection.base,selection.parameter,resultRows[pick].x),true);
      }
      const key='variants.'+id, saved=read(key)||[];
      if(lab==='save' && saved.length<6) {
        const name=$(dialog,'#variant-name').value.trim();
        if(!name)return $(dialog,'#variant-name').focus();
        saved.push({name,data:structuredClone(raw)});
        write(key,saved);variants();
      }
      if(variant!==undefined && saved[variant]) {
        dialog.close();
        update(structuredClone(saved[variant].data),true);
      }
      if(remove!==undefined){
        saved.splice(+remove,1);write(key,saved);variants();
      }
    });
    function reportHTML() {
      const {tool,id,input,metrics}=get();
      const rows=tool.fields.filter(f=>f.key in input).map(f=>[f.label,
        f.options?.find(([key])=>key===input[f.key])?.[1]??input[f.key],f.unit||'']);
      if(id==='motion')rows.push(['Угол кривошипа',input.theta,'°']);
      const dataTable=(labels,rows)=>`<table><thead><tr>${labels.map(l=>`<th>${text(l)}</th>`).join('')}</tr></thead><tbody>`+
        rows.map(row=>'<tr>'+row.map(v=>`<td>${text(typeof v==='number'?format(v,7):v)}</td>`).join('')+'</tr>').join('')+'</tbody></table>';
      const canvas=document.querySelector('.scene:not([hidden]) canvas')||document.querySelector('#plot');
      const drawing=canvas?.width && canvas.height?`<img alt="Расчётная схема" src="${canvas.toDataURL()}">`:'';
      const notice=document.querySelector('#calc-notice').textContent;
      const name=text(tool.name);
      const body=`<!doctype html><html lang="ru"><meta charset="utf-8"><title>${name} · Softneer</title><style>
      body{max-width:1100px;margin:32px auto;padding:0 20px;font:15px/1.45 system-ui;color:#172e43}h2{font-size:18px;margin:24px 0 6px}
      table{border-collapse:collapse;font-size:12px;width:100%}td,th{border:1px solid #cad7e4;padding:6px;white-space:pre-wrap;overflow-wrap:anywhere}
      tr{break-inside:avoid}th{background:#edf4fa;text-align:left}img{margin-top:16px;max-width:100%;max-height:380px}strong{color:#953d16}
      @media print{@page{size:landscape}body{margin:0}table{font-size:10px}}</style>
      <p>Softneer 0.7 · ${new Date().toLocaleString('ru-RU')}</p><h1>${name}</h1>
      <strong>${text(notice)}</strong><h2>Результаты</h2>${dataTable(['Показатель','Значение','Единица'],metrics.map(m=>[m.label,m.value,m.unit||'']))}
      ${drawing}<h2>Исходные данные</h2>${dataTable(['Параметр','Значение','Единица'],rows)}
      ${input.rows?dataTable(tool.rows.labels,input.rows.map(r=>tool.rows.fields.map(f=>r[f.key]))):''}
      <h2>Подробности</h2>${document.querySelector('#details').innerHTML}
      <h2>Как читать результат</h2><p>${text(root.SoftneerReference.interpretation[id])}</p><h2>Методика и ограничения</h2><p>${text(tool.method)}</p><p>${text(tool.note)}</p><p>${tool.sources.map(s=>text(s.join(' · '))).join('<br>')}</p></html>`;
      download(body,`softneer-${id}.html`,'text/html;charset=utf-8');
    }
    return {series,variants,reportHTML,close(){stop();if(dialog.open)dialog.close();}};
  }
  root.SoftneerLab={create};
})(globalThis);
