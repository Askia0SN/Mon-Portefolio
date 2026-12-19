const nav = document.querySelector('nav');
const header = document.querySelector('.mast');
const toggle = document.querySelector('#toggle');
const links = document.querySelector('#liens');
const small = matchMedia('(max-width:1020px)');
const motion = matchMedia('(prefers-reduced-motion:no-preference)');

function menu(open) {
  toggle.hidden = !small.matches;
  toggle.setAttribute('aria-expanded', String(open));
  links.hidden = small.matches && !open;
  if (open) links.scrollTop = 0;
  header.classList.toggle('open', open);
}
menu(false);
toggle.addEventListener('click', () => menu(links.hidden));
small.addEventListener('change', () => menu(false));
nav.addEventListener('click', e => {
  if (e.target.closest('a')) menu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.classList.contains('open')) {
    menu(false);
    toggle.focus();
  }
});
for (const type of ['pointerdown','focusin']) {
  document.addEventListener(type, e => {
    if (!nav.contains(e.target) && header.classList.contains('open')) menu(false);
  });
}

function redirectLab() {
  if (/^#(?:home-?labs?|projets?-home-?labs?|laboratoires?|labs?-realises|labs?-(?:infra|cyber|reseau|windows|linux|cisco|ccna)|(?:cisco-)?ccna|windows-server|linux|cyber|sujets-cyber|cybersecurite|securebranch|identityflow|sentinel)$/i.test(location.hash)) {
    location.replace('#labs');
  }
}
window.addEventListener('hashchange', redirectLab);
redirectLab();


// Les onglets ne masquent les contenus qu’après leur initialisation.
function tabs(container) {
  const list = container.querySelector('[data-tablist]');
  const items = [...list.querySelectorAll('[data-tab]')];
  const panels = [...container.querySelectorAll('[data-panel]')];
  const vertical = list.classList.contains('lab-index');
  const activate = (index, focus = false) => {
    items.forEach((item, i) => {
      item.setAttribute('aria-selected', i === index);
      item.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (focus) items[index].focus();
    schedule();
  };
  list.setAttribute('role','tablist');
  list.setAttribute('aria-orientation',vertical ? 'vertical' : 'horizontal');
  items.forEach((item,i) => {
    item.setAttribute('role','tab');
    item.setAttribute('aria-controls', panels[i].id);
    panels[i].setAttribute('role','tabpanel');
    panels[i].setAttribute('aria-labelledby',item.id);
    item.addEventListener('click',()=>activate(i));
    item.addEventListener('keydown',event=>{
      const keys = {
        Home:0,End:items.length-1,
        [vertical?'ArrowUp':'ArrowLeft']:(i+items.length-1)%items.length,
        [vertical?'ArrowDown':'ArrowRight']:(i+1)%items.length
      };
      if(Object.hasOwn(keys, event.key)){
        event.preventDefault();
        activate(keys[event.key],true);
      }
    });
  });
  list.hidden = false;
  container.classList.add('enhanced');
  activate(0);
}

const viewer = document.querySelector('#viewer');
const title = viewer.querySelector('#viewer-title');
const body = viewer.querySelector('.viewer-body');
const close = viewer.querySelector('.close');
let previousFocus;
function show(trigger, label, content, media=false) {
  previousFocus = trigger;
  title.textContent = label;
  viewer.classList.toggle('media', media);
  body.replaceChildren(content);
  viewer.showModal();
  viewer.scrollTop = body.scrollTop = body.scrollLeft = 0;
}
close.addEventListener('click',()=>viewer.close());
viewer.addEventListener('click', e=>{
  if (e.target !== viewer) return;
  const box = viewer.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) viewer.close();
});
viewer.addEventListener('close',()=>{
  // Un autre aperçu peut déjà être ouvert lorsque l’événement « close » arrive.
  if (viewer.open) return;
  body.replaceChildren();
  previousFocus?.focus({preventScroll:true});
  previousFocus = null;
});

if (typeof viewer.showModal === 'function') {
  document.querySelectorAll('.study').forEach(details=>{
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'frame study-trigger';
    const lab = details.closest('.lab');
    const frame = lab.querySelector('.frame');
    const label = details.querySelector('summary').textContent;
    const caption = document.createElement('span');
    caption.textContent = 'Explorer le lab';
    button.setAttribute('aria-label',caption.textContent + ' ' + lab.querySelector('h3').textContent + ' · ' + label);
    button.append(frame.querySelector('img'), caption);
    button.setAttribute('aria-haspopup','dialog');
    const content = details.querySelector('.study-content');
    button.addEventListener('click',()=>show(button,'Laboratoire / ' + label,content));
    frame.replaceWith(button);
    details.remove();
  });
  document.querySelectorAll('a.zoom').forEach(link=>{
    link.setAttribute('aria-haspopup','dialog');
    link.addEventListener('click',event=>{
      if(event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      const photo = new Image();
      photo.src = link.href;
      photo.alt = link.querySelector('img').alt;
      const zoom = document.createElement('button');
      zoom.setAttribute('aria-pressed','false');
      zoom.setAttribute('aria-label','Zoom · '+photo.alt);
      zoom.append(photo);
      zoom.addEventListener('click',()=>{
        const full=zoom.getAttribute('aria-pressed')!=='true';
        zoom.setAttribute('aria-pressed',full);
        body.scrollLeft = (body.scrollWidth-body.clientWidth)/2;
        body.scrollTop = 0;
      });
      show(link, 'Aperçu',zoom,true);
    });
  });
}

// Un seul calcul par image pour la navigation, le fil et les décalages de profondeur.
const sections = [...document.querySelectorAll('main > section')];
const anchors = [...links.querySelectorAll('[href^="#"]')];
const progress = document.querySelector('.progress');
const rail = document.querySelector('.rail');
const portrait = document.querySelector('.portrait');
const bridge = document.querySelector('.engagements');
const scene = document.querySelector('.salon .event');
let queued = false;
let active = '';
const clamp = value => Math.max(0,Math.min(value,1));
function syncScroll() {
  queued = false;
  const top = scrollY;
  const height = innerHeight;
  const distance = Math.max(1,document.documentElement.scrollHeight-height);
  const boxes = sections.map(s=>s.getBoundingClientRect());
  const index = top >= distance-2 ? sections.length-1 :
    Math.max(0,boxes.findLastIndex(rect=>rect.top<=Math.max(header.offsetHeight+12,height*.32)));
  const sceneTop = scene.getBoundingClientRect().top;
  const current=sections[index].id;
  if (active !== current) {
    active = current;
    for (const a of anchors) {
      if (a.hash === '#' + current) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
  }
  header.classList.toggle('solid', top>14);
  progress.style.transform = 'scaleX(' + clamp(top/distance) + ')';
  rail.style.setProperty('--rail-start',boxes[0].height+'px');
  const depth = motion.matches ? Math.min(100,top*.09) : 0;
  portrait.style.setProperty('--depth',depth+'px');
  rail.style.setProperty('--trace', Math.max(0,top+height*.43-boxes[0].height)+'px');
  const passage=clamp((height-boxes[5].top)/(height+boxes[5].height));
  bridge.style.setProperty('--signal',motion.matches ? (12-125*passage) : 0);
  bridge.style.setProperty('--passage',motion.matches ? (clamp((passage-.34)*3.5)*100)+'%' : '50%');
  scene.style.setProperty('--drift',motion.matches ? (clamp(sceneTop/height)*5-2.5)+'%' : '0%');
}
function schedule() {
  if (!queued) requestAnimationFrame(syncScroll);
  queued = true;
}
document.querySelectorAll('[data-tabs]').forEach(tabs);
window.addEventListener('scroll',schedule,{passive:true});
window.addEventListener('resize',schedule);
motion.addEventListener('change',schedule);
if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(document.querySelector('main'));
schedule();

function waves(id,path) {
  const group=document.getElementById(id);
  for(let i=-18;i<=18;i++){
    const stroke=document.createElementNS('http://www.w3.org/2000/svg','path');
    stroke.setAttribute('d',path(i));
    stroke.setAttribute('opacity',.32-Math.abs(i)*.015);
    group.appendChild(stroke);
  }
}
for (const id of ['strands','outro-strands']) {
  waves(id,i=>`M0 ${105+i} C260 ${154-i} 535 ${i*2} 814 ${48+i*.8} S1250 ${96-i*2} 1440 ${54+i*.6}`);
}
waves('ribbons',i=>`M0 ${159+i*1.2} C300 ${248-2*i} 806 ${-30+2*i} 1440 ${91-i*1.4}`);

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const {isIntersecting,target} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      if (motion.matches) target.classList.add('arrive');
    }
  }, {rootMargin:'0px 0px -5%'});
  document.querySelectorAll('.reveal,.chapter>h2,.chapter>.title-row,.chapter .display').forEach(el=>observer.observe(el));
}
