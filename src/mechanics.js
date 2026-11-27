(function (root) {
  'use strict';

  const D = typeof module === 'object' && module.exports ? require('./drivetrain') : root.SoftneerDrivetrain;
  const degrees = Math.PI / 180;
  const radianToArcsec = 3600 / degrees;

  function requireValue(condition, message) {
    if (!condition) throw new RangeError(message);
  }

  function bounded(value, label, min, max, integer = false) {
    requireValue(Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value)),
      `${label} — ${integer ? 'целое число' : 'число'} от ${min} до ${max}.`);
    return value;
  }

  function planetary({ module, sun, planet, count, driver, fixed, rpm, torque, sharing }) {
    bounded(module, 'Модуль', 0.1, 100);
    bounded(sun, 'Зубья солнца', 8, 500, true);
    bounded(planet, 'Зубья сателлита', 8, 500, true);
    bounded(count, 'Число сателлитов', 2, 12, true);
    bounded(rpm, 'Входная частота', -1000000, 1000000);
    bounded(torque, 'Входной момент', 0, 1e7);
    bounded(sharing, 'Kγ', 1, count);
    requireValue(rpm !== 0, 'Частота входного звена должна отличаться от нуля.');
    const ring = sun + 2 * planet;
    const coefficient = { sun, ring, carrier: -(sun + ring) };
    requireValue(Object.hasOwn(coefficient, driver) && Object.hasOwn(coefficient, fixed) && driver !== fixed,
      'Выберите разные входное и неподвижное звенья.');
    const output = Object.keys(coefficient).find(key => key !== driver && key !== fixed);
    const speed = { [driver]: rpm, [fixed]: 0, [output]: -coefficient[driver] * rpm / coefficient[output] };
    const moment = Object.fromEntries(Object.entries(coefficient).map(([key, value]) =>
      [key, Math.sign(rpm) * torque * value / coefficient[driver]]));
    const power = Object.fromEntries(Object.keys(coefficient).map(key => [key, moment[key] * speed[key] * Math.PI / 30000]));
    const spacing = (sun + planet) * module * Math.sin(Math.PI / count) - (planet + 2) * module;
    const phased = (sun + ring) % count === 0;
    const warnings = [];
    if (!phased) warnings.push('Равноудалённая сборка невозможна при введённом числе зубьев и сателлитов.');
    if (spacing <= 0) warnings.push('Окружности вершин соседних сателлитов пересекаются или касаются.');
    if (Math.min(sun, planet) < 18) warnings.push('Проверьте подрезание наружных колёс при нулевых смещениях и угле профиля 20°.');
    const ft = Math.abs(moment.sun) * 2000 / (module * sun * count) * sharing;
    const planetSpeed = speed.carrier - sun / planet * (speed.sun - speed.carrier);
    return { ring, output, fixed, driver, speed, moment, power, ratio: rpm / speed[output], spacing, phased, ft, planetSpeed,
      meshFrequency: sun * Math.abs(speed.sun - speed.carrier) / 60, warnings };
  }

  function bevel({ module, z1, z2, axes, width, angle, torque, rpm }) {
    bounded(module, 'Внешний модуль', 0.1, 100);
    bounded(z1, 'Зубья шестерни', 8, 500, true);
    bounded(z2, 'Зубья колеса', 8, 500, true);
    bounded(axes, 'Межосевой угол', 30, 150);
    bounded(width, 'Ширина венца', .1, 1000);
    bounded(angle, 'Угол профиля', 15, 30);
    bounded(torque, 'Входной момент', 0, 1e7);
    bounded(rpm, 'Входная частота', 0, 1e6);
    const ratio = z2 / z1;
    const delta1 = Math.atan2(Math.sin(axes * degrees), ratio + Math.cos(axes * degrees));
    const delta2 = axes * degrees - delta1;
    requireValue(delta1 < Math.PI / 2 && delta2 < Math.PI / 2, 'Нужны два внешних делительных конуса с углами меньше 90°.');
    const outer = module * z1 / (2 * Math.sin(delta1));
    requireValue(width < outer, 'Ширина венца должна быть меньше внешнего конусного расстояния.');
    const mid = outer - width / 2;
    const ft = 1000 * torque / (mid * Math.sin(delta1));
    const radialBase = ft * Math.tan(angle * degrees);
    const wheel = (z, delta) => ({ z, angle: delta / degrees, outerDiameter: z * module,
      meanDiameter: 2 * mid * Math.sin(delta), radial: radialBase * Math.cos(delta), axial: radialBase * Math.sin(delta) });
    const warnings = width > outer / 3 ? ['Ширина венца больше трети конусного расстояния. Проверьте технологические ограничения.'] : [];
    return { outer, mid, ft, p: wheel(z1, delta1), g: wheel(z2, delta2), rpmOut: rpm / ratio, ratio, warnings };
  }

  const preferredModules = [0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50];

  function gearSizing({ target, center, tolerance, helix, angle, mMin, mMax, zMin, zMax, split, width, torque, rpm }) {
    bounded(target, 'Целевое отношение', 1, 20);
    bounded(center, 'Межосевое расстояние', 1, 10000);
    bounded(tolerance, 'Погрешность отношения, %', 0, 15);
    bounded(helix, 'Угол наклона', -45, 45);
    bounded(angle, 'Угол профиля', 15, 30);
    bounded(mMin, 'Минимальный модуль', 0.5, 50);
    bounded(mMax, 'Максимальный модуль', mMin, 50);
    bounded(zMin, 'Минимум зубьев', 8, 200, true);
    bounded(zMax, 'Максимум зубьев', zMin, 300, true);
    bounded(split, 'Доля смещения шестерни', 0, 1);
    bounded(width, 'Рабочая ширина', 0.1, 5000);
    bounded(torque, 'Момент', 0, 1e7);
    bounded(rpm, 'Частота', 0, 1e6);
    const cosine = Math.cos(helix * degrees);
    const alphaN = angle * degrees;
    const alphaT = Math.atan(Math.tan(alphaN) / cosine);
    const involute = value => Math.tan(value) - value;
    const lowRatio = target * (1 - tolerance / 100);
    const highRatio = target * (1 + tolerance / 100);
    const candidates = [];
    for (const module of preferredModules.filter(m => m >= mMin && m <= mMax)) {
      const mt = module / cosine;
      for (let z1 = zMin; z1 <= zMax; z1++) {
        const lo = Math.max(z1, Math.ceil(z1 * lowRatio - 1e-10));
        const hi = Math.min(zMax, Math.floor(z1 * highRatio + 1e-10));
        for (let z2 = lo; z2 <= hi; z2++) {
          const workingCosine = mt * (z1 + z2) * Math.cos(alphaT) / (2 * center);
          if (workingCosine >= 1 || workingCosine <= 0) continue;
          const shift = (involute(Math.acos(workingCosine)) - involute(alphaT)) * (z1 + z2) / (2 * Math.tan(alphaN));
          const x1 = shift * split;
          const x2 = shift - x1;
          if (Math.min(x1, x2) < -0.8 || Math.max(x1, x2) > 1) continue;
          const undercut = z => 1 - z * Math.sin(alphaN) ** 2 / (2 * cosine ** 3);
          if (x1 < undercut(z1) || x2 < undercut(z2)) continue;
          const input = { module, z1, z2, angle, helix, x1, x2, width, torque, rpm };
          let geometry;
          try { geometry = D.helicalPair(input); } catch (failure) {
            if (!(failure instanceof RangeError)) throw failure;
            continue;
          }
          if (geometry.contact < 1 || geometry.warnings.length) continue;
          candidates.push({ input, ratio: geometry.ratio, error: 100 * (geometry.ratio - target) / target,
            contact: geometry.contact, total: geometry.contact + geometry.faceContact, shift: Math.abs(shift) });
        }
      }
    }
    candidates.sort((a, b) => Math.abs(a.error) - Math.abs(b.error) || a.shift - b.shift || b.input.module - a.input.module);
    return { count: candidates.length, candidates: candidates.slice(0, 20),
      warnings: candidates.length ? [] : ['В заданных пределах подходящих пар нет. Измените диапазон модулей, зубьев или погрешность передаточного отношения.'] };
  }

  function bolt({ source, diameter, pitch, preload, tightening, nutFactor, scatter, settlement, kb, kc, minForce, maxForce, proof, alternating }) {
    bounded(diameter, 'Номинальный диаметр', 1, 100);
    bounded(pitch, 'Шаг резьбы', .1, diameter / 2);
    bounded(scatter, 'Разброс преднатяга', 0, 80);
    bounded(settlement, 'Потеря преднатяга', 0, 80);
    bounded(kb, 'Жёсткость болта', .01, 1e8);
    bounded(kc, 'Жёсткость деталей', .01, 1e8);
    bounded(minForce, 'Минимальная внешняя сила', 0, 1e6);
    bounded(maxForce, 'Максимальная внешняя сила', minForce, 1e6);
    bounded(proof, 'Допускаемое напряжение', 1, 3000);
    bounded(alternating, 'Допускаемая амплитуда', 1, 3000);
    requireValue(source === 'torque' || source === 'preload', 'Выберите способ задания преднатяга.');
    const nominal = source === 'torque'
      ? bounded(tightening, 'Момент затяжки', .001, 1e6) / (bounded(nutFactor, 'Коэффициент затяжки K', .03, .8) * diameter)
      : bounded(preload, 'Начальное усилие затяжки', .001, 1e6);
    const initialHigh = nominal * (1 + scatter / 100);
    const low = nominal * (1 - scatter / 100) * (1 - settlement / 100);
    const high = initialHigh * (1 - settlement / 100);
    const phi = kb / (kb + kc);
    const area = Math.PI / 4 * (diameter - .9382 * pitch) ** 2;
    const separation = low / (1 - phi);
    const boltForce = (initial, load) => Math.max(initial + phi * load, load);
    const stress = 1000 * Math.max(initialHigh, boltForce(high, maxForce)) / area;
    const amplitude = 500 * (boltForce(low, maxForce) - boltForce(low, minForce)) / area;
    const clamp = Math.max(0, low - (1 - phi) * maxForce);
    const warnings = [];
    if (!clamp) warnings.push('При минимальном преднатяге стык раскрывается на верхней нагрузке.');
    if (stress > proof) warnings.push('Максимальное осевое напряжение превышает заданное допускаемое.');
    if (amplitude > alternating) warnings.push('Амплитуда осевого напряжения превышает заданное допускаемое.');
    const peak = Math.max(maxForce * 1.1, separation * 1.15);
    const curve = [0, minForce, maxForce, separation, peak].sort((a, b) => a - b).map(load =>
      [load, boltForce(low, load), Math.max(0, low - (1 - phi) * load)]);
    return { nominal, low, high, phi, area, separation, stress, amplitude, clamp,
      safety: proof / stress, fatigueSafety: amplitude > 0 ? alternating / amplitude : Infinity, curve, warnings };
  }

  function rollerContact({ load, count, clearance, phase, stiffness, diameter, inner, outer, length, young, poisson, crown = 0 }) {
    bounded(load, 'Радиальная нагрузка', .001, 1e5);
    bounded(count, 'Число роликов', 3, 100, true);
    bounded(clearance, 'Радиальный зазор', -2000, 3000);
    bounded(stiffness, 'Коэффициент силовой характеристики', .001, 1e8);
    bounded(diameter, 'Диаметр ролика', .1, 300);
    bounded(inner, 'Радиус внутренней дорожки', .1, 2000);
    bounded(outer, 'Радиус наружной дорожки', diameter / 2 + .0001, 3000);
    bounded(length, 'Рабочая длина ролика', .1, 1000);
    bounded(young, 'Модуль Юнга, ГПа', 1, 1000);
    bounded(poisson, 'Коэффициент Пуассона', 0, .49);
    bounded(crown, 'Суммарная разгрузка у кромок', 0, 300);
    requireValue(phase === 'on' || phase === 'between', 'Выберите положение комплекта роликов.');
    const angles = Array.from({ length: count }, (_, i) => (i + (phase === 'between' ? .5 : 0)) * 2 * Math.PI / count);
    const directions = angles.map(Math.cos);
    const sliceCount = 41;
    const sliceLength = length / sliceCount;
    const locations = Array.from({ length: sliceCount }, (_, i) => (i + .5) * sliceLength - length / 2);
    const relief = locations.map(x => crown * (2 * x / length) ** 2);
    const sliceForce = (approach, offset) => stiffness / sliceCount * Math.max(0, approach - offset) ** (10 / 9);
    function force(displacement, cosine) {
      const approach = displacement * cosine - clearance / 2;
      if (approach <= 0) return 0;
      if (crown === 0) return stiffness * approach ** (10 / 9);
      return relief.reduce((sum, offset) => sum + sliceForce(approach, offset), 0);
    }
    const radial = displacement => directions.reduce((sum, cosine) => sum + cosine * force(displacement, cosine), 0);
    const target = load * 1000;
    let lo = 0;
    let hi = Math.max(1, clearance);
    while (radial(hi) < target) hi *= 2;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (radial(mid) < target) lo = mid;
      else hi = mid;
    }
    const displacement = (lo + hi) / 2;
    const effectiveModulus = young * 1000 / (2 * (1 - poisson ** 2));
    function hertz(q, radius) {
      if (!q) return { width: 0, pressure: 0 };
      const width = Math.sqrt(4 * q * radius / (Math.PI * sliceLength * effectiveModulus));
      return { width, pressure: 2 * q / (Math.PI * width * sliceLength) };
    }
    const innerRadius = 1 / (2 / diameter + 1 / inner);
    const outerRadius = 1 / (2 / diameter - 1 / outer);
    const rows = angles.map((angle, i) => {
      const q = force(displacement, directions[i]);
      const centerForce = sliceForce(displacement * directions[i] - clearance / 2, 0);
      return { angle: angle / degrees, q, inner: hertz(centerForce, innerRadius), outer: hertz(centerForce, outerRadius) };
    });
    const loaded = rows.filter(row => row.q > 0);
    const max = loaded.reduce((top, row) => row.q > top.q ? row : top);
    const maxIndex = rows.indexOf(max);
    const maxApproach = displacement * directions[maxIndex] - clearance / 2;
    const pressureProfile = locations.map((x, i) => {
      const q = sliceForce(maxApproach, relief[i]);
      return { x, q, inner: hertz(q, innerRadius).pressure, outer: hertz(q, outerRadius).pressure };
    });
    const warnings = [];
    if (Math.max(max.inner.width / innerRadius, max.outer.width / outerRadius) > 0.1) {
      warnings.push('Полуширина контакта превышает 10% приведённого радиуса. Проверьте применимость формулы Герца.');
    }
    return { displacement, loaded: loaded.length, max, rows, pressureProfile,
      residual: radial(displacement) - target, effectiveModulus, warnings };
  }

  function meshError({ ratio, force, stiffness, radius, waviness, waves, phase }) {
    bounded(ratio, 'Торцовое перекрытие', 1, 4);
    bounded(force, 'Нормальная сила', .01, 1e8);
    bounded(stiffness, 'Жёсткость пары зубьев', .001, 1e7);
    bounded(radius, 'Основной радиус', .1, 10000);
    bounded(waviness, 'Амплитуда волнистости', 0, 1000);
    bounded(waves, 'Волн на основной шаг', .1, 40);
    bounded(phase, 'Начальная фаза', -360, 360);
    const count = 512;
    const samples = Array.from({ length: count }, (_, index) => {
      const t = index / count;
      const errors = [];
      for (let tooth = 0; t + tooth < ratio; tooth++) {
        errors.push(waviness * Math.sin(2 * Math.PI * waves * (t + tooth) + phase * degrees));
      }
      errors.sort((a, b) => a - b);
      let sum = 0;
      let engaged = 0;
      let approach = 0;
      for (const offset of errors) {
        if (engaged > 0 && approach <= offset) break;
        sum += offset;
        engaged++;
        approach = (force / stiffness + sum) / engaged;
      }
      return { t, approach, engaged };
    });
    const mean = samples.reduce((total, sample) => total + sample.approach, 0) / count;
    const values = samples.map(sample => sample.approach - mean);
    const swing = Math.max(...values) - Math.min(...values);
    const rms = Math.sqrt(values.reduce((sum, value) => sum + value ** 2, 0) / count);
    const harmonics = Array.from({ length: 20 }, (_, index) => {
      const order = index + 1;
      let real = 0;
      let imaginary = 0;
      for (let i = 0; i < count; i++) {
        const angle = 2 * Math.PI * order * i / count;
        real += values[i] * Math.cos(angle);
        imaginary += values[i] * Math.sin(angle);
      }
      return { order, amplitude: Math.hypot(real, imaginary) * 2 / count };
    });
    return { mean, swing, rms, swingArcsec: swing / (radius * 1000) * radianToArcsec, harmonics,
      samples: samples.map((sample, i) => ({ ...sample, error: values[i] })) };
  }

  const api = { planetary, bevel, gearSizing, bolt, rollerContact, meshError };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SoftneerMechanics = api;
})(globalThis);
