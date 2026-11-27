(function (root) {
  'use strict';

  const maxTextLength = 2_000_000;

  function requireValue(condition, message) {
    if (!condition) throw new RangeError(message);
  }

  function decimal(raw) {
    const value = String(raw ?? '').trim().replace(/^"(.*)"$/, '$1').replace(',', '.').replace('−', '-');
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) ? Number(value) : NaN;
  }

  function parseSeries(input) {
    requireValue(typeof input === 'string' && input.length <= maxTextLength, 'Временной ряд должен укладываться в 2 млн символов.');
    const lines = input.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim());
    requireValue(lines.length >= 2 && lines.length <= 30001, 'Нужно от 2 до 30 000 отсчётов.');
    const delimiter = lines[0].includes(';') ? ';' : lines[0].includes('\t') ? '\t' : ',';
    const names = lines[0].split(delimiter).map(v => v.trim().replaceAll('"', '').toLowerCase());
    const header = names[0] === 'time_s';
    const columns = names.length;
    requireValue(columns === 3 || columns === 4, 'Ожидаются 3–4 столбца: time_s, torque_nm, rpm, load_kn (необязательный).');
    if (header) {
      const expected = ['time_s', 'torque_nm', 'rpm', 'load_kn'];
      requireValue(names.every((name, index) => name === expected[index]), 'Заголовки столбцов должны идти в порядке time_s, torque_nm, rpm, load_kn.');
    }
    const data = lines.slice(Number(header));
    requireValue(data.length >= 2 && data.length <= 30000, 'Нужно от 2 до 30 000 отсчётов.');
    let previous = -Infinity;
    return data.map((line, i) => {
      const values = line.split(delimiter).map(decimal);
      const label = `Строка данных ${i + 1}`;
      requireValue(values.length === columns && values.every(Number.isFinite), `${label}: неверное число или количество столбцов.`);
      const [t, torque, rpm, load] = values;
      requireValue(t > previous && t >= 0 && t <= 1e9, `${label}: время должно возрастать и быть в пределах 0–10⁹ с.`);
      requireValue(Math.abs(torque) <= 1e8 && Math.abs(rpm) <= 1e7 && (load === undefined || (load >= 0 && load <= 1e6)),
        `${label}: момент, обороты или нагрузка выходят за пределы ввода.`);
      previous = t;
      return { t, torque, rpm, load };
    });
  }

  function rainflow(signal) {
    const distinct = [];
    for (const value of signal) {
      if (distinct.at(-1) !== value) distinct.push(value);
    }
    const reversals = distinct.filter((value, index) => index === 0 || index === distinct.length - 1 ||
      (value > distinct[index - 1]) !== (distinct[index + 1] > value));
    const stack = [];
    const cycles = [];
    function emit(start, end, count) {
      const range = Math.abs(end - start);
      if (range) cycles.push({ range, mean: (start + end) / 2, count, reversed: Math.min(start, end) < 0 && Math.max(start, end) > 0 });
    }
    for (const value of reversals) {
      stack.push(value);
      while (stack.length >= 3) {
        const n = stack.length;
        const [a, b, c] = [stack[n - 3], stack[n - 2], stack[n - 1]];
        if (Math.abs(b - a) > Math.abs(c - b)) break;
        if (n === 3) {
          emit(a, b, .5);
          stack.shift();
        } else {
          emit(a, b, 1);
          stack.splice(n - 3, 2);
        }
      }
    }
    for (let i = 1; i < stack.length; i++) emit(stack[i - 1], stack[i], .5);
    return cycles;
  }

  function displaySamples(points) {
    if (points.length <= 500) return points.map(point => [point.t, point.torque]);
    const selected = [points[0]];
    const span = (points.length - 2) / 240;
    for (let i = 0; i < 240; i++) {
      const begin = 1 + Math.floor(span * i);
      const end = 1 + Math.floor(span * (i + 1));
      let min = begin;
      let max = begin;
      for (let j = begin + 1; j < end; j++) {
        if (points[j].torque < points[min].torque) min = j;
        if (points[j].torque > points[max].torque) max = j;
      }
      selected.push(points[Math.min(min, max)]);
      if (min !== max) selected.push(points[Math.max(min, max)]);
    }
    selected.push(points.at(-1));
    return selected.map(point => [point.t, point.torque]);
  }

  function loadSpectrum({ series, bins, type, dynamic, baseLoad, loadFactor, reference, life, slope }) {
    requireValue(Number.isInteger(bins) && bins >= 4 && bins <= 30, 'Количество классов — целое число от 4 до 30.');
    requireValue(type === 'ball' || type === 'roller', 'Выберите тип подшипника.');
    for (const [label, value, min, max] of [
      ['Грузоподъёмность C',dynamic,.001,1e6],['Постоянная нагрузка',baseLoad,0,1e6],['Коэффициент нагрузки',loadFactor,0,1e5],
      ['Опорная амплитуда',reference,.001,1e8],['Опорная долговечность',life,1,1e15],['Показатель кривой',slope,.1,15]
    ]) requireValue(Number.isFinite(value) && value >= min && value <= max, `${label} — число от ${min} до ${max}.`);
    const points = parseSeries(series);
    const peak = points.reduce((top, point) => Math.max(top, Math.abs(point.torque)), 0);
    const duration = points.at(-1).t - points[0].t;
    const p = type === 'ball' ? 3 : 10 / 3;
    const cycles = rainflow(points.map(point => point.torque));
    const peakAmplitude = cycles.reduce((top, cycle) => Math.max(top, cycle.range / 2), 0);
    const peakScale = peak || 1;
    const amplitudeScale = peakAmplitude || 1;
    const index = (value, upper) => Math.min(bins - 1, Math.floor(bins * value / upper));
    const duty = Array.from({ length: bins }, (_, i) => ({ min: i * peakScale / bins, max: (i + 1) * peakScale / bins,
      forwards: 0, backwards: 0, revolutions: 0 }));
    const cycleBins = Array.from({ length: bins }, (_, i) => ({ min: i * amplitudeScale / bins,
      max: (i + 1) * amplitudeScale / bins, count: 0, reversing: 0, damage: 0 }));
    let revolutions = 0;
    let rollingDamage = 0;
    let highLoad = false;
    let powerEnergy = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const { t, torque, rpm, load } = points[i];
      const dt = points[i + 1].t - t;
      const rev = Math.abs(rpm) * dt / 60;
      const bin = duty[index(Math.abs(torque), peakScale)];
      if (torque >= 0) bin.forwards += dt;
      else bin.backwards += dt;
      bin.revolutions += rev;
      const equivalent = load ?? baseLoad + loadFactor * Math.abs(torque);
      if (rev && equivalent > dynamic / 2) highLoad = true;
      revolutions += rev;
      rollingDamage += rev * equivalent ** p;
      powerEnergy += torque * rpm * Math.PI / 30000 * dt / 3600;
    }
    for (const cycle of cycles) {
      const amplitude = cycle.range / 2;
      const bin = cycleBins[index(amplitude, amplitudeScale)];
      bin.count += cycle.count;
      bin.reversing += cycle.reversed ? cycle.count : 0;
      bin.damage += cycle.count * (amplitude / reference) ** slope / life;
    }
    const damage = cycleBins.reduce((sum, bin) => sum + bin.damage, 0);
    const total = cycleBins.reduce((sum, bin) => sum + bin.count, 0);
    const equivalent = revolutions ? (rollingDamage / revolutions) ** (1 / p) : null;
    const lifeHours = equivalent === null ? null : equivalent > 0
      ? 1e6 * (dynamic / equivalent) ** p / (revolutions / duration * 3600) : Infinity;
    const warnings = [];
    if (highLoad) warnings.push('На части вращающегося цикла P > C/2. Проверьте область применимости расчёта ресурса в каталоге производителя.');
    if (!revolutions) warnings.push('В ряду нет вращения. Динамический ресурс подшипника не определён.');
    return { peak, duration, revolutions, total, damage, equivalent, lifeHours, powerEnergy,
      blockLife: damage ? duration / (3600 * damage) : Infinity, cycles, duty, cycleBins,
      samples: displaySamples(points), realLoad: points[0].load !== undefined, warnings };
  }

  const api = { parseSeries, rainflow, loadSpectrum, maxTextLength };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SoftneerSpectrum = api;
})(globalThis);
