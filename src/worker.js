'use strict';
importScripts('engine.js', 'hydro.js', 'drivetrain.js', 'mechanics.js', 'spectrum.js',
  'cad.js', 'content.js', 'advanced.js', 'transmission-tools.js', 'models.js',
  'machine.js', 'special.js', 'joint.js', 'assembly.js', 'circuit.js', 'registry.js', 'study.js');
self.onmessage = ({data: {id, input, parameter, metric, values}}) => {
  const tool = self.SoftneerTools[id];
  for (const x of values) self.postMessage(self.SoftneerStudy.point(tool,input,parameter,x,metric));
};
