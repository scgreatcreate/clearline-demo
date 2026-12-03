/* ClearLine LAB A (hidden test page): copies of the live booking calendar, one suspect switched off per copy.
   booking.js runs ONE calendar per page (fixed ids), so #1 is the live one and 2-10 are static copies of it,
   made once its glass has finished drawing: same markup, same inline styles, the baked glass bitmap copied pixel
   for pixel. The copies have no ids and are inert (not focusable, tapping does nothing). Copy #6 changes nothing,
   so it shows whether copying alone changes the result. */
(function(){
  var live = document.querySelector('#book .glass-stage');
  var slots = document.querySelectorAll('.lab-slot');
  if(!live || !slots.length) return;
  var tries = 0;
  function ready(){ return document.documentElement.classList.contains('lg-ready') && live.querySelector('#panelOptic .optic-still'); }
  function build(){
    Array.prototype.forEach.call(slots, function(slot){
      var copy = live.cloneNode(true);
      // copy the baked canvas bitmaps (cloneNode copies the element, not its pixels)
      var src = live.querySelectorAll('canvas'), dst = copy.querySelectorAll('canvas');
      Array.prototype.forEach.call(src, function(c, i){ if(dst[i]){ dst[i].getContext('2d').drawImage(c, 0, 0); } });
      Array.prototype.forEach.call(copy.querySelectorAll('[id]'), function(el){ el.removeAttribute('id'); });
      Array.prototype.forEach.call(copy.querySelectorAll('[aria-live]'), function(el){ el.removeAttribute('aria-live'); });
      copy.setAttribute('inert', ''); copy.setAttribute('aria-hidden', 'true');
      slot.textContent = ''; slot.appendChild(copy);
    });
  }
  // the live glass bakes once it is within ~1.5 screens (booking.js), so the copies appear after scrolling near #1
  (function wait(){
    if(ready()){ build(); return; }
    tries++; setTimeout(wait, 250);
  })();
})();
