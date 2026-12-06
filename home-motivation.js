import {defaults,valid} from './home-content-data.js?v=1';
import {chatConfig} from './student-chat-config.js';
const root=document.getElementById('an-motivation-show'),nav=document.querySelector('.detleng-nav');
if(root){
const position=()=>{if(nav)document.documentElement.style.setProperty('--an-nav-bottom',Math.max(0,nav.getBoundingClientRect().bottom)+'px');};position();window.addEventListener('resize',position);if(nav&&window.ResizeObserver)new ResizeObserver(position).observe(nav);
let data=defaults,lang=data.language,i=0,timer=0,chosen=false,touched=false;
const stage=root.querySelector('.an-mot-stage'),pause=root.querySelector('[data-pause]'),motion=matchMedia('(prefers-reduced-motion: reduce)');let manual=motion.matches||!data.auto;
const active=()=>data.slides.filter(s=>s.enabled);
function schedule(){clearTimeout(timer);if(!manual&&!document.hidden&&active().length>1)timer=setTimeout(()=>show(i+1),data.seconds*1000);}
function show(n){const a=active();i=(n+a.length)%a.length;const s=a[i];stage.style.background=s.bg;stage.style.setProperty('--mot-fg',s.fg);stage.lang=lang==='ro'?'ur-Latn':lang;stage.dir=lang==='ur'?'rtl':'ltr';['an-mot-heading','an-mot-copy','an-mot-end'].forEach((id,j)=>document.getElementById(id).textContent=s.text[lang][j]);document.getElementById('an-mot-count').textContent=(i+1)+' / '+a.length;root.querySelectorAll('[data-lang]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.lang===lang)));schedule();}
function sync(){pause.textContent=manual?'▶':'Ⅱ';pause.setAttribute('aria-pressed',String(manual));pause.setAttribute('aria-label',manual?'Play slideshow':'Pause slideshow');schedule();}
root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.lang){chosen=true;lang=b.dataset.lang;show(0);}else if(b.hasAttribute('data-pause')){touched=true;manual=!manual;sync();}else if(b.dataset.step)show(i+Number(b.dataset.step));});document.addEventListener('visibilitychange',schedule);motion.addEventListener('change',e=>{manual=e.matches||!data.auto;sync();});show(0);sync();
(async()=>{try{const r=await fetch(chatConfig.url+'/rest/v1/alnoor_home_content?id=eq.1&select=data',{headers:{apikey:chatConfig.publishableKey},cache:'no-store'});if(!r.ok)return;const rows=await r.json();if(!valid(rows[0]?.data))return;data=rows[0].data;if(!chosen)lang=data.language;if(!touched)manual=motion.matches||!data.auto;show(0);sync();}catch{}})();
}
