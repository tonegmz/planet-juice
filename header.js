// Behaviour of the top bar, header and footer, shared by every page.
(function () {
  /* hours come from data/site.json: npm run build */
  /* BEGIN GENERATED:hours */
  var TZ = "America/Detroit";
  var HOURS = {0:[10,19],1:[9,22],2:[9,22],3:[9,22],4:[9,22],5:[9,22],6:[9,21]};
/* END GENERATED:hours */

  var $ = function (s, r) { return (r || document).querySelector(s) };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)) };

  var yr = $("#yr");
  if (yr) yr.textContent = new Date().getFullYear();

  /* open status in the top bar, on the shop's clock */
  function fmt(h) { var ap = h >= 12 ? "pm" : "am"; var x = h % 12 || 12; return x + ap }
  try {
    var parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
    var get = function (t) { return (parts.filter(function (p) { return p.type === t })[0] || {}).value };
    var day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
    var hr = parseInt(get("hour"), 10) % 24 + parseInt(get("minute"), 10) / 60;
    var h = HOURS[day], txt;
    if (hr >= h[0] && hr < h[1]) txt = "Open now until " + fmt(h[1]);
    else if (hr < h[0]) txt = "Opens today at " + fmt(h[0]);
    else txt = "Closed now · Opens " + fmt(HOURS[(day + 1) % 7][0]) + " tomorrow";
    $("#open-status").textContent = txt;
  } catch (e) {}

  /* rotating top banner */
  (function(){
    var bar=$("#topbar"), msgs=$$("#topbar .tb-msg"), i=0, t=null;
    if(!bar||msgs.length<2||(window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches)) return;
    bar.classList.add("rot");
    function show(n){
      msgs[i].classList.remove("on"); msgs[i].setAttribute("aria-hidden","true");
      $$("a",msgs[i]).forEach(function(a){a.tabIndex=-1});
      i=n; msgs[i].classList.add("on"); msgs[i].removeAttribute("aria-hidden");
      $$("a",msgs[i]).forEach(function(a){a.removeAttribute("tabindex")});
    }
    function start(){ stop(); t=setInterval(function(){show((i+1)%msgs.length)},4500) }
    function stop(){ if(t){clearInterval(t);t=null} }
    bar.addEventListener("mouseenter",stop); bar.addEventListener("mouseleave",start);
    bar.addEventListener("focusin",stop); bar.addEventListener("focusout",start);
    document.addEventListener("visibilitychange",function(){document.hidden?stop():start()});
    start();
  })();

  /* phone menu */
  var mt = $("#menu-toggle"), mn = $("#mobile-nav");
  if (!mt || !mn) return;
  function setMenu(open) {
    mn.hidden = !open;
    mt.setAttribute("aria-expanded", String(open));
    mt.innerHTML = '<svg class="ico"><use href="#i-' + (open ? "x" : "menu") + '"/></svg>';
  }
  mt.addEventListener("click", function () { setMenu(mn.hidden) });
  $$("#mobile-nav a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false) }) });
})();
