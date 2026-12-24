"""Time-travel filters, disclosure, multi-layout and links to the core inventory."""
def exercise(page,base):
    page.goto(base+'milestones/#project=contrecoeur')
    page.wait_for_selector('#matrix button')
    assert '210 days' in page.inner_text('#highlights')
    assert '80116' in page.inner_text('#registry')
    assert 'in-water' in page.inner_text('#events')
    page.fill('#until','2025-12')
    assert 'Construction unconfirmed' in page.inner_text('#highlights')
    assert 'in-water' not in page.inner_text('#events')
    page.click('#now')
    page.select_option('#kind','construction')
    assert page.locator('#matrix button').count()>=4
    page.click('[data-pick=mcilvenna]')
    assert 'Late fourth quarter' in page.inner_text('#planned')
    assert 'commercial production' in page.inner_text('#events')
    page.reload();page.wait_for_selector('#matrix button')
    assert 'McIlvenna' in page.inner_text('#name')
    with page.expect_download() as ds:
        page.click('#csv')
    assert '85818' in ds.value.path().read_text()
    page.click('#newsTitle')
    page.fill('#newsFind','Mackenzie')
    assert 'Mackenzie' in page.inner_text('#news')
    page.fill('#q','unknown <img src=x>')
    assert page.locator('#matrix button').count()==0
    assert page.locator('#matrix img').count()==0
    page.click('#clear')
    page.click('[data-pick=mackenzie]')
    assert '2032' in page.inner_text('#planned')
    for width in (1320,970,840,390,320):
        page.set_viewport_size(dict(width=width,height=915))
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),width
    page.click('[data-pick=contrecoeur]')
    page.click('#registry a')
    page.wait_for_selector('.entry[open]')
    assert '80116' in page.locator('.entry[open]').inner_text()
    page.click('.entry[open] a[href*="./milestones/"]')
    page.wait_for_selector('#matrix button')
    assert '210 days' in page.inner_text('#highlights')
