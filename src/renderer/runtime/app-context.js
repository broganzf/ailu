// Explicit shared runtime context for Ailu renderer ES modules.
// Holds cross-module state/DOM/service bindings (app.vars) and registered
// cross-module actions (app.fn) so every feature remains a true ES module
// with strict ESLint no-undef checking.
export const app = {
  fn: Object.create(null),
  vars: Object.create(null)
};
