"""Local browser regression checks. Install Playwright and its Chromium to run."""
import asyncio
import functools
import os
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
HASHES = (
    'home', 'markets', 'agenda', 'agenda/ict-impact-6b', 'recs', 'news',
    'ict', 'links', 'intelligence', 'academy', 'calculators', 'more',
)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            # Closing a page cancels any pending asset transfers.
            pass


async def isolate(page, base):
    async def route(request):
        if request.request.url.startswith(base):
            await request.continue_()
        else:
            await request.abort()
    await page.route('**/*', route)


async def check_page(browser, base, route, width):
    page = await browser.new_page(
        viewport={'width': width, 'height': 950}, service_workers='block',
        color_scheme='light', reduced_motion='reduce',
    )
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda response: errors.append(f'{response.status} {response.url}')
            if response.url.startswith(base) and response.status >= 400 else None)
    try:
        await isolate(page, base)
        await page.add_init_script("localStorage.setItem('ict-theme-mode', 'light')")
        await page.goto(base + route, wait_until='domcontentloaded')
        await page.evaluate('document.fonts.ready')
        state = await page.evaluate("""() => {
          const root = document.documentElement;
          const nav = [...document.querySelectorAll('.workbench-nav,.mobile-bottom,.ict-unity-dock')]
            .find(element => element.getClientRects().length && getComputedStyle(element).visibility === 'visible');
          return {
            theme: root.dataset.theme,
            colorScheme: getComputedStyle(root).colorScheme,
            themeColor: document.querySelector('meta[name="theme-color"]')?.content.toLowerCase(),
            themeControls: document.querySelectorAll('#theme,.ict-unity-theme,.ict-one-theme,#ict68-theme-control').length,
            overflow: root.scrollWidth - root.clientWidth,
            links: nav ? [...nav.querySelectorAll('a')].map(a => Boolean(a.querySelector('svg'))) : [],
          };
        }""")
        assert state['theme'] == state['colorScheme'] == 'dark', state
        assert state['themeColor'] == '#15161a', state
        assert state['themeControls'] == 0, state
        assert state['overflow'] <= 2, state
        if route != 'admin.html':
            assert state['links'] and all(state['links']), state
        assert not errors, errors
    finally:
        await page.close()


async def check_navigation(browser, base):
    page = await browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 950})
    await isolate(page, base)
    try:
        for route, label in (
            ('index.html#agenda/ict-impact-6b', 'الأجندة'),
            ('index.html#academy', 'الأدوات'),
            ('workflow.html', 'الأدوات'),
            ('assets/EURUSD.html', 'الأدوات'),
            ('decision-center.html', 'مركز الفرص'),
        ):
            await page.goto(base + route, wait_until='domcontentloaded')
            await expect(page.locator('.workbench-nav [aria-current]'), route).to_have_text([label])
        await page.goto(base + 'index.html', wait_until='domcontentloaded')
        manifest_url = await page.locator('link[rel="manifest"]').get_attribute('href')
        manifest = await (await page.request.get(base + manifest_url)).json()
        assert manifest['theme_color'].lower() == '#15161a', 'Unexpected app theme color'
        assert manifest['background_color'].lower() == '#ffffff', 'Unexpected app launch background'
        for route, selector in (
            ('analytics.html', '.stats article > span'),
            ('research.html', '#compare-rules'),
            ('trust.html', '#trust-app .security article > b'),
        ):
            await page.goto(base + route, wait_until='domcontentloaded')
            await page.add_style_tag(content='*{transition:none!important}')
            ratio = await page.locator(selector).first.evaluate(r"""element => {
              const luminance = color => color.match(/[\d.]+/g).slice(0, 3)
                .map(value => Number(value) / 255)
                .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
                .reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0);
              // These audited controls sit on solid, opaque card surfaces.
              for (let layer = element; layer; layer = layer.parentElement) {
                const background = getComputedStyle(layer).backgroundColor;
                if (!background.startsWith('rgb(')) continue;
                const levels = [luminance(getComputedStyle(element).color), luminance(background)];
                return (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
              }
              return 0;
            }""")
            assert ratio >= 4.5, (route, selector, ratio)
        await page.set_viewport_size({'width': 390, 'height': 950})
        await page.goto(base + 'index.html', wait_until='domcontentloaded')
        dock = page.locator('.mobile-bottom')
        await dock.get_by_role('link', name='الأجندة', exact=True).click()
        await page.wait_for_url('**#agenda')
        await expect(dock.locator('[aria-current]')).to_have_text('الأجندة')
        await expect(page.get_by_role('combobox', name='تصفية حسب التأثير')).to_be_visible()
        await page.locator('[data-calendar-week=next]').click()
        await expect(page.locator('[data-calendar-week=next]')).to_have_attribute('aria-pressed', 'true')
        await dock.get_by_role('link', name='الأدوات', exact=True).click()
        await page.wait_for_url('**/tools.html')
        await page.go_back(wait_until='domcontentloaded')
        await expect(page).to_have_url(re.compile(r'#agenda$'))
        await page.goto(base + 'smart-desk.html', wait_until='domcontentloaded')
        await page.locator('#desk-tab-live').press('ArrowLeft')
        await expect(page.locator('#tab-dna')).to_be_visible()
        await expect(page.locator('#desk-tab-dna')).to_have_attribute('aria-selected', 'true')
        dna = page.locator('#tab-dna')
        await expect(dna.locator(':scope > :first-child')).to_have_class('section-heading')
        await page.wait_for_function('document.documentElement.scrollWidth === 390')
        table = dna.get_by_role('region', name='جدول سجل الصفقات')
        assert await table.evaluate("e => e.scrollWidth > e.clientWidth && getComputedStyle(e).overflowX === 'auto'"), 'The journal table is not independently scrollable'
        await page.set_viewport_size({'width': 1440, 'height': 950})
        assert await dna.locator('.journal-layout').evaluate(
            "e => getComputedStyle(e).gridTemplateColumns.split(' ').length === 2"
        ), 'Expected two desktop journal columns'

    finally:
        await page.close()


async def run(base):
    routes = [
        p.relative_to(ROOT).as_posix()
        for p in sorted(ROOT.glob('*.html')) + sorted((ROOT / 'assets').glob('*.html'))
        if p.name != 'index_snippet.html' and not p.name.startswith('_qa_')
    ] + [f'index.html#{key}' for key in HASHES]
    cases = [(route, width) for route in routes for width in (320, 390, 1440)]
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path=os.getenv('ICT_CHROMIUM_EXECUTABLE'))
        pending = iter(cases)
        failures = []

        async def worker():
            for route, width in pending:
                try:
                    await check_page(browser, base, route, width)
                except Exception as error:
                    failures.append(f'{route} at {width}px: {error}')

        await asyncio.gather(*(worker() for _ in range(6)))
        if failures:
            raise AssertionError('\n'.join(failures))
        await check_navigation(browser, base)
        print(f'Passed {len(cases)} dark-only page checks, navigation, agenda and RTL tabs.')


if __name__ == '__main__':
    handler = functools.partial(QuietHandler, directory=ROOT)
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            asyncio.run(run(f'http://127.0.0.1:{server.server_port}/'))
        except Exception as error:
            if os.getenv('GITHUB_ACTIONS') == 'true':
                message = (str(error) or repr(error)).replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
                print(f'::error title=Browser regression::{message[:8000]}')
            raise
        finally:
            server.shutdown()
            worker.join()
