// Meal-plan builder on meal-plans.html: pick exactly as many bowls and smoothies as the plan holds,
// then pay on Clover's payment page (via /api/plan-order, which sets the real price).
(function () {
  var form = document.getElementById("plan-form");
  var data = document.getElementById("plan-options");
  if (!form || !data) return;

  var $ = function (id) { return document.getElementById(id); };
  var groups = JSON.parse(data.textContent);
  var picks = []; // { group, name, qty, row, out, minus, plus }
  var msg = $("pb-msg");

  // First pickup day: plans need 48 hours' notice, so the list starts 48 hours from now (moved to the
  // next day if that moment is after closing) and runs for a week. The server enforces the same rule.
  function shopParts(date) {
    var p = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "numeric", hour12: false, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
    var g = function (t) { return (p.filter(function (x) { return x.type === t; })[0] || {}).value; };
    return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday")), min: (parseInt(g("hour"), 10) % 24) * 60 + parseInt(g("minute"), 10), key: g("year") + "-" + g("month") + "-" + g("day") };
  }
  var t0 = new Date(Date.now() + 48 * 3600000), s0 = shopParts(t0);
  if (s0.min >= HOURS[s0.day][1] * 60) { t0 = new Date(t0.getTime() + 86400000); s0 = shopParts(t0); }
  var firstDay = Date.UTC.apply(null, s0.key.split("-").map(function (n, i) { return i === 1 ? +n - 1 : +n; }));
  for (var d = 0; d < 8; d++) {
    var day = new Date(firstDay + d * 86400000);
    var opt = el("option", "", day.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }));
    opt.value = day.toISOString().slice(0, 10);
    $("pb-start").appendChild(opt);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  groups.forEach(function (g) {
    var box = el("div", "pb-group");
    box.appendChild(el("h3", "", g.label));
    var list = el("div", "pb-list");
    g.items.forEach(function (item) {
      var p = { group: g.label, name: item.name, qty: 0 };
      p.row = el("div", "pb-item");
      var info = el("div", "pb-info");
      if (item.img) {
        var im = el("img", "pb-img");
        im.src = item.img; im.alt = ""; im.width = 56; im.height = 56; im.loading = "lazy";
        info.appendChild(im);
      }
      var txt = el("div");
      txt.appendChild(el("b", "", item.name));
      if (item.desc) txt.appendChild(el("small", "", item.desc));
      if (item.stats) txt.appendChild(el("small", "pb-stats", item.stats));
      info.appendChild(txt);
      var step = el("div", "pb-step");
      p.minus = el("button", "", "−");
      p.out = el("output", "", "0");
      p.plus = el("button", "", "+");
      p.minus.type = p.plus.type = "button";
      p.minus.setAttribute("aria-label", "One less " + item.name + " (" + g.label + ")");
      p.plus.setAttribute("aria-label", "Add " + item.name + " (" + g.label + ")");
      p.minus.addEventListener("click", function () { if (p.qty > 0) p.qty--; update(); });
      p.plus.addEventListener("click", function () { if (total() < size()) p.qty++; update(); });
      step.appendChild(p.minus); step.appendChild(p.out); step.appendChild(p.plus);
      p.row.appendChild(info); p.row.appendChild(step);
      list.appendChild(p.row);
      picks.push(p);
    });
    box.appendChild(list);
    $("pb-groups").appendChild(box);
  });

  var chosenPlan = function () { return form.querySelector("input[name=plan]:checked"); };
  var size = function () { return +chosenPlan().getAttribute("data-bowls"); };
  var total = function () { return picks.reduce(function (a, p) { return a + p.qty; }, 0); };

  // Price comes from the plan card above, following its Weekly / Monthly switch.
  function price() {
    var card = document.querySelector('[data-pick="' + chosenPlan().value + '"]').closest(".tier");
    var on = document.querySelector(".seg button.on");
    var per = on && on.getAttribute("data-per") === "mo" ? "mo" : "wk";
    return { per: per, text: "$" + card.querySelector(".amt").getAttribute("data-" + per) + (per === "mo" ? " for four weeks" : " for one week") };
  }

  function update() {
    var n = total(), max = size(), cost = price();
    picks.forEach(function (p) {
      p.out.textContent = p.qty;
      p.row.classList.toggle("on", p.qty > 0);
      p.minus.disabled = p.qty === 0;
      p.plus.disabled = n >= max;
    });
    $("pb-count").textContent = n > max ? "Remove " + (n - max) + " to fit this plan" : n + " of " + max + " chosen for the week";
    $("pb-cost").textContent = chosenPlan().value + " · " + cost.text;
    msg.hidden = true;
  }

  function say(text) { msg.textContent = text; msg.hidden = false; }

  Array.prototype.forEach.call(form.querySelectorAll("input[name=plan]"), function (r) { r.addEventListener("change", update); });
  Array.prototype.forEach.call(document.querySelectorAll(".seg button"), function (b) { b.addEventListener("click", function () { setTimeout(update, 0); }); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-pick]"), function (a) {
    a.addEventListener("click", function () {
      form.querySelector('input[name=plan][value="' + a.getAttribute("data-pick") + '"]').checked = true;
      update();
    });
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var n = total(), max = size();
    if (n !== max) {
      var d = Math.abs(max - n);
      return say((n < max ? "Choose " + d + " more" : "Remove " + d) + " so your week has " + max + ".");
    }
    var name = form.elements.name.value.trim();
    if (!name) { form.elements.name.focus(); return say("Add your name."); }
    if (form.elements.phone.value.replace(/\D/g, "").length < 10) { form.elements.phone.focus(); return say("Add a phone number we can call."); }
    if (!form.elements.email.checkValidity()) { form.elements.email.focus(); return say("Check your email address, or leave it blank."); }

    var btn = form.querySelector("[type=submit]"), label = btn.textContent;
    var f = form.elements;
    var payload = {
      plan: chosenPlan().value, billing: price().per,
      choices: picks.filter(function (p) { return p.qty; }).map(function (p) { return { group: p.group, name: p.name, qty: p.qty }; }),
      name: name, phone: f.phone.value, email: f.email.value, notes: f.notes.value, referral: f.referral.value,
      size: f.size.value, start: f.start.value, pj_hp: f.pj_hp.value
    };
    btn.disabled = true; btn.textContent = "Opening payment\u2026";
    fetch("/api/plan-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok || !res.d.url) return fail(res.d.error);
        try { sessionStorage.setItem("pj-name", name.split(/\s+/)[0]); } catch (err) {}
        window.location.href = res.d.url;
      })
      .catch(function () { fail(); });

    function fail(text) {
      btn.disabled = false; btn.textContent = label;
      say(text || "We couldn't start payment just now. Please try again.");
    }
  });
  // Coming back with the browser's Back button must not leave the pay button stuck.
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    var btn = form.querySelector("[type=submit]");
    btn.disabled = false; btn.textContent = "Pay online";
  });

  update();
})();
