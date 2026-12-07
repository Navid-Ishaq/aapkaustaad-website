// R4.18.2: teacher presentation UI. No storage or answer writes here.
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export const mayTeach=a=>!!a&&a.mode==='practice'&&!a.shuffled;
export const nextNavigator=n=>({hidden:'right',right:'below',below:'hidden'}[n]||'hidden');
export function toggleLanguage(a,key){if(!a.permissions?.[key])return;const other=key==='es'?'en':'es';if(a[key]&&!a[other]){if(!a.permissions[other])return;a[other]=true;}a[key]=!a[key];}
export function correctIndex(q,fb){for(const x of [fb?.correct,q?.teachingCorrect,q?.correct])if(Number.isInteger(x)&&x>=0&&x<q.opts.length)return x;return null;}
export function buildClassChrome({a,toolbar,layout,nav,panel,enterExit,change,go}){
 const state=a.classView,top=node('div',undefined,'live-class-top'),left=node('div',undefined,'live-class-group live-class-left'),langs=node('div',undefined,'live-class-group live-class-languages'),right=node('div',undefined,'live-class-group live-class-right');
 top.setAttribute('role','group');top.setAttribute('aria-label','Live class controls');
 const control=(letter,label,fn,active,cls)=>{const b=node('button',letter,cls);b.type='button';b.title=label;b.setAttribute('aria-label',label);if(active!==undefined)b.setAttribute('aria-pressed',String(active));b.onclick=fn;return b;};
 const teaching=panel.querySelector('.live-class-teaching');
 for(const k of ['T','A','E','V','P','W','Q']){const existing=teaching&&[...teaching.children].find(b=>b.textContent===k);if(existing)left.append(existing);else{const b=control(k,k+' not available',()=>{});b.disabled=true;left.append(b);}}
 for(const [k,letter,label] of [['es','S','Español'],['en','D','English']]){const b=control(letter,label+' — show / hide',()=>change(()=>toggleLanguage(a,k)),!!a[k]);b.disabled=!a.permissions[k];langs.append(b);}
 right.append(control('F','Exit Live Class full screen',enterExit,true,'live-display'),control('C','Show / hide display controls',()=>change(()=>{state.controls=!state.controls;}),state.controls,'live-display'),control('N','Navigator: '+state.navigator+' — click to change',()=>change(()=>{state.navigator=nextNavigator(state.navigator);}),state.navigator!=='hidden','live-display'),control('G','Image: '+(a.imgSide?'Right':'Below')+' — click to change',()=>change(()=>{a.imgSide=!a.imgSide;}),!a.imgSide,'live-display'));

 // LIVE-CLASS-CINEMA-K
 const cinemaPalette=['#004951','#a92734','#510798','#1429b4','#075326','#a93508','#90065c','#00636f','#213c70','#633954','#355645','#473d87','#165b88','#744326','#244e55','#56335e','#304c82','#803644','#32613b','#663d17','#345b79','#6c286b','#203d57','#5b4931','#28645c','#593753','#374775','#783526','#31514b','#452d65'];
 layout.classList.toggle('live-cinema-on',!!state.cinema);
 layout.style.setProperty('--live-cinema-bg',cinemaPalette[a.index%cinemaPalette.length]);
 const cinematic=control(
  'K',
  state.cinema?'Cinematic colours: ON':'Cinematic colours: OFF',
  ()=>change(()=>{state.cinema=!state.cinema;}),
  !!state.cinema,
  'live-display live-cinema-toggle'
 );
 cinematic.textContent=state.cinema?'K ON':'K OFF';
 right.append(cinematic);

 const header=panel.querySelector('.question-toolbox-header');if(header)for(const b of [...header.querySelectorAll('button')])right.append(b);
 top.append(left,langs,right);
 toolbar.classList.add('live-class-toolbar');toolbar.hidden=!state.controls;
 nav.classList.add('live-class-nav');nav.hidden=state.navigator==='hidden';layout.classList.toggle('side',state.navigator==='right');layout.classList.toggle('live-nav-hidden',state.navigator==='hidden');
 const prev=control('‹','Previous question',()=>go(a.index-1),undefined,'live-class-arrow live-prev'),next=control('›','Next question',()=>go(a.index+1),undefined,'live-class-arrow live-next');prev.hidden=a.index<=0;next.hidden=a.index>=a.questions.length-1;
 return [top,toolbar,layout,prev,next];
}
