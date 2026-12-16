(function(root){
  'use strict';
  function gear(x,y,r,z,tint,angle) {
    const points=[];
    for(let i=0;i<z;i++){
      for (const [phase,dr] of [[-.5,-3],[-.32,-3],[-.16,2.7],[.16,2.7],[.32,-3]]) {
        const a=(i+phase)*Math.PI*2/z;
        points.push(`${((r+dr)*Math.cos(a)).toFixed(2)},${((r+dr)*Math.sin(a)).toFixed(2)}`);
      }
    }
    const cutouts=Array.from({length:6},(_,i)=>`<circle transform="rotate(${60*i})" cx="${.60*r}" r="${.145*r}"/>`).join('');
    return `<g transform="translate(${x} ${y}) rotate(${angle})" stroke="${tint}" fill="#122d46">
      <polygon points="${points.join(' ')}" fill="${tint}" fill-opacity=".09" stroke-width="1.25"/>
      <circle r="${r-6}" fill="none" opacity=".55"/>${r>29?cutouts:''}
      <circle r="${.33*r}"/><circle r="${.17*r}" fill="${tint}" fill-opacity=".3"/>
      <path d="M-6 0H6M0 -6V6" opacity=".8"/></g>`;
  }
  function gears(){
    return `<g stroke="#7296ac" fill="none"><path d="M34 70H259M80 9V130M152 9V130M240 9V130" stroke-dasharray="6 3 2 3"/>
      <path d="M80 113V134M83 129H149M152 124V134"/><path d="M83 127L80 129L83 131M149 127L152 129L149 131"/></g>
      ${gear(80,70,24,18,'#ffb96a',0)}${gear(152,70,48,36,'#80cef8',5)}${gear(240,70,40,30,'#70ddcf',0)}
      <g fill="#c6def2" font-size="9"><text x="49" y="33">z₁</text><text x="193" y="23">z₂</text><text x="110" y="125">a</text></g>`;
  }
  function bolts(){
    const colors=['#155c87','#187f9a','#28a6ac','#61b78e','#e8bf68','#f29457'];
    const holes=[[72,38],[150,38],[228,38],[72,104],[150,104],[228,104]];
    return `<defs><clipPath id="plate"><rect x="45" y="17" width="210" height="108" rx="7"/></clipPath></defs>
      <g clip-path="url(#plate)">${colors.map((c,i)=>`<path d="M${-20+i*50} 0 l-70 150h51l70 -150Z" fill="${c}" opacity=".79"/>`).join('')}
      <path d="M264 0L191 150" stroke-dasharray="4 3" stroke="#fff" stroke-width="1.7"/></g>
      <rect x="45" y="17" width="210" height="108" rx="7" stroke="#bbd8ed" fill="none"/>
      <g stroke="#d3eaf9" fill="#122b42"><path d="M24 71H272M150 6V136" stroke-dasharray="7 3 2 3" opacity=".65"/>
      <circle cx="150" cy="71" r="17"/>${holes.map(([x,y])=>`<g transform="translate(${x} ${y})"><circle r="10"/><path d="M-6 0l3 -5h6l3 5 -3 5h-6Z" fill="#426580"/></g>`).join('')}</g>
      <g stroke="#fff" stroke-width="1.8" fill="none"><circle cx="201" cy="60" r="6"/><path d="M201 54V24M197 30l4 -6 4 6"/></g><text x="208" y="30" fill="#fff" font-size="11">F</text>`;
  }
  function hydro(){
    return `<g fill="none" stroke-width="2" stroke-linejoin="round"><path d="M83 53V26H217V53M150 26V56" stroke="#ffba6b"/><path d="M83 92V112H217V92M150 85V112" stroke="#72c4fb"/>
      <g stroke="#99c6eb"><path d="M43 69H61M43 74H61M238 69H257M238 74H257"/><circle cx="83" cy="72" r="21"/><circle cx="217" cy="72" r="21"/>
      <path d="M136 56h28v29h-28ZM140 81l20 -21m-8 0h8v8M164 70h10l4 -6 6 12 4 -6h3"/></g>
      <path stroke="#ffbf70" fill="#ffbf70" d="M77 62l6 -10 6 10ZM211 53h12l-6 10Z"/>
      <g stroke="#6ad9ca"><path d="M26 61h17v21H26zM257 61h17v21h-17Z"/></g></g>
      <g fill="#ecf4ff" text-anchor="middle" font-size="10"><text x="83" y="81">V₁</text><text x="217" y="81">V₂</text><text x="151" y="18">Q</text></g>`;
  }
  const shortcuts=[
    ['assembly','Редуктор и КПП','Валы, передачи, опоры и потери',gears],
    ['joint','Болтовой стык','Схема болтов и карта раскрытия',bolts],
    ['circuit','Гидропривод','Насос, линии, мотор и нагрузка',hydro]
  ];
  function markup({tools,mark,groups,text,tabButtons,guide,read}){
    const recent=read('recent');
    const history=Array.isArray(recent)?recent.filter(id=>Object.hasOwn(tools,id)):[];
    return `<div class="page guide-page">
      <div class="page-head"><div><p class="eyebrow">Рабочее пространство</p><h1>Инженерные расчёты</h1></div>
        <div class="guide-links"><a class="button" href="#handbook">${mark('book')} Справочник</a><a href="#catalog" class="button">${mark('cube')} Каталог STEP</a></div>
      </div>
      <div class="launch-grid">${shortcuts.map(([id,name,sub,render])=>`<a href="#${id}" class="launch">
        <svg class="blueprint" viewBox="0 0 300 142" aria-hidden="true">${render()}</svg>
        <div><h2>${name} ${mark('chevron')}</h2><p>${sub}</p></div></a>`).join('')}</div>
      ${history.length?`<div class="recent"><strong>Недавние</strong>${history.map(id=>`<a href="#${id}">${text(tools[id].nav)}</a>`).join('')}</div>`:''}
      <div class="tool-browser"><div class="filterbar">
        ${tabButtons([['tools','Модули · '+Object.keys(tools).length],['all','Задачи · '+guide.list.length],['cases','Контрольные примеры · '+guide.cases.length]],'tools','guide-tab')}
        <input class="inline-search" id="guide-query" aria-label="Поиск по задачам" placeholder="Поиск по названию или коду">
        <select id="guide-group" class="button" aria-label="Группа расчётов"><option value="">Все разделы</option>${groups.slice(0,-1).map(([name])=>`<option>${text(name)}</option>`).join('')}</select>
      </div><p class="guide-caption" id="guide-caption"></p><div id="guide-list"></div></div></div>`;
  }
  function list({main,groups,tools,mark,text,matches,guide,state}){
    main.querySelector('#guide-caption').textContent='';
    const results=groups.flatMap(([label,ids])=>{
      if(state.category && label!==state.category)return [];
      const links=ids.filter(id=>Object.hasOwn(tools,id)).filter(id=>{
        const tool=tools[id];
        const codes=guide.list.filter(row=>row.ids.includes(id)).map(r=>r.code);
        return matches([label,tool.nav,tool.workspace,tool.name,tool.subtitle,...codes].join(' '),state.query);
      }).map(id=>`<a href="#${id}" title="${text(tools[id].workspace||tools[id].subtitle)}">${mark(tools[id].icon)}<span>${text(tools[id].nav)}</span>${mark('chevron')}</a>`).join('');
      return links?[`<section class="tool-group"><h2>${label==='Рабочее пространство'?'Сборки и узлы':text(label)}</h2><div>${links}</div></section>`]:[];
    });
    main.querySelector('#guide-list').innerHTML=results.join('')||'<p class="empty">Нет подходящих модулей. Проверьте раздел или измените запрос.</p>';
  }
  root.SoftneerStart={markup,list};
})(globalThis);
