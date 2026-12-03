/* ClearLine LAB B (hidden test page): three Liquid Glass-style progress indicators for the visit swipe row.
   Written from scratch for this site (no third-party code). Each is driven continuously by the swipe position
   p (0 = photo 1 ... 3 = photo 4, fractional while swiping), so it follows the finger, not the snap.
   Light on purpose: the moving parts use transform only; the one blurred surface (the glass capsule) never moves.
   The 4 real buttons keep their labels ("Photo n of 4"), aria-current and tap-to-jump. Reduced motion: no stretch,
   no squash, no lean; the indicator just moves. */
(function(){
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  function clamp(v, a, b){ return v < a ? a : (v > b ? b : v); }
  function ease(t){ return t*t*(3 - 2*t); }                          // smoothstep

  Array.prototype.forEach.call(document.querySelectorAll('.lab-row'), function(row){
    var kind = row.getAttribute('data-kind');
    var scroller = row.querySelector('.visit-scroller'), cards = row.querySelectorAll('.visit-card');
    var ind = row.querySelector('.lab-ind'), dots = ind.querySelectorAll('.lab-dot');
    var n = cards.length, cx = [], cy = 0, p = 0, lastP = 0, vel = 0, lastT = 0, raf = 0;

    // decorative layer (aria-hidden): built per variant
    var deco = document.createElement('div'); deco.className = 'lab-deco'; deco.setAttribute('aria-hidden', 'true');
    ind.insertBefore(deco, ind.firstChild);
    var cap, worm, wl, wm, wr, lens, lensDots, lensView, tube, liquid, men;
    var pill = kind === 'pill', glassLens = kind === 'drop' || pill;
    // response of the squash to swipe speed: #4 reacts ~18% faster than #2 (shorter smoothing, quicker settle)
    var vBlend = pill ? .35 : .3, vDecay = pill ? .78 : .82, MAG = pill ? 1.3 : 1.5;
    if(kind === 'worm' || glassLens){ cap = document.createElement('div'); cap.className = 'lab-capsule'; deco.appendChild(cap); }
    if(kind === 'worm'){
      worm = document.createElement('span'); worm.className = 'lab-worm';
      worm.innerHTML = '<i class="l"></i><i class="m"></i><i class="r"></i>';
      wl = worm.children[0]; wm = worm.children[1]; wr = worm.children[2]; deco.appendChild(worm);
    }
    if(glassLens){
      lens = document.createElement('span'); lens.className = 'lab-lens';
      lensDots = document.createElement('span'); lensDots.className = 'lab-lens-dots';
      for(var k=0; k<n; k++) lensDots.appendChild(document.createElement('b'));
      // #4: the magnified view sits in its own wrapper, counter-scaled against the lens squash (the view never
      // distorts) and softly faded toward the lens ends (no hard cut at the rim)
      lensView = null;
      if(pill){ lensView = document.createElement('span'); lensView.className = 'lab-lens-view'; lensView.appendChild(lensDots); lens.appendChild(lensView); }
      else lens.appendChild(lensDots);
      ind.appendChild(lens); lens.setAttribute('aria-hidden', 'true');
    }
    if(kind === 'fill'){
      tube = document.createElement('div'); tube.className = 'lab-tube';
      liquid = document.createElement('span'); liquid.className = 'lab-liquid';
      men = document.createElement('span'); men.className = 'lab-meniscus';
      tube.appendChild(liquid); tube.appendChild(men); deco.appendChild(tube);
    }

    function measure(){
      cx = Array.prototype.map.call(dots, function(d){ return d.offsetLeft + d.offsetWidth/2; });
      cy = ind.offsetHeight/2;
      if(lensDots) Array.prototype.forEach.call(lensDots.children, function(b, i){ b.style.left = cx[i]+'px'; b.style.top = cy+'px'; });
    }
    function step(){ return n > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 1; }
    function readP(){ return clamp(scroller.scrollLeft / step(), 0, n - 1); }

    function render(){
      var i = Math.min(Math.floor(p), n - 2), f = p - i, a = cx[i], b = cx[i+1], rm = reduce.matches;
      var spd = rm ? 0 : clamp(Math.abs(vel), 0, 6);                   // photos per second, capped
      if(worm){
        var L0 = 18, head, tail;
        if(rm){ head = tail = a + (b - a)*f; }
        else { head = a + (b - a)*ease(clamp(f*2, 0, 1)); tail = a + (b - a)*ease(clamp(f*2 - 1, 0, 1)); }
        var left = tail - L0/2, len = (head - tail) + L0;
        worm.style.transform = 'translateX('+left.toFixed(2)+'px)';
        wm.style.transform = 'scaleX('+Math.max(0, len - 6.5).toFixed(2)+')';           // middle spans between the caps
        wr.style.transform = 'translateX('+Math.max(0, len - 6.5).toFixed(2)+'px)';
      }
      if(lens){
        // position comes straight from the scroll every frame (no smoothing); only the squash uses the speed
        var x = a + (b - a)*f, s = rm ? 0 : Math.min(.38, spd*.09);
        var sx = 1 + s, sy = 1 - s*.45, M = MAG, hw = lens.offsetWidth/2, hh = lens.offsetHeight/2;
        lens.style.transform = 'translate('+(x - hw).toFixed(2)+'px,0) scale('+sx.toFixed(3)+','+sy.toFixed(3)+')';
        lensDots.style.transform = 'translate('+(hw - x*M).toFixed(2)+'px,'+(hh - cy*M).toFixed(2)+'px) scale('+M+')';
        if(pill){
          lensView.style.transform = 'scale('+(1/sx).toFixed(4)+','+(1/sy).toFixed(4)+')';
          // blue only as the lens centres on a dash: full at the centre, none from 40% of a step away
          var stepX = (cx[1] - cx[0]) || 1;
          Array.prototype.forEach.call(lensDots.children, function(bd, j){
            bd.style.setProperty('--c', ease(clamp(1 - Math.abs(x - cx[j]) / (stepX*.4), 0, 1)).toFixed(3));
          });
        }
      }
      if(tube){
        var t0 = 9, xi = a + (b - a)*f, fillLen = Math.max(0, xi - t0), dir = vel >= 0 ? 1 : -1, lean = rm ? 0 : Math.min(3, spd*.8);
        liquid.style.transform = 'scaleX('+(fillLen/100).toFixed(4)+')';
        men.style.transform = 'translateX('+(fillLen + dir*lean).toFixed(2)+'px) scaleX('+(1 + (rm ? 0 : Math.min(.6, spd*.15))).toFixed(3)+')';
        Array.prototype.forEach.call(dots, function(d, j){ d.style.setProperty('--on', clamp((p - j + .25)*4, 0, 1).toFixed(3)); });
      }
      // current photo for the buttons (nearest), and the same photo dimming as the live site
      var cur = Math.round(p);
      Array.prototype.forEach.call(dots, function(d, j){ if(j === cur) d.setAttribute('aria-current','true'); else d.removeAttribute('aria-current'); });
      var pad = parseFloat(getComputedStyle(scroller).scrollPaddingLeft) || 0, sl = scroller.scrollLeft, st = step();
      Array.prototype.forEach.call(cards, function(c, j){
        var dd = rm ? (j === cur ? 0 : 1) : Math.min(1, Math.abs((c.offsetLeft - pad) - sl)/st);
        c.style.setProperty('--dim', (.45*dd).toFixed(3));
      });
    }
    // one rAF loop while the row moves; velocity decays to rest so squash/lean settle back smoothly
    function frame(t){
      raf = 0;
      var np = readP(), dt = lastT ? Math.max(8, t - lastT) : 16;
      var inst = (np - lastP) / (dt/1000);
      vel = vel*(1 - vBlend) + inst*vBlend; if(np === lastP) vel *= vDecay;
      lastP = np; p = np; lastT = t; render();
      if(Math.abs(vel) > .02) raf = requestAnimationFrame(frame); else { vel = 0; lastT = 0; render(); }
    }
    function kick(){ if(!raf) raf = requestAnimationFrame(frame); }
    scroller.addEventListener('scroll', kick, {passive:true});
    window.addEventListener('resize', function(){ measure(); p = lastP = readP(); render(); });
    Array.prototype.forEach.call(dots, function(d, i){
      d.addEventListener('click', function(){
        var pad = parseFloat(getComputedStyle(scroller).scrollPaddingLeft) || 0;
        scroller.scrollTo({ left: cards[i].offsetLeft - pad, behavior: reduce.matches ? 'auto' : 'smooth' });
      });
    });
    measure(); p = lastP = readP(); render();
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ measure(); render(); });
  });
})();
