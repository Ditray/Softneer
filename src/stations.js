// Specialised pages share navigation and project I/O with the standalone forms.
(function(root){
  'use strict';
  const pages=[
    ['assembly/system','system','Расчёт устройства','Схема КПП',root.SoftneerSystem],
    ['helical/contact','contact','Микрогеометрия и контакт','Проверка пары',root.SoftneerContact],
    ['shaft/sections','stepped','Ступенчатый вал','Вал на двух опорах',root.SoftneerStepped],
    ['helical/design','gearDesign','Оптимизация зубчатой пары','Проверка пары',root.SoftneerGearDesign],
    ['gearbox/thermal','thermal','Смазка и тепловой баланс','Расчёт редуктора',root.SoftneerThermal],
    ['bearing','bearingPicker','Подбор подшипника','Ручной расчёт L₁₀',root.SoftneerBearingPicker],
    ['involuteSpline','splinePicker','Эвольвентные шлицы · каталог','Проверка по размерам',root.SoftneerSplinePicker],
    ['spectrum/cycle','duty','Общий цикл нагружения','Спектр и Rainflow',root.SoftneerDuty],
  ].map(([route,key,title,manual,api])=>({route,key,title,manual,api,id:route.split('/')[0]}));
  function decode(data){
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Повреждены данные дополнительных расчётов.');
    return pages.filter(({key})=>Object.hasOwn(data,key)).map(({api,key})=>
      [key,data[key]===null?null:api.normalize(data[key])]);
  }
  function encode(read){
    return Object.fromEntries(pages.map(({key})=>[key,read(key)??null]));
  }
  function standalone(id){
    return pages.some(p=>p.route===id)?id+'/manual':id;
  }
  const getCycle=read=>()=>{
    const rows=read('duty');
    if(!rows)throw Error('Откройте «Общий цикл» и сохраните режимы работы.');
    return root.SoftneerDuty.normalize(rows);
  };
  function mount(main,page,options){
    const {id,title,manual,api}=page;
    document.title=title+' | Softneer';
    document.getElementById('work-status').hidden=true;
    main.innerHTML=`<div class="page station"><header class="station-head"><h1>${title}</h1>
      <a class="button" href="#${standalone(id)}">${manual}</a>
      ${page.key==='bearingPicker'?'<a class="button" href="#gearbox/thermal">Смазка и нагрев</a>':''}
      ${page.key==='duty'?'':'<a class="button" href="#spectrum/cycle">Общий цикл</a>'}
      </header><div id="station"></div></div>`;
    return api.mount(main.querySelector('#station'),{
      ...options,getCycle:getCycle(options.read),
      apply:patch=>{
        try{options.transfer(id,patch);}catch(e){options.announce(e.message);}
      }
    });
  }
  root.SoftneerStations={pages,decode,encode,standalone,mount};
})(globalThis);
