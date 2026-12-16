/* ClearLine: shared page script (the water depth system, FAQ accordion, menus, visit row). Runs on every page.
   (The old text logo's tapered rule lived here; it went with the logo swap to Mark's own logo, 2026-12-03.) */
(function(){
  'use strict';
  // iOS Safari only applies :active (the press-sink) when a touch listener exists on the page
  document.addEventListener('touchstart', function(){}, { passive:true });

  /* ================= THE WATER: one continuous gradient through every zone =================
     Anchors come from the depth map (each zone's --from / --land at --settle / --land at --sink / --to).
     A monotone cubic (Fritsch-Carlson) runs through all anchors in oklab, so the slope is continuous
     across section edges (no Mach bands). Sampled every 12px into ONE gradient, plus a static dither. */
  var waterEl = document.getElementById('water');
  function hex2rgb(s){ s = s.trim(); var m = s.match(/^#([0-9a-f]{6})$/i); if(m){ var n = parseInt(m[1],16); return [n>>16&255,n>>8&255,n&255]; }
    m = s.match(/rgba?\(([^)]+)\)/); if(m){ var p = m[1].split(/[ ,/]+/).map(parseFloat); return [p[0],p[1],p[2]]; } return null; }
  function lin(c){ c/=255; return c <= .04045 ? c/12.92 : Math.pow((c+.055)/1.055, 2.4); }
  function delin(c){ c = c <= .0031308 ? 12.92*c : 1.055*Math.pow(c, 1/2.4) - .055; return Math.max(0, Math.min(255, c*255)); }
  function toLab(rgb){ var r=lin(rgb[0]), g=lin(rgb[1]), b=lin(rgb[2]);
    var l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b), m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b), s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
    return [.2104542553*l+.7936177850*m-.0040720468*s, 1.9779984951*l-2.4285922050*m+.4505937099*s, .0259040371*l+.7827717662*m-.8086757660*s]; }
  function fromLab(L){ var l=Math.pow(L[0]+.3963377774*L[1]+.2158037573*L[2],3), m=Math.pow(L[0]-.1055613458*L[1]-.0638541728*L[2],3), s=Math.pow(L[0]-.0894841775*L[1]-1.2914855480*L[2],3);
    return [delin(4.0767416621*l-3.3077115913*m+.2309699292*s), delin(-1.2684380046*l+2.6097574011*m-.3413193965*s), delin(-.0041960863*l-.7034186147*m+1.7076147010*s)]; }
  // lengths from the depth map: "120px", "50%", or a simple calc() of those (e.g. calc(100% - 120px))
  function lenPx(v, total){
    v = (v||'').trim(); if(!v) return 0;
    if(/^calc\(/.test(v)){
      var expr = v.replace(/^calc\(|\)$/g,'').replace(/(-?[\d.]+)%/g, function(m,n){ return '('+(n*total/100)+')'; }).replace(/px/g,'');
      if(/^[\d.\s+\-*/()]+$/.test(expr)){ try { return Function('"use strict";return ('+expr+')')() || 0; } catch(e){ return 0; } }
      return 0;
    }
    return /%$/.test(v) ? parseFloat(v)/100*total : (parseFloat(v)||0);
  }
  // monotone cubic slopes (Fritsch-Carlson); flat ends so the run eases in and out
  function fcSlopes(x, y){
    var n = x.length, d = [], m = new Array(n).fill(0), i;
    for(i=0;i<n-1;i++) d.push((y[i+1]-y[i])/(x[i+1]-x[i]));
    for(i=1;i<n-1;i++){ if(d[i-1]*d[i] <= 0) m[i] = 0; else { var w1 = 2*(x[i+1]-x[i]) + (x[i]-x[i-1]), w2 = (x[i+1]-x[i]) + 2*(x[i]-x[i-1]); m[i] = (w1+w2)/(w1/d[i-1] + w2/d[i]); } }
    return m;
  }
  function hermite(x, y, m, i, t){ var h = x[i+1]-x[i], s = (t - x[i])/h, s2 = s*s, s3 = s2*s;
    return (2*s3-3*s2+1)*y[i] + (s3-2*s2+s)*h*m[i] + (-2*s3+3*s2)*y[i+1] + (s3-s2)*h*m[i+1]; }
  function ditherTile(){
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var x = c.getContext('2d'), id = x.createImageData(128,128), D = id.data;
    for(var i=0;i<D.length;i+=4){ var r = Math.random(), a = 1 + Math.random()*3.5;        // about 0.4-1.8% per pixel, half lighter, half darker: enough to break 8-bit bands, too faint to read as grain
      var v = r < .5 ? 0 : 255; D[i]=D[i+1]=D[i+2]=v; D[i+3]=a|0; }
    x.putImageData(id,0,0); return c.toDataURL('image/png');
  }
  // A zone with [data-own-water] paints its own eased gradient + dither, anchored to its own top, so it moves
  // with the zone (e.g. when the FAQ above it opens) instead of waiting for the shared water layer to rebuild.
  var ditherURL = '';
  function smoothStops(xs, cols, step){
    var labs = cols.map(toLab), ch = [0,1,2].map(function(k){ return labs.map(function(l){ return l[k]; }); });
    var ms = ch.map(function(c){ return fcSlopes(xs, c); }), total = xs[xs.length-1], out = [], seg = 0;
    for(var y = 0; y <= total + .01; y += step){
      var yy = Math.min(y, total);
      while(seg < xs.length - 2 && yy > xs[seg+1]) seg++;
      var rgb = fromLab([0,1,2].map(function(k){ return hermite(xs, ch[k], ms[k], seg, yy); }));
      out.push('rgb('+rgb[0].toFixed(1)+','+rgb[1].toFixed(1)+','+rgb[2].toFixed(1)+') '+yy.toFixed(1)+'px');
      if(yy === total) break;
    }
    return out;
  }
  var ownKey = '';
  function paintOwnWater(){
    if(!ditherURL) ditherURL = ditherTile();
    Array.prototype.forEach.call(document.querySelectorAll('.zone[data-own-water]'), function(z){
      var cs = getComputedStyle(z), from = hex2rgb(cs.getPropertyValue('--from')), land = hex2rgb(cs.getPropertyValue('--land')), to = hex2rgb(cs.getPropertyValue('--to'));
      var settle = lenPx(cs.getPropertyValue('--settle'), z.offsetHeight);
      if(!from || !land || !to || settle < 1) return;
      var key = settle + '|' + from + land;
      if(z._ownKey === key) return; z._ownKey = key;
      var stops = smoothStops([0, settle], [from, land], 10);
      z.style.backgroundImage = 'url("'+ditherURL+'"), linear-gradient(180deg,'+stops.join(',')+',rgb('+to.join(',')+') '+settle.toFixed(1)+'px)';
      z.style.backgroundSize = '128px 128px, 100% 100%'; z.style.backgroundRepeat = 'repeat, no-repeat';
    });
  }
  var waterKey = '';
  function buildWater(){
    // zones that own their water (the footer: its sink is anchored to its own top) are painted separately
    var zones = Array.prototype.slice.call(document.querySelectorAll('.zone:not([data-own-water])'));
    if(!zones.length) return;
    paintOwnWater();
    var sy = window.scrollY || window.pageYOffset || 0;
    var top0 = zones[0].getBoundingClientRect().top + sy, xs = [], cols = [];
    function add(y, col){
      var rgb = hex2rgb(col); if(!rgb) return;
      var n = xs.length;
      if(n && Math.abs(y - xs[n-1]) < .5){ cols[n-1] = rgb; return; }        // same spot: last word wins
      if(n && y < xs[n-1]) y = xs[n-1] + .5;
      xs.push(y); cols.push(rgb);
    }
    zones.forEach(function(z){
      var r = z.getBoundingClientRect(), y0 = r.top + sy - top0, h = r.height, cs = getComputedStyle(z);
      var from = cs.getPropertyValue('--from'), to = cs.getPropertyValue('--to'), land = cs.getPropertyValue('--land') || from;
      var settle = lenPx(cs.getPropertyValue('--settle'), h), sink = lenPx(cs.getPropertyValue('--sink'), h);
      add(y0, from);
      if(settle > .5) add(y0 + settle, land);
      if(sink < h - .5) add(y0 + h - sink, land);
      add(y0 + h, to);
    });
    var total = xs[xs.length-1];
    var key = Math.round(top0)+'|'+xs.map(Math.round).join(',')+'|'+window.innerWidth;
    if(key === waterKey) return; waterKey = key;
    var labs = cols.map(toLab), ch = [0,1,2].map(function(k){ return labs.map(function(l){ return l[k]; }); });
    var ms = ch.map(function(c){ return fcSlopes(xs, c); });
    var stops = [], seg = 0, STEP = 12;
    for(var y = 0; y <= total + .01; y += STEP){
      var yy = Math.min(y, total);
      while(seg < xs.length - 2 && yy > xs[seg+1]) seg++;
      var L = [0,1,2].map(function(k){ return hermite(xs, ch[k], ms[k], seg, yy); });
      var rgb = fromLab(L);
      stops.push('rgb('+rgb[0].toFixed(1)+','+rgb[1].toFixed(1)+','+rgb[2].toFixed(1)+') '+yy.toFixed(1)+'px');
      if(yy === total) break;
    }
    waterEl.style.top = top0+'px'; waterEl.style.height = total+'px';
    waterEl.style.backgroundImage = 'linear-gradient(180deg,'+stops.join(',')+')';
    if(!waterEl.style.getPropertyValue('--dither')){ if(!ditherURL) ditherURL = ditherTile(); waterEl.style.setProperty('--dither', 'url("'+ditherURL+'")'); }
    document.documentElement.classList.add('water-on');
  }
  var waterT;
  function queueWater(){ clearTimeout(waterT); waterT = setTimeout(buildWater, 120); }

  /* ================= INIT (shared part) ================= */
  buildWater();
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ buildWater(); });
  // keep the water in line with the sections whenever anything changes height (new sections, fonts, rotation)
  if('ResizeObserver' in window){ var waterRO = new ResizeObserver(queueWater); waterRO.observe(document.body); document.querySelectorAll('.zone').forEach(function(z){ waterRO.observe(z); }); }
  window.addEventListener('orientationchange', queueWater);
  window.addEventListener('load', queueWater);
  // iOS fires 'resize' whenever the toolbar collapses or expands while scrolling. The hero is 100svh, so its
  // height doesn't change: on touch devices only a WIDTH change (or rotation) re-lays out the hero.
  var rto, lastW = window.innerWidth, touchUI = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  function relayout(){ lastW = window.innerWidth; }
  window.addEventListener('resize', function(){
    if(touchUI && Math.abs(window.innerWidth - lastW) < 1) return;
    clearTimeout(rto); rto = setTimeout(relayout, 120);
  });
  window.addEventListener('orientationchange', function(){ clearTimeout(rto); rto = setTimeout(relayout, 250); });

  /* ================= "What we check" cards on touch screens: no hover, so the hover effect (line charge + photo zoom)
     plays on scroll. A card is "in view" once its top line is at or above 55% of the screen height (45% from the bottom);
     it resets when it scrolls back below that point, so it can play again. Reduced motion: the line is just shown. */
  (function(){
    var cards = document.querySelectorAll('.area');
    if(!cards.length || !touchUI) return;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      Array.prototype.forEach.call(cards, function(c){ c.classList.add('rm-line'); }); return;
    }
    var queued = false;
    function check(){
      queued = false;
      var line = window.innerHeight * 0.55;
      Array.prototype.forEach.call(cards, function(c){ c.classList.toggle('in-view', c.getBoundingClientRect().top <= line); });
    }
    function queue(){ if(!queued){ queued = true; requestAnimationFrame(check); } }
    window.addEventListener('scroll', queue, {passive:true});
    window.addEventListener('resize', queue);
    check();
  })();

  /* ================= "A visit in photos" (homepage) =================
     Mouse screens: two rows (photos 1 + 2 | text 1, then text 2 | photos 3 + 4); each row comes in once, item by item from left to right, when it is in view and its photos are ready.
     Touch screens / narrow windows: a sideways swipe row (CSS scroll-snap). Nothing ever moves on its own.
     When the row scrolls sideways it becomes a labelled, focusable region so keyboards can scroll it too. */
  (function(){
    var scroller = document.querySelector('.visit-scroller'), row = scroller && scroller.querySelector('.visit-row');
    if(!row) return;
    function kb(){
      var scrolls = scroller.scrollWidth > scroller.clientWidth + 1;
      if(scrolls){ scroller.setAttribute('tabindex','0'); scroller.setAttribute('role','region'); scroller.setAttribute('aria-label','Visit photos, scroll sideways for more'); }
      else { scroller.removeAttribute('tabindex'); scroller.removeAttribute('role'); scroller.removeAttribute('aria-label'); }
    }
    kb(); window.addEventListener('resize', kb);
    // Swipe position (touch / narrow screens): the glass pill indicator (Elio's #4 from /lab/dots/), driven continuously
    // by the swipe position p (0 = photo 1 ... 3 = photo 4, fractional mid-swipe), so it follows the finger. The four
    // real buttons keep "Photo n of 4", aria-current and tap-to-jump. Reduced motion: no squash, the lens just moves.
    var cards = row.querySelectorAll('.visit-card'), wrap = document.querySelector('.visit-dots');
    var dots = wrap ? wrap.querySelectorAll('.visit-dot') : [];
    if(wrap && dots.length === cards.length && cards.length > 1){
      var n = cards.length, reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
      var glass = document.createElement('div'); glass.className = 'visit-glass'; glass.setAttribute('aria-hidden','true');
      var cap = document.createElement('div'); cap.className = 'visit-capsule'; glass.appendChild(cap);
      wrap.insertBefore(glass, wrap.firstChild);
      var lens = document.createElement('span'); lens.className = 'visit-lens'; lens.setAttribute('aria-hidden','true');
      var view = document.createElement('span'); view.className = 'visit-lens-view';
      var lensDots = document.createElement('span'); lensDots.className = 'visit-lens-dots';
      for(var k=0; k<n; k++) lensDots.appendChild(document.createElement('b'));
      view.appendChild(lensDots); lens.appendChild(view); wrap.appendChild(lens);
      var cx = [], cy = 0, p = 0, lastP = 0, vel = 0, lastT = 0, raf = 0, M = 1.3;
      var clamp = function(v, a, b){ return v < a ? a : (v > b ? b : v); };
      var ease = function(x){ return x*x*(3 - 2*x); };
      function stepW(){ return cards[1].offsetLeft - cards[0].offsetLeft || 1; }
      function readP(){ return clamp(scroller.scrollLeft / stepW(), 0, n - 1); }
      function measure(){
        cx = Array.prototype.map.call(dots, function(d){ return d.offsetLeft + d.offsetWidth/2; });
        cy = wrap.offsetHeight/2;
        Array.prototype.forEach.call(lensDots.children, function(b, i){ b.style.left = cx[i]+'px'; b.style.top = cy+'px'; });
      }
      function render(){
        var rm = reduceMQ.matches, scrolls = scroller.scrollWidth > scroller.clientWidth + 1, cur = Math.round(p);
        Array.prototype.forEach.call(dots, function(d, j){ if(j === cur) d.setAttribute('aria-current','true'); else d.removeAttribute('aria-current'); });
        // photo dimming: 0 at the page margin, .45 (about 55% brightness) one card-step away; reduced motion: current bright, others dim
        Array.prototype.forEach.call(cards, function(c, j){
          if(!scrolls){ c.style.removeProperty('--dim'); return; }
          c.style.setProperty('--dim', (.45 * (rm ? (j === cur ? 0 : 1) : Math.min(1, Math.abs(p - j)))).toFixed(3));
        });
        if(!wrap.offsetWidth || !cx.length) return;                       // indicator hidden (desktop)
        var i = Math.min(Math.floor(p), n - 2), f = p - i, x = cx[i] + (cx[i+1] - cx[i])*f;
        var s = rm ? 0 : Math.min(.38, clamp(Math.abs(vel), 0, 6)*.09), sx = 1 + s, sy = 1 - s*.45;
        var hw = lens.offsetWidth/2, hh = lens.offsetHeight/2, step = (cx[1] - cx[0]) || 1;
        lens.style.transform = 'translate('+(x - hw).toFixed(2)+'px,0) scale('+sx.toFixed(3)+','+sy.toFixed(3)+')';
        view.style.transform = 'scale('+(1/sx).toFixed(4)+','+(1/sy).toFixed(4)+')';
        lensDots.style.transform = 'translate('+(hw - x*M).toFixed(2)+'px,'+(hh - cy*M).toFixed(2)+'px) scale('+M+')';
        Array.prototype.forEach.call(lensDots.children, function(b, j){
          b.style.setProperty('--c', ease(clamp(1 - Math.abs(x - cx[j]) / (step*.4), 0, 1)).toFixed(3));   // blue only as it centres
        });
      }
      // one rAF loop while the row moves; the lens gets its own layer only for that time (no kept layers: see the calendar)
      function frame(t){
        raf = 0;
        var np = readP(), dt = lastT ? Math.max(8, t - lastT) : 16, inst = (np - lastP) / (dt/1000);
        vel = vel*.65 + inst*.35; if(np === lastP) vel *= .78;
        lastP = np; p = np; lastT = t; render();
        if(Math.abs(vel) > .02) raf = requestAnimationFrame(frame);
        else { vel = 0; lastT = 0; render(); lens.style.willChange = ''; }
      }
      scroller.addEventListener('scroll', function(){ if(!raf){ lens.style.willChange = 'transform'; raf = requestAnimationFrame(frame); } }, {passive:true});
      window.addEventListener('resize', function(){ measure(); p = lastP = readP(); render(); });
      Array.prototype.forEach.call(dots, function(d, i){
        d.addEventListener('click', function(){
          var pad = parseFloat(getComputedStyle(scroller).scrollPaddingLeft) || 0;
          scroller.scrollTo({ left: cards[i].offsetLeft - pad, behavior: reduceMQ.matches ? 'auto' : 'smooth' });
        });
      });
      measure(); p = lastP = readP(); render();
      if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ measure(); render(); });
    }
    var swipe = window.matchMedia('(hover: none) and (pointer: coarse), (max-width: 759px)').matches;
    if(swipe || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    var body = document.querySelector('.visit-body'), texts = body ? body.querySelectorAll('.visit-text') : [];
    if(cards.length < 4 || texts.length < 2) return;
    body.classList.add('visit-anim');
    // the four photos load right after the page itself, not when they come near, so they are ready when a scroll gets there
    var imgs = Array.prototype.map.call(cards, function(c){ return c.querySelector('img'); });
    function fetchPhotos(){ imgs.forEach(function(im){ im.loading = 'eager'; }); }
    if(document.readyState === 'complete') fetchPhotos(); else window.addEventListener('load', fetchPhotos);
    // the list itself has no box on desktop (display:contents), so each row is watched through its first photo
    var STEP = 260, row1At = 0, row2Waiting = null;   // ms between items; when row 1 started; row 2, if it is ready before row 1
    [[cards[0], cards[1], texts[0]], [texts[1], cards[2], cards[3]]].forEach(function(group, g){
      var shown = false;
      function show(){
        if(shown) return;
        var now = performance.now(), wait = 0;
        // both rows on screen: row 2 carries on where row 1 ends (one item step after its last item started). Row 1 already
        // scrolled away behind the bar: row 2 starts at once, so nobody waits on an empty row.
        if(g === 1 && cards[0].getBoundingClientRect().bottom > 80){
          if(!row1At){ row2Waiting = show; return; }      // row 1 always starts (1 s at most), and then calls this again
          wait = Math.max(0, row1At + group.length*STEP - now);
        }
        shown = true;
        group.forEach(function(el, i){ el.style.setProperty('--d', Math.round(wait + i*STEP)+'ms'); el.classList.add('in'); });
        if(g === 0){ row1At = now; if(row2Waiting) row2Waiting(); }
      }
      var io = new IntersectionObserver(function(es){
        if(!es.some(function(e){ return e.isIntersecting; })) return;
        io.disconnect();
        // wait until both photos can be painted, 1 s at most: nothing may stay hidden because of a slow or broken photo
        setTimeout(show, 1000);
        Promise.all([imgs[g*2], imgs[g*2 + 1]].map(function(im){
          // once a photo is ready its blue placeholder goes: it showed as a hairline along the edge while the card moved
          return im.decode ? im.decode().then(function(){ im.parentNode.style.background = 'none'; }, function(){}) : null;
        })).then(show);
      }, {threshold:.4, rootMargin:'99999px 0px 0px 0px'});   // the top margin: a row that was jumped over counts as seen too
      io.observe(cards[g*2]);
    });
  })();

  /* ================= FAQ: accessible accordion (several can be open; height via grid rows) ================= */
  Array.prototype.forEach.call(document.querySelectorAll('.qa-q'), function(btn){
    btn.addEventListener('click', function(){
      var qa = btn.closest('.qa'), open = !qa.classList.contains('open');
      qa.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });
  // a link to a question (e.g. "#qa2-q", the Georgia line) opens that answer, then the browser scrolls to it
  function openQA(id){
    var b = id && document.getElementById(id);
    if(!b || !b.classList.contains('qa-q')) return;
    var qa = b.closest('.qa');
    if(!qa.classList.contains('open')){ qa.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
  }
  document.addEventListener('click', function(e){
    var a = e.target.closest && e.target.closest('a[href*="#qa"]');
    if(a && a.pathname === location.pathname) openQA(a.hash.slice(1));
  });
  if(location.hash) openQA(location.hash.slice(1));
  window.addEventListener('hashchange', function(){ openQA(location.hash.slice(1)); });

  /* ================= PHONE MENU: dialog with focus trap, Esc to close, focus back to the button ================= */
  var menuBtn = document.querySelector('.menu-btn'), menu = document.getElementById('menu');
  if(menuBtn && menu){
    // last in <body>, so the fixed panel covers every section and the bar
    document.body.appendChild(menu);
    var menuClose = menu.querySelector('.menu-close'), wideMQ = window.matchMedia('(min-width:760px)');
    var focusables = function(){ return Array.prototype.slice.call(menu.querySelectorAll('a[href],button:not([disabled])')); };
    var setMenu = function(open, returnFocus){
      if(open === menu.classList.contains('open')) return;
      menu.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.documentElement.classList.toggle('menu-open', open);
      if(open){ var f = focusables(); (f[1] || f[0]).focus({ preventScroll:true }); }      // first link (f[0] is Close)
      else if(returnFocus) menuBtn.focus({ preventScroll:true });
    };
    menuBtn.addEventListener('click', function(){ setMenu(!menu.classList.contains('open'), true); });
    menuClose.addEventListener('click', function(){ setMenu(false, true); });
    // a link closes the panel first (unlocks scrolling), then the browser follows it
    menu.addEventListener('click', function(e){ if(e.target.closest('a[href]')) setMenu(false, false); });
    // Tab is moved by hand inside the panel: Safari skips links on Tab by default, which would let focus escape
    document.addEventListener('keydown', function(e){
      if(!menu.classList.contains('open')) return;
      if(e.key === 'Escape'){ e.preventDefault(); setMenu(false, true); return; }
      if(e.key !== 'Tab') return;
      e.preventDefault();
      var f = focusables(), i = f.indexOf(document.activeElement);
      var next = i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length;
      f[next].focus();
    });
    var onWide = function(){ if(wideMQ.matches) setMenu(false, false); };
    if(wideMQ.addEventListener) wideMQ.addEventListener('change', onWide); else wideMQ.addListener(onWide);
  }

  /* ================= BINDER PAGES (/sample-report/): a page opens larger in one native <dialog> =================
     Closes with the button, Esc (native) or a click outside; focus goes back to the page that was opened. */
  var binder = document.getElementById('binder-dialog');
  if(binder && binder.showModal){
    var binderImg = binder.querySelector('.binder-view img'), binderView = binder.querySelector('.binder-view'), binderFrom = null;
    Array.prototype.forEach.call(document.querySelectorAll('.binder-page'), function(btn){
      btn.addEventListener('click', function(){
        var thumb = btn.querySelector('img');
        binderFrom = btn;
        binderImg.removeAttribute('src');                        // never show the last page while this one loads
        binderImg.src = btn.getAttribute('data-full'); binderImg.alt = thumb.alt;
        document.getElementById('binder-title').textContent = btn.querySelector('.binder-cap').lastChild.textContent;
        document.documentElement.classList.add('binder-lock');
        binder.showModal(); binderView.scrollTop = 0;
        binder.focus({ preventScroll:true });
      });
    });
    binder.querySelector('.binder-close').addEventListener('click', function(){ binder.close(); });
    binder.addEventListener('click', function(e){ if(e.target === binder) binder.close(); });   // the dialog has no padding: only the backdrop hits it
    binder.addEventListener('close', function(){
      document.documentElement.classList.remove('binder-lock');
      if(binderFrom) binderFrom.focus({ preventScroll:true });   // Safari doesn't focus a clicked button, so do it by hand
      binderFrom = null;
    });
  }

  /* ================= SMART STICKY HEADER (batch 6) =================
     Switch: data-smart-header="on" on .topbar (tools/partials/header.html); anything else = the old bar, nothing runs here.
     At the very top: shown, transparent (as designed). Scrolling down past the bar: it slides up out of view. Scrolling up
     (8px or more): it slides back on its near-opaque bar (.is-stuck). Keyboard focus inside it (:focus-visible; a mouse
     click leaves focus on a link too, and that must not hold the bar), or a jump to an anchor, keeps it shown (the anchor lands below it: scroll-margin-top in base.css). While the phone menu is open nothing changes.
     will-change only while it slides (.is-moving), so iPhone Safari keeps no extra layer between slides. */
  var bar = document.querySelector('.topbar[data-smart-header="on"]');
  if(bar){
    var rootEl = document.documentElement, lastY = 0, acc = 0, hidden = false, stuck = false, pinned = false, pinT, pinCap, ticking = false, TH = 8;
    var reduceHM = window.matchMedia('(prefers-reduced-motion: reduce)');
    var curY = function(){ var max = Math.max(0, rootEl.scrollHeight - window.innerHeight);
      return Math.min(max, Math.max(0, window.scrollY || window.pageYOffset || 0)); };   // iOS bounce at either end is ignored
    var setHidden = function(h){
      if(h === hidden) return; hidden = h;
      if(!reduceHM.matches) bar.classList.add('is-moving');
      bar.classList.toggle('is-hidden', h);
    };
    bar.addEventListener('transitionend', function(e){ if(e.target === bar && e.propertyName === 'transform') bar.classList.remove('is-moving'); });
    bar.addEventListener('transitioncancel', function(e){ if(e.target === bar) bar.classList.remove('is-moving'); });
    // keyboard focus only: after a click (and after Back, when the browser restores the page with that link still focused)
    // focus sits on a link in the bar but is not :focus-visible, so the bar keeps hiding and showing as normal
    var kbFocus = function(){ var f = document.activeElement; if(!f || !bar.contains(f)) return false;
      try { return f.matches(':focus-visible'); } catch(e){ return false; } };
    var setStuck = function(st){ if(st !== stuck){ stuck = st; bar.classList.toggle('is-stuck', st); } };
    var update = function(){
      ticking = false;
      if(rootEl.classList.contains('menu-open')){ lastY = curY(); acc = 0; return; }
      var y = curY(), dy = y - lastY, h = bar.offsetHeight; lastY = y;
      bar.classList.toggle('is-off-top', y > 4);                // the line under the logo fades as soon as the page moves, so nothing slides into it (12-15)
      setStuck(y > h);                                          // over the hero / page head the bar stays see-through
      // a step of more than 60% of the screen in one frame is a jump (anchor, hash on load, End key), not a finger or wheel:
      // show the bar, so the target lands below it (also covers jumps that outlast the pin on a slow phone)
      if(y <= h || pinned || Math.abs(dy) > window.innerHeight * .6 || kbFocus()){ setHidden(false); acc = 0; return; }
      if((dy > 0 && acc < 0) || (dy < 0 && acc > 0)) acc = 0;   // direction changed: start counting again
      acc += dy;
      if(acc > TH) setHidden(true);
      else if(acc < -TH) setHidden(false);
    };
    var queue = function(){ if(!ticking){ ticking = true; requestAnimationFrame(update); } };
    // an in-page jump (menu link, "Book", "Email us", FAQ link): show the bar and keep it shown until the scroll settles
    // The jump lock ALWAYS releases by itself, at the first of: the user's own input (finger, wheel, key), the jump's scroll
    // settling (350ms without a scroll event: Edge sends its last smooth step ~200ms late), or 1.5s after the tap, whatever
    // the scroll events do. (12-07: the settle timer alone was re-armed by every scroll event, so on an iPhone that kept
    // scrolling the bar stayed forced on until the scrolling paused.)
    var unpin = function(){ if(!pinned) return; pinned = false; clearTimeout(pinT); clearTimeout(pinCap); lastY = curY(); acc = 0; };
    var pin = function(){ pinned = true; setHidden(false); clearTimeout(pinT); clearTimeout(pinCap);
      pinT = setTimeout(unpin, 1000);       // nothing scrolled at all (already there): let go
      pinCap = setTimeout(unpin, 1500); };  // hard cap
    var userInput = function(){ unpin(); };
    window.addEventListener('wheel', userInput, {passive:true});
    window.addEventListener('touchstart', userInput, {passive:true});
    window.addEventListener('keydown', function(e){ if(!/^(Enter| )$/.test(e.key)) unpin(); });   // Enter/Space may be the tap on the link itself
    window.addEventListener('scroll', function(){ if(pinned){ clearTimeout(pinT); pinT = setTimeout(unpin, 350); } queue(); }, {passive:true});
    document.addEventListener('click', function(e){
      var a = e.target.closest && e.target.closest('a[href*="#"]');
      if(a && a.pathname === location.pathname && a.hash && a.hash.length > 1) pin();
    });
    window.addEventListener('hashchange', pin);
    bar.addEventListener('focusin', function(){ if(kbFocus()) setHidden(false); });
    // Back/Forward from the browser's page cache: the page comes back frozen as it was left. Start fresh from where it is now.
    window.addEventListener('pageshow', function(e){
      if(!e.persisted) return;
      clearTimeout(pinT); clearTimeout(pinCap); pinned = false; ticking = false; acc = 0; lastY = curY();
      bar.classList.remove('is-moving'); update();
    });
    lastY = curY(); if(location.hash) pin(); update();
  }

  /* ================= OPENED FROM DISK (file://): folder links -> folder/index.html =================
     Online the site uses clean folder URLs (services/waterline-testing/). When index.html is double-clicked, the
     browser would show a directory listing for those, so every internal link whose path ends in "/" (or is "." / "..")
     gets "index.html" added, keeping any ?query and #hash. Pure "#hash" links are left alone. http/https: nothing changes. */
  if(location.protocol === 'file:'){
    var fileHref = function(h){
      if(h && h.charAt(0) === '#') return document.querySelector('base') ? 'index.html' + h : null;   // with a <base> (404.html) "#x" means the home page
      if(!h || /^[a-z][a-z0-9+.-]*:/i.test(h) || h.charAt(0) === '/') return null;   // other schemes, root paths
      var cut = h.search(/[?#]/), path = cut < 0 ? h : h.slice(0, cut), rest = cut < 0 ? '' : h.slice(cut);
      if(path === '') return null;                                   // "?q" only
      if(path === '.' || path === '..') path += '/';
      return /\/$/.test(path) ? path + 'index.html' + rest : null;
    };
    var fixLink = function(a){ var n = fileHref(a.getAttribute('href')); if(n) a.setAttribute('href', n); };
    Array.prototype.forEach.call(document.querySelectorAll('a[href]'), fixLink);
    // links added or changed later (any script): fix them at click time, before the browser follows them
    document.addEventListener('click', function(e){ var a = e.target.closest && e.target.closest('a[href]'); if(a) fixLink(a); }, true);
  }

  window.ClearLine = { buildWater: buildWater, queueWater: queueWater };
})();
