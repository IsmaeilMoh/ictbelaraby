(() => {
  'use strict';

  const root = document.documentElement;
  const english = root.lang === 'en';
  const site = new URL('./', document.currentScript.src);
  const preview = new URL('en/', site);
  const pages = new Set(['index.html', 'analytics.html', 'assets.html', 'decision-center.html',
    'intelligence.html', 'research.html', 'smart-desk.html', 'tools.html', 'trust.html',
    'workflow.html', 'workspace.html', 'assets/AUDUSD.html', 'assets/BTCUSD.html', 'assets/DJ30.html',
    'assets/ETHUSD.html', 'assets/EURUSD.html', 'assets/GBPUSD.html', 'assets/NAS100.html',
    'assets/NZDUSD.html', 'assets/SP500.html', 'assets/USDCAD.html', 'assets/USDCHF.html',
    'assets/USDJPY.html', 'assets/WTI.html', 'assets/XAGUSD.html', 'assets/XAUUSD.html']);

  function counterpart(url, targetEnglish) {
    if (url.origin !== site.origin || !url.pathname.startsWith(site.pathname)) return null;
    const relative = url.pathname.slice(site.pathname.length).replace(/^en\//, '') || 'index.html';
    const page = relative === 'agenda.html' ? 'index.html' : relative;
    if (!pages.has(page)) return null;
    const result = new URL(page === 'index.html' && targetEnglish ? './' : page, targetEnglish ? preview : site);
    result.search = url.search;
    result.hash = relative === 'agenda.html' ? '#agenda' : url.hash;
    return result;
  }

  const translatedAttributes = ['alt', 'aria-label', 'placeholder', 'title'];
  function translate(value) {
    const key = value.trim().replace(/\s+/g, ' ');
    const translated = window.ICTEnglish?.[key];
    return typeof translated === 'string' ? value.replace(value.trim(), () => translated) : value;
  }

  function localize(container) {
    const nodes = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    while (nodes.nextNode()) {
      const node = nodes.currentNode;
      if (!node.parentElement?.closest('script,style,textarea,[contenteditable]')) node.nodeValue = translate(node.nodeValue);
    }
    const elements = [...(container.querySelectorAll?.('a[href],[alt],[aria-label],[placeholder],[title]') || [])];
    if (container instanceof Element) elements.unshift(container);
    for (const element of elements) {
      for (const attr of translatedAttributes) {
        const value = element.getAttribute(attr);
        if (value) element.setAttribute(attr, translate(value));
      }
      if (element.matches('a[href]:not(.ict-language-switch)')) {
        const href = element.getAttribute('href');
        if (!href || element.hasAttribute('download')) continue;
        const url = new URL(href, href.startsWith('#') ? location.href : document.baseURI);
        const localized = counterpart(url, true);
        if (localized) element.href = localized.href;
      }
    }
  }

  function update() {
    const header = document.querySelector('body > header :is(.header-inner,.ict-unity-header-inner)');
    const destination = counterpart(new URL(location.href), !english);
    if (header && destination) {
      let link = header.querySelector('.ict-language-switch');
      if (!link) {
        link = document.createElement('a');
        link.className = 'ict-language-switch';
        link.textContent = english ? 'العربية' : 'EN';
        link.lang = english ? 'ar' : 'en';
        link.hreflang = link.lang;
        link.setAttribute('aria-label', english ? 'عرض الصفحة بالعربية' : 'View this page in English');
        (header.querySelector('.header-actions') || header).append(link);
      }
      link.href = destination.href;
    }
    if (english) localize(document.documentElement);
  }

  function initialize() {
    update();
    const observer = new MutationObserver(records => {
      observer.disconnect();
      if (records.some(record => record.target === document.body || record.target.closest?.('header'))) {
        update();
      } else if (english) {
        for (const record of records) {
          if (record.type === 'characterData') {
            if (!record.target.parentElement?.closest('script,style,textarea,[contenteditable]')) {
              record.target.nodeValue = translate(record.target.nodeValue);
            }
          } else {
            for (const node of record.addedNodes) {
              if (node.nodeType === Node.ELEMENT_NODE) localize(node);
              else if (node.nodeType === Node.TEXT_NODE && !node.parentElement?.closest('script,style,textarea,[contenteditable]')) node.nodeValue = translate(node.nodeValue);
            }
          }
        }
      }
      observe();
    });
    function observe() {
      observer.observe(document.body, {childList: true, subtree: english, characterData: english});
    }
    observe();
    window.addEventListener('hashchange', update);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, {once: true});
  else initialize();
})();
