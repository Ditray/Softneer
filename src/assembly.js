(function (root) {
  'use strict';

  const node = typeof module === 'object' && module.exports;
  const create = node ? require('./models') : root.SoftneerModels;
  const engine = node ? require('./engine') : root.SoftneerEngine;
  const drive = node ? require('./drivetrain') : root.SoftneerDrivetrain;
  const { add, tools, check, exceeds, grid, rows, result, rad } = create();

  // Every row describes one physical pair. Shaft 1 is the only external input.
  // Mode 0 is a permanently engaged pair, positive numbers select mutually
  // exclusive pairs. Numbers on the shafts refer to the same hardware in all modes.
  const columns = [
    ['mode', 'Режим', 0], ['from', 'Вал 1', 3], ['to', 'Вал 2', 4],
    ['z1', 'z₁', 24], ['z2', 'z₂', 48], ['module', 'm, мм', 3],
    ['width', 'b, мм', 14], ['x', 'x, мм', 210], ['angle', 'φ, °', 0],
    ['eta', 'η, %', 98], ['weight', 'Вес', 1], ['d', 'd₂, мм', 48], ['c', 'C₂, кН', 45]
  ];
  const layouts = {
    gearbox: {
      title: 'КПП · 3 передачи',
      values: [
        [0, 1, 2, 24, 48, 3, 28, 35, 0, 98, 1, 36, 32],
        [1, 2, 3, 20, 60, 3, 28, 85, 0, 97, 1, 44, 40],
        [2, 2, 3, 30, 50, 3, 28, 135, 0, 98, 1, 44, 40],
        [3, 2, 3, 40, 40, 3, 28, 185, 0, 98.5, 1, 44, 40]
      ]
    },
    reducer: {
      title: 'Редуктор · 2 ступени',
      values: [
        [0, 1, 2, 24, 60, 3, 26, 60, 0, 98, 1, 38, 35],
        [0, 2, 3, 22, 66, 4, 36, 150, 45, 97, 1, 48, 45]
      ]
    },
    split: {
      title: 'Разветвление · 60/40',
      values: [
        [0, 1, 2, 24, 48, 3, 28, 35, 0, 98, 1, 36, 32],
        [0, 2, 3, 24, 48, 3, 24, 95, 55, 98, 3, 40, 30],
        [0, 2, 4, 28, 56, 3, 24, 165, -55, 97, 2, 40, 30]
      ]
    }
  };
  const maxPairs = 16;
  const schema = name => rows(columns, layouts[name].values, 1, maxPairs);
  const fields = [
    ['mode', 'Включённый режим', 1],
    ['power', 'Мощность входа', 8, 'кВт'],
    ['rpm', 'Частота входа ±', 1440, 'об/мин'],
    ['alpha', 'Угол профиля α', 20, '°'],
    ['span', 'Пролёт A–B', 220, 'мм'],
    ['young', 'Модуль E', 210, 'ГПа'],
    ['diameter', 'Диаметр вала 1', 30, 'мм'],
    ['capacity', 'C опор вала 1', 22, 'кН'],
    ['bearingType', 'Тип всех опор', 'ball', '', [['ball', 'Шариковые'], ['roller', 'Роликовые']]],
    ['target', 'Цель L₁₀h', 20000, 'ч'],
    ['allowStress', 'Допуск σэкв', 140, 'МПа'],
    ['allowDeflection', 'Допуск прогиба', 0.1, 'мм'],
    ['allowLine', 'Предел Fₜ/b', 220, 'Н/мм'],
    ['ua', 'Теплопередача UA', 30, 'Вт/К'],
    ['ambient', 'Температура среды', 25, '°C'],
    ['cycle', 'Цикл по строкам «режим / % времени / кВт / об/мин». Последние два числа можно опустить', '']
  ];
  const torque = (kw, rpm) => 30000 * kw / (Math.PI * Math.abs(rpm));
  const shaftName = id => 'Вал ' + id;
  const pairName = id => 'Пара ' + id;
  const near = (a, b) => Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(a), Math.abs(b));
  const between = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
  const index = v => Number.isSafeInteger(v) && between(v, 1, 99);
  const limited = (label, v, lo, hi) => check(between(v, lo, hi), label + ' вне диапазона ' + lo + '…' + hi + '.');

  function validate(input) {
    limited('Мощность, кВт', input.power, 0.001, 100000);
    limited('Модуль оборотов, об/мин', Math.abs(input.rpm), 0.01, 100000);
    limited('Угол профиля, °', input.alpha, 15, 30);
    limited('Целевой ресурс, ч', input.target, 1, 1e8);
    limited('Пролёт, мм', input.span, 1, 100000);
    limited('Жёсткость материала, ГПа', input.young, 0.1, 10000);
    limited('Диаметр вала 1, мм', input.diameter, 0.1, 10000);
    limited('Грузоподъёмность опор вала 1, кН', input.capacity, 0.001, 1e6);
    limited('Допуск напряжения, МПа', input.allowStress, 0.001, 1e5);
    limited('Допуск прогиба, мм', input.allowDeflection, 1e-6, 10000);
    limited('Допуск линейной нагрузки, Н/мм', input.allowLine, 0.001, 1e6);
    limited('Теплопередача, Вт/К', input.ua, 0.1, 1e7);
    limited('Температура среды, °C', input.ambient, -100, 200);
    check(index(input.mode), 'Выберите номер режима от 1 до 99.');
    return input.rows.map((row, i) => {
      const rowCheck = (test, msg) => check(test, pairName(i + 1) + '. ' + msg);
      rowCheck(index(row.from) && index(row.to) && row.from !== row.to && row.to !== 1,
        'Задайте разные номера валов 1…99. Вал 1 может быть только ведущим.');
      rowCheck(row.mode === 0 || index(row.mode), 'Режим 0 для общей пары, 1…99 для переключаемой.');
      rowCheck(between(row.eta, 1, 100), 'КПД в процентах от 1 до 100.');
      rowCheck(between(row.weight, 0.0001, 1e4), 'Вес ветви от 0,0001 до 10 000.');
      rowCheck(between(row.d, 0.1, 10000) && between(row.c, 0.001, 1e6),
        'Проверьте диаметр и грузоподъёмность опор ведомого вала.');
      rowCheck(between(row.angle, -360, 360), 'Азимут φ задаётся от −360 до 360°.');
      rowCheck(between(row.width, 0.1, 5000) && row.x > row.width / 2 && row.x < input.span - row.width / 2,
        'Весь венец шириной b с центром x должен находиться между опорами.');
      return { ...row, id: i + 1 };
    });
  }

  function buildMode(pairs, mode) {
    const active = pairs.filter(p => p.mode === 0 || p.mode === mode);
    const outgoing = new Map(), driven = new Set();
    for (const pair of active) {
      check(!driven.has(pair.to), 'Одновременно включены два привода на вал ' + pair.to + '. Разведите их по режимам.');
      driven.add(pair.to);
      if (!outgoing.has(pair.from)) outgoing.set(pair.from, []);
      outgoing.get(pair.from).push(pair);
    }
    const order = [1];
    // Single incoming edge and no driven root preclude reachable cycles.
    for (const id of order) {
      for (const edge of outgoing.get(id) || []) order.push(edge.to);
    }
    check(order.length === active.length + 1, 'Есть замкнутая цепь или участок без связи с входным валом 1.');
    return { outgoing, order };
  }

  function evaluatePair(pair, driver, weightSum, alpha) {
    const share = pair.weight / weightSum;
    const powerIn = driver.power * share;
    const torqueIn = torque(powerIn, driver.rpm);
    const gearInput = { z1: pair.z1, z2: pair.z2, module: pair.module, angle: alpha, torque: torqueIn, rpm: Math.abs(driver.rpm) };
    let mesh;
    try { mesh = engine.spurPair(gearInput); }
    catch (error) { throw new RangeError(pairName(pair.id) + '. ' + error.message); }
    const rpmOut = -driver.rpm / mesh.ratio;
    limited(pairName(pair.id) + '. Модуль оборотов ведомого вала', Math.abs(rpmOut), 0.01, 100000);
    const powerOut = powerIn * pair.eta / 100;
    const phi = pair.angle * rad, cy = Math.cos(phi), cz = Math.sin(phi);
    // Shaft axis +X, outward radial vector (0,cy,cz), tangent (0,-cz,cy).
    // Contact forces act at full input torque. Lumped losses act downstream.
    const signedFt = mesh.ft * Math.sign(driver.rpm);
    const fy = mesh.fr * cy - signedFt * cz, fz = mesh.fr * cz + signedFt * cy;
    const torqueOut = torque(powerOut, rpmOut);
    return {
      ...pair, share, powerIn, powerOut, loss: powerIn - powerOut, torqueIn, torqueOut,
      rpmIn: driver.rpm, rpmOut, y: driver.y + cy * mesh.center, z: driver.z + cz * mesh.center,
      fy, fz, ft: mesh.ft, fr: mesh.fr, line: mesh.ft / pair.width,
      center: mesh.center, ratio: mesh.ratio, contact: mesh.contact, pitchSpeed: mesh.pitchSpeed,
      gearInput, pinion: mesh.pinion, wheel: mesh.wheel, warnings: mesh.warnings
    };
  }

  function checkMount(shaft, installed) {
    const prev = installed.get(shaft.id);
    if (!prev) {
      installed.set(shaft.id, { id: shaft.id, y: shaft.y, z: shaft.z, d: shaft.d, c: shaft.c });
      return;
    }
    const label = shaftName(shaft.id);
    check(near(prev.y, shaft.y) && near(prev.z, shaft.z),
      label + ' меняет положение при переключении. Согласуйте m(z₁+z₂)/2 и азимут φ для всех режимов.');
    check(prev.d === shaft.d && prev.c === shaft.c, label + ' должен иметь одинаковые d₂ и C₂ во всех режимах.');
  }

  function checkPackaging(installed, pairs) {
    const gears = [], warnings = new Set();
    for (const p of pairs.values()) {
      for (const [id, gear] of [[p.from, p.pinion], [p.to, p.wheel]]) {
        const shaft = installed.get(id);
        check(shaft.d < gear.root * 2, pairName(p.id) + '. На валу ' + id + ' диаметр вала не меньше диаметра впадин.');
        gears.push({ shaft, pair: p.id, x: p.x, width: p.width, tip: gear.tip });
      }
    }
    const distance = (a, b) => Math.hypot(a.y - b.y, a.z - b.z);
    for (const a of installed.values()) {
      for (const b of installed.values()) {
        if (b.id > a.id) check(distance(a, b) > (a.d + b.d) / 2, 'Пересечение валов ' + a.id + ' и ' + b.id + '. Проверьте φ.');
      }
      for (const g of gears) {
        if (a.id !== g.shaft.id && distance(a, g.shaft) <= a.d / 2 + g.tip)
          warnings.add(pairName(g.pair) + '. Наружный габарит зубьев задевает вал ' + a.id + '.');
      }
    }
    for (let i = 0; i < gears.length; i++) {
      const g = gears[i];
      for (const other of gears.slice(i + 1)) {
        if (g.pair === other.pair || Math.abs(g.x - other.x) >= (g.width + other.width) / 2) continue;
        if (distance(g.shaft, other.shaft) <= g.tip + other.tip)
          warnings.add('Пары ' + g.pair + ' и ' + other.pair + '. Пересекаются габариты венцов. Проверьте координаты x и ширину b.');
      }
    }
    return [...warnings];
  }

  function shaftResponse(shaft, input) {
    const { span, young, bearingType, target } = input;
    const settings = { span, diameter: shaft.d, young, torque: shaft.torque, rpm: Math.abs(shaft.rpm),
      cA: shaft.c, cB: shaft.c, bearingType, rows: shaft.forces };
    let beam;
    try { beam = drive.shaft(settings); }
    catch (error) { throw new RangeError(shaftName(shaft.id) + '. ' + error.message); }

    // M is piecewise linear as a vector. With constant torsion per interval
    // the convex equivalent stress attains its maximum at one of its ends.
    const events = [{ x: 0, torque: shaft.id === 1 ? shaft.torque : 0 },
      ...shaft.events, { x: span, torque: shaft.output ? -shaft.torque : 0 }].sort((a, b) => a.x - b.x);
    const momentAt = new Map(beam.curve.map(p => [p.x, p.moment]));
    let torsion = 0, stress = 0, criticalX = 0;
    const sections = [];
    for (let i = 0; i < events.length; ++i) {
      const current = events[i], next = events[i + 1];
      torsion += current.torque;
      if (!next || next.x === current.x) continue;
      const x = momentAt.get(current.x) >= momentAt.get(next.x) ? current.x : next.x;
      const sigma = 32000 * momentAt.get(x) / (Math.PI * shaft.d ** 3);
      const tau = 16000 * torsion / (Math.PI * shaft.d ** 3);
      const equivalent = Math.hypot(sigma, Math.sqrt(3) * tau);
      sections.push({ from: current.x, to: next.x, torsion, criticalX: x, stress: equivalent });
      if (equivalent > stress) { stress = equivalent; criticalX = x; }
    }
    check(Math.abs(torsion) < Math.max(1, shaft.torque) * 1e-8, 'Нарушен баланс моментов на валу ' + shaft.id + '.');
    const p = bearingType === 'ball' ? 3 : 10 / 3;
    const required = load => load * (target * 60 * Math.abs(shaft.rpm) / 1e6) ** (1 / p) / 1000;
    const roundoff = 64 * Number.EPSILON * shaft.forces.reduce((sum, f) => sum + Math.hypot(f.fy, f.fz), 0);
    const supports = ['A', 'B'].map((side, i) => {
      const force = i ? beam.fb : beam.fa, life = i ? beam.lifeB : beam.lifeA;
      if (force <= roundoff) return { side, fy: 0, fz: 0, force: 0, required: 0, life: null };
      return { side, fy: i ? beam.by : beam.ay, fz: i ? beam.bz : beam.az, force, required: required(force), life };
    });
    const utilization = [
      { label: 'Напряжение', fraction: stress / input.allowStress },
      { label: 'Прогиб', fraction: beam.deflection / input.allowDeflection },
      ...supports.map(b => ({ label: 'Опора ' + b.side, fraction: b.required / shaft.c }))
    ].map(c => ({ ...c, owner: shaftName(shaft.id), shaftId: shaft.id }));
    return { ...shaft, settings, sections, stress, criticalX, supports, utilization,
      bending: beam.bending, deflection: beam.deflection, peak: beam.peak, warnings: beam.warnings };
  }

  function solveMode(input, pairs, mode, installed, hardware) {
    const { outgoing, order } = buildMode(pairs, mode);
    const first = { id: 1, y: 0, z: 0, d: input.diameter, c: input.capacity, rpm: input.rpm, power: input.power,
      torque: torque(input.power, input.rpm), forces: [], events: [] };
    const shafts = new Map([[1, first]]), meshes = [], warnings = [];
    for (const id of order) {
      const current = shafts.get(id);
      checkMount(current, installed);
      const branches = outgoing.get(id) || [];
      current.output = branches.length === 0;
      const weightSum = branches.reduce((sum, p) => sum + p.weight, 0);
      for (const pair of branches) {
        const p = evaluatePair(pair, current, weightSum, input.alpha);
        current.forces.push({ x: p.x, fy: -p.fy, fz: -p.fz });
        current.events.push({ x: p.x, torque: -p.torqueIn });
        shafts.set(p.to, { id: p.to, y: p.y, z: p.z, d: p.d, c: p.c, rpm: p.rpmOut, power: p.powerOut, torque: p.torqueOut,
          forces: [{ x: p.x, fy: p.fy, fz: p.fz }], events: [{ x: p.x, torque: p.torqueOut }] });
        meshes.push(p);
        hardware.set(p.id, p);
        for (const w of p.warnings) warnings.push(pairName(p.id) + '. ' + w);
      }
    }
    const members = Array.from(shafts.values(), s => shaftResponse(s, input));
    const outputs = members.filter(s => s.output);
    const useful = outputs.reduce((total, s) => total + s.power, 0);
    const loss = meshes.reduce((total, pair) => total + pair.loss, 0);
    check(near(useful + loss, input.power), 'Нарушен баланс мощности.');
    const checks = meshes.map(p => ({ owner: pairName(p.id), pairId: p.id, label: 'Fₜ/b', fraction: p.line / input.allowLine }));
    for (const s of members) {
      checks.push(...s.utilization);
      for (const w of s.warnings) warnings.push(shaftName(s.id) + '. ' + w);
    }
    checks.sort((a, b) => b.fraction - a.fraction);
    const critical = checks[0], exceeded = checks.filter(c => exceeds(c.fraction, 1)).length;
    if (exceeded) warnings.push('Превышено критериев — ' + exceeded + '. Наибольшее превышение — ' +
      critical.owner.toLowerCase() + ', ' + critical.label + '.');
    const temperature = input.ambient + 1000 * loss / input.ua;
    const lives = members.flatMap(s => s.supports.map(b => b.life)).filter(v => v !== null);
    return { mode, shafts: members, meshes, outputs: outputs.map(s => s.id), useful, loss,
      efficiency: 100 * useful / input.power, balance: input.power - loss - useful, temperature,
      minLife: lives.length ? Math.min(...lives) : null, critical, checks, exceeded, warnings };
  }

  const limiting = c => c.owner + ' · ' + c.label;

  function parseCycle(input, modes) {
    check(input.cycle.length <= 8000, 'Слишком длинная запись цикла.');
    const lines = input.cycle.trim().split(/\r?\n/).filter(line => line.trim());
    check(lines.length <= 32, 'Для цикла можно задать до 32 интервалов.');
    if (!lines.length) return [];
    const cases = lines.map((line, i) => {
      const values = line.split('/').map(s => s.trim().replace(',', '.').replace('−', '-'));
      const label = 'Интервал ' + (i + 1) + '. ';
      check([2, 4].includes(values.length) && values.every(v => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)),
        label + 'Введите режим / % времени либо режим / % времени / кВт / об/мин.');
      const [mode, percent, power = input.power, rpm = input.rpm] = values.map(Number);
      check(modes.includes(mode), label + 'Нет такого режима.');
      limited(label + 'Доля времени, %', percent, 0.0001, 100);
      limited(label + 'Мощность, кВт', power, 0.001, 100000);
      limited(label + 'Модуль оборотов', Math.abs(rpm), 0.01, 100000);
      return { mode, percent, power, rpm };
    });
    check(near(cases.reduce((sum, item) => sum + item.percent, 0), 100), 'Доли времени в цикле должны в сумме давать 100 %.');
    return cases;
  }

  function cycleResponse(input, pairs, scenarios, installed, onMode) {
    const cases = parseCycle(input, scenarios.map(s => s.mode));
    if (!cases.length) return null;
    const supports = new Map();
    for (const mount of installed.values()) {
      for (const side of ['A', 'B']) supports.set(mount.id + side, { shaft: mount.id, side, capacity: mount.c, rate: 0 });
    }
    let power = 0, useful = 0, loss = 0;
    const intervals = cases.map((load, index) => {
      let solved = scenarios.find(s => s.mode === load.mode);
      if (load.power !== input.power || load.rpm !== input.rpm) {
        try { solved = solveMode({ ...input, ...load }, pairs, load.mode, installed, new Map()); }
        catch (error) { throw new RangeError('Интервал ' + (index + 1) + '. ' + error.message); }
      }
      onMode?.(load, solved);
      const fraction = load.percent / 100;
      power += fraction * load.power;
      useful += fraction * solved.useful;
      loss += fraction * solved.loss;
      // Fraction of *time* divided by L10 in hours is the damage per hour,
      // equivalent to weighting damage per revolution by the actual revolutions.
      for (const s of solved.shafts) for (const b of s.supports) {
        if (b.life !== null) supports.get(s.id + b.side).rate += fraction / b.life;
      }
      const peak = solved.checks.find(c => !c.label.startsWith('Опора'));
      return { ...load, loss: solved.loss, useful: solved.useful, peak, warnings: solved.shafts.flatMap(s => s.warnings) };
    });
    const exponent = input.bearingType === 'ball' ? 3 : 10 / 3;
    const ratings = [...supports.values()].map(s => ({
      ...s, life: s.rate > 0 ? 1 / s.rate : null, required: s.capacity * (s.rate * input.target) ** (1 / exponent)
    })).sort((a, b) => b.rate - a.rate);
    return { intervals, ratings, power, useful, loss, efficiency: 100 * useful / power, minLife: ratings[0].life };
  }

  function calculate(input, onMode) {
    const pairs = validate(input);
    const modes = [...new Set(pairs.map(p => p.mode).filter(Boolean))].sort((a, b) => a - b);
    if (!modes.length) modes.push(1);
    check(modes.includes(input.mode), 'Выберите режим из списка ' + modes.join(', ') + '. При всех общих парах задайте режим 1.');
    const installed = new Map(), hardware = new Map();
    const scenarios = modes.map(mode => {
      try { return solveMode(input, pairs, mode, installed, hardware); }
      catch (error) { throw new RangeError('Режим ' + mode + '. ' + error.message); }
    });
    const packaging = checkPackaging(installed, hardware);
    const cycle = cycleResponse(input, pairs, scenarios, installed, onMode);
    if (!cycle && onMode) onMode({mode:input.mode, percent:100, power:input.power, rpm:input.rpm}, scenarios.find(s=>s.mode===input.mode));
    const active = scenarios.find(s => s.mode === input.mode);
    const { meshes, shafts, useful, efficiency, critical, warnings } = active;
    const comparisons = scenarios.flatMap(s => s.shafts.filter(t => t.output).map(out =>
      [s.mode, out.id, input.rpm / out.rpm, out.rpm, out.torque, out.power, s.efficiency, s.minLife ?? '—',
        limiting(s.critical), s.critical.fraction * 100]));
    const otherIssues = scenarios.filter(s => s.mode !== active.mode && s.warnings.length);
    const messages = [...packaging, ...warnings];
    if (otherIssues.length) messages.push('Замечания в других режимах — ' + otherIssues.map(s => s.mode).join(', ') + '. Переключите режим для проверки.');
    const summary = result([
      ['Полезная мощность', useful, 'кВт', 3], ['КПД сборки', efficiency, '%', 2],
      ['Мин. L₁₀h опор', active.minLife ?? '—', 'ч', 0], ['Макс. загрузка', 100 * critical.fraction, '%', 1]
    ], [
      grid(['Режим', 'Выход', 'i со знаком', 'n, об/мин', '|T|, Н·м', 'P, кВт', 'η общ., %', 'L₁₀h мин., ч', 'Определяет', 'Загрузка, %'],
        comparisons, 'Сравнение режимов по каждому выходному валу'),
      grid(['Мощность на входе, кВт', 'На выходах, кВт', 'Потери, кВт', 'Невязка, Вт', 'Оценка t, °C', 'Превышения'],
        [[input.power, useful, active.loss, Math.abs(active.balance) < 1e-12 ? 0 : active.balance * 1000, active.temperature, active.exceeded]],
        'Режим ' + active.mode + ' · баланс мощности'),
      grid(['Пара', 'Валы', 'Доля входа, %', 'a, мм', 'εα', 'v, м/с', 'Fₜ, Н', 'Fᵣ, Н', 'Fy₂, Н', 'Fz₂, Н', 'Fₜ/b, Н/мм', 'Потери, Вт'],
        meshes.map(p => [p.id, p.from + ' → ' + p.to, p.share * 100, p.center, p.contact, p.pitchSpeed,
          p.ft, p.fr, p.fy, p.fz, p.line, p.loss * 1000]), 'Силы на ведомом колесе и потери'),
      grid(['Вал', 'Y, мм', 'Z, мм', 'n, об/мин', 'P, кВт', '|T|, Н·м', 'M изг., Н·м', 'σэкв, МПа', 'xσ, мм', 'f, мм', 'xᶠ, мм'],
        shafts.map(s => [s.id, s.y, s.z, s.rpm, s.power, s.torque, s.bending, s.stress,
          s.criticalX, s.deflection, s.peak]), 'Валы · кручение по участкам и изгиб в двух плоскостях'),
      grid(['Вал', 'Опора', 'Ry, Н', 'Rz, Н', 'R, Н', 'C, кН', 'C треб., кН', 'L₁₀h, ч'],
        shafts.flatMap(s => s.supports.map(b => [s.id, b.side, b.fy, b.fz, b.force, s.c, b.required, b.life ?? 'Без нагрузки'])),
        'Базовый ресурс подшипников'),
      grid(['Узел', 'Критерий', 'Загрузка, %', 'Результат'],
        active.checks.map(c => [c.owner, c.label, c.fraction * 100, exceeds(c.fraction, 1) ? 'Превышение' : 'В пределах']),
        'Проверка по заданным ограничениям')
    ], null, messages);
    if (cycle) {
      if (cycle.minLife !== null && exceeds(input.target,cycle.minLife)) {
        const weak = cycle.ratings[0];
        messages.push('В цикле недостаточен ресурс опоры ' + weak.side + ' на валу ' + weak.shaft + '.');
      }
      if (cycle.intervals.some(i => exceeds(i.peak.fraction, 1))) messages.push('В цикле превышены ограничения по валам или парам.');
      if (cycle.intervals.some(i => i.warnings.length)) messages.push('В цикле есть нагрузка опоры выше C/2. Проверьте применимость расчёта.');
      summary.details.unshift(
        grid(['Средняя Pвх, кВт', 'Pвых, кВт', 'Потери, кВт', 'КПД, %', 'L₁₀h мин., ч'],
          [[cycle.power, cycle.useful, cycle.loss, cycle.efficiency, cycle.minLife ?? '—']], 'Рабочий цикл · баланс по времени'),
        grid(['Режим', 'Время, %', 'Pвх, кВт', 'nвх, об/мин', 'Pвых, кВт', 'Потери, кВт', 'Определяет без опор', 'Загрузка, %'],
          cycle.intervals.map(i => [i.mode, i.percent, i.power, i.rpm, i.useful, i.loss, limiting(i.peak), 100 * i.peak.fraction]),
          'Интервалы цикла · пиковая нагрузка пар и валов'),
        grid(['Вал', 'Опора', 'C, кН', 'C треб., кН', 'Доля ресурса за ' + input.target + ' ч', 'L₁₀h цикла, ч'],
          cycle.ratings.map(b => [b.shaft, b.side, b.capacity, b.required, input.target * b.rate, b.life ?? 'Без нагрузки']),
          'Ресурс каждой опоры по всем интервалам')
      );
    }
    return { ...summary, active, cycle, modes: scenarios.map(s => s.mode), comparisons, mounts: [...installed.values()] };
  }

  // Starting dimensions only. Find space for a gear on the selected shaft,
  // then choose a direction away from existing shaft axes. The full assembly
  // is recalculated, including envelope warnings, before the draft is committed.
  function proposePair(input, model, from) {
    const shaft = model.active.shafts.find(s => s.id === from);
    check(shaft && input.rows.length < maxPairs, 'Проверьте выбранный вал и число пар.');
    function freeInterval(pairs) {
      const intervals = pairs.map(p => [p.x - p.width / 2, p.x + p.width / 2]).sort((a, b) => a[0] - b[0]);
      let end = 0, gap = 0, x = 0;
      for (const [left, right] of [...intervals, [input.span, input.span]]) {
        if (left - end > gap) { gap = left - end; x = (left + end) / 2; }
        end = Math.max(end, right);
      }
      return { x, gap };
    }
    const empty = freeInterval(input.rows);
    const { gap, x } = empty.gap >= 12 ? empty : freeInterval(input.rows.filter(p => p.from === from || p.to === from));
    check(gap > 0.2, 'Для следующего венца увеличьте пролёт или уменьшите ширину существующих венцов.');
    const width = Math.min(32, Math.floor(gap * 9) / 10);
    const d = Math.ceil(shaft.d / 5) * 5 + 5;
    const largestTip = Math.max(...input.rows.map(p => p.from === from ? (p.z1 + 2) * p.module / 2 :
      p.to === from ? (p.z2 + 2) * p.module / 2 : 0));
    const branches = model.active.meshes.filter(p => p.from === from);
    const fraction = 1 / (1 + branches.reduce((sum, p) => sum + p.weight, 0));
    const minModule = Math.max(shaft.d / 20, (largestTip + d / 2 + 2) / 36,
      2000 * fraction * shaft.torque / (24 * width * input.allowLine));
    const module = [2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50, 60, 80, 100].find(m => m >= minModule);
    check(module, 'Не удалось подобрать начальный модуль. Добавьте строку с индивидуальными размерами.');
    const center = 36 * module;
    let angle = 0, best = -Infinity;
    for (let phi = 0; phi < 360; phi += 15) {
      const y = shaft.y + center * Math.cos(phi * rad), z = shaft.z + center * Math.sin(phi * rad);
      const score = Math.min(...model.mounts.filter(s => s.id !== from).map(s => Math.hypot(y - s.y, z - s.z) - s.d / 2));
      if (score > best) { best = score; angle = phi; }
    }
    let to = 2;
    while (model.mounts.some(s => s.id === to)) to++;
    // A branch below a disengaged shaft must inherit its active mode.
    const available = model.modes.every(m => from === 1 || input.rows.some(p => p.to === from && (!p.mode || p.mode === m)));
    const row = { from, to, mode: available ? 0 : input.mode, z1: 24, z2: 48, module, x, width, angle,
      d, c: shaft.c, weight: 1, eta: 98 };
    const patch = { rows: [...input.rows, row] };
    tools.assembly.calc({ ...input, ...patch });
    return patch;
  }

  const sources = [
    ['Drivetrain Hub · силы в зацеплении', 'https://www.drivetrainhub.com/notebooks/gears/strength/Chapter%201%20-%20Force%20Analysis.html'],
    ['SKF · базовый ресурс', 'https://cdn.skfmediahub.skf.com/api/public/0901d19680495562/pdf_preview_medium/0901d19680495562_pdf_preview_medium.pdf#page=36'],
    ['SKF · переменный режим', 'https://cdn.skfmediahub.skf.com/api/public/0901d196806f2d3a/pdf_preview_medium/0901d196806f2d3a_pdf_preview_medium.pdf#page=37'],
    ['MIT · изгиб балки', 'https://ocw.mit.edu/courses/3-11-mechanics-of-materials-fall-1999/13534abb67b86d2fb8ee11a1f4f2b8c4_MIT3_11F99_bdisp.pdf']
  ];
  const note = 'Строка задаёт внешнюю прямозубую пару. Вал 1 входной. Режим 0 включает пару всегда. ' +
    'Вес делит мощность между ветвями одного вала пропорционально. x — от опоры A, φ — поворот от +Y к +Z, d₂ и C₂ задают ведомый вал и каждую его опору. ' +
    'Цикл необязателен. Пример строки «1 / 60 / 8 / 1440». Доли времени в сумме дают 100 %. ' +
    'Пределы σэкв, прогиба и Fₜ/b задаёт проектировщик. Примерные значения требуют проверки для конкретной конструкции.';
  const method = 'Для каждого режима решается дерево параллельных валов без замкнутых связей. n₂ = −n₁z₁/z₂, P₂ = ηP₁, ' +
    '|T| = 30 000P/(π|n|). Fₜ = 2000|T|/(mz₁), Fᵣ = Fₜ tg α. Силы по входному моменту, потери отнесены к ведомому колесу. ' +
    'Для сплошных валов σэкв = √(σизг² + 3τ²) по участкам кручения. Прогиб по сетке балки Эйлера — Бернулли. ' +
    'Для радиальных опор L₁₀h = 10⁶(C/R)ᵖ/(60|n|), p = 3 или 10/3. Загрузка опор равна Cтреб/C, прочих критериев — отношению значения к пределу. ' +
    'В цикле для каждой опоры 1/L₁₀h = Σ(tᵢ/Σt)/L₁₀h,ᵢ. Отключённые валы считаются разгруженными. ' +
    'Температура равна температуре среды плюс суммарные потери в ваттах, делённые на UA. ' +
    'Постоянный режим, без осевых сил, переходных процессов, концентраторов и потерь отключённых пар. ' +
    'Минимальный ресурс одной опоры не определяет надёжность всей коробки. Fₜ/b служит для отбора пар под отдельную проверку прочности зубьев.';

  add('assembly', 'Сборка привода', 'Системы передач',
    'Соберите КПП, редуктор или привод с несколькими выходами. Выберите режим и проследите нагрузку от зацепления до опор.',
    fields, method, note, 'Кинематическая схема', input=>calculate(input), {
      operatingPoints(input){
        const points=[];
        const model=calculate(input,(load,state)=>points.push({...load,state}));
        return {model,points};
      },
      rows: schema('gearbox'), icon: 'branch', wide: true, sources, studio, proposePair,
      templates: Object.fromEntries(Object.keys(layouts).map(key => [key, schema(key).defaults]))
    });
  Object.assign(tools.assembly.fields.at(-1), { multiline: true, wide: true });

  const numbers = [0, 1, 2, 3].map(digits => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }));
  const fmt = (v, digits = 1) => numbers[digits].format(v);
  const cyan = '#74d5ff', amber = '#ffbf78', mint = '#79e2c1', gray = '#a0b7ce', pale = '#f1f8ff';
  const blue = '#1f4d70', dark = '#102338';
  const tau = 2 * Math.PI;

  function line(ctx, points, color, width = 1, dash = []) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function circle(ctx, x, y, radius, fill, stroke, weight = 1) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = weight; ctx.stroke(); }
  }

  function label(ctx, content, x, y, color = pale, size = 12, align = 'left', maxWidth = 1000) {
    ctx.font = '500 ' + size + 'px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(content, x, y, maxWidth);
  }

  // Draw only the selected pair at engineering scale. Separate the schematic
  // from the geometric section so shafts on distinct axial stations never overlap.
  function profile(gear, alpha) {
    try {
      const points = engine.gearOutline(gear, alpha);
      const path = new Path2D();
      for (const [x, y] of points) path.lineTo(x, y);
      path.closePath();
      return path;
    } catch { return null; }
  }

  function drawGear(ctx, shape, gear, x, y, scale, phase, color, selected) {
    const radius = gear.radius * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(phase);
    ctx.scale(scale, scale);
    if (shape) {
      ctx.fillStyle = color + (selected ? '4d' : '24');
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.15 / scale;
      ctx.fill(shape);
      ctx.stroke(shape);
    } else circle(ctx, 0, 0, gear.tip, color + '21', color, 1 / scale);
    ctx.restore();
    ctx.setLineDash([3, 5]);
    circle(ctx, x, y, radius, null, color + '9c');
    ctx.setLineDash([]);
    circle(ctx, x, y, Math.max(radius * 0.21, 2), dark, color, selected ? 2 : 1);
    line(ctx, [[x, y], [x + radius * Math.cos(phase) * 0.71, y + radius * Math.sin(phase) * 0.71]], color, 1.4);
    circle(ctx, x, y, 2, color);
  }

  function meshPlot(ctx, w, h, p, selected, paths, phase, hits) {
    const padding = 18, y = h / 2 + 8;
    const scale = Math.min((w - 2 * padding) / (p.pinion.tip + p.center + p.wheel.tip),
      (h - 110) / (2 * Math.max(p.pinion.tip, p.wheel.tip)));
    const x1 = (w - scale * (p.center + p.wheel.tip - p.pinion.tip)) / 2;
    const x2 = x1 + p.center * scale;
    line(ctx, [[8, y], [w - 8, y]], '#355976', 1, [9, 3, 2, 3]);
    const wheelPhase = Math.PI + Math.PI / p.z2 - phase / p.ratio;
    drawGear(ctx, paths[0], p.pinion, x1, y, scale, phase, cyan, selected.id === p.from);
    drawGear(ctx, paths[1], p.wheel, x2, y, scale, wheelPhase, amber, selected.id === p.to);
    hits.push({ x: x1, y, radius: p.pinion.radius * scale, shaft: p.from },
      { x: x2, y, radius: p.wheel.radius * scale, shaft: p.to });
    const center = x1 + p.pinion.radius * scale;
    circle(ctx, center, y, 3, pale);
    for (const [x, id, tooth, rpm, color, align] of [[padding, p.from, p.z1, p.rpmIn, cyan, 'left'],
      [w - padding, p.to, p.z2, p.rpmOut, amber, 'right']]) {
      label(ctx, 'ВАЛ ' + id + '   ·   z = ' + tooth, x, 20, color, 12, align, w / 2 - 22);
      label(ctx, fmt(rpm, 1) + ' об/мин', x, 41, pale, 15, align, w / 2 - 22);
    }
    label(ctx, 'a = ' + fmt(p.center, 2) + ' мм    ·    Fₜ = ' + fmt(p.ft, 0) + ' Н    ·    Fᵣ = ' + fmt(p.fr, 0) + ' Н',
      w / 2, h - 17, pale, 12, 'center', w - 24);
    if (paths.includes(null)) label(ctx, 'Профиль недоступен. Показаны окружности.', w / 2, h - 39, amber, 11, 'center', w - 20);
  }

  function shaftPlot(ctx, w, h, shaft, meshes, selected, hits) {
    const span = shaft.settings.span;
    const X = x => 36 + (w - 72) * x / span;
    const y = 93;
    label(ctx, 'ВАЛ ' + shaft.id + '   /   Ø' + fmt(shaft.d) + ' мм', 14, 19, cyan);
    label(ctx, 'σэкв ' + fmt(shaft.stress) + ' МПа', w - 14, 19, pale, 12, 'right');
    line(ctx, [[18, y], [w - 18, y]], '#577d99', 12);
    for (const m of meshes.filter(p => p.from === shaft.id || p.to === shaft.id)) {
      const color = selected.id === m.id ? amber : cyan;
      const x = X(m.x);
      line(ctx, [[x, y - 28], [x, y + 28]], color, Math.max(4, X(m.width) - X(0)));
      label(ctx, 'П' + m.id, x, y - 40, color, 11, 'center');
      hits.push({ x, y, radius: 26, pair: m.id });
    }
    for (const [i, b] of shaft.supports.entries()) {
      const x = X(i * span);
      line(ctx, [[x, y + 7], [x - 10, y + 21], [x + 10, y + 21], [x, y + 7]], mint, 1.6);
      label(ctx, b.side + '   ' + fmt(b.force, 0) + ' Н', i ? w - 16 : 16, y + 39, mint, 12, i ? 'right' : 'left');
    }
    const beam = drive.shaft(shaft.settings);
    const plots = [
      ['M изгиба', 'Н·м', beam.bending, beam.curve.map(v => [v.x, v.moment]), cyan],
      ['T кручения', 'Н·м', shaft.torque, shaft.sections.flatMap(seg => [[seg.from, seg.torsion], [seg.to, seg.torsion]]), amber]
    ];
    plots.forEach(([title, unit, top, values, color], i) => {
      const base = h - 118 + 91 * i;
      const chart = values.map(([x, v]) => [X(x), base - v * 52 / (top || 1)]);
      label(ctx, title + '    ·    ' + fmt(top, 2) + ' ' + unit, 16, base - 70, color);
      line(ctx, [[X(0), base], [X(span), base]], '#436480');
      line(ctx, chart, color, 1.7);
      ctx.lineTo(X(span), base);
      ctx.lineTo(X(0), base);
      ctx.closePath();
      ctx.fillStyle = color + '1f';
      ctx.fill();
    });
    label(ctx, '0', X(0), h - 12, gray, 11, 'center');
    label(ctx, 'x, мм', w / 2, h - 12, gray, 11, 'center');
    label(ctx, fmt(span), X(span), h - 12, gray, 11, 'center');
  }

  // Position parents at the mean ordinate of their children. This is a power
  // flow diagram, not a dimensioned view of the hardware.
  function flowPlot(ctx, w, h, active, selected, pair, phase, hits) {
    const children = new Map(), levels = new Map([[1, 0]]), positions = new Map();
    for (const p of active.meshes) {
      if (!children.has(p.from)) children.set(p.from, []);
      children.get(p.from).push(p.to);
      levels.set(p.to, levels.get(p.from) + 1);
    }
    let leaf = 0;
    function place(id) {
      const kids = children.get(id);
      const ord = kids ? kids.map(place).reduce((a, b) => a + b, 0) / kids.length : leaf++;
      positions.set(id, { ord });
      return ord;
    }
    place(1);
    const depth = Math.max(...levels.values());
    const dx = (w - 90) / depth;
    const dy = (h - 112) / Math.max(1, leaf - 1);
    const radius = Math.max(5, Math.min(20, dx / 3.1, dy / 3));
    for (const [id, point] of positions) {
      point.x = 45 + levels.get(id) * dx;
      point.y = leaf === 1 ? h / 2 : 56 + point.ord * dy;
    }
    label(ctx, 'ПОТОК МОЩНОСТИ   /   кВт', 16, 20, gray, 11);
    for (const p of active.meshes) {
      const a = positions.get(p.from), b = positions.get(p.to);
      const bright = pair.id === p.id, color = bright ? amber : '#577c9c';
      const bend = a.x + dx / 2, weight = 1.3 + 3 * p.powerIn / active.shafts[0].power;
      const mid = (a.y + b.y) / 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo(bend, a.y, bend, b.y, b.x, b.y);
      ctx.lineWidth = weight;
      ctx.strokeStyle = color;
      ctx.stroke();
      const f = (phase / tau) % 1;
      const k = 1 - f;
      circle(ctx, a.x * k ** 3 + 3 * bend * f * k + b.x * f ** 3, a.y + (b.y - a.y) * f ** 2 * (3 - 2 * f), 3, mint);
      if (dx > 115 && dy > 74) label(ctx, 'П' + p.id, bend, mid - 12, color, 11, 'center');
      hits.push({ x: bend, y: mid, radius: Math.min(18, dx / 4), pair: p.id });
    }
    for (const s of active.shafts) {
      const { x, y } = positions.get(s.id);
      const color = s.id === selected.id ? amber : s.output ? mint : cyan;
      circle(ctx, x, y, radius, s.id === selected.id ? '#704826' : blue, color, s.id === selected.id ? 2.5 : 1);
      label(ctx, String(s.id), x, y, pale, Math.min(radius + 2, 14), 'center', radius * 1.8);
      if (dy > 50 && dx > 62) label(ctx, fmt(s.power, 2), x, y + radius + 14, color, 12, 'center', Math.min(78, dx - 3));
      hits.push({ x, y, radius: radius + 4, shaft: s.id });
    }
    label(ctx, 'Вал ' + selected.id + '    ·    ' + fmt(selected.rpm) + ' об/мин    ·    ' + fmt(selected.torque) + ' Н·м',
      w / 2, h - 14, pale, 12, 'center', w - 18);
  }

  function studio(host, api) {
    // All interpolated markup below comes from the fixed local schema. Values
    // loaded from project files are assigned only via .value or .textContent.
    const options = Object.entries(layouts).map(([v, item]) => '<option value="' + v + '">' + item.title + '</option>').join('');
    const editorLabels = ['Режим пары', 'Ведущий вал', 'Ведомый вал', 'Ведущие зубья z₁', 'Ведомые зубья z₂',
      'Модуль, мм', 'Ширина, мм', 'От опоры A, мм', 'Азимут φ, °', 'КПД, %', 'Вес ветви', 'Ведомый d, мм', 'Опоры C, кН'];
    const editorFields = columns.map(([key], i) =>
      '<label class="field">' + editorLabels[i] + '<span class="field-shell"><input data-pair-field="' + key +
      '" inputmode="decimal" autocomplete="off"></span></label>').join('');
    host.innerHTML = '<div class="assembly-strip">' +
      '<select class="button" aria-label="Пример сборки" id="assembly-template">' + options + '</select>' +
      '<button class="button" type="button" id="assembly-apply">Загрузить схему</button>' +
      '<select class="button" aria-label="Режим КПП" id="assembly-mode"></select></div>' +
      '<canvas aria-label="Схема и расчёт привода" class="assembly-canvas" id="plot" role="img"></canvas>' +
      '<div class="assembly-strip"><select class="button" id="assembly-view" aria-label="Вид схемы">' +
      '<option value="mesh">Зацепление</option><option value="flow">Поток мощности</option><option value="shaft">Вал и эпюры</option></select>' +
      '<button class="button" type="button" id="assembly-play">Пуск</button>' +
      '<select class="button" id="assembly-pair" aria-label="Выбор пары"></select>' +
      '<select class="button" id="assembly-shaft" aria-label="Выбор вала"></select></div>' +
      '<div class="assembly-strip" id="assembly-cycle-bar"><button class="button" type="button" id="assembly-cycle" aria-label="В начало цикла"></button>' +
      '<input type="range" min="0" max="360" step="0.1" value="0" id="assembly-phase" aria-label="Фаза текущего оборота ведущей шестерни, °"></div>' +
      '<p class="assembly-status" aria-live="polite"></p>' +
      '<div class="assembly-strip"><button type="button" class="button" id="assembly-add">Добавить пару</button>' +
      '<button type="button" class="button" id="assembly-critical">Найти ограничение</button></div>' +
      '<details class="assembly-editor"><summary>Редактировать выбранную пару</summary>' +
      '<div class="form-grid">' + editorFields + '</div>' +
      '<p class="form-note">При изменении d и C используйте одинаковые параметры ведомого вала во всех режимах.</p></details>' +
      '<div class="assembly-strip"><button type="button" class="button" data-open="gear">Профиль пары</button>' +
      '<button type="button" class="button" data-open="tooth">Прочность зубьев</button>' +
      '<button type="button" class="button" data-open="shaft">Расчёт вала</button>' +
      '<button type="button" class="button" data-open="bearing">Нагруженная опора</button></div>';
    const get = selector => host.querySelector(selector);
    const canvas = get('#plot'), ctx = canvas.getContext('2d');
    const template = get('#assembly-template'), mode = get('#assembly-mode');
    const pair = get('#assembly-pair'), shaft = get('#assembly-shaft');
    const play = get('#assembly-play'), view = get('#assembly-view');
    const seek = get('#assembly-phase'), reset = get('#assembly-cycle'), cycleBar = get('#assembly-cycle-bar');
    const addPair = get('#assembly-add'), critical = get('#assembly-critical');
    const status = get('.assembly-status');
    const controls = Array.from(host.querySelectorAll('[data-pair-field]'));
    const actions = Array.from(host.querySelectorAll('[data-open]'));
    const signal = new AbortController();
    const listen = (element, event, fun) => element.addEventListener(event, fun, { signal: signal.signal });
    let focus = 0, axis = 1, state = null, hits = [], paths, phase = 0, frame = null, last = 0;
    let clock, clockPair;

    function choose(list, values, value) {
      const key = JSON.stringify(values);
      if (key !== list.dataset.key) {
        list.replaceChildren(...values.map(([id, name]) => new Option(name, String(id))));
        list.dataset.key = key;
      }
      list.value = String(value);
    }

    function selected() {
      const active = state?.result?.active;
      return {
        active,
        p: active?.meshes.find(m => m.id === focus),
        s: active?.shafts.find(t => t.id === axis)
      };
    }

    function paint() {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (width < 100 || height < 150) return;
      const ratio = Math.min(3, root.devicePixelRatio || 1);
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, width, height);
      for (let x = 0; x < width; x += 24) line(ctx, [[x, 0], [x, height]], '#18324b');
      for (let y = 0; y < height; y += 24) line(ctx, [[0, y], [width, y]], '#18324b');
      hits = [];
      const { active, p, s } = selected();
      if (!active || !p || !s) {
        label(ctx, 'Проверьте параметры сборки', width / 2, height / 2, gray, 15, 'center', width - 18);
        return;
      }
      if (view.value === 'flow') flowPlot(ctx, width, height, active, s, p, phase, hits);
      else if (view.value === 'shaft') shaftPlot(ctx, width, height, s, active.meshes, p, hits);
      else {
        if (!paths) paths = [p.pinion, p.wheel].map(g => profile(g, p.gearInput.angle * rad));
        seek.value = clock.degrees;
        if (reset.textContent !== clock.label) reset.textContent = clock.label;
        // Canvas Y points down, so positive shaft speed is drawn with a minus.
        meshPlot(ctx, width, height, p, s, paths, -clock.angle * Math.sign(p.rpmIn), hits);
      }
    }

    function stop() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      last = 0;
      play.textContent = 'Пуск';
      play.setAttribute('aria-pressed', 'false');
    }
    function animate(now) {
      const step = last ? Math.min(0.06, (now - last) / 1000) : 0;
      last = now;
      if (view.value === 'flow') phase = (phase + step * 3) % tau;
      else clock.advance(step * 1.4);
      paint();
      frame = requestAnimationFrame(animate);
    }

    function render(data) {
      if (!state && data.result?.active.outputs.length > 1) view.value = 'flow';
      state = data;
      paths = null;
      const active = data.result?.active;
      const rawRows = data.raw.rows;
      const modes = data.result?.modes || [...new Set(rawRows.map(r => +r.mode).filter(index))].sort((a, b) => a - b);
      if (!modes.length) modes.push(1);
      choose(mode, modes.map(id => [id, 'Режим ' + id]), data.raw.mode);
      if (active) {
        if (!active.meshes.some(p => p.id === focus)) {
          focus = active.meshes.find(p => p.mode !== 0)?.id || active.meshes[0].id;
          axis = active.meshes.find(p => p.id === focus).to;
        }
        const m = active.meshes.find(p => p.id === focus);
        if (m.from !== axis && m.to !== axis) axis = m.to;
        choose(pair, active.meshes.map(p => [p.id, 'П' + p.id + ' · ' + p.from + ' → ' + p.to]), focus);
        choose(shaft, active.shafts.map(s => [s.id, shaftName(s.id)]), axis);
      } else {
        if (focus < 1 || focus > rawRows.length) focus = 1;
        choose(pair, rawRows.map((_, i) => [i + 1, pairName(i + 1)]), focus);
        choose(shaft, [], 0);
      }
      for (const ctrl of controls) ctrl.value = rawRows[focus - 1]?.[ctrl.dataset.pairField] ?? '';
      const { p, s } = selected();
      cycleBar.hidden = !p || view.value !== 'mesh';
      if (p && p !== clockPair) {
        clockPair = p;
        clock = root.SoftneerGeometry.rotationClock([{ z1: p.z1, z2: p.z2 }]);
        reset.title = clock.title;
      }
      const support = s && s.supports.reduce((a, b) => a.force >= b.force ? a : b);
      for (const ctrl of actions) {
        ctrl.disabled = !active || (ctrl.dataset.open === 'bearing' && support.force < 1);
      }
      shaft.disabled = !active;
      addPair.disabled = !active || rawRows.length >= maxPairs;
      addPair.textContent = active ? 'Добавить пару от вала ' + axis : 'Добавить пару';
      critical.disabled = !active;
      play.disabled = !active || view.value === 'shaft';
      if (play.disabled) stop();
      status.textContent = !active ? 'Исправьте схему или выберите другой пример.' :
        (data.result.cycle ? 'Цикл · мин. L₁₀h ' + fmt(data.result.cycle.minLife, 0) + ' ч. ' : '') +
        limiting(active.critical) + ' · ' + fmt(active.critical.fraction * 100) + ' % от предела. ' +
        (view.value === 'flow' ? 'Выберите вал на схеме. Размеры условные.' :
          view.value === 'mesh' ? 'Пара ' + p.id + ' в поперечном сечении. Вращение замедлено, отношение скоростей сохранено.' :
            'Вал ' + s.id + ' · прогиб ' + fmt(s.deflection * 1000, 2) + ' мкм. Максимальная реакция на опоре ' + support.side + '.');
      canvas.setAttribute('aria-label', view.selectedOptions[0].textContent + '. ' + status.textContent);
      paint();
    }

    function pickPair(id) {
      focus = id;
      const { p } = selected();
      if (p && p.from !== axis && p.to !== axis) axis = p.to;
      render(state);
    }
    function pickShaft(id) {
      axis = id;
      const { p, active } = selected();
      if (p && p.from !== axis && p.to !== axis) focus = active.meshes.find(m => m.to === axis || m.from === axis).id;
      render(state);
    }
    listen(pair, 'change', () => pickPair(+pair.value));
    listen(seek, 'input', () => { stop(); clock.seek(+seek.value); paint(); });
    listen(reset, 'click', () => { stop(); clock.reset(); paint(); });
    listen(shaft, 'change', () => pickShaft(+shaft.value));
    listen(addPair, 'click', () => {
      let patch;
      try { patch = proposePair(state.input, state.result, axis); }
      catch (error) { status.textContent = error.message; return; }
      stop();
      focus = patch.rows.length;
      axis = patch.rows.at(-1).to;
      view.value = 'flow';
      api.update(patch);
      get('.assembly-editor').open = true;
    });
    listen(critical, 'click', () => {
      const limit = selected().active.critical;
      stop();
      if (limit.pairId) { view.value = 'mesh'; pickPair(limit.pairId); }
      else { view.value = 'shaft'; pickShaft(limit.shaftId); }
    });
    listen(view, 'change', () => { stop(); phase = 0; render(state); });
    listen(mode, 'change', () => { focus = 0; api.update({ mode: +mode.value }); });
    listen(get('#assembly-apply'), 'click', () => {
      stop();
      phase = 0;
      view.value = template.value === 'split' ? 'flow' : 'mesh';
      focus = 0;
      const defaults = Object.fromEntries(fields.map(([key, , fallback]) => [key, fallback]));
      api.update({ ...defaults, rows: schema(template.value).defaults });
    });
    listen(play, 'click', () => {
      if (frame !== null) stop();
      else {
        play.textContent = 'Пауза';
        play.setAttribute('aria-pressed', 'true');
        frame = requestAnimationFrame(animate);
      }
    });
    listen(canvas, 'click', event => {
      const bounds = canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
      const hit = hits.map(v => ({ ...v, distance: Math.hypot(v.x - x, v.y - y) }))
        .filter(v => v.distance <= v.radius).sort((a, b) => a.distance - b.distance)[0];
      if (hit?.shaft) pickShaft(hit.shaft);
      else if (hit?.pair) pickPair(hit.pair);
    });
    for (const ctrl of controls) {
      listen(ctrl, 'change', () => {
        const updated = state.raw.rows.map((row, i) => i + 1 === focus ? { ...row, [ctrl.dataset.pairField]: ctrl.value } : row);
        api.update({ rows: updated });
      });
    }
    for (const ctrl of actions) listen(ctrl, 'click', () => {
      const { p, s } = selected();
      if (!p || !s) return;
      stop();
      const bearing = s.supports.reduce((a, b) => a.force >= b.force ? a : b);
      const patches = {
        gear: p.gearInput,
        shaft: s.settings,
        tooth: { ft: p.ft, ratio: p.ratio, diameter: p.pinion.radius * 2, width: p.width, module: p.module },
        bearing: { type: state.input.bearingType, dynamic: s.c, load: bearing.force / 1000, rpm: Math.abs(s.rpm), target: state.input.target }
      };
      api.transfer(ctrl.dataset.open, patches[ctrl.dataset.open]);
    });
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return { render, stop, destroy() { stop(); observer.disconnect(); signal.abort(); } };
  }

  if (node) module.exports = tools;
  else root.SoftneerAssembly = tools;
})(globalThis);
