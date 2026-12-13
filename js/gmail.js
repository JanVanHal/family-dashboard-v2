/* Local-only stub for Mail (Gmail API disabled in local browser mode). */
const GMAIL = (function () {
  return {
    bind: function () {},
    load: function () { return Promise.resolve(); },
    paintHome: function () {},
    showCached: function () {},
    clear: function () {}
  };
})();
