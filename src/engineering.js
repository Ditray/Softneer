(function(root){
  'use strict';
  function check(condition,message){if(!condition)throw Error(message);}
  function num(v,d=3){return Number.isFinite(v)?v.toLocaleString('ru-RU',{maximumFractionDigits:d}):'—';}
  function table(labels,rows){
    return '<div class="table-wrap"><table><thead><tr>'+labels.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function metrics(rows){return '<div class="eng-values">'+rows.map(([t,v])=>'<div><small>'+t+'</small><strong>'+v+'</strong></div>').join('')+'</div>';}
  function form(key,groups){
    const specs=Object.assign({},...Object.values(groups));
    function normalize(raw={}){
      check(raw&&typeof raw==='object'&&!Array.isArray(raw),'Проверьте параметры расчёта.');
      return Object.fromEntries(Object.entries(specs).map(([k,[label,init,min,max]])=>{
        let val=Object.hasOwn(raw,k)?raw[k]:init;
        if(typeof min==='object')check(typeof val==='string'&&Object.hasOwn(min,val),'Выберите значение «'+label+'».');
        else{
          if(typeof val==='string'&&val.length<=50&&/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(val.trim()))val=Number(val.replace(',','.'));
          check(Number.isFinite(val)&&val>=min&&val<=max,label+' · диапазон '+min+' … '+max+'.');
        }
        return [k,val];
      }));
    }
    function mount(host,options,config){
      const {read,write,announce,download}=options;
      const fields=Object.entries(groups).map(([section,items])=>'<fieldset><legend>'+section+'</legend>'+Object.entries(items).map(([k,[label,,min]])=>{
        const attr='id="'+key+'-'+k+'" name="'+k+'"';
        return '<label>'+label+(typeof min==='object'?'<select '+attr+'>'+Object.entries(min).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select>':'<input '+attr+' inputmode="decimal" autocomplete="off">')+'</label>';
      }).join('')+'</fieldset>').join('');
      host.innerHTML='<div class="eng-grid"><form class="panel eng-form">'+fields+
        '<div class="eng-tools"><button class="button primary">Рассчитать</button><button type="button" class="button" data-eng="reset">Сброс</button></div></form>'+
        '<div class="panel eng-out"><div class="eng-tools">'+(config.actions||[]).map(([id,t])=>'<button class="button" data-eng="'+id+'">'+t+'</button>').join('')+
        '<button class="button" data-eng="report">Расчёт JSON</button></div><div class="eng-result" role="status"></div><details><summary>Методика и ограничения</summary>'+config.notes+'</details></div></div>';
      const form=host.querySelector('form'),out=host.querySelector('.eng-result');
      let last;
      function fill(obj){for(const [k,v] of Object.entries(normalize(obj)))form.elements.namedItem(k).value=v;}
      function update(){
        last=null;
        try{
          const p=normalize(Object.fromEntries(new FormData(form)));
          const r=config.compute(p);
          out.innerHTML=config.view(r,p);
          write(key,p);last={input:p,result:r};
        }catch(e){out.textContent=e.message;}
        out.classList.toggle('dc-error',!last);
      }
      function set(patch){fill({...Object.fromEntries(new FormData(form)),...patch});update();}
      form.oninput=update;form.onsubmit=e=>{e.preventDefault();update();};
      host.onclick=e=>{
        const b=e.target.closest('[data-eng]');if(!b)return;
        try{
          const action=b.dataset.eng;
          if(action==='reset'){fill({});update();}
          else if(action==='report'){
            check(last,'Исправьте ввод.');
            download(JSON.stringify(last,null,2),key+'.json','application/json');
          }else config.action?.(action,last,set);
        }catch(err){announce(err.message);}
      };
      try{fill(read(key)??{});}catch(e){announce(e.message);fill({});}
      update();
      return {destroy(){host.onclick=null;}};
    }
    return {normalize,mount};
  }
  const api={form,num,table,metrics,check};
  if(typeof module==='object')module.exports=api;else root.SoftneerEngineering=api;
})(globalThis);
