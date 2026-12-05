(() => {
  const root = document.documentElement;
  if (!root.classList.contains('ict-chime-preview')) return;

  const script = document.currentScript;
  const base = new URL('.', script.src);
  const route = location.pathname.split('/').pop() || 'index.html';
  const header = document.querySelector('header .header-inner');
  const sections = [
    ['index.html#home', 'الرئيسية', ['home', '']],
    ['index.html#markets', 'الأسواق', ['markets']],
    ['index.html#agenda', 'الأجندة', ['agenda']],
    ['decision-center.html', 'مركز الفرص', []],
    ['index.html#recs', 'التوصيات', ['recs']],
    ['tools.html', 'الأدوات', ['ict', 'links', 'news', 'intelligence', 'academy', 'calculators']]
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
    for (const [i, [href, label]] of sections.entries()) {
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
      const hash = location.hash.slice(1).split('/')[0];
      const toolsSection = document.body.hasAttribute('data-ict-tools-navigation') && route !== 'decision-center.html';
      [...nav.children].forEach((link, i) => {
        const [href, , hashes] = sections[i];
        const active = route === 'index.html' ? hashes.includes(hash) : route === href || (toolsSection && href === 'tools.html');
        if (active) link.setAttribute('aria-current', href === 'tools.html' && route !== href ? 'location' : 'page');
        else link.removeAttribute('aria-current');
      });
    };
    updateNav();
    window.addEventListener('hashchange', updateNav);
  }

  const main = document.querySelector('main.ict-page-content');
  if (!main || main.matches('#app,#ict-decision-8a')) return;
  const hero = main.querySelector(':scope > :is(.hero,.tools-hero,.ws-hero)');
  if (hero && hero !== main.firstElementChild) main.prepend(hero);
})();
