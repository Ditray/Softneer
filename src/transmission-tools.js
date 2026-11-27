(function (root) {
  'use strict';

  const M = root.SoftneerMechanics;
  const S = root.SoftneerSpectrum;
  const n = (key, label, value, unit = '') => ({ key, label, value, unit });
  const s = (key, label, value, options) => ({ key, label, value, options });
  const m = (label, value, unit = '', digits = 2, icon = 'chart') => ({ label, value, unit, digits, icon });
  const grid = (headings, rows, title) => ({ headings, rows, title });
  const measures = rows => grid(['Параметр', 'Значение'], rows);
  const group = 'Системы передач';
  const planetaryMembers = [['sun', 'Солнце'], ['ring', 'Эпицикл'], ['carrier', 'Водило']];
  const release = ['KISSsoft · Release 2022', 'https://www.kisssoft.com/en/news-and-events/newsroom/the-kisssoft-release-2022-is-available-june-21'];
  const releaseDemo = ['KISSsoft · обзор выпуска 2022', 'https://www.kisssoft.com/en/products/webinars-1/webinars-1/view/new-features-kisssoft-release-2022-june-15th-2022'];
  const geometry = ['KHK · геометрия передач', 'https://khkgears.net/new/gear_knowledge/gear_technical_reference/calculation_gear_dimensions.html'];
  const iso281 = ['ISO 281:2007', 'https://www.iso.org/standard/38102.html'];
  const csvExample = [
    'time_s;torque_nm;rpm;load_kn', '0;80;1450;2,2', '2;160;1450;3,7', '5;60;1400;1,8',
    '7;-110;1250;2,9', '8;140;1400;3,3', '12;65;1450;1,9', '14;185;1450;4,2', '16;-90;1350;2,5', '18;80;1450;2,2'
  ].join('\n');

  const tools = {
    planetary: {
      nav: 'Планетарная ступень', name: 'Планетарная ступень', group, icon: 'gear', wide: true,
      subtitle: 'Скорости, моменты, мощность и условия сборки простого планетарного ряда.',
      fields: [
        n('module','Модуль',2.5,'мм'),n('sun','Зубья солнца zₛ',40),n('planet','Зубья сателлита zₚ',20),n('count','Число сателлитов',3),
        s('driver','Входное звено','sun',planetaryMembers),s('fixed','Неподвижное звено','ring',planetaryMembers),
        n('rpm','Частота на входе',1500,'об/мин'),n('torque','Движущий момент',180,'Н·м'),
        n('sharing','Коэффициент распределения Kγ',1.17)
      ],
      note: 'Соосный ряд с равноудалёнными сателлитами, прямыми зубьями и нулевым смещением. Знак момента в таблице соответствует внешнему моменту, приложенному к звену. Силу покажет наиболее нагруженная точка зацепления по введённому Kγ.',
      method: 'Уравнение Виллиса zₛnₛ + zᵣnᵣ − (zₛ + zᵣ)n꜀ = 0. Для идеальной передачи внешние моменты пропорциональны коэффициентам этого уравнения. При сборке проверяются фазирование (zₛ + zᵣ)/N и зазор между окружностями вершин. Интерференцию внутренних зубьев проверяют отдельно.',
      sources: [['KHK · условия сборки планетарного ряда','https://khkgears.net/pdf/internal-tech.pdf']],
      calc:M.planetary,
      plot:['Частоты вращения звеньев','НАПРАВЛЕНИЕ ПО ЗНАКУ · ОБ/МИН'],
      metrics:r=>[m('Отношение nвх/nвых',r.ratio,'',3,'gear'),m('Выходная частота',r.speed[r.output],'об/мин',2),
        m('Момент нагрузки на выходе',Math.abs(r.moment[r.output]),'Н·м',2,'activity'),m('Макс. окружная сила',r.ft,'Н',1)],
      detail:r=>[
        grid(['Звено','Роль','n, об/мин','T, Н·м','P, кВт'],planetaryMembers.map(([key,label])=>
          [label,key===r.fixed?'Опора':key===r.driver?'Вход':'Выход',r.speed[key],r.moment[key],r.power[key]])),
        measures([['Зубья эпицикла',r.ring],['Зазор между вершинами спутников, мм',r.spacing],
          ['Фазирование',r.phased?'Собирается':'Проверьте числа зубьев'],['Сателлит вокруг своей оси, об/мин',r.planetSpeed],
          ['Частота зацепления, Гц',r.meshFrequency]])
      ],
      chart:r=>({y:'об/мин',bars:planetaryMembers.map(([key,label])=>({label,value:r.speed[key]}))})
    },
    bevel: {
      nav:'Коническая передача',name:'Прямозубая коническая передача',group,icon:'gear',
      subtitle:'Делительные конусы и силы на среднем сечении пары с пересекающимися осями.',
      fields:[n('module','Внешний модуль',3,'мм'),n('angle','Угол профиля',20,'°'),n('z1','Зубья шестерни',24),n('z2','Зубья колеса',48),
        n('axes','Угол между осями',90,'°'),n('width','Ширина венца',20,'мм'),n('torque','Входной момент',125,'Н·м'),n('rpm','Входные обороты',1500,'об/мин')],
      note:'Внешняя пара с прямыми зубьями. Составляющие сил приведены по модулю. Ориентацию нагрузки на опорах задают по компоновке.',
      method:'Углы конусов находятся из tan δ₁ = sin Σ/(u + cos Σ) с учётом квадранта, δ₂ = Σ − δ₁. Силы определяются на среднем диаметре. Fᵣ = Fₜ tan α cos δ, Fₐ = Fₜ tan α sin δ. Для проверки выносливости конической пары нужна методика ISO 10300.',
      sources:[geometry],calc:M.bevel,
      plot:['Нагрузки на колёса','ПРЯМОЗУБАЯ ПАРА · Н'],
      metrics:r=>[m('Передаточное отношение',r.ratio,'',3,'gear'),m('Конусное расстояние',r.outer,'мм',2,'ruler'),
        m('Окружная сила',r.ft,'Н',1,'activity'),m('Выходные обороты',r.rpmOut,'об/мин',2)],
      detail:r=>grid(['Параметр','Шестерня','Колесо'],[['Угол конуса, °',r.p.angle,r.g.angle],['Внешний делительный диаметр, мм',r.p.outerDiameter,r.g.outerDiameter],
        ['Средний делительный диаметр, мм',r.p.meanDiameter,r.g.meanDiameter],['Радиальная сила, Н',r.p.radial,r.g.radial],['Осевая сила, Н',r.p.axial,r.g.axial]]),
      chart:r=>({y:'Н',bars:[{label:'Fᵣ шестерни',value:r.p.radial},{label:'Fₐ шестерни',value:r.p.axial},
        {label:'Fᵣ колеса',value:r.g.radial},{label:'Fₐ колеса',value:r.g.axial}]})
    },
    sizing: {
      nav:'Подбор зубчатой пары',name:'Подбор цилиндрической пары',group,icon:'ruler',wide:true,
      subtitle:'Поиск сочетаний модуля, чисел зубьев и смещений при заданных габаритах.',
      fields:[n('target','Требуемое отношение u',2.5),n('tolerance','Допуск по отношению',0.8,'%'),
        n('center','Рабочее межосевое расстояние',100,'мм'),n('width','Рабочая ширина',30,'мм'),
        n('helix','Наклон шестерни β',15,'°'),n('angle','Нормальный угол αₙ',20,'°'),
        n('mMin','Минимальный модуль',1.5,'мм'),n('mMax','Максимальный модуль',5,'мм'),
        n('zMin','Минимум зубьев на колесо',18),n('zMax','Максимум зубьев на колесо',120),
        n('split','Доля суммарного смещения для шестерни',0.6),n('torque','Входной момент',120,'Н·м'),n('rpm','Входные обороты',1450,'об/мин')],
      actions:[['sizing-transfer','Открыть выбранную пару','gear']],
      note:'Отношение u = z₂/z₁. Перед подбором задайте диапазон модулей, чисел зубьев и погрешность отношения. Выбранный вариант можно открыть с исходной геометрией.',
      method:'Перебирается встроенный ряд модулей и целочисленные сочетания зубьев. Суммарное смещение определяется по рабочему углу. Варианты ограничены по подрезанию исходной рейкой, толщине вершины, интерференции и εα ≥ 1. Сортировка по ошибке отношения и модулю суммарного смещения.',
      sources:[geometry],calc:M.gearSizing,
      plot:['Перекрытие найденных пар','ПЕРВЫЕ 20 ВАРИАНТОВ'],
      metrics:r=>[m('Подходящие пары',r.count,'',0,'layers'),m('Отношение первой пары',r.candidates[0]?.ratio,'',4),
        m('Ошибка первой пары',r.candidates[0]?.error,'%',4),m('Модуль первой пары',r.candidates[0]?.input.module,'мм',3)],
      detail:r=>grid(['Вариант','mₙ, мм','z₁','z₂','u','Ошибка, %','x₁','x₂','εα','Σε'],r.candidates.map((v,i)=>
        [i+1,v.input.module,v.input.z1,v.input.z2,v.ratio,v.error,v.input.x1,v.input.x2,v.contact,v.total])),
      chart:r=>r.count ? {x:'Вариант',y:'Перекрытие',integerX:true,minY:0,
        series:[['εα',r.candidates.map((v,i)=>[i+1,v.contact])],['Суммарное',r.candidates.map((v,i)=>[i+1,v.total])]]} : null
    },
    bolt: {
      nav:'Преднатяг болта',name:'Предварительно затянутое болтовое соединение',group:'Соединения',icon:'input',wide:true,
      subtitle:'Продольная нагрузка, раскрытие стыка и амплитуда напряжения.',
      fields:[
        s('source','Задание затяжки','torque',[['torque','Момент затяжки'],['preload','Осевое усилие']]),
        n('diameter','Диаметр резьбы',12,'мм'),n('pitch','Шаг резьбы',1.75,'мм'),
        {...n('tightening','Момент затяжки',85,'Н·м'),mode:'torque',modeKey:'source'},
        {...n('nutFactor','Коэффициент затяжки K',0.19),mode:'torque',modeKey:'source'},
        {...n('preload','Начальное усилие',37,'кН'),mode:'preload',modeKey:'source'},
        n('scatter','Разброс усилия ±',18,'%'),n('settlement','Потеря усилия при осадке',8,'%'),
        n('kb','Жёсткость болта',340,'кН/мм'),n('kc','Жёсткость пакета',950,'кН/мм'),
        n('minForce','Мин. внешняя сила',2,'кН'),n('maxForce','Макс. внешняя сила',22,'кН'),
        n('proof','Допускаемое осевое напряжение',600,'МПа'),n('alternating','Допускаемая амплитуда',65,'МПа')
      ],
      note:'Один осевой болт и пакет стягиваемых деталей. Жёсткости, коэффициент K и допускаемые напряжения задаются по данным соединения и сборки.',
      method:'В режиме затяжки F₀ = M/(K·d). Доля внешней силы в болте Φ = kᵦ/(kᵦ + k꜀). Порог раскрытия Fsep = Fmin/(1 − Φ). После раскрытия всю внешнюю силу воспринимает болт. Напряжение по площади резьбы Aₛ = π(d − 0,9382P)²/4. Расчёт рассматривает осевую нагрузку и линейные жёсткости до раскрытия.',
      sources:[['NASA · Fastener Design Manual','https://ntrs.nasa.gov/citations/19900009424'],releaseDemo],calc:M.bolt,
      plot:['Усилия в болте и стыке','НИЖНЯЯ ГРАНИЦА ПРЕДНАТЯГА'],
      metrics:r=>[m('Минимальное обжатие',r.clamp,'кН',3,'layers'),m('Граница раскрытия',r.separation,'кН',3),
        m('Максимум σ',r.stress,'МПа',1,'activity'),m('Амплитуда σₐ',r.amplitude,'МПа',1)],
      detail:r=>measures([['Номинальное усилие затяжки, кН',r.nominal],['Мин. / макс. усилие после осадки, кН',`${r.low.toFixed(3)} / ${r.high.toFixed(3)}`],
        ['Площадь резьбы, мм²',r.area],['Доля внешней силы Φ',r.phi],['Запас по осевому напряжению',r.safety],
        ['Запас по амплитуде',r.fatigueSafety]]),
      chart:r=>({x:'Внешняя сила, кН',y:'кН',minY:0,series:[['Болт',r.curve.map(v=>[v[0],v[1]])],['Обжатие',r.curve.map(v=>[v[0],v[2]])]]})
    },
    roller: {
      nav:'Контакт роликов',name:'Распределение нагрузки в роликоподшипнике',group,icon:'bearing',wide:true,
      subtitle:'Зазор, распределение нагрузки, краевая разгрузка и давление на обеих дорожках.',
      fields:[n('load','Внешняя радиальная нагрузка',18,'кН'),n('count','Число роликов',14),
        n('clearance','Диаметральный зазор',20,'мкм'),n('stiffness','Силовой коэффициент двух контактов',190,'Н/мкм^(10/9)'),
        s('phase','Положение комплекта','on',[['on','Ролик на линии силы'],['between','Сила между двумя роликами']]),
        n('diameter','Диаметр ролика',10,'мм'),n('length','Эффективная длина контакта',13,'мм'),
        n('inner','Радиус внутренней дорожки',32,'мм'),n('outer','Радиус наружной дорожки',42,'мм'),
        n('young','Модуль Юнга роликов и колец',210,'ГПа'),n('poisson','Коэффициент Пуассона',0.3),
        n('crown','Разгрузка у кромок (обе пары)',8,'мкм')],
      note:'Цилиндрические ролики, чисто радиальная нагрузка и соосные дорожки. Отрицательный зазор задаёт преднатяг. Силовой коэффициент вводится для обоих контактов одного ролика в серии.',
      method:'Смещение определяется из равновесия ΣQⱼ cos θⱼ = Fᵣ. Рабочая длина разбита на 41 независимую полоску. Местный зазор увеличивается к кромкам по параболе, а нагрузка полоски пропорциональна сближению в степени 10/9. Давление на обеих дорожках найдено по линейному контакту Герца. График вдоль ролика показывает влияние разгрузки без учёта взаимного влияния полосок и наклона.',
      sources:[releaseDemo,['NTN · рабочий зазор и распределение нагрузки','https://ntn-snr.com/sites/default/files/2025-03/ball-and-roller-bearing-2203-GB.pdf']],calc:M.rollerContact,
      plot:['Контактное давление','ОБЕ ДОРОЖКИ · МПА'],
      views:[['radial','По роликам'],['axial','Вдоль ролика']],
      metrics:r=>[m('Радиальное смещение',r.displacement,'мкм',3,'ruler'),m('Ролики под нагрузкой',r.loaded,'',0,'bearing'),
        m('Максимальная сила ролика',r.max.q/1000,'кН',3,'activity'),m('Макс. давление',Math.max(r.max.inner.pressure,r.max.outer.pressure),'МПа',1)],
      detail:r=>grid(['Ролик','Угол, °','Q, Н','p₀ внутр., МПа','p₀ наруж., МПа','b внутр., мм','b наруж., мм'],
        r.rows.map((v,i)=>[i+1,v.angle,v.q,v.inner.pressure,v.outer.pressure,v.inner.width,v.outer.width])),
      chart:(r,_input,view)=>view==='axial' ? {x:'Вдоль наиболее нагруженного ролика, мм',y:'МПа',minY:0,
        series:[['Внутренняя',r.pressureProfile.map(v=>[v.x,v.inner])],['Наружная',r.pressureProfile.map(v=>[v.x,v.outer])]]} :
        {x:'Угол, °',y:'МПа',minY:0,series:[['Внутренняя',r.rows.map(v=>[v.angle,v.inner.pressure])],['Наружная',r.rows.map(v=>[v.angle,v.outer.pressure])]]}
    },
    mesherror: {
      nav:'Волнистость зубьев',name:'Волнистость и погрешность передачи',group,icon:'activity',wide:true,
      subtitle:'Квазистатическое перемещение по линии зацепления и его гармоники.',
      fields:[n('ratio','Коэффициент торцового перекрытия',1.65),n('force','Нормальная сила',1600,'Н'),
        n('stiffness','Жёсткость одной пары зубьев',240,'Н/мкм'),n('radius','Основной радиус ведомого колеса',65,'мм'),
        n('waviness','Амплитуда волнистости',2.5,'мкм'),n('waves','Число волн на основной шаг',2.3),n('phase','Начальная фаза',0,'°')],
      note:'Введите суммарную волнистость сопряжённых поверхностей на линии зацепления. Сравните результат с нулевой амплитудой, чтобы оценить влияние волн отдельно от смены числа зубьев в контакте.',
      method:'На каждом положении решается Σkᵢ·max(0, δ − eᵢ) = Fₙ при одинаковой жёсткости каждой пары. Из δ вычитается среднее, затем находятся размах, RMS и амплитуды 20 гармоник. Модель оценивает квазистатическое возбуждение при заданной силе.',
      sources:[['KISSsoft · Flank Waviness, 2022','https://www.kisssoft.com/en/products/webinars-1/webinars-1/view/flank-waviness-september-20th-2022']],
      calc:M.meshError,plot:['Погрешность за один шаг','ОТНОСИТЕЛЬНО СРЕДНЕГО · МКМ'],
      views:[['time','Зацепление'],['harmonics','Гармоники']],
      metrics:r=>[m('Размах',r.swing,'мкм',3,'activity'),m('Среднеквадратическая',r.rms,'мкм',3),
        m('Угловой размах',r.swingArcsec,'″',3,'ruler'),m('Среднее сближение',r.mean,'мкм',3)],
      detail:r=>grid(['Гармоника частоты зацепления','Амплитуда, мкм'],r.harmonics.map(v=>[v.order,v.amplitude])),
      chart:(r,_input,view)=>view==='harmonics' ? {y:'мкм',bars:r.harmonics.map(v=>({label:String(v.order),value:v.amplitude}))} :
        {x:'Доля основного шага',y:'мкм',series:[['Погрешность',r.samples.map(v=>[v.t,v.error])]]}
    },
    spectrum: {
      nav:'Спектр нагрузки и Rainflow',name:'Спектр нагрузки из временного ряда',group,icon:'activity',wide:true,
      subtitle:'Реверсы и циклы момента, эквивалентная нагрузка подшипника и повреждение за блок.',
      fields:[{key:'series',label:'Ряд time_s, torque_nm, rpm и необязательный load_kn',value:csvExample,multiline:true,wide:true},
        n('bins','Количество классов',8),s('type','Тип подшипника','ball',[['ball','Шариковый'],['roller','Роликовый']]),
        n('dynamic','Динамическая грузоподъёмность C',32,'кН'),
        n('baseLoad','Постоянная часть P₀',0.8,'кН'),n('loadFactor','Рост P на единицу |T|',0.02,'кН/(Н·м)'),
        n('reference','Опорная амплитуда Tₐ,ref',120,'Н·м'),n('life','Число циклов при Tₐ,ref',1e6),
        n('slope','Показатель кривой N ∼ Tₐ⁻ᵐ',5)],
      fileField:'series',
      actions:[['spectrum-strength','Проверка зубьев на пик момента','gear'],['spectrum-csv','Таблицы спектра CSV','download']],
      note:'Формат UTF-8. Порядок столбцов — время, момент, обороты, расчётная нагрузка P. Допустимы точка с запятой, табуляция или запятая с десятичной точкой. Если P отсутствует, используется P = P₀ + k·|T|. Пример можно заменить вставкой или файлом.',
      method:'На интервале применяется значение левого отсчёта. Для подшипника Pэкв = (ΣPᵢᵖ Nᵢ/ΣNᵢ)^(1/p) по числу оборотов, L₁₀h рассчитан на повторение блока. Rainflow считает полные и половинные циклы, включая остатки. Сумма Майнера рассчитывается по амплитуде и заданной кривой, а средний момент каждого цикла сохраняется в отчёте. Пиковая проверка зубьев использует максимальный |T|.',
      sources:[release,['ASTM E1049 · подсчёт циклов','https://store.astm.org/standards/e1049'],iso281],
      calc:S.loadSpectrum,plot:['История и спектр нагрузки','ВРЕМЕННОЙ РЯД И РАСПРЕДЕЛЕНИЕ'],
      views:[['time','Момент'],['duty','Обороты'],['cycles','Rainflow']],
      metrics:r=>[m('Пиковый |T|',r.peak,'Н·м',2,'activity'),m('Эквивалентная P',r.equivalent,'кН',3,'bearing'),
        m('Базовый ресурс L₁₀h',r.lifeHours,'ч',1),m('Повреждение за блок',r.damage,'',8,'layers')],
      detail:r=>[
        measures([['Длительность блока, с',r.duration],['Обороты за блок',r.revolutions],['Циклы Rainflow',r.total],
          ['Расчётный ресурс по принятой кривой, ч',r.blockLife],['Энергия со знаком за блок, кВт·ч',r.powerEnergy],
          ['Источник нагрузки P',r.realLoad?'Столбец load_kn':'P₀ + k·|T|']]),
        grid(['От |T|, Н·м','До |T|, Н·м','t при T ≥ 0, с','t при T < 0, с','Обороты'],r.duty.map(v=>
          [v.min,v.max,v.forwards,v.backwards,v.revolutions]),'Рабочий спектр'),
        grid(['От Tₐ, Н·м','До Tₐ, Н·м','Циклы','С реверсом','Повреждение'],r.cycleBins.map(v=>
          [v.min,v.max,v.count,v.reversing,v.damage]),'Амплитуды Rainflow')
      ],
      chart:(r,_input,view)=>{
        if (view==='cycles') return { y:'Циклы',bars:r.cycleBins.map((v,i)=>({label:String(i+1),value:v.count})) };
        if (view==='duty') return { y:'Обороты',bars:r.duty.map((v,i)=>({label:String(i+1),value:v.revolutions})) };
        return { x:'Время, с',y:'Н·м',series:[['Момент',r.samples]] };
      }
    }
  };
  root.SoftneerTransmission = tools;
})(globalThis);
