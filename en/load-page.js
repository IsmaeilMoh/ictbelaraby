(() => {
  'use strict';

  const directory = new URL('./', document.currentScript.src);
  const origin = new URL('../', directory);
  const path = location.pathname.slice(directory.pathname.length) || 'index.html';
  if (!/^(?:assets\/)?[A-Za-z0-9-]+\.html$/.test(path) || path === 'admin.html') return;
  const source = new URL(path, origin);

  async function load() {
    const response = await fetch(source);
    if (!response.ok) throw new Error('Could not load the page');
    const html = await response.text();
    const page = new DOMParser().parseFromString(html, 'text/html');
    page.documentElement.lang = 'en';
    page.documentElement.dir = 'ltr';
    const base = page.createElement('base');
    base.href = new URL('./', source).href;
    page.head.prepend(base);
    page.querySelectorAll('link[rel="canonical"], link[rel="manifest"], meta[name="robots"]').forEach(node => node.remove());
    const robots = page.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex';
    const dictionary = page.createElement('script');
    dictionary.src = new URL('strings.js', directory).href;
    page.head.prepend(robots, dictionary);
    const note = page.createElement('p');
    note.className = 'preview-language-note';
    note.textContent = 'English preview. Some tools, market commentary and live headlines are still in Arabic.';
    page.querySelector('body > header')?.after(note);
    document.open();
    document.write('<!doctype html>' + page.documentElement.outerHTML);
    document.close();
  }

  load().catch(() => {
    document.querySelector('main').textContent = 'This preview could not load. Refresh to try again.';
  });
})();
