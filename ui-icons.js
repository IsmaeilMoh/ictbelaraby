
(()=>{
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  // Lucide 0.468.0 (ISC). See assets/lucide-LICENSE.txt.
  const ICONS={
    'home':'<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    'markets':'<line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/>',
    'news':'<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/>',
    'recs':'<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>',
    'agenda':'<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>',
    'ict':'<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    'links':'<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/>',
    'more':'<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    'workspace':'<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>',
    'intelligence':'<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
    'research':'<path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2"/><path d="M6.453 15h11.094"/><path d="M8.5 2h7"/>',
    'smartdesk':'<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
    'dashboard':'<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    'guardian':'<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    'checklist':'<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    'radar':'<path d="M19.07 4.93A10 10 0 0 0 6.99 3.34"/><path d="M4 6h.01"/><path d="M2.29 9.62A10 10 0 1 0 21.31 8.35"/><path d="M16.24 7.76A6 6 0 1 0 8.23 16.67"/><path d="M12 18h.01"/><path d="M17.99 11.66A6 6 0 0 1 15.77 16.67"/><circle cx="12" cy="12" r="2"/><path d="m13.41 10.59 5.66-5.66"/>',
    'xray':'<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="1"/><path d="M18.944 12.33a1 1 0 0 0 0-.66 7.5 7.5 0 0 0-13.888 0 1 1 0 0 0 0 .66 7.5 7.5 0 0 0 13.888 0"/>',
    'strategy':'<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    'replay':'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    'patterns':'<path d="M9 5v4"/><rect width="4" height="6" x="7" y="9" rx="1"/><path d="M9 15v2"/><path d="M17 3v2"/><rect width="4" height="8" x="15" y="5" rx="1"/><path d="M17 13v3"/><path d="M3 3v16a2 2 0 0 0 2 2h16"/>',
    'live':'<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    'dna':'<path d="m10 16 1.5 1.5"/><path d="m14 8-1.5-1.5"/><path d="M15 2c-1.798 1.998-2.518 3.995-2.807 5.993"/><path d="m16.5 10.5 1 1"/><path d="m17 6-2.891-2.891"/><path d="M2 15c6.667-6 13.333 0 20-6"/><path d="m20 9 .891.891"/><path d="M3.109 14.109 4 15"/><path d="m6.5 12.5 1 1"/><path d="m7 18 2.891 2.891"/><path d="M9 22c1.798-1.998 2.518-3.995 2.807-5.993"/>',
    'assistant':'<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>',
    'back':'<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    'theme':'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    'sun':'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    'close':'<path d="m18 6-12 12"/><path d="m6 6 12 12"/>',
    'clock':'<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16.5 12"/>',
    'refresh':'<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    'bookmark':'<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
    'install':'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    'trend-up':'<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
    'trend-down':'<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>',
    'scan-search':'<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/><path d="m16 16-1.9-1.9"/>',
    'candles':'<path d="M9 5v4"/><rect width="4" height="6" x="7" y="9" rx="1"/><path d="M9 15v2"/><path d="M17 3v2"/><rect width="4" height="8" x="15" y="5" rx="1"/><path d="M17 13v3"/><path d="M3 3v16a2 2 0 0 0 2 2h16"/>',
  };
  function makeIcon(name, cls='uii-svg'){
    const wrap=document.createElement('span');
    wrap.className=cls;
    const svg=document.createElementNS(NS,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('fill','none');
    svg.setAttribute('stroke','currentColor');
    svg.setAttribute('stroke-width','1.7');
    svg.setAttribute('stroke-linecap','round');
    svg.setAttribute('stroke-linejoin','round');
    svg.setAttribute('aria-hidden','true');
    svg.innerHTML=ICONS[name]||ICONS.more;
    wrap.append(svg);
    return wrap;
  }
  window.ICTSharedIcons=Object.freeze({makeIcon});
  function boxed(name, kind='uii-inlinebox'){
    const b=document.createElement('span');
    b.className=kind;
    b.append(makeIcon(name));
    return b;
  }
  function cleanLabel(el){
    if(!el)return;
    const nodes=[...el.childNodes];
    nodes.forEach(n=>{
      if(n.nodeType===3){ n.nodeValue=n.nodeValue.replace(/^[\s⌂▥▦↗☷◐◉◈✦◎←]+/u,'').trimStart(); }
    });
  }
  function prependOnce(el, marker, node){ if(!el || el.querySelector('.'+marker)) return; node.classList.add(marker); el.prepend(node); }

  const topNavMap={home:'home',markets:'markets',news:'news',recs:'recs',agenda:'agenda',ict:'ict',links:'links',more:'more'};
  document.querySelectorAll('.navigation a[data-page], .topbar nav a, .ws-nav a').forEach(a=>{
    let key=a.dataset.page || '';
    if(!key){
      const href=a.getAttribute('href')||'';
      if(href.includes('workspace')) key='workspace';
      else if(href.includes('intelligence')) key='intelligence';
      else if(href.includes('research')) key='research';
      else if(href.includes('smart-desk')) key='smartdesk';
      else if(href.includes('#agenda')) key='agenda';
      else if(href.includes('#recs')) key='recs';
      else if(href.includes('#ict')) key='ict';
      else key='home';
    }
    cleanLabel(a);
    prependOnce(a,'uii-linkmark',boxed(topNavMap[key]||key,'uii-inlinebox'));
  });

  document.querySelectorAll('.mobile-bottom a[data-page]').forEach(a=>{
    const key=topNavMap[a.dataset.page] || a.dataset.page || 'more';
    const old=a.querySelector('.nav-icon'); if(old) old.remove();
    prependOnce(a,'uii-mobilemark',boxed(key,'uii-iconbox'));
  });

  const themeBtn=document.getElementById('theme');
  if(themeBtn){
    const txt=themeBtn.firstChild; // remove stray text icon if any
    [...themeBtn.childNodes].forEach(n=>{ if(n.nodeType===3) n.nodeValue=''; });
    prependOnce(themeBtn,'uii-themebox',boxed('theme','uii-inlinebox'));
  }

  // Keep main header switch synchronized with the effective theme, not the
  // stored auto setting. This decorates the existing button; it does not
  // replace its original click listener or change localStorage.
  function syncThemeVisual(){
    if(!themeBtn)return;
    const mode=document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';
    const label=themeBtn.querySelector('#theme-label');
    const box=themeBtn.querySelector('.uii-themebox .uii-svg');
    const display=mode==='dark'?'داكن':'فاتح';
    if(label && label.textContent!==display)label.textContent=display;
    if(box && box.dataset.iconMode!==mode){
      box.dataset.iconMode=mode;
      const svg=box.querySelector('svg');
      if(svg)svg.innerHTML=mode==='light'?ICONS.sun:ICONS.theme;
    }
    themeBtn.setAttribute('title','المظهر الحالي: '+display+' — اضغط للتغيير');
    themeBtn.setAttribute('aria-label','المظهر الحالي: '+display+'، اضغط للتغيير');
  }
  if(themeBtn){
    const mo=new MutationObserver(syncThemeVisual);
    mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    // Native app code can update the label after the theme switch; maintain
    // the actual light/dark label without retriggering if no change is needed.
    const stateLabel=themeBtn.querySelector('#theme-label');
    if(stateLabel)mo.observe(stateLabel,{childList:true,characterData:true,subtree:true});
    syncThemeVisual();
  }
  const installBtn=document.getElementById('install');
  if(installBtn) prependOnce(installBtn,'uii-installbox',boxed('install','uii-inlinebox'));

  document.querySelectorAll('.go-home,.ws-back,.back').forEach(a=>prependOnce(a,'uii-backbox',boxed('back','uii-inlinebox')));

  document.querySelectorAll('.ict54-hub-links a').forEach(a=>{
    prependOnce(a,'uii-hublink',boxed(a.dataset.navIcon||'more','ict54-link-icon'));
  });

  const tabMap={dashboard:'dashboard',guardian:'guardian',checklist:'checklist',radar:'radar',xray:'xray',news:'news',strategy:'strategy',replay:'replay',patterns:'patterns',live:'live',dna:'dna',assistant:'assistant'};
  document.querySelectorAll('[data-tab]').forEach(btn=>{
    const key=tabMap[btn.dataset.tab] || 'more';
    cleanLabel(btn);
    prependOnce(btn,'uii-tabmark',boxed(key,'uii-tabbox'));
  });


  // Extra icons are hydrated after app.js renders and whenever the SPA changes sections.
  const hrefIcon = (href)=>{
    const h=String(href||'').toLowerCase();
    if(h.includes('#more'))return 'more';
    if(h.includes('#ict-structure'))return 'patterns';
    if(h.includes('#ict-briefing'))return 'news';
    if(h.includes('#dc-lifecycle')||h.includes('decision-center'))return 'recs';
    if(h.includes('#dc-advanced'))return 'guardian';
    if(h.includes('research'))return 'research';
    if(h.includes('intelligence'))return 'intelligence';
    if(h.includes('smart-desk'))return 'smartdesk';
    if(h.includes('workspace'))return 'workspace';
    if(h.includes('workflow'))return 'strategy';
    if(h.includes('assets'))return 'markets';
    if(h.includes('#agenda'))return 'agenda';
    if(h.includes('#recs'))return 'recs';
    if(h.includes('#academy'))return 'ict';
    if(h.includes('#ict'))return 'ict';
    if(h.includes('#markets'))return 'markets';
    if(h.includes('#calculators'))return 'guardian';
    return 'dashboard';
  };
  const actionGroups=[
    '.dc-actions','.dc-nav','.dc-result-controls','.dc-result-resources','.dc-result-chart','.preview-scan-links',
    '.asset-actions','.tools-actions','.hero-actions','.home-brief-actions','.r14-quick-actions','.workflow-link-trail',
    '.actions','.buttons','.ws-actions','.vault19-actions','.ict7a-actions','.case-actions','.pb-actions',
    '.vc-buttons','.readiness-actions','.p7-actions','.w7-actions','.ict-3c-buttons',
    '.ict-2e-actions','.ict-usd-actions','.ict-df-actions'
  ].join(',');
  const actionSelector=':is(button,a[href])';
  function actionIcon(element){
    const label=element.textContent.trim();
    if(/حفظ|إضافة/.test(label))return 'bookmark';
    if(/تصدير|تنزيل/.test(label))return 'install';
    if(/مسح|حذف|إيقاف/.test(label))return 'close';
    if(/تحديث|استعادة|إعادة/.test(label))return 'refresh';
    if(/فحص|بحث|اختبر/.test(label))return 'scan-search';
    return element.matches('a')?hrefIcon(element.getAttribute('href')):'checklist';
  }
  function hydrateActions(app){
    app.querySelectorAll(actionGroups).forEach(group=>{
      const controls=[...group.children].filter(child=>child.matches(actionSelector));
      group.classList.toggle('uii-action-grid',controls.length>0&&controls.length===group.children.length);
      controls.forEach(control=>{
        control.classList.add('uii-control');
        if(!control.querySelector('svg')){
          cleanLabel(control);
          prependOnce(control,'uii-actionmark',boxed(control.dataset.ictIcon||actionIcon(control),'uii-actionmark'));
        }
      });
    });
  }
  const app=document.getElementById('app')||document.querySelector('html[data-ict-unified] main');
  function hydrateApp(){
    if(!app)return;
    hydrateActions(app);
    const shortcuts='.dc-nav a,.workflow-link-trail a,.hero-actions a,.hero-pills a,.r14-quick-actions a,.asset-actions a,.asset-crumbs a,.tools-actions a,.preview-tool-row,.preview-scan-links a';
    const targets=[...app.querySelectorAll('[data-ict-icon],'+shortcuts),...document.querySelectorAll('.workbench-nav [data-ict-icon]')];
    targets.forEach(element=>{
      const explicit=element.dataset.ictIcon;
      const name=explicit||hrefIcon(element.getAttribute('href'));
      if(!Object.hasOwn(ICONS,name))return;
      if(element.matches('a'))element.classList.add('uii-action-link');
      if(!element.querySelector('svg'))prependOnce(element,'uii-actionmark',boxed(name,'uii-actionmark'));
    });
    app.querySelectorAll('.ict-center-group').forEach(group=>{
      const title=(group.querySelector('summary strong')?.textContent||'').trim();
      let key='more';
      if(title.includes('الأسواق'))key='markets';
      else if(title.includes('المختبرات'))key='research';
      else if(title.includes('إدارة'))key='workspace';
      else if(title.includes('التعليم'))key='ict';
      const holder=group.querySelector('.ict-center-icon');
      if(holder&&!holder.classList.contains('uii-ready')){
        holder.replaceChildren(makeIcon(key));holder.classList.add('uii-ready');
      }
    });
    app.querySelectorAll('.tool-card[href]').forEach(a=>{
      let g=a.querySelector('.tool-glyph');
      if(!g){g=document.createElement('span');g.className='tool-glyph';a.prepend(g);}
      if(g.classList.contains('uii-ready'))return;
      g.replaceChildren(makeIcon(hrefIcon(a.getAttribute('href'))));
      g.classList.add('uii-ready');
    });
    // Restrict icon embellishments to headings, never the live TradingView/price text.
    app.querySelectorAll('.section-title h2,.section-heading h2,.news-line h3,.rec-card h3').forEach(h=>{
      if(h.querySelector('.uii-headingmark'))return;
      const text=(h.textContent||'').trim();
      const name=/أبرز الأخبار|أخبار اقتصادية|الأخبار/.test(text)?'news':
        /التوصيات|تحليلات فنية/.test(text)?'recs':
        /الأجندة|التقويم/.test(text)?'agenda':null;
      if(name)prependOnce(h,'uii-headingmark',boxed(name,'uii-headingmark'));
    });
  }
  // The shared 6.8.3 theme script injects a bottom button on standalone pages;
  // relocate the *same button* into the header, preserving its click handler/storage.
  function relocateTheme(){
    const c=document.getElementById('ict68-theme-control');
    if(!c)return;
    const header=document.querySelector('.ws-header-content')||
      document.querySelector('.topbar .header-inner')||
      document.querySelector('.topbar');
    if(header&&!header.contains(c)){
      header.append(c);
      c.classList.add('uii-header-theme');
      c.setAttribute('title','تغيير المظهر');
    }
  }
  let queued=false;
  function schedule(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;hydrateApp();relocateTheme();});}
  // app.js generates pages asynchronously; run again for newly inserted cards.
  const obs=new MutationObserver(schedule);
  if(app)obs.observe(app,{childList:true,subtree:true});
  // Standalone button is appended to body at DOMContentLoaded.
  obs.observe(document.body,{childList:true});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});
  schedule();

})();
