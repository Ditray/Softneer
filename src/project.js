(function(root){
  'use strict';
  const spectrum=typeof module==='object'?require('./spectrum'):root.SoftneerSpectrum;
  function defaultInput(tool) {
    const data = Object.fromEntries(tool.fields.map(item => [item.key, item.value]));
    if (tool.rows) data.rows = tool.rows.defaults.map(row => ({ ...row }));
    return data;
  }

  function validRowCount(data, definition) {
    if (!Array.isArray(data) || !data.every(row => row && typeof row === 'object' && !Array.isArray(row))) return false;
    if (definition.fixed) return data.length === definition.defaults.length;
    return data.length >= (definition.min ?? 1) && data.length <= (definition.max ?? 24);
  }

  function parseField(value, def) {
    if (def.multiline) return String(value ?? '');
    if (def.options) return def.options.find(([option]) => String(option) === String(value))?.[0];
    const str = String(value ?? '').trim().replace(/\s/g, '').replace(',', '.').replace('−', '-');
    if (!str || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(str)) return NaN;
    return Number(str);
  }

  function parseDraft(tool,raw,id) {
    const input=Object.fromEntries(tool.fields.filter(def=>!def.mode||def.mode===raw[def.modeKey||'mode'])
      .map(def=>[def.key,parseField(raw[def.key],def)]));
    if(tool.rows) input.rows=raw.rows.map(row=>Object.fromEntries(tool.rows.fields.map(def=>[def.key,parseField(row[def.key],def)])));
    if(id==='motion') input.theta=raw.theta??45;
    if(id==='pump' && input.system==='network' && raw.linkedNetwork) input.network=raw.linkedNetwork;
    return input;
  }

  function projectFields(definitions, data, defaults, context) {
    return Object.fromEntries(definitions.map(def => {
      if (!Object.hasOwn(data,def.key))return [def.key,defaults[def.key]];
      const raw = data[def.key];
      const allowed = (typeof raw === 'string' && raw.length <= (def.multiline ? spectrum.maxTextLength : 120)) || Number.isFinite(raw);
      if(!allowed || (def.options && !def.options.some(([key])=>String(key)===String(raw)))) {
        throw new Error(context+' · недопустимое значение «'+def.label+'». Проект не изменён.');
      }
      return [def.key,raw];
    }));
  }


  // Read every compatible section before changing project storage.
  function decode(data,tools){
    if (!data || Array.isArray(data.calculations) || data.format !== 'softneer-project' || data.version !== 1 || !data.calculations || typeof data.calculations !== 'object') {
      throw new Error('Выберите файл расчётов Softneer формата 1.');
    }
    const sanitize=(id,tool,source)=>{
      if (source===undefined) return null;
      if (!source || typeof source!=='object' || Array.isArray(source))
        throw new Error('В разделе «'+tool.name+'» некорректные данные. Проект не изменён.');
      const defaults = defaultInput(tool);
      const draft = projectFields(tool.fields, source, defaults, tool.name);
      if(id==='motion' && Number.isFinite(source.theta) && source.theta>=0 && source.theta<=360) draft.theta=source.theta;
      if (tool.rows && source.rows!==undefined && !validRowCount(source.rows,tool.rows))
        throw new Error('В разделе «'+tool.name+'» некорректная таблица. Проект не изменён.');
      if (tool.rows) draft.rows = validRowCount(source.rows, tool.rows)
        ? source.rows.map((row, i) => projectFields(tool.rows.fields, row, defaults.rows[i] || defaults.rows[0],tool.name+' · строка '+(i+1)))
        : defaults.rows;
      if (id === 'pump' && source.linkedNetwork && validRowCount(source.linkedNetwork.rows, tools.pipeline.rows)) {
        const network = source.linkedNetwork;
        const rows = network.rows.map(row => Object.fromEntries(tools.pipeline.rows.fields.map(def => [def.key, parseField(row[def.key], def)])));
        const viscosity = parseField(network.viscosity, { key: 'viscosity' });
        if (Number.isFinite(viscosity) && rows.every(row => Object.values(row).every(Number.isFinite))) draft.linkedNetwork = { rows, viscosity };
      }
      return draft;
    };
    const drafts=Object.entries(tools).flatMap(([id,tool])=>{
      const draft=sanitize(id,tool,data.calculations[id]);
      if(!draft)return [];
      const list=data.variants?.[id];
      const saved=Array.isArray(list)?list.slice(0,6).flatMap(v=>{
        const cleaned=sanitize(id,tool,v?.data);
        return cleaned && typeof v.name==='string' ? [{name:v.name.slice(0,60),data:cleaned}] : [];
      }):[];
      return [[id,draft,saved]];
    });
    if (!drafts.length) throw new Error('В файле нет поддерживаемых модулей расчёта.');
    return drafts;
  }
  const api={decode,parseField,parseDraft,defaultInput,validRowCount};
  if(typeof module==='object')module.exports=api;
  else root.SoftneerProject=api;
})(globalThis);
