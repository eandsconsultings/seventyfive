"""Drives the real app in a real browser. Any failure stops the release."""
import datetime as D, functools, http.server, json, os, sys, tempfile, threading
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','site')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=ROOT))
threading.Thread(target=srv.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{srv.server_port}/';SHOTS=os.environ.get('SHOTS');bad=[];errs=[]
def chk(n,c):
    print('ok  ' if c else 'FAIL',n)
    if not c:bad.append(n)
STAND="Object.defineProperty(navigator,'standalone',{get:()=>true});"
IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
def f(**k):return {**k,'t':{x:1 for x in k}}
FULL=dict(w0=dict(kind='Run',min=45,end=1,out=True),w1=dict(kind='Lifting',min=50,end=2,out=False),oz=128,pages=10,photo=True,diet=True,clean=True)
def backup(start,days):return dict(app='seventyfive',v=1,profile=f(start=start,bed='22:30',past=[],okTo=None),days=days,photos={})
with sync_playwright() as pw:
    b=pw.chromium.launch()
    def adv(g,ms):g.clock.run_for(ms);g.wait_for_timeout(150)
    def page(when,w=390,h=844,dark=False,ua=None,init=STAND,sw='block'):
        c=b.new_context(viewport={'width':w,'height':h},timezone_id='America/New_York',color_scheme='dark' if dark else 'light',device_scale_factor=2,user_agent=ua,service_workers=sw,accept_downloads=True)
        g=c.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text else None)
        g.clock.install(time=D.datetime.fromisoformat(when+'-05:00'));g.add_init_script(init);g.goto(URL);adv(g,800);return g
    def go(g,when):g.clock.set_system_time(D.datetime.fromisoformat(when+'-05:00'));g.reload();adv(g,800)
    T=lambda g:g.locator('body').inner_text().replace('\u00a0',' ')
    def A(g,a,i=0):g.locator(f'[data-a={a}]').nth(i).click();adv(g,300)
    def X(g,x='yes'):g.click(f'[data-x={x}]');adv(g,300)
    def shot(g,n):
        if SHOTS:g.screenshot(path=f'{SHOTS}/{n}.png')
    def put(g,data):
        p=tempfile.mktemp('.json');json.dump(data,open(p,'w'));g.set_input_files('[data-restore]',p);adv(g,600)
    saved=lambda g:g.locator('#save').inner_text()
    # first morning
    g=page('2027-01-01T09:20:00');shot(g,'1-setup')
    A(g,'diet',0);chk('tapping a diet fills the box',g.input_value('#s-diet')=='No fast food, sweets or soda');shot(g,'1-setup-picked')
    A(g,'diet',1);chk('only one picked',g.locator('.pick [aria-pressed=true]').count()==1);g.fill('#s-diet','My own plan');chk('typing your own clears the pick',g.locator('.pick [aria-pressed=true]').count()==0);A(g,'diet',0);g.click('#setup .go');adv(g,500);shot(g,'2-day1')
    chk('day 1 with a latest start time','7 left' in T(g) and 'by 6 pm' in T(g))
    A(g,'sip',2);A(g,'sip',0);A(g,'sip',1);chk('warns on water too fast','last hour' in T(g));A(g,'unsip');chk('undo','40 of 128' in T(g))
    A(g,'run');adv(g,20*60000);g.reload();adv(g,800);chk('timer survives closing the app',g.locator('.clock').inner_text().startswith('20:'))
    A(g,'finish');chk('stopping early asks','Stop at 20' in T(g));X(g,'no')
    adv(g,26*60000);chk('45 minutes counts','6 left' in T(g));A(g,'finish');g.click('dialog .go');adv(g,300)
    chk('second must be outside','has to be outside' in T(g));A(g,'run');chk('asks inside the 3-hour gap','Start before' in T(g));X(g,'no')
    A(g,'page',2);g.fill('#book','A <b>book</b>');g.fill('#note','Cold out');adv(g,1500)
    g.set_input_files('[data-file]',os.path.join(ROOT,'icon-512.png'));g.wait_for_timeout(600);adv(g,1200);chk('photo saved','Photo saved' in T(g) and saved(g)=='Saved');shot(g,'3-mid')
    # the quick copy is wiped: everything must come back from the phone's database
    g.evaluate('localStorage.clear()');g.reload();adv(g,900);chk('survives losing the quick copy','40 of 128' in T(g) and g.input_value('#note')=='Cold out')
    adv(g,16200000);A(g,'log',1);g.check('#l-out');g.click('dialog .go');adv(g,300);[A(g,'sip',2) for _ in range(3)]
    A(g,'flip',0);A(g,'flip',1);chk('day complete','Everything is done' in T(g));shot(g,'4-done')
    chk('diet shows on today','No fast food, sweets or soda' in T(g));g.locator('[data-t=settings]').click();adv(g,200);A(g,'diet',2);g.reload();adv(g,800);chk('diet change in settings sticks','No bread' in g.input_value('#diet'))
    for v in('days','photos','rules','settings'):
        g.locator(f'[data-t={v}]').last.click();adv(g,300);shot(g,'5-'+v);chk(v+' fits',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    A(g,'backup');g.wait_for_timeout(300);chk('backup counts','1 day and 1 photo' in T(g))
    with g.expect_download() as dl:g.click('[data-x=yes]')
    bk=json.load(open(dl.value.path()));chk('backup has the photo',len(bk['photos']['2027-01-01'])>1000)
    # a new phone
    g=page('2027-01-01T20:00:00');put(g,bk);chk('restore on a new phone','Everything is done' in T(g) and g.locator('.ph').count()==1)
    g.reload();adv(g,800);A(g,'pic');chk('restored photo opens',g.evaluate("document.querySelector('dialog img').naturalWidth")>400);X(g,'del');adv(g,200);X(g);g.reload();adv(g,800);chk('photo delete sticks',g.locator('.ph').count()==0)
    # a day left unfinished
    two=backup('2027-01-01',{'2027-01-01':f(**FULL),'2027-01-02':f(**{**FULL,'photo':None})})
    g=page('2027-01-03T01:30:00');put(g,two);chk('1:30 am is still yesterday','Day 2' in g.locator('h1').inner_text())
    go(g,'2027-01-03T09:00:00');chk('asks before failing',"Day 2 isn't finished" in T(g));shot(g,'6-ask');A(g,'missed');X(g);chk('restart','Day 1' in g.locator('h1').inner_text())
    g.locator('[data-t=days]').click();adv(g,200);chk('old run kept','Ended on day 2' in T(g));go(g,'2027-01-04T09:00:00');g.locator('[data-t=today]').last.click();adv(g,200);chk('new run counts on','Day 2' in g.locator('h1').inner_text())
    # the finish, and a clock change on the way (March 14)
    g=page('2027-03-16T20:00:00');put(g,backup('2027-01-01',{str(D.date(2027,1,1)+D.timedelta(i)):f(**FULL) for i in range(75)}));chk('day 75','Day 75' in T(g) and '75 days, done' in T(g));go(g,'2027-03-17T12:00:00');chk('finished','75 days, done' in g.locator('h1').inner_text())
    put(g,{'x':1}) if g.locator('[data-restore]').count() else None
    # iPhone in Safari gets told to install; inside the app it does not
    g=page('2027-01-01T09:20:00',ua=IPHONE,init='');chk('Safari shows install steps','Add to Home Screen' in T(g));shot(g,'7-install');g=page('2027-01-01T09:20:00',ua=IPHONE);chk('installed app goes straight in',g.locator('#setup').count()==1)
    for w,h,dk in((360,640,False),(390,844,True),(820,1100,False),(1280,800,False)):
        g=page('2027-01-03T12:00:00',w,h,dk);put(g,two);shot(g,f'8-{w}');chk(f'{w} wide fits',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        sm=g.evaluate("[...document.querySelectorAll('button,.btn')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.height<44||r.width<44)}).map(e=>e.textContent)");chk(f'{w} tap sizes {sm}',not sm)
    # no signal
    g=page('2027-01-01T09:20:00',sw='allow');g.evaluate('navigator.serviceWorker.ready.then(()=>1)');g.wait_for_timeout(800);g.click('#setup .go');adv(g,400);srv.shutdown();srv.server_close()
    g.reload();adv(g,1000);chk('opens with no signal','Day 1' in T(g));A(g,'sip',0);g.reload();adv(g,1000);chk('logs with no signal','8 of 128' in T(g));chk('font offline',g.evaluate("document.fonts.check('500 20px Archivo')"))
    b.close()
print('errors',errs);sys.exit(1 if bad or errs else 0)
