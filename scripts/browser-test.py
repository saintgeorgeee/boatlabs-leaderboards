from playwright.sync_api import sync_playwright
from pathlib import Path
import xml.etree.ElementTree as ET
import shutil
assert len(ET.parse('site/sitemap.xml').getroot())>10
base="https://saintgeorgeee.github.io/boatlabs-leaderboards/"
def route(r):
 u=r.request.url.split('?')[0]
 if not u.startswith(base):return r.abort()
 file=Path('site')/u[len(base):]
 if file.is_dir():file=file/'index.html'
 r.fulfill(path=file)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which('google-chrome'))
 for width,js in [(375,True),(1366,True),(360,False),(1280,False)]:
  p=b.new_page(viewport={"width":width,"height":800},java_script_enabled=js,user_agent="Mozilla/5.0" if js else "Googlebot")
  p.set_default_timeout(9000)
  errors=[]
  p.on("pageerror",lambda e:errors.append(str(e)))
  p.route('**/*',route)
  for path in ['','wr/','tt/','builders-average/','builders-most-played/','builders-total/','tracks-most-played/?search=GlitchTM','about/','tracks/','players/',]:
   p.goto(base+path,wait_until='domcontentloaded')
   assert p.locator('h1').is_visible(),path
   boat=p.locator('.mark .brand-boat')
   assert boat.is_visible() and boat.get_attribute('src')==base+'boatlabs-gold-transparent-192.webp'
   assert p.locator('link[rel="icon"]').get_attribute('href')==base+'boatlabs-stats-icon-192.webp'
   assert p.locator('meta[property="og:image"]').get_attribute('content')==base+'boatlabs-stats-share-512.webp'
   assert p.locator('meta[property="og:image:width"]').get_attribute('content')=='512'
   assert boat.evaluate('(img)=>img.decode().then(()=>img.naturalWidth===192 && img.clientWidth===img.clientHeight)'),path
   if path: assert p.locator('a.mark').get_attribute('href')=='/boatlabs-leaderboards/'
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),path
   assert 'BoatLabs Stats' in p.title(), path
   if not path:
    assert p.locator('h1.brand').inner_text().strip() == 'BoatLabs Stats'
    assert p.locator('meta[property="og:title"]').get_attribute('content')=='BoatLabs Stats'
    assert p.locator('meta[property="og:description"]').get_attribute('content')=="Every leaderboard you'll ever need of BoatLabs and so much more | Unofficial, community tool"
    assert p.locator('meta[name="twitter:description"]').get_attribute('content')=="Every leaderboard you'll ever need of BoatLabs and so much more | Unofficial, community tool"
    checkpoint=p.locator('.checkpoint-banner')
    assert checkpoint.is_visible() and checkpoint.get_attribute('href')=='./2026/'
    assert '2026 IS HERE!' in checkpoint.inner_text()
    assert p.locator('.choice').count()==7 and p.locator('.preview-row').count()==21
    columns=p.locator('.choices').evaluate_all("groups=>groups.map(g=>getComputedStyle(g).gridTemplateColumns.split(' ').length)")
    assert columns==([1,1,1] if width<640 else [2,2,3]),columns
    assert p.locator('.preview-row').evaluate_all("rows=>rows.every(r=>r.querySelector('.name').getBoundingClientRect().right<=r.querySelector('strong').getBoundingClientRect().left)")
    print('Home:',width,js,columns)
   rows=p.locator('#rows .row:visible')
   if path in ['wr/','tt/'] or path.startswith('builders'):
    assert rows.count()>0
    if js:
     if path=='tt/':
      p.locator('#search').fill(rows.first.locator('.name').inner_text())
      assert rows.count()>=1
      p.locator('#shared').uncheck()
     rows.first.click()
     assert p.locator('#detail .card').count()
     p.locator('#detail .close').click()
     assert not p.locator('#detail .card').count()
    elif path=='tt/':
     rows.first.click()
     assert '/players/' in p.url
   if js and path.startswith('tracks-most'):
    assert p.locator('#search').input_value()=='GlitchTM'
    p.locator('#search').fill('')
    assert rows.count()>0
   if path in ['players/','tracks/','about/']:
    assert p.locator('header .archive a[aria-current="page"]').count()==1
   if path=='about/':
    assert p.locator('.scale b').count()==30
    assert p.locator('.scale').first.locator('b').nth(1).inner_text()=='74'
    for href in p.locator('.contents a').evaluate_all("links=>links.map(a=>a.hash)"):
     assert p.locator(href).count()==1
   if path=='tracks/' and js:
    query=p.locator('#member-filters input')
    sample=p.locator('tbody a').first.inner_text()
    query.fill('zzzzzzzzzzzzzzzzzzzzzzz')
    assert p.locator('#no-results').is_visible()
    query.fill(sample)
    assert p.locator('tbody tr:visible').count()>0
    query.fill('')
   if path=='players/':
    scores=p.locator('.overall-directory tbody tr td:nth-child(3)').all_text_contents()
    scores=list(map(float,scores))
    assert scores and scores==sorted(scores,reverse=True) and all(0<=score<=100 for score in scores)
    assert p.locator('.overall-directory tbody tr td:first-child').first.inner_text()=='#1'
    assert p.locator('#member-filters input').is_visible()==js
    metrics=p.locator('.overall-directory tbody tr').first
    assert metrics.evaluate("""(row) => {
      const cells = [...row.cells].map(cell => cell.getBoundingClientRect());
      const box = row.getBoundingClientRect();
      return cells.every(cell => cell.left >= box.left - 1 && cell.right <= box.right + 1);
    }""")
    if width<=720:
     assert metrics.evaluate("(row)=>row.cells[3].getBoundingClientRect().top > row.cells[1].getBoundingClientRect().top")
     assert p.locator('.overall-directory .scroll').evaluate("(el)=>el.scrollWidth <= el.clientWidth + 1")
    else:
     assert metrics.evaluate("(row)=>row.cells[3].getBoundingClientRect().top === row.cells[1].getBoundingClientRect().top")
    if js:
     p.locator('#member-filters select').select_option('Builder')
     assert p.locator('tbody tr:visible').count()>0
     p.locator('#member-filters input').fill('zzzzzzzzzzzzzzzzzzzzzz')
     assert p.locator('#no-results').is_visible()
     p.locator('#member-filters input').fill('')
    for label in ['Builder','Racer & Builder','Racer']:
     role=p.get_by_text(label,exact=True).and_(p.locator('small.role')).first
     if not role.count():continue
     url=role.locator('..').locator('a').get_attribute('href')
     p.goto(base+url.removeprefix('/boatlabs-leaderboards/'),wait_until='domcontentloaded')
     assert p.locator('.roles').inner_text().lower()==label.lower()
     assert bool(p.locator('#built tbody tr').count())==('Builder' in label)
     assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
     p.goto(base+path,wait_until='domcontentloaded')
   if path in ['players/','tracks/']:
    p.locator('tbody a').first.click()
    assert p.locator('h1').is_visible()
   assert not errors,errors
  for path in ['events/','events/wins/','events/points/','events/rate/','events/starts/']:
   p.goto(base+path,wait_until='domcontentloaded')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),path
   if path in ['events/wins/','events/points/']:
    rows=p.locator('#rows .row:visible')
    assert rows.count()>0 and p.locator('.row.podium-gold .avatar img').count()==1
    assert p.locator('.site-nav .active').count()==1
    if path=='events/points/':
     p.locator('summary').first.click()
     assert p.locator('.points b').count()==10
     p.locator('summary').first.click()
    if js:
     p.locator('#search').fill(rows.first.locator('.name').inner_text())
     p.locator('#shared').uncheck()
     rows.first.click()
     cards=p.locator('#detail .card')
     assert cards.count()>0
     assert '/events/' in cards.first.locator('a').get_attribute('href')
     track=cards.first.locator('a').inner_text()
     p.locator('#detail .close').click()
     assert not cards.count()
     p.locator('#search').fill(track)
     assert rows.count()>0
    else:
     rows.first.click()
     assert p.locator('.gp-history').count()
    assert not errors,errors
    continue
   assert p.locator('.gp-nav a[aria-current="page"]').count()==1
   assert p.locator('tbody tr').count()>0
   if path!='events/':
    assert p.locator('.gp-driver img').count()==p.locator('tbody tr').count()
   if js:
    query=p.locator('#member-filters input')
    query.fill('zzzzzzzzzzzzzzzzzzzz')
    assert p.locator('#none').is_visible()
    query.fill('')
    if path=='events/':
     p.locator('select').select_option(index=1)
     assert p.locator('tbody tr:visible').count()
   p.locator('tbody a').first.click()
   p.wait_for_load_state('load')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(p.url,p.evaluate('[...document.querySelectorAll("body,main,header,section,.scroll,details,h1,footer")].map(x=>[x.tagName,x.getBoundingClientRect().right])'))
   if path=='events/':
    assert p.locator('.gp-results tbody tr').count()
    p.locator('.splits').first.locator('..').locator('summary').click()
    assert p.locator('.splits').first.is_visible()
   else:
    assert p.locator('.gp-history').count()
   assert not errors,errors
  example='players/martinitusxd/'
  if (Path('site')/example/'index.html').exists():
   p.goto(base+example,wait_until='load')
   assert p.locator('.profile-stats details[open]').count()==0
   for group in p.locator('.profile-stats details').all():
    summary=group.locator('summary')
    rows=group.locator('tbody tr')
    assert rows.count()==int(summary.inner_text().split('·')[-1])
    assert not rows.first.is_visible()
    summary.click()
    assert rows.first.is_visible()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    summary.click()
    assert not rows.first.is_visible()
   assert not errors,errors
  if js:
   # Light is the default even for a dark browser; explicit preferences persist and don't alter
   # the annual Checkpoint's separate visual identity.
   p.emulate_media(color_scheme="dark")
   p.goto(base)
   p.wait_for_selector('.theme-settings:not([hidden])')
   appearance=p.locator('.theme-settings')
   assert p.locator('html').get_attribute('data-theme')=='light'
   geometry="els=>els.map(e=>[e.offsetWidth,e.offsetHeight,getComputedStyle(e).borderRadius,getComputedStyle(e).borderTopWidth])"
   surfaces=p.locator('.choice,.checkpoint-banner,.preview-row,.preview-row .rank')
   light_geometry=surfaces.evaluate_all(geometry)
   appearance.locator('summary').click()
   assert appearance.locator('[data-theme-option="light"]').get_attribute('aria-pressed')=='true'
   p.get_by_role('button',name='Dark',exact=True).click()
   assert p.locator('html').get_attribute('data-theme')=='dark'
   assert p.locator('.choice').first.evaluate("(e)=>getComputedStyle(e).backgroundColor")=='rgb(39, 44, 64)'
   assert p.locator('.choice').first.evaluate("(e)=>getComputedStyle(e).borderTopColor")=='rgb(80, 87, 107)'
   assert p.locator('.choice .preview-row:first-child .rank').first.evaluate("(e)=>getComputedStyle(e).backgroundColor")=='rgb(56, 69, 112)'
   p.wait_for_function("getComputedStyle(document.querySelector('.choice')).boxShadow.includes('rgb(14, 16, 25)')")
   assert p.locator('.choice h3').first.evaluate("(e)=>getComputedStyle(e).borderBottomColor")=='rgb(69, 76, 98)'
   assert p.locator('.checkpoint-banner').evaluate("(e)=>getComputedStyle(e).backgroundColor")=='rgb(37, 58, 250)'
   assert surfaces.evaluate_all(geometry)==light_geometry
   assert p.locator('.choice,.checkpoint-banner').evaluate_all("els=>els.every(e=>getComputedStyle(e).borderTopColor==='rgb(80, 87, 107)')")
   assert p.locator('.preview-row+.preview-row').evaluate_all("els=>els.every(e=>getComputedStyle(e).borderTopColor==='rgb(57, 63, 83)')")
   assert p.locator('.preview-row:first-child .rank').evaluate_all("els=>new Set(els.map(e=>getComputedStyle(e).backgroundColor)).size") == 3
   for themed_path in ['tt/','wr/','builders-average/','tracks-most-played/','players/','about/','tracks/','events/']:
    p.goto(base+themed_path)
    assert p.locator('html').get_attribute('data-theme')=='dark'
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),themed_path
    assert p.locator('body').evaluate("(e)=>getComputedStyle(e).backgroundColor")=='rgb(25, 28, 41)'
    assert p.locator('.panel,.scroll,.search,input[type=search],#member-filters select').evaluate_all("els=>els.every(e=>getComputedStyle(e).borderTopColor==='rgb(80, 87, 107)')"),themed_path
   p.goto(base)
   appearance.locator('summary').click()
   p.get_by_role('button',name='Browser',exact=True).click()
   p.emulate_media(color_scheme="dark")
   p.wait_for_function("document.documentElement.dataset.theme==='dark'")
   p.emulate_media(color_scheme="light")
   p.wait_for_function("document.documentElement.dataset.theme==='light'")
   appearance.locator('summary').click()
   p.get_by_role('button',name='Light',exact=True).click()
   assert p.locator('html').get_attribute('data-theme')=='light'
   assert not errors,errors
   import json
   wrapped=json.loads(Path('site/2026/report.json').read_text())['drivers']
   for driver,entry in wrapped.items():
    if entry['twin']:
     other,score=entry['twin']
     assert wrapped[other]['twin']==[driver,score]
   p.emulate_media(reduced_motion="reduce")
   p.goto(base)
   p.locator('.checkpoint-banner').click()
   p.wait_for_url(base+'2026/')
   awards=p.locator('.checkpoint-awards')
   assert awards.is_visible() and awards.get_attribute('href')=='./awards/'
   assert awards.evaluate('(link)=>link.getBoundingClientRect().bottom<=innerHeight')
   awards.click()
   p.wait_for_url(base+'2026/awards/')
   assert 'Awards' in p.title()
   p.goto(base+'2026/')
   assert p.title() == 'BL Stats Checkpoint 2026'
   assert 'BL Stats Checkpoint' in p.locator('label.brand').inner_text()
   p.wait_for_selector('#go:enabled')
   player=max(wrapped,key=len)
   p.locator('#query').fill(player.lower())
   p.locator('#query').press('Enter')
   p.wait_for_selector('#story:visible')
   for step in range(7):
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),step
    if step<6:
     assert p.locator('#slide h1').is_visible()
     p.locator('#next').click()
   assert p.locator('#recap').is_visible()
   with p.expect_download() as save:
    p.locator('#save').click()
   assert save.value.suggested_filename.endswith('.png')
   p.locator('#close').click()
   p.wait_for_selector('#query:visible')
   assert not errors,errors
  print(width,js,"OK")
  p.close()
 b.close()
