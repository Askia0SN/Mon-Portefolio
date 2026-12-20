(()=>{
'use strict';
// Primitives partagées par les schémas pédagogiques et la constellation.
function svgElement(tag,attrs={}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [key,value] of Object.entries(attrs)) element.setAttribute(key,value);
  return element;
}
function placeNodes(nodes,coords,width,height) {
  return coords.map(([x,y,limit],i)=>{
    nodes[i].style.setProperty('--x',x+'%');
    nodes[i].style.setProperty('--y',y+'%');
    nodes[i].style.setProperty('--limit',limit+'%');
    return {x:x*width/100,y:y*height/100};
  });
}
function watchSize(el,fn) {
  if ('ResizeObserver' in window) {
    new ResizeObserver(records=>{
      if (records[0].contentRect.width) fn();
    }).observe(el);
  } else {
    window.addEventListener('resize',fn);
    fn();
  }
}
function moveAmong(event,items,index) {
  const next = (index+1)%items.length;
  const prev = (index+items.length-1)%items.length;
  const map = {Home:0,End:items.length-1,ArrowLeft:prev,ArrowUp:prev,ArrowRight:next,ArrowDown:next};
  if (!Object.hasOwn(map,event.key)) return;
  event.preventDefault();
  items[map[event.key]].focus();
}

function architecture(id,small) {
  if (id==='securebranch') return {
    coords:[[50,14,28],[15,14,29],[85,14,30],[50,49,52],[24,81,44],[76,81,44]],
    edges:[[0,1,'vpn'],[0,2,'vpn'],[1,0,'backup'],[0,3,'down'],[3,4,'left'],[3,5,'right']]
  };
  if (id==='identityflow') return {
    coords:small ? [[24,11,47],[76,11,46],[76,45,46],[24,45,46],[24,78,46]]
      : [[10,43,20],[30,43,20],[50,43,20],[70,43,20],[90,43,20]],
    edges:[[0,1],[1,2],[2,3],[3,4]]
  };
  if (id==='sentinel') return {
    coords:small ? [[21,10,42],[79,10,42],[50,35,40],[50,59,40],[21,83,42],[79,83,42]]
      : [[12,19,22],[12,70,22],[37,45,26],[59,45,22],[85,19,24],[85,70,25]],
    edges:[[0,2,'merge'],[1,2,'merge'],[2,3],[3,4,'alert'],[4,5]]
  };
  return {coords:[[16,40,32],[50,40,34],[84,40,32]],edges:[[0,1],[1,2]]};
}

function route(a,b,type,h,small) {
  const midX=(a.x+b.x)/2, midY=(a.y+b.y)/2;
  const start='M'+a.x+' '+a.y, end=b.x+' '+b.y;
  switch (type) {
    case 'backup':
      return start+`C${a.x} ${h*.44} ${b.x-20} ${h*.44} ${end}`;
    case 'left': case 'right':
      return start+`C${b.x} ${a.y} ${b.x} ${a.y} ${end}`;
    case 'merge': case 'alert':
      return small
        ? start+`C${a.x} ${midY} ${b.x} ${midY} ${end}`
        : start+`C${midX} ${a.y} ${midX} ${b.y} ${end}`;
    default:return start+'L'+end;
  }
}

function drawMap(root) {
  const map = $('.map',root);
  const width = map.clientWidth, height = map.clientHeight;
  if (!width || !height) return;
  const small = width<510;
  const {coords,edges} = architecture(root.dataset.diagram,small);
  const svg = $('.connections',map);
  const points=placeNodes($$('.diagram-node',map),coords,width,height);
  svg.replaceChildren();
  for (const [i,j,type='line'] of edges) {
    const d = route(points[i],points[j],type,height,small);
    const base = svgElement('path',{d,class:'link '+type,'data-source':i,'data-target':j});
    svg.append(base);
    if (type!=='backup') {
      svg.append(svgElement('path',{d,'class':'stream',pathLength:100,style:'--delay:'+(i*.2)+'s'}));
    }
    if (type==='vpn' && !small) {
      const label = svgElement('text',{x:(points[i].x+points[j].x)/2,y:points[i].y-12,'text-anchor':'middle'});
      label.textContent='VPN';
      svg.append(label);
    }
    if (root.dataset.diagram!=='securebranch') {
      const length = base.getTotalLength();
      const a=base.getPointAtLength(.53*length), b=base.getPointAtLength(.53*length+1);
      const angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
      svg.append(svgElement('path',{d:'M-4 -4L0 0 -4 4',class:'direction',transform:`translate(${a.x} ${a.y}) rotate(${angle})`}));
    }
  }
  highlightMap(root,Number(root.dataset.activePart || 0));
}

function highlightMap(root,index) {
  for (const line of $$('.link',root)) {
    const related = index===7 ? line.classList.contains('backup') : index===6 ? line.classList.contains('vpn') :
      !line.classList.contains('backup') && [line.dataset.source,line.dataset.target].includes(String(index));
    line.classList.toggle('lit',related);
  }
}

function setupDiagram(root) {
  const buttons = $$('[data-part]',root), notes = $$('[data-explain]',root);
  const figure = $('.diagram-figure',root), bar = $('.step-controls',root);
  const svg = $('.connections',root), map = $('.map',root);
  const play = $('.play',bar);
  let timer, request, active = 0;
  function cancelPulse() {
    cancelAnimationFrame(request);
    for(const dot of $$('.traveller',svg)) dot.remove();
  }
  function travel(to) {
    cancelPulse();
    if (!motion.matches) return;
    // Dans Sentinel les deux journaux convergent avant la centralisation.
    const lines = $$('.link',svg).filter(path=>Number(path.dataset.target)===to && !path.classList.contains('backup'));
    const lights = lines.map(line=>{
      const dot=svgElement('circle',{class:'traveller',r:4});
      svg.append(dot);
      return {dot,line,length:line.getTotalLength()};
    });
    if (!lights.length) return;
    const start=performance.now();
    function move(time) {
      const fraction=Math.max(0,Math.min(1,(time-start)/920));
      for(const {dot,line,length} of lights) {
        const {x,y}=line.getPointAtLength(length*(.5-Math.cos(fraction*Math.PI)/2));
        dot.setAttribute('cx',x);
        dot.setAttribute('cy',y);
      }
      if(fraction<1 && svg.isConnected && motion.matches) request=requestAnimationFrame(move);
      else cancelPulse();
    }
    request=requestAnimationFrame(move);
  }
  function revealNote() {
    const body=root.closest('.viewer-body');
    const target=$('.diagram-caption',root);
    if (!body || !target.getClientRects().length) return;
    const area=body.getBoundingClientRect();
    const mapTop=figure.getBoundingClientRect().top;
    const bottom=target.getBoundingClientRect().bottom;
    // Ne déplacer que la vue de la fiche. La page de fond reste à sa place.
    if(bottom>area.bottom && target.clientWidth>root.clientWidth*.9) {
      const shift=Math.min(bottom-area.bottom+8,Math.max(0,mapTop-area.top-5));
      body.scrollBy({top:shift,behavior:motion.matches?'smooth':'instant'});
    }
  }
  function updatePlay() {
    if (!play) return;
    const state = timer ? 1 : active===buttons.length-1 ? 2 : 0;
    [...play.children].forEach((el,i)=>{ el.hidden = i!==state; });
  }
  function stop() {
    clearInterval(timer);
    timer=undefined;
    updatePlay();
  }
  function choose(index,manual=true) {
    if(manual) stop();
    active=index;
    root.dataset.activePart=String(index);
    buttons.forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(i===index));
      notes[i].hidden=i!==index;
    });
    $('.step-count',bar).textContent=String(index+1).padStart(2,'0');
    highlightMap(root,index);
    if (active===buttons.length-1) stop();
    updatePlay();
    if (manual || timer || index>0) travel(index);
  }
  buttons.forEach((button,i)=>{
    button.addEventListener('click',()=>{choose(i);revealNote();});
    button.addEventListener('keydown',event=>{
      moveAmong(event,buttons,i);
      if (button!==document.activeElement && buttons.includes(document.activeElement)) choose(buttons.indexOf(document.activeElement));
    });
  });
  for(const b of $$('[data-step]',bar)) b.addEventListener('click',()=>{
    choose((active+buttons.length+Number(b.dataset.step))%buttons.length);
    revealNote();
  });
  play?.addEventListener('click',()=>{
    if (timer) {stop();cancelPulse();return;}
    if (active===buttons.length-1) choose(0,false);
    revealNote();
    timer=setInterval(()=>choose(active+1,false),4700);
    updatePlay();
    if (active>0) travel(active);
  });
  const suspend = ()=>{stop();cancelPulse();};
  motion.addEventListener('change',suspend);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) suspend();});
  root.addEventListener('diagramclose',suspend);
  root.addEventListener('diagramopen',()=>{drawMap(root);choose(0,false);});
  if (play && 'IntersectionObserver' in window) {
    new IntersectionObserver(entries=>{
      if (!entries[0].isIntersecting) suspend();
    }).observe(root);
  }
  figure.hidden=false;
  bar.hidden=false;
  choose(0,false);
  whenNear(root,()=>watchSize(map,()=>drawMap(root)));
}

// Les positions décrivent un graphe, sans notion de niveau ni de classement.
function skillPositions(count, width, id) {
  if (width < 355 && ['automation','security','data'].includes(id)) {
    return Array.from({length:count},(_,i)=>[i%2?75:25, 10+Math.floor(i/2)*(count===6?31:23)+(i%2)*5,49]);
  }
  if (width < 540) {
    if (count===6) return [[49,37],[23,12],[77,12],[17,60],[83,61],[50,79]].map(([x,y])=>[x,y,40]);
    if (count===7) return [[50,38,38],[22,12,44],[78,12,44],[16,49,36],[84,50,35],[30,78,54],[76,77,47]];
    return Array.from({length:count},(_,i)=>{
      const row = Math.floor(i/3);
      return [[16,50,84][i%3], (count===12?9:12)+row*(count===12?24:31)+((i+row)%2)*3.4,33];
    });
  }
  const plans = {
    6:[[48,42],[16,22],[78,15],[86,60],[54,78],[19,69]],
    7:[[49,43],[13,20],[71,12],[86,45],[68,76],[25,75],[40,10]],
    9:[[49,44],[14,18],[44,10],[75,16],[89,45],[78,74],[55,80],[26,74],[12,47]],
    12:[[45,34],[14,15],[39,9],[67,13],[87,24],[70,44],[87,71],[62,76],[41,76],[16,74],[11,42],[34,55]]
  };
  return plans[count].map(([x,y])=>[x,y,count===12?22:count===9?24:27]);
}

function drawSkills(panel) {
  const field = $('.constellation',panel);
  const width = field.clientWidth;
  if (!width) return;
  const nodes = $$('.node',field);
  const id = panel.dataset.panel;
  const coords = skillPositions(nodes.length,width,id);
  field.classList.toggle('tight',width<355 && ['automation','security','data'].includes(id));
  const height = field.clientHeight;
  const svg = $('.connections',field);
  const points = placeNodes(nodes,coords,width,height);
  svg.replaceChildren();
  const pivot = {x:width*.49,y:height*.46};
  for (const s of [.28,.43]) {
    svg.append(svgElement('ellipse',{class:'orbit',cx:pivot.x,cy:pivot.y,rx:width*s,ry:height*s*.85,
      transform:'rotate(-13 '+pivot.x+' '+pivot.y+')'}));
  }
  // Relier chaque point à ses deux voisins les plus proches, puis au réseau.
  const pairs = new Set();
  const distance = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  points.forEach((a,i)=>{
    const nearest = points.map((b,j)=>({j,d:distance(a,b)})).filter(b=>b.j!==i).sort((u,v)=>u.d-v.d);
    for (const {j} of nearest.slice(0,2)) pairs.add([Math.min(i,j),Math.max(i,j)].join('-'));
  });
  // Un arbre couvrant évite les îlots lors d’un changement de format.
  const visited = new Set([0]);
  while (visited.size<points.length) {
    let edge, best=Infinity;
    for (const i of visited) {
      points.forEach((p,j)=>{
        const d = distance(points[i],p);
        if (!visited.has(j) && d<best) { best=d; edge=[i,j]; }
      });
    }
    visited.add(edge[1]);
    pairs.add(edge.sort((a,b)=>a-b).join('-'));
  }
  for (const pair of pairs) {
    const [i,j] = pair.split('-').map(Number);
    const a = points[i], b = points[j];
    const sign = (i+j)%2 ? .1 : -.1;
    const mid = [(a.x+b.x)/2+(a.y-b.y)*sign,(a.y+b.y)/2+(b.x-a.x)*sign];
    svg.append(svgElement('path',{'data-edge':pair, d:'M'+a.x+' '+a.y+'Q'+mid.join(' ')+' '+b.x+' '+b.y}));
  }
  const start = points.reduce((left,p)=>p.x<left.x?p:left);
  const end = points.reduce((right,p)=>p.x>right.x?p:right);
  svg.append(svgElement('path',{class:'feed',d:`M0 ${start.y+27}Q${start.x*.34} ${start.y} ${start.x} ${start.y}M${end.x} ${end.y}Q${width-15} ${end.y} ${width} ${end.y-32}`}));
  for(const [cx,cy] of [[1,start.y+27],[width-1,end.y-32]]) svg.append(svgElement('circle',{class:'joint',cx,cy,r:3.5}));
  lightEdges(panel,Number(panel.dataset.activeNode || 0));
}

function lightEdges(panel,index) {
  for (const path of $$('[data-edge]',panel)) {
    path.classList.toggle('lit',path.dataset.edge.split('-').includes(String(index)));
  }
}

function setupSkills(control) {
  const root = $('.skills-layout');
  const select = $('#domain',root);
  const compact = matchMedia('(max-width:900px)');
  const resize = ()=>{
    $('.domain-list',root).hidden = compact.matches;
    $('.domain-select',root).hidden = !compact.matches;
    for(const panel of control.panels) {
      panel.setAttribute('role',compact.matches?'region':'tabpanel');
      if(compact.matches) {
        panel.removeAttribute('aria-labelledby');
        panel.setAttribute('aria-label',$('.fallback-title',panel).textContent);
      } else {
        panel.removeAttribute('aria-label');
        panel.setAttribute('aria-labelledby','tab-'+panel.dataset.panel);
      }
    }
  };
  select.addEventListener('change',()=>control.activate(select.selectedIndex));
  root.addEventListener('tabchange',event=>{
    select.selectedIndex=event.detail.index;
    const panel=control.panels[event.detail.index];
    drawSkills(panel);
  });
  compact.addEventListener('change',resize);
  document.addEventListener('languagechange',resize);
  resize();
  for(const panel of control.panels) {
    const nodes = $$('.node',panel), notes = $$('[data-note]',panel);
    const field = $('.constellation',panel);
    let pinned=false;
    function activate(index) {
      if (panel.dataset.activeNode===String(index)) return;
      panel.dataset.activeNode=String(index);
      nodes.forEach((item,i)=>{
        item.setAttribute('aria-pressed',String(i===index));
        notes[i].hidden=i!==index;
      });
      lightEdges(panel,index);
    }
    nodes.forEach((node,i)=>{
      node.addEventListener('click',()=>{
        pinned=true;
        activate(i);
        const note=$('.skill-info',panel).getBoundingClientRect();
        const top=field.getBoundingClientRect().top;
        if(innerWidth<=900 && note.bottom>innerHeight && top>header.offsetHeight) {
          window.scrollBy({top:Math.min(note.bottom-innerHeight+12,top-header.offsetHeight),behavior:motion.matches?'smooth':'instant'});
        }
      });
      node.addEventListener('pointerenter',event=>{
        if (!pinned && event.pointerType==='mouse' && !panel.contains(document.activeElement?.closest('a'))) activate(i);
      });
      node.addEventListener('focus',()=>{pinned=true;activate(i);});
      node.addEventListener('keydown',event=>moveAmong(event,nodes,i));
    });
    field.hidden=false;
    activate(0);
    whenNear(panel,()=>watchSize(field,()=>drawSkills(panel)));
  }
}

function setupViewer() {
  const dialog = $('#viewer');
  if (typeof dialog.showModal !== 'function') return;
  const body = $('.viewer-body',dialog);
  const title = $('#viewer-title',dialog);
  const bar = $('.gallery-bar',dialog);
  const closer = $('.close',dialog);
  const magnify = $('#viewer-zoom',dialog);
  let restore, origin, gallery=[], index=0, start;
  function clean() {
    const content = $('.study-content',body);
    if (content && origin) {
      $('.diagram',content)?.dispatchEvent(new Event('diagramclose'));
      origin.append(content);
      origin=null;
    }
    body.replaceChildren();
    bar.hidden=true;
    gallery=[];
    start=null;
  }
  function present(trigger,label,isMedia) {
    restore=trigger;
    title.textContent=label;
    dialog.classList.toggle('media',isMedia);
    magnify.hidden=!isMedia;
    dialog.showModal();
    body.scrollTop=body.scrollLeft=0;
    closer.focus({preventScroll:true});
  }
  closer.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog) return;
    const rect=dialog.getBoundingClientRect();
    if(event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom) dialog.close();
  });
  dialog.addEventListener('close',()=>{
    if(dialog.open) return;
    clean();
    if (restore?.isConnected && restore.getClientRects().length) restore.focus({preventScroll:true});
    restore=null;
  });
  window.addEventListener('hashchange',()=>{ if (dialog.open) dialog.close(); });
  $$('[data-open]').forEach(button=>{
    const details=$('#detail-'+button.dataset.open);
    button.hidden=false;
    details.hidden=true;
    button.addEventListener('click',()=>{
      clean();
      origin=details;
      const content=$('.study-content',details);
      body.append(content);
      present(button,$('summary',details).textContent,false);
      $('.diagram',content)?.dispatchEvent(new Event('diagramopen'));
    });
  });
  function photoLabel(link) {
    const group=link.dataset.gallery;
    if (group==='admissions') return 'EPF Africa · '+$('#tab-'+link.closest('[data-panel]').dataset.panel).textContent;
    if (group==='saltis') return 'SALTIS 2026';
    if (group==='kalpe') return 'Kalpé 3.0';
    if (group==='mbaymi') return 'MBAY’MI CONSEIL';
    return $('#gallery-title').textContent;
  }
  magnify.addEventListener('click',()=>$('button',body)?.click());
  function photo(focus=false) {
    const link=gallery[index];
    title.textContent=photoLabel(link);
    const image=new Image();
    image.alt=$('img',link).alt;
    const zoom=document.createElement('button');
    zoom.type='button';
    function scale(full) {
      zoom.setAttribute('aria-pressed',String(full));
      const name=$(full?'#zoom-out':'#zoom-in').textContent;
      $('span',magnify).textContent=name;
      magnify.setAttribute('aria-label',name);
      zoom.setAttribute('aria-label',name+' · '+image.alt);
      body.scrollTop=0;
      body.scrollLeft=Math.max(0,(body.scrollWidth-body.clientWidth)/2);
    }
    zoom.append(image);
    zoom.addEventListener('click',event=>{
      if (start?.swipe && event.detail){start=null;return;}
      for(const transition of image.getAnimations()) transition.cancel();
      const full=zoom.getAttribute('aria-pressed')!=='true';
      const rect=image.getBoundingClientRect();
      const x=event.detail?(event.clientX-rect.left)/rect.width:.5;
      const y=event.detail?(event.clientY-rect.top)/rect.height:.5;
      scale(full);
      if(full) {
        body.scrollLeft=x*image.offsetWidth-body.clientWidth/2;
        body.scrollTop=y*image.offsetHeight-body.clientHeight/2;
      }
      if(motion.matches && image.naturalWidth && image.animate) {
        const end=image.getBoundingClientRect();
        const dx=rect.left-end.left, dy=rect.top-end.top;
        image.animate([
          {transformOrigin:'0 0',transform:'translate('+dx+'px,'+dy+'px) scale('+(rect.width/end.width)+')'},
          {transformOrigin:'0 0',transform:'none'}
        ],{duration:280,easing:'cubic-bezier(.22,.72,.26,1)'});
      }
    });
    image.src=link.href;
    body.replaceChildren(zoom);
    scale(false);
    bar.hidden=gallery.length===1;
    $('.counter',bar).textContent=String(index+1).padStart(2,'0')+' / '+String(gallery.length).padStart(2,'0');
    if (focus) zoom.focus({preventScroll:true});
  }
  function move(n) {
    if(gallery.length<2) return;
    index=(index+n+gallery.length)%gallery.length;
    photo(body.contains(document.activeElement));
  }
  for(const link of $$('a.zoom')) {
    link.setAttribute('aria-haspopup','dialog');
    link.addEventListener('click',event=>{
      if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      clean();
      gallery=$$('a.zoom').filter(el=>el.dataset.gallery===link.dataset.gallery);
      index=gallery.indexOf(link);
      photo();
      present(link,photoLabel(link),true);
    });
  }
  for(const b of $$('[data-move]',bar)) b.addEventListener('click',()=>move(Number(b.dataset.move)));
  dialog.addEventListener('keydown',event=>{
    if (!gallery.length || $('button',body).getAttribute('aria-pressed')==='true') return;
    if (['ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      move(event.key==='ArrowLeft'?-1:1);
    }
  });
  // Conserver le défilement natif du visuel lorsqu’il est agrandi.
  body.addEventListener('touchstart',event=>{
    start=null;
    if (gallery.length<2 || event.touches.length!==1 || $('button',body).getAttribute('aria-pressed')==='true') return;
    const touch=event.touches[0];
    start={x:touch.clientX,y:touch.clientY,swipe:false};
  },{passive:true});
  body.addEventListener('touchend',event=>{
    if (!start || event.touches.length) return;
    const dx=event.changedTouches[0].clientX-start.x, dy=event.changedTouches[0].clientY-start.y;
    if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.6) {
      start.swipe=true;
      move(dx<0?1:-1);
    }
  },{passive:true});
}

const $=(selector,where=document)=>where.querySelector(selector);
const $$=(selector,where=document)=>[...where.querySelectorAll(selector)];
const doc=document.documentElement;
const nav=$('.mast nav'), header=$('.mast'), toggle=$('#toggle'), links=$('#liens');
const small=matchMedia('(max-width:1020px)');
const motion=matchMedia('(prefers-reduced-motion:no-preference)');
const sections=$$('main > section');
const anchors=$$('a[href^="#"]',links);
const choices=$$('[data-lang]');
const groups=$$('.nav-group');
const clamp=value=>Math.max(0,Math.min(value,1));
const storageKey='mlt-language';

// Au premier saut, calculer les hauteurs des chapitres dans le flux naturel
// avant que le navigateur ne fixe la destination du défilement animé.
function prepareAnchors() {
  if (!doc.hasAttribute('data-navigating')) doc.setAttribute('data-navigating','');
}
if (location.hash) prepareAnchors();
for(const type of ['pointerdown','click']) {
  document.addEventListener(type,event=>{
    if(event.target.closest('a[href^="#"]')) prepareAnchors();
  },{capture:true,passive:true});
}

function switchLanguage(lang, remember=true) {
  if(!['fr','en'].includes(lang)) return;
  if(remember) {
    try {localStorage.setItem(storageKey,lang);} catch { /* Navigation privée */ }
  }
  if (doc.lang===lang) return;
  const mark=sections.findLast(el=>el.getBoundingClientRect().top<=header.offsetHeight+18);
  const before=mark?.getBoundingClientRect().top;
  const end=scrollY+innerHeight>=doc.scrollHeight-4;
  // data-i ne contient que le balisage typographique échappé par le générateur.
  for (const el of $$('[data-i]')) {
    const field=el.tagName==='SPAN'?'innerHTML':'textContent';
    const old=el[field];
    el[field]=el.dataset.i;
    el.dataset.i=old;
  }
  for(const attr of ['alt','aria-label','title','content','href']) {
    const key='data-i-'+attr;
    for(const el of $$('['+key+']')) {
      const old=el.getAttribute(attr);
      el.setAttribute(attr,el.getAttribute(key));
      el.setAttribute(key,old);
    }
  }
  const person=$('[data-person]');
  const json=person.textContent;
  person.textContent=person.dataset.person;
  person.dataset.person=json;
  doc.lang=lang;
  for (const link of choices) {
    if (link.dataset.lang===lang) link.setAttribute('aria-current','true');
    else link.removeAttribute('aria-current');
  }
  if(location.protocol!=='file:') {
    const address=new URL(lang==='en'?'en.html':'./',location.href);
    address.hash=location.hash;
    address.search=location.search;
    history.replaceState(history.state,'',address);
  }
  document.dispatchEvent(new Event('languagechange'));
  if (mark) {
    const target=end?doc.scrollHeight:scrollY+mark.getBoundingClientRect().top-before;
    window.scrollTo({top:target,behavior:'instant'});
  }
  if(remember && motion.matches && document.body.animate) {
    $('main').animate([{opacity:.63},{opacity:1}],{duration:260,easing:'ease-out'});
  }
}
for(const link of choices) link.addEventListener('click',event=>{
  if(event.ctrlKey||event.shiftKey||event.metaKey||event.altKey) return;
  event.preventDefault();
  switchLanguage(link.dataset.lang);
});
try {
  if(doc.lang==='fr' && localStorage.getItem(storageKey)==='en') switchLanguage('en',false);
} catch { /* Les deux pages restent accessibles même sans stockage local. */ }

function closeGroups(except) {
  for (const group of groups) if(group!==except) group.open=false;
}
function menu(open) {
  toggle.hidden=!small.matches;
  toggle.setAttribute('aria-expanded',String(open));
  links.hidden=small.matches&&!open;
  if(open) links.scrollTop=0;
  else closeGroups();
  header.classList.toggle('open',open);
}
menu(false);
toggle.addEventListener('click',()=>menu(links.hidden));
small.addEventListener('change',()=>menu(false));
for(const group of groups) {
  $('summary',group).addEventListener('click',()=>closeGroups(group));
  $('summary',group).addEventListener('keydown',event=>{
    if (event.key!=='ArrowDown') return;
    event.preventDefault();
    closeGroups(group);
    group.open=true;
    $('a',group).focus();
  });
}
nav.addEventListener('click',event=>{
  const a=event.target.closest('a[href^="#"]');
  if(!a) return;
  menu(false);
  $(a.hash)?.focus({preventScroll:true});
});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape' || $('dialog[open]')) return;
  const group=groups.find(g=>g.open);
  if(group) {group.open=false;$('summary',group).focus();}
  else if(header.classList.contains('open')) {menu(false);toggle.focus();}
});
for (const type of ['pointerdown','focusin']) {
  document.addEventListener(type,event=>{
    closeGroups(event.target.closest('.nav-group'));
    if (!nav.contains(event.target) && header.classList.contains('open')) menu(false);
  });
}

// Onglets à activation automatique, pilotables par les flèches et Début/Fin.
function tabs(container) {
  const list=$('[data-tablist]',container);
  const items=$$('[data-tab]',list);
  const panels=$$('[data-panel]',container);
  const vertical=!list.classList.contains('case-tabs');
  function activate(index,focus=false) {
    if(!items[index]) return;
    items.forEach((item,i)=>{
      item.setAttribute('aria-selected',String(i===index));
      item.tabIndex=i===index?0:-1;
      panels[i].hidden=i!==index;
    });
    if(focus) items[index].focus();
    container.dispatchEvent(new CustomEvent('tabchange',{detail:{index}}));
    schedule();
  }
  list.setAttribute('role','tablist');
  list.setAttribute('aria-orientation',vertical?'vertical':'horizontal');
  items.forEach((item,i)=>{
    item.setAttribute('role','tab');
    item.setAttribute('aria-controls',panels[i].id);
    panels[i].setAttribute('role','tabpanel');
    panels[i].setAttribute('aria-labelledby',item.id);
    item.addEventListener('click',()=>activate(i));
    item.addEventListener('keydown',event=>{
      const keys={Home:0,End:items.length-1,
        [vertical?'ArrowUp':'ArrowLeft']:(i+items.length-1)%items.length,
        [vertical?'ArrowDown':'ArrowRight']:(i+1)%items.length};
      if(Object.hasOwn(keys,event.key)){
        event.preventDefault();
        activate(keys[event.key],true);
      }
    });
  });
  list.hidden=false;
  container.classList.add('enhanced');
  activate(0);
  return {items,panels,activate};
}

function handleHash(follow=false) {
  const hash=location.hash.toLowerCase();
  const firstJump=hash && !doc.hasAttribute('data-navigating');
  if(hash) prepareAnchors();
  if(firstJump) document.getElementById(hash.slice(1))?.scrollIntoView({behavior:'instant'});
  let id;
  const labIndex=labControl.items.findIndex(item=>'#'+item.dataset.tab===hash || '#fiche-'+item.dataset.tab===hash);
  if(labIndex!==-1) {
    labControl.activate(labIndex);
    id='labs';
  } else if (/^#(?:home-?labs?|projets?-home-?labs?|laboratoires?|labs?-realises|labs?-(?:infra|cyber|reseau|windows|linux|cisco|ccna)|(?:cisco-)?ccna|windows-server|linux|cyber|sujets-cyber|cybersecurite)$/i.test(hash)) {
    id='labs';
  } else if(hash==='#extras'||hash==='#extras-title') id='innovation';
  else if(hash==='#apropos') id='a-propos';
  if (id) {
    history.replaceState(history.state,'','#'+id);
    const destination=$('#'+id);
    destination.scrollIntoView({behavior:follow && motion.matches?'smooth':'instant'});
    if (follow) destination.focus({preventScroll:true});
  }
}

function setupCopy() {
  const button=$('#copy'), email=$('#email'), status=$('.copy-status');
  let timer;
  function clear() {
    button.classList.remove('copied');
    status.textContent='';
    clearTimeout(timer);
  }
  function selectEmail() {
    const range=document.createRange();
    range.selectNodeContents(email);
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  document.addEventListener('languagechange',clear);
  button.hidden=false;
  button.addEventListener('click',async()=>{
    clear();
    let ok=false;
    try {
      await navigator.clipboard.writeText(email.textContent);
      ok=true;
    } catch {
      selectEmail();
      try { ok=document.execCommand('copy'); } catch { /* Sélection manuelle conservée. */ }
      if(ok) window.getSelection().removeAllRanges();
    }
    button.classList.toggle('copied',ok);
    status.textContent=$(ok?'#copied':'#failed').textContent;
    timer=setTimeout(clear,ok?3200:8000);
  });
}

const progress=$('.progress'), rail=$('.rail'), hero=$('.portrait');
const bridge=$('.engagements'), scene=$('.salon .event'), timeline=$('.timeline');
const jobs=$$('.timeline article'), logos=$$('.logo-zone');
function whenNear(node,initialize) {
  if(!('IntersectionObserver' in window)) return initialize();
  const observer=new IntersectionObserver(records=>{
    if (!records.some(entry=>entry.isIntersecting)) return;
    observer.disconnect();
    initialize();
  },{rootMargin:'500px 0px'});
  observer.observe(node);
}
let queued=false, active='';
function schedule() {
  if(!queued) requestAnimationFrame(syncScroll);
  queued=true;
}
function syncScroll() {
  queued=false;
  const top=scrollY, height=innerHeight;
  const distance=Math.max(1,doc.scrollHeight-height);
  const boxes=sections.map(s=>s.getBoundingClientRect());
  const index=top>=distance-2?sections.length-1:
    Math.max(0,boxes.findLastIndex(rect=>rect.top<=Math.max(header.offsetHeight+16,height*.32)));
  const current=sections[index].id;
  const near=id=>{const box=boxes[sections.findIndex(el=>el.id===id)];return box.top<height+180&&box.bottom>-180;};
  const timelineBox=near('experiences')?timeline.getBoundingClientRect():null;
  const sceneTop=near('innovation')?scene.getBoundingClientRect().top:null;
  const logoBox=near('associations')?bridge.getBoundingClientRect():null;
  const jobPositions=timelineBox?jobs.map(job=>job.getBoundingClientRect().top):[];
  if(active!==current) {
    active=current;
    for(const a of anchors) {
      if(a.hash==='#'+current) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
  }
  header.classList.toggle('solid',top>14);
  progress.style.transform='scaleX('+clamp(top/distance)+')';
  rail.style.setProperty('--rail-start',boxes[0].height+'px');
  const depth=motion.matches?Math.min(100,top*.09):0;
  hero.style.setProperty('--depth',depth+'px');
  rail.style.setProperty('--trace',Math.max(0,top+height*.46-boxes[0].height)+'px');
  if(logoBox) {
    const passage=clamp((height-logoBox.top)/(height+logoBox.height));
    bridge.style.setProperty('--signal',motion.matches?14-135*passage:0);
    bridge.style.setProperty('--lift',(motion.matches?(passage-.5)*-13:0)+'px');
  }
  if(sceneTop!==null) scene.style.setProperty('--drift',motion.matches?(clamp(sceneTop/height)*5-2.5)+'%':'0%');
  if(timelineBox) {
    timeline.style.setProperty('--time',motion.matches?clamp((height*.64-timelineBox.top)/timelineBox.height):1);
    jobs.forEach((job,i)=>job.classList.toggle('lit',!motion.matches||jobPositions[i]<height*.64));
  }
}

function waves(group,curve,n=15) {
  const strokes=[];
  for(let i=-n;i<=n;i++){
    strokes.push(svgElement('path',{d:curve(i),opacity:.3-Math.abs(i)*.017}));
  }
  group.replaceChildren(...strokes);
}
for(const group of [$('#strands'),$('#outro-strands')]) {
  waves(group,i=>`M0 ${105+i} C260 ${154-i} 535 ${i*2} 814 ${48+i*.8} S1250 ${96-i*2} 1440 ${54+i*.6}`);
}

// Les courbes passent à l’extérieur des deux motifs. En colonne, la liaison
// traverse la marge gauche, au-delà des blocs de texte.
function redrawBridge() {
  const svg=$('.bridge svg');
  const width=svg.clientWidth;
  const h=logos[0].offsetHeight;
  const mobile=matchMedia('(max-width:700px)').matches;
  const x=logos.map(logo=>(width-bridge.clientWidth)/2+logo.parentElement.offsetLeft+logo.offsetWidth/2);
  const y=logos[1].parentElement.offsetTop;
  svg.setAttribute('viewBox','0 0 '+width+' '+svg.clientHeight);
  function curve(i) {
    const [left,right]=x;
    const r=h*.455;
    if (!mobile) {
      const high=h*.093+i*.64, low=h*.907-i*.67;
      return `M-5 ${h*.6+i} C${left-r} ${h*.67-i} ${left-r} ${high} ${left} ${high} C${left+r*1.8} ${high} ${right-r*1.8} ${low} ${right} ${low} S${width-r} ${h*.37+i} ${width+5} ${h*.41-i}`;
    }
    const gap=Math.max(13,(width-bridge.clientWidth)/2-5);
    const turn=width-gap;
    return `M-5 ${h*.33+i} Q${left-r} ${h*.075-i*.4} ${left} ${h*.075+i*.5} C${turn+20} ${h*.075+i} ${turn+32} ${h*.93-i} ${left} ${h*.93-i*.6} S${gap} ${h*.89-i} ${gap} ${h+33} L${gap} ${y+h*.45} C${gap} ${y+h*.8+i} ${left-r} ${y+h*.91+i*.4} ${left} ${y+h*.91+i*.4} S${turn-14} ${y+h*.58-i*.5} ${width+5} ${y+h*.5+i}`;
  }
  waves($('#ribbons'),curve,mobile?8:12);
  for (const path of $$(':scope>path',svg)) path.setAttribute('d',curve(0));
}

sections.forEach(el=>{el.tabIndex=-1;});
for (const el of $$('.memory,.app')) el.tabIndex=-1;
for (const el of $$('.diagram')) setupDiagram(el);
const labControl=tabs($('.lab-browser'));
tabs($('.case-gallery'));
setupSkills(tabs($('.skills-layout')));
setupViewer();
setupCopy();
whenNear(bridge,()=>watchSize(bridge,redrawBridge));
watchSize($('main'),schedule);
window.addEventListener('scroll',schedule,{passive:true});
window.addEventListener('resize',schedule);
window.addEventListener('hashchange',()=>handleHash(true));
motion.addEventListener('change',schedule);
document.addEventListener('languagechange',()=>{redrawBridge();schedule();});
for (const a of $$('a[data-related]')) {
  a.addEventListener('click',()=>{
    const target=document.getElementById(a.dataset.related);
    if(target) target.focus({preventScroll:true});
  });
}
handleHash();
schedule();

if ('IntersectionObserver' in window) {
  const observer=new IntersectionObserver(entries=>{
    for(const {isIntersecting,target} of entries) {
      if(!isIntersecting) continue;
      observer.unobserve(target);
      if(motion.matches) target.classList.add('arrive');
    }
  },{rootMargin:'0px 0px -4%'});
  for (const el of $$('.reveal,.chapter>h2,.chapter>.title-row,.chapter .display,.skills-layout')) observer.observe(el);
}
})();
