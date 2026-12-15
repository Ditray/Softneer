(function (root) {
  'use strict';
  // A study changes one scalar at a time. Nested rows are copied on write.
  function parameters(tool, input) {
    const list = [];
    function add(field, value, row) {
      if (field.options || field.multiline || !Number.isFinite(value)) return;
      const title = row == null ? field.label : 'Строка ' + (row + 1) + ' · ' + field.label;
      list.push({key: field.key, value, row, label: title + (field.unit ? ', ' + field.unit : '')});
    }
    for (const f of tool.fields) add(f, input[f.key]);
    input.rows?.forEach((row, i) => tool.rows.fields.forEach(f => add(f, row[f.key], i)));
    return list;
  }
  function change(input, p, x) {
    if (p.row == null) return {...input, [p.key]: x};
    const rows = input.rows.slice();
    rows[p.row] = {...rows[p.row], [p.key]: x};
    return {...input, rows};
  }
  function series({start, end, count, integer}) {
    if (![start, end].every(Number.isFinite) || !(end > start) || !Number.isFinite(end - start))
      throw new RangeError('Конец диапазона должен быть больше начала.');
    if (!Number.isInteger(count) || count < 2 || count > 101)
      throw new RangeError('Введите целое число точек от 2 до 101.');
    if (integer && (![start,end].every(Number.isSafeInteger) || end - start < count - 1))
      throw new RangeError('Задайте целые границы и уменьшите число точек до числа целых значений.');
    return Array.from({length: count}, (_, i) => {
      const x = i === count - 1 ? end : start + (end - start) * (i / (count - 1));
      return integer ? Math.round(x) : x;
    });
  }
  function point(tool, input, p, x, metric) {
    try {
      const r = tool.calc(change(input,p,x));
      const item = tool.metrics(r).find(m => m.label === metric.label && (m.unit || '') === (metric.unit || ''));
      if (!Number.isFinite(item?.value)) throw new RangeError('Для точки отсутствует численный результат.');
      return {x, y:item.value, note:(r.warnings || []).join(' ')};
    } catch (e) { return {x, y:null, note:e.message || 'Ошибка расчёта'}; }
  }
  function csv(rows, x, y) {
    const cell = v => {
      if (typeof v === 'number') return String(v).replace('.', ',');
      const s=String(v ?? '');
      return '"' + (/^\s*[=@+\-]/.test(s) ? "'" : '') + s.replaceAll('"','""') + '"';
    };
    return '\ufeff' + [[x, y, 'Примечание'], ...rows.map(r => [r.x, r.y, r.note])]
      .map(row => row.map(cell).join(';')).join('\r\n')+'\r\n';
  }
  const api = {parameters, change, series, point, csv};
  if (typeof module === 'object') module.exports = api;
  else root.SoftneerStudy = api;
})(globalThis);
