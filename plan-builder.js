// Meal-plan builder on meal-plans.html: pick exactly as many bowls and smoothies as the plan holds,
// then send the choices to Netlify Forms ("plan-request"). No payment is taken here.
(function () {
  var form = document.getElementById("plan-form");
  var data = document.getElementById("plan-options");
  if (!form || !data) return;

  var $ = function (id) { return document.getElementById(id); };
  var groups = JSON.parse(data.textContent);
  var picks = []; // { group, name, qty, row, out, minus, plus }
  var msg = $("pb-msg");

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
      var info = el("div");
      info.appendChild(el("b", "", item.name));
      if (item.desc) info.appendChild(el("small", "", item.desc));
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
    return { billing: per === "mo" ? "Monthly" : "Weekly", text: "$" + card.querySelector(".amt").getAttribute("data-" + per) + (per === "mo" ? " / month" : " / week") };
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
    $("pb-billing").value = cost.billing;
    $("pb-price").value = cost.text;
    $("pb-choices").value = picks.filter(function (p) { return p.qty; })
      .map(function (p) { return p.qty + " x " + p.name + " (" + p.group + ")"; }).join("; ");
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
    btn.disabled = true; btn.textContent = "Sending…";
    fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(new FormData(form)).toString() })
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        form.reset();
        picks.forEach(function (p) { p.qty = 0; });
        update();
        say("Thank you, " + name.split(/\s+/)[0] + ". We have your plan choices and will call to confirm.");
      })
      .catch(function () { say("We couldn't send that just now. Please call us at (734) 444-2819 or try again."); })
      .then(function () { btn.disabled = false; btn.textContent = label; });
  });

  update();
})();
