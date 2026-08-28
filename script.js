(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function initHero(){ if (!window.gsap || reduce) return; gsap.from('.hero > :not(.signal-card)', {opacity:0,y:24,stagger:.12,duration:.7,ease:'power2.out'}); }
  function initSteps(){ if (!window.gsap || !window.ScrollTrigger || reduce) return; gsap.registerPlugin(ScrollTrigger); gsap.from('.step', {opacity:0,x:-30,stagger:.2,scrollTrigger:{trigger:'.steps',start:'top 75%'}}); }
  function initStats(){ if (!window.gsap || reduce) return; document.querySelectorAll('[data-counter]').forEach(el=>{const end=+el.dataset.counter; gsap.to({v:0},{v:end,duration:1.4,roundProps:'v',scrollTrigger:{trigger:el,start:'top 85%'},onUpdate(){el.textContent=Math.round(this.targets()[0].v)}})}) }
  function initMagnetic(){ if (reduce) return; document.querySelectorAll('.magnetic').forEach(el=>el.addEventListener('mousemove',e=>{const r=el.getBoundingClientRect(); el.style.transform=`translate(${(e.clientX-r.left-r.width/2)*.08}px, ${(e.clientY-r.top-r.height/2)*.1}px)`})); document.querySelectorAll('.magnetic').forEach(el=>el.addEventListener('mouseleave',()=>el.style.transform='')); }
  initHero(); initSteps(); initStats(); initMagnetic();
})();
