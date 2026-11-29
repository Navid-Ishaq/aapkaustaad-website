(() => {
  'use strict';
  const root = document.querySelector('.an-public');
  if (!root) return;
  const page = root.querySelector('.about-page, .policies-page');
  if (!page) return;
  const isPolicy = page.classList.contains('policies-page');
  const prefix = isPolicy ? 'policies' : 'about';
  const title = page.querySelector('h1');
  const nav = page.querySelector('.'+prefix+'-language-nav');
  const sections = [...page.querySelectorAll('.'+prefix+'-language-section')];
  if (!title || !nav || sections.length !== 3) return;
  const hero = document.createElement('header');
  hero.className = 'an-public-hero';
  const kicker = document.createElement('div');
  kicker.className = 'an-public-kicker';
  kicker.textContent = isPolicy ? 'AL-NOOR · Student information' : 'AL-NOOR · Our academy';
  const subtitle = document.createElement('p');
  subtitle.textContent = isPolicy ? 'Learn with clarity. Progress with confidence.' : 'Building confidence through education.';
  title.before(hero); hero.append(kicker,title,subtitle);
  for (const section of sections) {
    const grid = document.createElement('div'); grid.className = 'an-public-grid';
    let card = null;
    for (const node of [...section.children]) {
      if (/^H[234]$/.test(node.tagName)) {
        // A heading with no body yet is retained as a subheading of its existing card.
        if (card && card.children.length === 1) node.classList.add('an-public-subheading');
        else {
          card = document.createElement('div'); card.className = 'an-public-card';
          if (!grid.children.length) card.classList.add('an-public-intro');
          grid.append(card);
        }
      }
      if (!card) { card=document.createElement('div');card.className='an-public-card an-public-intro';grid.append(card); }
      if (isPolicy && node.tagName==='P' && /^(Important:|Importante:|اہم)/i.test(node.textContent.trim())) node.classList.add('an-public-notice');
      card.append(node);
    }
    section.append(grid);
  }
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  function show(id) {
    if (!sections.some(s=>s.id===id)) id='english';
    for (const section of sections) section.hidden=section.id!==id;
    for (const link of links) link.setAttribute('aria-current', String(link.hash==='#'+id));
  }
  nav.addEventListener('click',event=>{
    const link=event.target.closest('a[href^="#"]');
    if (!link || !sections.some(s=>s.id===link.hash.slice(1)) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); history.pushState(null,'',link.hash); show(link.hash.slice(1));
  });
  window.addEventListener('popstate',()=>show(location.hash.slice(1)));
  window.addEventListener('hashchange',()=>show(location.hash.slice(1)));
  show(location.hash.slice(1));
  // Replace only the legacy animated CTA directly following the content wrapper.
  const old = page.nextElementSibling;
  if (old && old.querySelector('a[href="inquiry.html"]') && old.textContent.includes('Get Started with')) {
    const cta=document.createElement('div');cta.className='an-public-cta';
    const label=document.createElement('strong');label.textContent='Get Started with AL-NOOR';
    const actions=document.createElement('div');actions.className='an-public-actions';
    for(const [url,name] of [['inquiry.html','Enquire now'],['contact.html','Contact us']]){const a=document.createElement('a');a.href=url;a.textContent=name;actions.append(a);}
    cta.append(label,actions);old.replaceWith(cta);
  }
})();
