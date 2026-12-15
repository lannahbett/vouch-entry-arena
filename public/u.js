/* Merry Shipmas web visitor counter loader for Vouch (vouch-a1105d) */
(function () {
  if (typeof document === "undefined" || window.__vouchMsTrackerLoaded) return;
  window.__vouchMsTrackerLoaded = true;
  var s = document.createElement("script");
  s.src = "https://app.merryshipmas.com/u.js?p=vouch-a1105d";
  s.async = true;
  (document.head || document.documentElement).appendChild(s);
})();
