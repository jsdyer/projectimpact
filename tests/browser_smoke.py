"""CI browser smoke with actual content and no dependency on upstream sites."""
import http.server
import json
import os
from pathlib import Path
from functools import partial
import tempfile
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check():
    screenshots = ROOT / 'browser-checks'
    screenshots.mkdir(exist_ok=True)
    meta=json.loads((ROOT / 'dist/data/index.json').read_text())
    rows=json.loads((ROOT / 'dist/data/projects.json').read_text())
    item=rows[len(rows)//2]
    with tempfile.TemporaryDirectory() as temp:
        (Path(temp)/'projectimpact').symlink_to(ROOT / 'dist', target_is_directory=True)
        handler=partial(Quiet, directory=temp)
        server=http.server.ThreadingHTTPServer(('127.0.0.1',0), handler)
        thread=Thread(target=server.serve_forever,daemon=True)
        thread.start()
        url=f'http://127.0.0.1:{server.server_port}/projectimpact/'
        try:
            with sync_playwright() as player:
                browser=player.chromium.launch(headless=True, executable_path=os.getenv('CHROME_BIN'))
                page=browser.new_page(viewport={'width':1320, 'height':940})
                page.set_default_timeout(6000)
                page.route('**/assets/tool-metrics.js',lambda route: route.fulfill(content_type='application/javascript',body=''))
                errors=[]
                page.on('pageerror',lambda error:errors.append(str(error)))
                from browser_milestones import exercise
                exercise(page,url)
                page.set_viewport_size({'width':1320,'height':940})
                page.goto(url)
                page.wait_for_selector('.entry[open]')
                assert page.locator('#total').inner_text().replace(',','')==str(meta['count'])
                page.screenshot(path=str(screenshots/'desktop.png'))
                page.locator('#next').click()
                assert page.locator('#position').inner_text().startswith('11')
                page.locator('#prev').click()
                page.locator('#q').fill(item['id'])
                assert item['name'] in page.locator('.entry[open]').inner_text()
                assert item['id'] in page.locator('.entry[open] .primary').get_attribute('href')
                page.locator('#q').fill('not-a-match <img src=x onerror=alert()>')
                assert page.locator('.entry').count()==0 and page.locator('img').count()==0
                page.locator('#reset').click()
                page.locator('#region').select_option(item['region'][0])
                page.locator('#state').select_option(item['status'])
                page.locator('#year').select_option(item['start'][:4])
                page.locator('#sector').select_option(item['sector'])
                assert page.locator('.entry').count()>0
                page.goto(url+'?id='+item['id'])
                page.wait_for_selector('.entry[open]')
                assert item['id'] in page.locator('.entry[open]').inner_text()
                page.set_viewport_size({'width':390,'height':844})
                page.goto(url)
                page.wait_for_selector('#q')
                assert page.locator('#q').bounding_box()['y']<630
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.screenshot(path=str(screenshots/'mobile.png'))
                known={r['id'] for r in rows}
                early=next((n for n in meta['notices'] if n['id'] not in known),None)
                if early:
                    page.locator('#q').fill('#'+early['id'])
                    assert page.locator('#results .entry').count()==0
                    assert early['id'] in page.locator('#notice .also').inner_text()
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    page.locator('#notice .also button').click()
                    assert early['id'] in page.locator('.entry[open]').inner_text()
                    assert page.locator('#status').evaluate('e=>document.activeElement===e')
                    page.locator('#q').fill(item['id'])
                    if not page.locator('.entry').count():
                        page.locator('#notice .also button').click()
                        assert item['id'] in page.locator('.entry[open]').inner_text()
                    page.locator('#reset').click()
                page.locator('#comments').click()
                n=meta['notices'][0]
                page.locator('#region').select_option(n['region'][0])
                page.locator('#q').fill(n['id'])
                assert n['id'] in page.locator('.entry[open]').inner_text()
                assert page.locator('.entry[open] .document a.primary').first.get_attribute('href').endswith(
                    '/document/'+n['document']+'?culture=en-CA')
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.screenshot(path=str(screenshots/'comments.png'),full_page=True)
                page.set_viewport_size({'width':320,'height':700})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                # Saving is explicit. A filtered result still tracks every public notice on the project.
                key='coolcode:projectimpact:shortlist-v1'
                read='key => JSON.parse(localStorage.getItem(key))'
                assert page.evaluate(read,key) is None
                page.locator('.entry[open] .bookmark').click()
                saved=page.evaluate(read,key)
                assert saved[0]['id']==n['id']
                assert len(saved[0]['dates'])==len([x for x in meta['notices'] if x['id']==n['id']])
                saved[0]['checked']='2001-02-03T04:05:06Z'
                saved[0]['dates']=[{'document':n['document'],'end':'2001-04-16'},
                                   {'document':'999999999','end':'2001-05-03'}]
                page.evaluate('([key,rows])=>localStorage.setItem(key,JSON.stringify(rows))',[key,saved])
                page.reload()
                page.wait_for_selector('#shortlist')
                assert 'notice changes' in page.locator('#changeCount').inner_text()
                assert page.evaluate(read,key)==saved
                page.locator('#shortlist summary').click()
                page.wait_for_function('key=>JSON.parse(localStorage.getItem(key))[0].checked!=="2001-02-03T04:05:06Z"',arg=key)
                assert 'Date changed' in page.locator('#savedRows').inner_text()
                assert 'no longer listed' in page.locator('#savedRows').inner_text()
                assert '2001' in page.locator('#savedRows').inner_text()
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.screenshot(path=str(screenshots/'shortlist.png'))
                page.reload()
                page.wait_for_selector('#shortlist')
                assert page.locator('#changeCount').inner_text()==''
                if not page.locator('#shortlist').evaluate('e=>e.open'):
                    page.locator('#shortlist summary').click()
                page.locator('#savedRows button').click()
                assert page.evaluate(read,key) is None
                page.evaluate("() => {Storage.prototype.setItem=()=>{throw new Error('unavailable')}}")
                page.locator('.entry[open] .bookmark').click()
                assert page.locator('#savedCount').inner_text()=='1'
                assert 'this tab' in page.locator('#shelfStatus').inner_text()
                assert page.evaluate(read,key) is None
                page.locator('#q').fill('clean water')
                assert 'q=clean%20water' in page.locator('#pipe').get_attribute('href')
                page.route('**/data/projects.json*',lambda route:route.fulfill(body='[]'))
                page.goto(url)
                page.get_by_text('could not be verified',exact=False).wait_for()
                assert not page.locator('#explore').is_visible()
                assert not errors,errors
                browser.close()
        finally:
            server.shutdown()
            thread.join()
            server.server_close()
    print('Project Impact desktop, mobile, links, filters and integrity fallback passed')


if __name__=='__main__':
    check()
