// Referral codes. A link like /meal-plans.html?ref=MARWAN fills the code into every sign-up form,
// and it is sent with the form so you can see who signed up through it. Codes give no discount.
(function () {
  var CODES = ["MARWAN"];
  var KEY = "pj-ref";
  var clean = function (v) { return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20); };

  var saved = "";
  try {
    var fromLink = clean(new URLSearchParams(location.search).get("ref"));
    if (CODES.indexOf(fromLink) > -1) localStorage.setItem(KEY, fromLink);
    saved = clean(localStorage.getItem(KEY));
  } catch (e) { /* storage blocked: the code can still be typed */ }

  Array.prototype.forEach.call(document.querySelectorAll("input[name=referral]"), function (input) {
    var note = input.parentNode.querySelector(".ref-note");
    function show() {
      var v = clean(input.value);
      if (!note) return;
      note.hidden = !v;
      note.textContent = CODES.indexOf(v) > -1 ? "Referral code " + v + " added." : "We don't recognize that code. Check the spelling.";
    }
    function tidy() { input.value = clean(input.value); show(); }
    if (saved) { input.defaultValue = saved; show(); } // defaultValue survives form.reset()
    input.addEventListener("change", tidy);
    if (input.form) input.form.addEventListener("reset", function () { setTimeout(show, 0); });
  });
})();
