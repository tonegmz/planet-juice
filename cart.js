// Ordering shared by the home page, menu and build-your-own page: item options, cart and pickup checkout.
// Needs menu-data.js first, and the cart drawer markup (written in index.html, copied by npm run build).
var PJ = (function(){
  var $ = function(s,r){return (r||document).querySelector(s)};
  var $$ = function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
  var money = function(n){return "$"+n.toFixed(2)};
  var esc = function(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};

  function find(id){ return PRODUCTS.concat([BYO.item]).filter(function(p){return p.id===id})[0] }
  $$(".js-doordash").forEach(function(a){a.href = DOORDASH_URL});

  /* customizing: milk, add-ons, parfait fruit. Choice ids look like "milk:almond"; the server prices them again. */
  function optsHtml(p){
    if(!p.g) return "";
    /* a "choose N" group has defaults, so show them on the closed row */
    var picks = [];
    p.g.forEach(function(g){ var G = OPTIONS[g]; if(G.type==="pick") G.choices.forEach(function(c){ if((G.def||[]).indexOf(c[0])>-1) picks.push(c[1]) }) });
    return '<details class="opt-box"><summary>Customize<span class="opt-sum">'+esc(picks.join(", "))+'</span></summary><div class="opt-pop">'+p.g.map(function(g){
      var G = OPTIONS[g], note = G.type==="many" ? ' <span>· up to '+G.max+', '+money(G.choices[0][2])+' each</span>' : '';
      return '<div class="opt-g" data-g="'+g+'" data-t="'+G.type+'"><h4>'+esc(G.label)+note+'</h4><div class="opt-row">'+G.choices.map(function(c,i){
        var on = G.type==="one" ? i===0 : (G.def||[]).indexOf(c[0])>-1;
        return '<button class="oc" type="button" data-c="'+c[0]+'" data-p="'+c[2]+'" data-n="'+esc(c[1])+'" aria-pressed="'+on+'">'+esc(c[1])+(c[2]&&G.type==="one"?' <small>+'+money(c[2])+'</small>':'')+'</button>';
      }).join("")+'</div></div>';
    }).join("")+(p.g.indexOf("parfait-fruit")>-1?'<p class="opt-link">Want it your way? <a class="u" href="build-your-own-acai-bowl.html#build">Build your own açaí bowl →</a></p>':'')+'</div></details>';
  }
  /* what is selected on a card: ids to send, names to show, extra dollars */
  function readOpts(box){
    var r = {ids:[],names:[],extra:0,ok:true};
    $$(".opt-g",box).forEach(function(g){
      var t=g.dataset.t, on=$$(".oc[aria-pressed=true]",g);
      if(t==="pick" && on.length!==OPTIONS[g.dataset.g].count) r.ok=false;
      on.forEach(function(b){
        var plain = t==="one" && +b.dataset.p===0;
        if(plain) return;
        r.ids.push(g.dataset.g+":"+b.dataset.c); r.names.push(b.dataset.n); r.extra += +b.dataset.p;
      });
    });
    r.extra = Math.round(r.extra*100)/100; return r;
  }
  /* validates saved/default choices against the menu; fills the default fruit pair */
  function optInfo(p, ids){
    var picked = {}, r = {ids:[],names:[],extra:0};
    for(var k=0;k<(ids||[]).length;k++){
      var pr = String(ids[k]).split(":"), G = OPTIONS[pr[0]];
      if(!G || !p.g || p.g.indexOf(pr[0])<0) return null;
      var c = G.choices.filter(function(x){return x[0]===pr[1]})[0]; if(!c) return null;
      (picked[pr[0]] = picked[pr[0]] || []).push(c);
    }
    var bad=false;
    (p.g||[]).forEach(function(g){
      var G = OPTIONS[g], list = picked[g] || [];
      if(G.type==="pick" && !list.length) list = G.choices.filter(function(x){return (G.def||[]).indexOf(x[0])>-1});
      if(G.type==="pick" && list.length!==G.count) bad=true;
      if(G.type==="one" && list.length>1) bad=true;
      list.forEach(function(c,n){ if(G.type==="one" && !c[2]) return; r.ids.push(g+":"+c[0]); r.names.push(c[1]); if(!(n < (G.free||0))) r.extra += c[2]; });
    });
    if(bad) return null; r.extra = Math.round(r.extra*100)/100; return r;
  }
  /* show the right price and summary on a card after a size or option change */
  function refreshCard(box,p){
    var i = +$(".size[aria-pressed=true]",box).dataset.i, o = readOpts(box);
    $(".prod-foot .price",box).textContent = money(p.sizes[i][1]+o.extra);
    var sum = $(".opt-sum",box); if(sum) sum.textContent = !o.names.length ? "" : $(".opt-g[data-t=pick]",box) ? o.names.join(", ") : o.names.length+" selected";
  }
  /* size buttons, options, price and Add button for one item */
  function controls(p){
    /* one "Regular" size needs no size button: the price is already beside Add */
    var one = p.sizes.length===1 && p.sizes[0][0]==="Regular";
    return '<div class="sizes'+(one?' one':'')+'" role="group" aria-label="Size">'+
      p.sizes.map(function(s,i){return '<button class="size" type="button" aria-pressed="'+(i===0)+'" data-i="'+i+'">'+s[0]+'<span class="size-p"> · '+money(s[1])+'</span></button>'}).join("")+
      '</div>'+optsHtml(p)+'<div class="prod-foot"><b class="price">'+money(p.sizes[0][1])+'</b><button class="btn btn-purple add" type="button"><svg class="ico"><use href="#i-plus"/></svg>Add</button></div>';
  }

  /* wires up every card with controls() inside the container; each card carries data-id */
  function bind(container){ container.addEventListener("click",function(e){
    var card = e.target.closest("[data-id]"); if(!card) return;
    var p = find(card.dataset.id); if(!p) return;
    var sz = e.target.closest(".size");
    if(sz){ $$(".size",card).forEach(function(b){b.setAttribute("aria-pressed",String(b===sz))}); refreshCard(card,p); return; }
    var oc = e.target.closest(".oc");
    if(oc){
      var grp = oc.closest(".opt-g"), G = OPTIONS[grp.dataset.g], on = oc.getAttribute("aria-pressed")==="true";
      if(G.type==="one"){ $$(".oc",grp).forEach(function(b){b.setAttribute("aria-pressed",String(b===oc))}); }
      else if(on){ oc.setAttribute("aria-pressed","false"); }
      else {
        var now = $$(".oc[aria-pressed=true]",grp);
        if(G.type==="pick" && now.length>=G.count) now[0].setAttribute("aria-pressed","false"); // swap out the oldest pick
        if(G.type==="many" && now.length>=G.max) return toast("Up to "+G.max+" add-ons per drink");
        oc.setAttribute("aria-pressed","true");
      }
      refreshCard(card,p); return;
    }
    var add = e.target.closest(".add");
    if(add){
      var i = +$(".size[aria-pressed=true]",card).dataset.i, o = readOpts(card);
      if(!o.ok) return toast("Choose "+OPTIONS["parfait-fruit"].count+" fruits");
      addToCart(p,i,o);
      add.classList.add("added"); add.innerHTML='<svg class="ico"><use href="#i-check"/></svg>Added';
      setTimeout(function(){add.classList.remove("added"); add.innerHTML='<svg class="ico"><use href="#i-plus"/></svg>Add'},1200);
    }
  }); }

  /* an options panel closes on an outside tap, on Escape, or when another one opens */
  function closeOpts(except){ $$(".opt-box[open]").forEach(function(d){ if(d!==except) d.open = false }) }
  document.addEventListener("click",function(e){ closeOpts(e.target.closest(".opt-box")) });
  document.addEventListener("keydown",function(e){ if(e.key==="Escape"){ var d=$(".opt-box[open]"); if(d){ d.open=false; $("summary",d).focus() } } });
  /* cart, kept in this browser so it follows the customer from page to page */
  var cart = [], editing = null, ADDONS = ["boost","preworkout"];
  function load(){
  editing = null;
  try{ cart = JSON.parse(localStorage.getItem("pj-cart")||"[]") || [] }catch(e){ cart = [] }
  cart = cart.map(function(l){
    var id = ALIASES[l.id] || String(l.id||""), p = find(id);
    if(!p) return null;
    var i = +String(l.key||"").split("|")[1] || 0, sz = p.sizes && p.sizes[i];
    if(!sz) return null;
    var o = optInfo(p, l.opts); if(!o) return null;
    l.id = id; l.opts = o.ids; l.optNames = o.names; l.key = id+"|"+i+(o.ids.length?"|"+o.ids.join(","):""); l.name = p.name; l.img = p.img; l.size = sz[0]; l.price = sz[1]+o.extra; return l;
  }).filter(Boolean);
  }
  load();
  function save(){ try{ localStorage.setItem("pj-cart",JSON.stringify(cart)) }catch(e){} }
  function addToCart(p,i,o){
    o = o || optInfo(p,[]) || {ids:[],names:[],extra:0};
    var key = p.id+"|"+i+(o.ids.length?"|"+o.ids.join(","):""), line = cart.filter(function(l){return l.key===key})[0];
    if(line) line.qty++; else cart.push({key:key,id:p.id,name:p.name,size:p.sizes[i][0],price:p.sizes[i][1]+o.extra,opts:o.ids,optNames:o.names,img:p.img,qty:1});
    save(); renderCart(); toast(p.name+" ("+p.sizes[i][0]+") added to cart");
  }
  function renderCart(){
    var n = cart.reduce(function(a,l){return a+l.qty},0), sub = cart.reduce(function(a,l){return a+l.qty*l.price},0);
    var cc=$("#cart-count"); if(String(n)!==cc.textContent && n>0){cc.classList.remove("bump"); void cc.offsetWidth; cc.classList.add("bump");}
    cc.textContent = n; cc.dataset.n = n; if($("#cart-count-2")) $("#cart-count-2").textContent = n;
    $("#subtotal").textContent = money(sub);
    $("#cart-items").innerHTML = cart.length ? cart.map(function(l,n){
      var p = find(l.id), more = "";
      if(takesAddons(p)){
        more = l===editing ? addonEditor(p,l)
          : '<button class="line-more" type="button" data-edit>'+(hasAddons(l)?'Change add-ons':'+ Add boosts or pre-workout')+'</button>';
      }
      return '<div class="line" data-n="'+n+'"><img src="'+l.img+'" alt=""><div><b>'+esc(l.name)+'</b><small>'+l.size+' · '+money(l.price)+'</small>'+(l.optNames&&l.optNames.length?'<small class="line-opts">+ '+esc(l.optNames.join(", "))+'</small>':'')+'<div class="qty"><button type="button" data-d="-1" aria-label="Remove one">−</button><span>'+l.qty+'</span><button type="button" data-d="1" aria-label="Add one">+</button></div></div><span class="line-price">'+money(l.qty*l.price)+'</span>'+more+'</div>';
    }).join("") : '<p class="cart-empty">Your cart is empty. Add something from the menu to get started.</p>';
  }

  /* add-ons chosen or changed in the cart, for the drinks the menu allows them on */
  function takesAddons(p){ return !!(p && p.g && ADDONS.some(function(g){return p.g.indexOf(g)>-1})) }
  function hasAddons(l){ return (l.opts||[]).some(function(id){return ADDONS.indexOf(id.split(":")[0])>-1}) }
  function addonEditor(p,l){
    return '<div class="line-edit">'+ADDONS.filter(function(g){return p.g.indexOf(g)>-1}).map(function(g){
      var G = OPTIONS[g], note = G.type==="many" ? ' <span>· up to '+G.max+', '+money(G.choices[0][2])+' each</span>' : '';
      var chosen = (l.opts||[]).filter(function(id){return id.split(":")[0]===g});
      return '<div class="opt-g" data-g="'+g+'"><h4>'+esc(G.label)+note+'</h4><div class="opt-row">'+G.choices.map(function(c){
        var on = chosen.indexOf(g+":"+c[0])>-1 || (G.type==="one" && !c[2] && !chosen.length);
        return '<button class="oc" type="button" data-c="'+c[0]+'" aria-pressed="'+on+'">'+esc(c[1])+(c[2]&&G.type==="one"?' <small>+'+money(c[2])+'</small>':'')+'</button>';
      }).join("")+'</div></div>';
    }).join("")+(l.qty>1?'<p class="line-note">These apply to all '+l.qty+'.</p>':'')+'<button class="btn btn-purple" type="button" data-done>Done</button></div>';
  }
  function keyOf(l){ var i = String(l.key).split("|")[1] || 0; return l.id+"|"+i+(l.opts.length?"|"+l.opts.join(","):"") }
  function toggleAddon(l,gid,cid){
    var p = find(l.id), G = OPTIONS[gid], id = gid+":"+cid;
    var mine = l.opts.filter(function(x){return x.split(":")[0]===gid}), on = mine.indexOf(id)>-1;
    if(G.type==="one") mine = [id];
    else if(on) mine = mine.filter(function(x){return x!==id});
    else if(G.max && mine.length>=G.max) return toast("Up to "+G.max+" add-ons per drink");
    else mine = mine.concat(id);
    /* menu order, so the same choices always make the same cart line */
    mine = G.choices.map(function(c){return gid+":"+c[0]}).filter(function(x){return mine.indexOf(x)>-1});
    var i = +String(l.key).split("|")[1] || 0;
    var o = optInfo(p, l.opts.filter(function(x){return x.split(":")[0]!==gid}).concat(mine)); if(!o) return;
    l.opts = o.ids; l.optNames = o.names; l.price = p.sizes[i][1]+o.extra; l.key = keyOf(l);
    save(); renderCart();
  }
  /* closing the choices also joins lines that have become identical */
  function finishEditing(){
    editing = null;
    var seen = {};
    cart = cart.filter(function(l){ if(seen[l.key]){ seen[l.key].qty += l.qty; return false } seen[l.key] = l; return true });
    save(); renderCart();
  }
  $("#cart-items").addEventListener("click",function(e){
    var row = e.target.closest(".line"); if(!row) return;
    var l = cart[+row.dataset.n], box = $("#cart-items"), top = box.scrollTop;
    var qty = e.target.closest("button[data-d]"), oc = e.target.closest(".oc");
    if(qty){ l.qty += +qty.dataset.d; cart = cart.filter(function(x){return x.qty>0}); if(l===editing && l.qty<1) editing = null; save(); renderCart(); }
    else if(e.target.closest("[data-edit]")){ finishEditing(); editing = cart.filter(function(x){return x.key===l.key})[0]; renderCart(); }
    else if(oc){
      var gid = oc.closest(".opt-g").dataset.g, cid = oc.dataset.c;
      toggleAddon(l,gid,cid);
      var again = $('.opt-g[data-g="'+gid+'"] .oc[data-c="'+cid+'"]',box); if(again) again.focus({preventScroll:true});
    }
    else if(e.target.closest("[data-done]")) finishEditing();
    else return;
    e.stopPropagation(); box.scrollTop = top;
  });
  /* "add to my drink" buttons beside the add-on descriptions */
  function addToDrink(btn){
    var drinks = cart.filter(function(l){return takesAddons(find(l.id))});
    if(!drinks.length){
      var chip = $('#chips [data-cat="Smoothies"]'); if(chip) chip.click();
      var to = $("#smoothies") || $("#menu"); if(to) to.scrollIntoView({behavior:"smooth"});
      return toast("Add a smoothie, shake, refresher or shot first");
    }
    finishEditing();
    editing = drinks[drinks.length-1];
    coShow("cart"); renderCart(); openCart({currentTarget:btn});
    var row = $(".line-edit",drawer); if(row) row.parentNode.scrollIntoView({block:"nearest"});
  }
  $$("[data-addons]").forEach(function(b){ b.addEventListener("click",function(){ addToDrink(b) }) });
  var drawer=$("#drawer"), scrim=$("#scrim");
  var cartOpener=null;
  function openCart(e){cartOpener=(e&&e.currentTarget)||document.activeElement;drawer.classList.add("open");scrim.classList.add("open");drawer.setAttribute("aria-hidden","false");$("#cart-close").focus()}
  function closeCart(){drawer.classList.remove("open");scrim.classList.remove("open");drawer.setAttribute("aria-hidden","true");if(cartOpener&&cartOpener.focus)cartOpener.focus()}
  $$("#cart-open,#cart-open-2").forEach(function(b){ b.addEventListener("click",openCart) });
  $("#cart-close").addEventListener("click",closeCart); scrim.addEventListener("click",closeCart);
  document.addEventListener("keydown",function(e){
    if(!drawer.classList.contains("open")) return;
    if(e.key==="Escape"){closeCart();return}
    if(e.key!=="Tab") return;
    var f=$$("a[href],button:not([disabled])",drawer); if(!f.length) return;
    var first=f[0], last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  });
  $$("[data-quick-add]").forEach(function(b){b.addEventListener("click",function(){var p=PRODUCTS.filter(function(x){return x.id===b.dataset.quickAdd})[0]; addToCart(p,0)})});
  renderCart();

  /* coming back with the Back button, or changing the cart in another tab */
  window.addEventListener("pageshow",function(e){ if(e.persisted){ load(); renderCart() } });
  window.addEventListener("storage",function(e){ if(e.key==="pj-cart"){ load(); renderCart() } });

  /* checkout: pickup orders go to /api/order, which puts them in Clover */
  var co=$("#checkout"), coDone=$("#co-done"), coFoot=$("#cart-foot"), coMsg=$("#co-msg"), coMode="online";
  function pad(n){return (n<10?"0":"")+n}
  function tlabel(m){var h=Math.floor(m/60);return (h%12||12)+":"+pad(m%60)+" "+(h>=12?"pm":"am")}
  function shopClock(){
    var parts = new Intl.DateTimeFormat("en-US",{timeZone:TZ,weekday:"short",hour:"numeric",minute:"numeric",hour12:false}).formatToParts(new Date());
    var g = function(t){return (parts.filter(function(p){return p.type===t})[0]||{}).value};
    return {day:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(g("weekday")), min:(parseInt(g("hour"),10)%24)*60+parseInt(g("minute"),10)};
  }
  /* mirrors the server rules: orders open an hour before opening, last order 15 min before close */
  function pickupOptions(){
    var c=shopClock(), h=HOURS[c.day], open=h[0]*60, last=h[1]*60-15, opts=[];
    if(c.min<open-60 || c.min>=last) return [];
    if(c.min>=open) opts.push(["ASAP","As soon as possible"]);
    for(var t=Math.max(open,Math.ceil((c.min+15)/15)*15); t<=last; t+=15) opts.push([pad(Math.floor(t/60))+":"+pad(t%60),tlabel(t)]);
    return opts;
  }
  function coShow(view){
    $("#cart-items").hidden = view!=="cart"; coFoot.hidden = view!=="cart";
    co.hidden = view!=="form"; coDone.hidden = view!=="done";
  }
  function coMessage(text,ok){ coMsg.textContent=text; coMsg.className="co-msg"+(ok?" co-ok":""); coMsg.hidden=!text }
  $("#co-start").addEventListener("click",function(){
    if(!cart.length) return toast("Your cart is empty");
    finishEditing();
    var opts=pickupOptions(), sel=$("#co-pickup");
    sel.innerHTML = opts.map(function(o){return '<option value="'+o[0]+'">'+o[1]+'</option>'}).join("");
    $("#co-subtotal").textContent = $("#subtotal").textContent;
    var closed = !opts.length;
    $$("button[type=submit]",co).forEach(function(b){b.disabled=closed});
    coMessage(closed ? "Online ordering is closed right now. Please come by during store hours or call (734) 444-2819." : "");
    coShow("form"); $("#co-name").focus();
  });
  $("#co-back").addEventListener("click",function(){ coShow("cart") });
  /* pickup goes through Clover; DoorDash only appears for delivery */
  var NOTES_F = {
    pickup:'Pay securely online with Clover, then pick up at the counter. Questions? Call <a class="u" href="tel:+17344442819">(734) 444-2819</a>.',
    delivery:'Delivery is handled by DoorDash. You\'ll pick your items again on their page, and DoorDash adds its own delivery fees.'
  };
  $$(".fulfil .chip").forEach(function(b){b.addEventListener("click",function(){
    var f=b.dataset.f;
    $$(".fulfil .chip").forEach(function(x){x.setAttribute("aria-pressed",String(x===b))});
    $("#co-start").hidden = f!=="pickup"; $("#dd-link").hidden = f!=="delivery";
    $("#foot-note").innerHTML = NOTES_F[f];
  })});
  $$("button[type=submit]",co).forEach(function(b){b.addEventListener("click",function(){ coMode=b.dataset.mode })});
  co.addEventListener("submit",function(e){
    e.preventDefault();
    var fd=new FormData(co), btns=$$("button[type=submit]",co);
    var payload={mode:coMode,name:fd.get("name"),phone:fd.get("phone"),email:fd.get("email"),pickup:fd.get("pickup"),notes:fd.get("notes"),referral:fd.get("referral"),pj_hp:fd.get("pj_hp"),
      items:cart.map(function(l){return {id:l.id,size:l.size,qty:l.qty,opts:l.opts||[]}})};
    btns.forEach(function(b){b.disabled=true});
    coMessage(coMode==="online" ? "Taking you to secure payment…" : "Placing your order…", true);
    var failed = function(m){ coMessage(m || "We couldn't place that order just now. Please try again or call (734) 444-2819."); btns.forEach(function(b){b.disabled=false}) };
    fetch("/api/order",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)})
      .then(function(r){ return r.json().then(function(d){return {ok:r.ok,d:d}}) })
      .then(function(res){
        if(!res.ok) return failed(res.d && res.d.error);
        if(res.d.mode==="online"){ try{ sessionStorage.setItem("pj-name",String(payload.name).trim().split(" ")[0]) }catch(e){} window.location.href = res.d.url; return; }
        cart=[]; save(); renderCart();
        coDone.innerHTML = '<h3>Thank you, '+esc(String(payload.name).trim().split(" ")[0])+'. Your order is now in orbit!</h3><p>Order <b>#'+esc(res.d.ref)+'</b>. We\'ll have it ready '+(res.d.pickupLabel==="ASAP"?"as soon as possible":"at <b>"+esc(res.d.pickupLabel)+"</b>")+'.</p><p>Pay at the counter: <b>'+money(res.d.total)+'</b> with tax.</p><p>Planet Juice · 13615 Eureka Rd, Southgate · <a class="u" href="tel:+17344442819">(734) 444-2819</a></p><button type="button" class="btn btn-purple btn-lg" id="co-close">Done</button>';
        $("#co-close").addEventListener("click",function(){ closeCart(); coShow("cart") });
        co.reset(); coShow("done");
      })
      .catch(function(){ failed() });
  });

  var tt; function toast(m){var t=$("#toast"); t.textContent=m; t.classList.add("show"); clearTimeout(tt); tt=setTimeout(function(){t.classList.remove("show")},2000)}

  return {$:$, $$:$$, money:money, esc:esc, find:find, controls:controls, bind:bind, optInfo:optInfo, add:addToCart, open:openCart};
})();
