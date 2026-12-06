(()=>{'use strict';const root=document.getElementById('an-home-carousel'),nav=document.querySelector('.detleng-nav');if(!root)return;
function position(){if(nav)document.documentElement.style.setProperty('--an-nav-bottom',Math.max(0,nav.getBoundingClientRect().bottom)+'px');}
position();window.addEventListener('resize',position);if(nav&&window.ResizeObserver)new ResizeObserver(position).observe(nav);
const slides=[...root.querySelectorAll('figure')],dots=[...root.querySelectorAll('[data-index]')],pause=root.querySelector('[data-pause]'),motion=matchMedia('(prefers-reduced-motion: reduce)');let index=0,timer=0,manual=motion.matches,hover=false,focus=false,serial=0;
function load(i){const img=slides[i].querySelector('img');if(img.dataset.src){img.src=img.dataset.src;delete img.dataset.src;}return img;}
function stop(){clearTimeout(timer);timer=0;}
function schedule(){stop();if(!manual&&!hover&&!focus&&!document.hidden)timer=setTimeout(()=>show(index+1),3000);}
async function show(i){stop();const ticket=++serial;i=(i+slides.length)%slides.length;try{await load(i).decode();}catch(e){if(ticket===serial)schedule();return;}if(ticket!==serial)return;slides[index].hidden=true;slides[i].hidden=false;index=i;dots.forEach((d,j)=>d.setAttribute('aria-pressed',String(j===i)));load((i+1)%slides.length);schedule();}
function sync(){pause.textContent=manual?'▶':'Ⅱ';pause.setAttribute('aria-label',manual?'Play slideshow':'Pause slideshow');pause.setAttribute('aria-pressed',String(manual));schedule();}
root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-pause')){manual=!manual;sync();}else if(b.dataset.index!==undefined)show(Number(b.dataset.index));else if(b.dataset.step)show(index+Number(b.dataset.step));});
root.addEventListener('mouseenter',()=>{hover=true;stop();});root.addEventListener('mouseleave',()=>{hover=false;schedule();});root.addEventListener('focusin',()=>{focus=true;stop();});root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget)){focus=false;schedule();}});document.addEventListener('visibilitychange',schedule);motion.addEventListener('change',e=>{manual=e.matches;sync();});load(1);sync();})();
