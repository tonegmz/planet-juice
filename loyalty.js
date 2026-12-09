// Planet Rewards on the website: once a phone number is typed into a field marked data-loyalty,
// show that number's points (like entering your phone at the Clover register) and what this order earns.
//   <input data-loyalty="#note-id" data-loyalty-amount="#element-showing-a-$-amount">
(function(){
  var timer = null, seq = 0;
  function amountOf(sel){
    var el = sel && document.querySelector(sel), m = el && /\$\s*([\d,]+(?:\.\d+)?)/.exec(el.textContent);
    return m ? parseFloat(m[1].replace(/,/g,"")) : 0;
  }
  function render(input,d){
    var note = document.querySelector(input.getAttribute("data-loyalty")); if(!note) return;
    var amt = amountOf(input.getAttribute("data-loyalty-amount")), earn = Math.floor(amt*(d.perDollar||1));
    var head = d.points ? d.points+" point"+(d.points===1?"":"s") : "your phone number is your account";
    var tail = d.rewardsAvailable
      ? "$"+d.rewardValue+" reward ready. Ask for it at the counter."
      : (d.points ? d.toNext+" more for $"+d.rewardValue+" off in store." : "Every "+d.rewardPoints+" points is $"+d.rewardValue+" off in store.");
    note.innerHTML = "";
    var b = document.createElement("b"); b.textContent = d.name+": "; note.appendChild(b);
    note.appendChild(document.createTextNode(head+". "+tail+(earn>0?" This order earns about "+earn+" points.":"")));
    note.hidden = false;
  }
  function lookup(input){
    var note = document.querySelector(input.getAttribute("data-loyalty")); if(!note) return;
    var phone = input.value, n = phone.replace(/\D/g,"").length;
    if(n<10){ note.hidden = true; return; }
    var mine = ++seq;
    fetch("/api/loyalty",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({phone:phone})})
      .then(function(r){ return r.ok ? r.json() : null })
      .then(function(d){ if(d && mine===seq) render(input,d); else if(mine===seq) note.hidden = true; })
      .catch(function(){ note.hidden = true; });
  }
  function schedule(e){
    var input = e.target.closest && e.target.closest("[data-loyalty]"); if(!input) return;
    clearTimeout(timer); timer = setTimeout(function(){ lookup(input) }, 450);
  }
  document.addEventListener("input",schedule);
  document.addEventListener("change",schedule);
  /* the amount changes when the plan does: refresh any open note */
  document.addEventListener("click",function(e){
    if(!e.target.closest("[data-pick],.seg button,#pb-groups")) return;
    var i = document.querySelector("[data-loyalty]"); if(i && i.value) { clearTimeout(timer); timer = setTimeout(function(){ lookup(i) }, 250); }
  });
})();
