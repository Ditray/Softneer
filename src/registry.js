// The same modules run in the interactive form and in a background study.
(function (root) {
  'use strict';
  root.SoftneerTools = Object.freeze({
    ...root.SoftneerContent.tools, ...root.SoftneerAdvanced.tools,
    ...root.SoftneerTransmission, ...root.SoftneerMachine, ...root.SoftneerSpecial,
    ...root.SoftneerJoint, ...root.SoftneerAssembly, ...root.SoftneerCircuit
  });
})(globalThis);
