"""Exercise source data, filtering, evidence downloads and mobile layout in CI."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import json,os,shutil,tempfile,threading
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
def main():
    slug=json.loads((ROOT/'tool.json').read_text())['id'];shots=ROOT/'browser-checks';shots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        shutil.copytree(ROOT/'dist',Path(temp)/slug)
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=temp));threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'));page=browser.new_page(viewport={'width':1280,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                page.goto(f'http://127.0.0.1:{server.server_port}/{slug}/');page.locator('#receipt option').first.wait_for(state='attached');page.locator('#rows tr').first.wait_for()
                assert page.locator('#chart svg').count()==1
                q = page.locator
                if q('#complete').is_enabled():
                    assert q('#matched').inner_text() == '24 / 24'
                    assert q('#chart .outcome-dot').count() == 24
                    assert q('#chart .forecast-dot').count() == 24
                    scores = q('#rows tr').evaluate_all('''rows => rows.map(row =>
                        Array.from(row.cells).slice(1,4).map(cell =>
                          Number(cell.innerText.replaceAll(',', '').split(' ')[0])))''')
                    q('#peak').click()
                    assert int(q('#cursor').input_value()) == max(range(24),key=lambda i:scores[i][1])
                    q('#largest').click()
                    assert int(q('#cursor').input_value()) == max(range(24),key=lambda i:abs(scores[i][2]))
                    q('#cursor').press('Home')
                    assert q('#hour').inner_text() == '00:00 EST'
                    q('#cursor').press('ArrowRight')
                    assert q('#hour').inner_text() == '01:00 EST'
                    q('#view-row').click()
                    assert page.evaluate('document.activeElement.id') == 'row-2'
                    q('#filter').select_option('pending')
                    assert q('#inspect').is_hidden() and q('#export').is_disabled()
                    assert q('#matched').inner_text() == '24 / 24'
                q('#newest').click()
                assert q('#filter').input_value()=='all'
                assert q('#receipt').input_value()==q('#receipt option').first.get_attribute('value')
                if q('#recent').is_enabled():
                    q('#recent').click()
                    assert q('#chart .outcome-dot').count() > 0
                if q('#complete').is_enabled():
                    q('#complete').click()
                with page.expect_download() as info:page.click('#export')
                download=info.value;assert download.suggested_filename.endswith('.csv')
                entities=page.locator('#entity option').count()
                if entities>1:page.select_option('#entity',index=1);assert page.locator('#rows tr').count()>0
                page.screenshot(path=str(shots/'desktop.png'),full_page=True)
                page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth');page.screenshot(path=str(shots/'mobile.png'),full_page=True)
                q('#chart svg').click(position={'x':50,'y':40})
                assert q('#cursor').input_value()=='0'
                q('#view-row').click()
                assert q('#rows tr[aria-current]').count()==1
                q('#back').click()
                assert page.url.endswith('#hourly')
                for width in (320, 1280):
                    page.set_viewport_size({'width':width,'height':840})
                    page.goto('about:blank')
                    page.goto(f'http://127.0.0.1:{server.server_port}/{slug}/?at=2026-12-14-23#rewind')
                    q('#rw-chart svg').wait_for()
                    assert '16,510 MW' == q('#rw-demand').inner_text()
                    assert 'exact match' in q('#rw-reading').inner_text()
                    assert q('.rw-dot').count()==25
                    q('#rw-gap').press('Enter')
                    assert '622 MW low' in q('#rw-reading').inner_text()
                    q('#rw-step').press('End')
                    assert '122 MW low' in q('#rw-reading').inner_text()
                    assert q('#rw-share').get_attribute('href')=='?at=2026-12-14-23&save=25#rewind'
                    q('#rewind summary').click()
                    assert '0cbb7a3cbf27abc950d1' in q('#rw-rows [aria-current] a').get_attribute('href')
                    assert '94dee028cf334638abd7' in q('#rw-observation').get_attribute('href')
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    q('#rw-picks button').nth(1).click()
                    assert 'The last was closer' in q('#rw-conclusion').inner_text()
                    assert '400 MW low' in q('#rw-reading').inner_text()
                    q('#rw-last').click()
                    assert 'exact match' in q('#rw-reading').inner_text()
                    q('#rw-day').select_option('2026-11-30')
                    page.wait_for_function("document.getElementById('rw-interval').innerText.includes('Nov 30')")
                    q('#rw-hour').select_option('00')
                    assert 'Nov 30' in q('#rw-interval').inner_text()
                    assert 'midnight' in q('#rw-interval').inner_text()
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                assert not errors,errors;browser.close()
        finally:server.shutdown()
if __name__=='__main__':main()
