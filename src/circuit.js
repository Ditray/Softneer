(function(root){
  'use strict';
  const node=typeof module==='object';
  const H=node?require('./hydro'):root.SoftneerHydro;
  const build=node?require('./models'):root.SoftneerModels;
  const {tools, add, rows, result, grid, pairs, bars, check, positive, delta}=build();
  const segments=rows([['group','Группа',1],['length','L, м',5],['diameter','D, мм',20],['roughness','ε, мм',.03],['local','Σζ',3]],
    [[1,6,16,.03,4],[2,8,18,.03,5]]);
  function solve(p){
    positive(p.maxPressure,p.loadTorque,p.ratio,p.eta);
    check(p.eta<=1,'КПД редуктора задаётся долей от 0 до 1.');
    const drive={...p,loadTorque:p.loadTorque/(p.ratio*p.eta)};
    const free=H.volumetricDrive({...drive,circuitLoss:0});
    const line=H.pipeline({...p,mode:'flow',staticHead:0,flow:free.q});
    const d=H.volumetricDrive({...drive,circuitLoss:line.pressure});
    const outputSpeed=d.motorSpeed/p.ratio;
    const useful=p.loadTorque*outputSpeed*Math.PI/30000;
    const pressureReserve=delta(p.maxPressure,d.pumpPressure);
    const torqueLimit=Math.max(0,p.maxPressure-line.pressure)*p.motorVolume*p.motorMech*p.ratio*p.eta/(20*Math.PI);
    const losses=[['Насос',d.power*(1-p.pumpVol*p.pumpMech)],
      ['Линии',d.q*line.pressure/600],['Мотор',d.q*d.motorPressure/600*(1-p.motorMech*p.motorVol)],['Редуктор',d.useful*(1-p.eta)]];
    const heat=losses.reduce((acc,[,v])=>acc+v,0);
    const residual=d.power-heat-useful;
    const warnings=[...line.warnings];
    if(pressureReserve<0) warnings.unshift('Режим недостижим при заданном ограничении давления. Скорости и мощности показывают потребность без ограничения. Уменьшите нагрузку.');
    const summary=result([['Нужно на насосе',d.pumpPressure,'бар'],['Требуемая подача',d.q,'л/мин'],
      ['Расчётный выход',outputSpeed,'об/мин'],['Запас давления',pressureReserve,'бар']],[
      pairs([['Мощность на входе насоса, кВт',d.power],['Момент насоса, Н·м',d.torque],
        ['Момент на валу гидромотора, Н·м',drive.loadTorque],['Давление на гидромоторе, бар',d.motorPressure],
        ['Потери в трубопроводах, бар',line.pressure],['Частота гидромотора, об/мин',d.motorSpeed],
        ['Мощность на входе редуктора, кВт',d.useful],['Предел момента на выходе при заданной подаче, Н·м',torqueLimit],
        ['Полезная мощность, кВт',useful],['Общий КПД, %',100*useful/d.power],
        ['Тепловыделение, кВт',heat],['Невязка баланса, Вт',residual*1000]]),
      grid(['Строка','Группа','Q, л/мин','v, м/с','Re','Режим','Δp, бар'],line.sections.map(s=>
        [s.index,s.group,s.flow,s.velocity,s.reynolds,s.regime,s.loss*p.density*H.G/1e5]),'Участки контура'),
      grid(['Узел','Потери, кВт','Доля тепловыделения, %'],losses.map(([key,v])=>[key,v,heat>0?100*v/heat:0]),'Баланс потерь')
    ],bars('Потери, кВт',losses),warnings);
    return {...summary,outputSpeed,pressureReserve,torqueLimit,heat,useful,residual,motor:d,losses};
  }
  add('circuit','Контур гидропривода','Гидравлика',
    'Насос, сеть трубопроводов, гидромотор и редуктор. Задайте нагрузку на выходе и сравните требуемое давление с пределом.',
    [['loadTorque','Момент на выходе',310,'Н·м'],['maxPressure','Предел давления',185,'бар'],
      ['ratio','Передаточное число',4],['eta','КПД редуктора',.96],
      ['pumpVolume','Объём насоса',23,'см³/об'],['pumpSpeed','Частота насоса',1450,'об/мин'],
      ['pumpVol','Объёмный КПД насоса',.92],['pumpMech','Механический КПД насоса',.9],
      ['motorVolume','Объём мотора',40,'см³/об'],['motorVol','Объёмный КПД мотора',.91],
      ['motorMech','Механический КПД мотора',.88],['density','Плотность',865,'кг/м³'],['viscosity','Вязкость ν',46,'мм²/с']],
    'Q = Vн nн ηvн. При этом расходе решается сеть Дарси — Вейсбаха. Tм = Tвых/(iη). Δpн = Δpм + Δpлиний. Потери узлов равны входной мощности, умноженной на (1−η), потери в линиях равны QΔp. Значения скорости приведены по модулю.',
    'Режим установившийся. Подача и слив имеют одинаковый расход, дренаж отдельно не моделируется. Одинаковая группа означает параллельные линии. КПД постоянны. Переходные процессы, нагрев масла и работа клапана за пределом давления не рассчитываются.',
    'Потери по узлам',solve,{rows:segments,wide:true,icon:'drop',actions:[['drive-open','Открыть вход КПП','branch'],['line-open','В сеть трубопроводов','drop']],
    sources:[['Parker · насосы и гидромоторы','https://www.parker.com/parkerimages/Parker.com/Countries-2011/Singapore/SupportAssets/ASEAN-ASMR-Hydraulic-Pumps-and-Motors.pdf#page=167'],
      ['EPA · гидравлические сети','https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P10113EM.txt']]});
  if(node)module.exports=tools;else root.SoftneerCircuit=tools;
})(globalThis);
