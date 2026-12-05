(() => {
  const root = document.documentElement;
  if (!root.classList.contains('ict-chime-preview')) return;

  const script = document.currentScript;
  const base = new URL('.', script.src);
  const route = location.pathname.split('/').pop() || 'index.html';
  const header = document.querySelector('header .header-inner');
  const sections = [
    ['home', 'index.html#home', 'الرئيسية'],
    ['markets', 'index.html#markets', 'الأسواق'],
    ['agenda', 'index.html#agenda', 'الأجندة'],
    ['decision', 'decision-center.html', 'مركز الفرص'],
    ['recs', 'index.html#recs', 'التوصيات'],
    ['more', 'tools.html', 'الأدوات']
  ];

  if (header) {
    const brand = header.querySelector('a.brand');
    if (brand) {
      const mark = document.createElement('span');
      mark.className = 'editorial-brand-mark';
      mark.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'editorial-brand-name';
      name.textContent = 'ICT بالعربي';
      const subtitle = document.createElement('small');
      subtitle.className = 'editorial-brand-subtitle';
      subtitle.textContent = 'مساحة المتداول العربي';
      const copy = document.createElement('span');
      copy.className = 'editorial-brand-copy';
      copy.append(name, subtitle);
      brand.replaceChildren(mark, copy);
      brand.classList.replace('brand', 'editorial-brand');
    }

    const nav = document.createElement('nav');
    nav.className = 'workbench-nav';
    nav.setAttribute('aria-label', 'التنقل الرئيسي');
    for (const [i, [, href, label]] of sections.entries()) {
      const link = document.createElement('a');
      link.href = new URL(href, base);
      link.textContent = label;
      link.dataset.ictIcon = ['home','markets','agenda','radar','recs','dashboard'][i];
      const icon = window.ICTSharedIcons?.makeIcon(link.dataset.ictIcon);
      if (icon) link.prepend(icon);
      nav.append(link);
    }
    header.insertBefore(nav, header.querySelector('.header-actions'));
    root.classList.add('has-workbench-nav');
    const updateNav = () => {
      const section = window.ICTNavigation?.currentSection(true);
      [...nav.children].forEach((link, i) => {
        const [key, href] = sections[i];
        if (key === section) link.setAttribute('aria-current', key === 'more' && route !== href ? 'location' : 'page');
        else link.removeAttribute('aria-current');
      });
    };
    // Some pages load the shared platform script after this file.
    if (!window.ICTNavigation && document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', updateNav, {once:true});
    else updateNav();
    window.addEventListener('hashchange', updateNav);
  }

  const main = document.querySelector('main.ict-page-content');
  if (!main || main.matches('#app,#ict-decision-8a')) return;
  const hero = main.querySelector(':scope > :is(.hero,.tools-hero,.ws-hero)');
  if (hero && hero !== main.firstElementChild) main.prepend(hero);
})();
