/* Local-only profile stub (no Google OAuth required). */
const AUTH = (function () {
  const DEFAULT_PROFILE = { email: "jan@family.local", name: "Family" };
  let onChange = function () {};

  return {
    missingConfig: function () { return []; },
    init: function () {
      onChange();
      return Promise.resolve();
    },
    signIn: function () {
      onChange();
      return Promise.resolve(DEFAULT_PROFILE);
    },
    signOut: function () {},
    getToken: function () { return "local"; },
    getProfile: function () { return DEFAULT_PROFILE; },
    subscribe: function (fn) { onChange = fn; }
  };
})();
