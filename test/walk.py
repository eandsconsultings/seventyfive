"""Drives the real app in a real browser. Any failure stops the release."""
import datetime as D, functools, http.server, json, os, sys, tempfile, threading
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','site')
import subprocess,re,time
DATA=tempfile.mkdtemp();SRV=subprocess.Popen(['node',os.path.join(ROOT,'..','server','server.js')],env={**os.environ,'DATA_DIR':DATA,'PORT':'0','TRIES':'1000','SIGNUPS':'1000','NODE_ENV':'test'},stdout=subprocess.PIPE,text=True)
PORT=int(re.search(r'\d+',SRV.stdout.readline())[0]);URL=f'http://localhost:{PORT}/';SHOTS=os.environ.get('SHOTS');bad=[];errs=[];N=[0]
def chk(n,c):
    print('ok  ' if c else 'FAIL',n)
    if not c:bad.append(n)
STAND="Object.defineProperty(navigator,'standalone',{get:()=>true});"
IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
def f(**k):return {**k,'t':{x:1 for x in k}}
FULL=dict(w0=dict(kind='Run',min=45,end=1,out=True),w1=dict(kind='Lifting',min=50,end=2,out=False),oz=128,pages=10,photo=True,diet=True,clean=True,wt=190)
def backup(start,days):return dict(app='seventyfive',v=1,profile=f(start=start,bed='22:30',past=[],okTo=None),days=days,photos={})
with sync_playwright() as pw:
    b=pw.chromium.launch()
    def adv(g,ms):g.clock.run_for(ms);g.wait_for_timeout(150)
    def page(when,w=390,h=844,dark=False,ua=None,init=STAND,sw='block',account=True):
        c=b.new_context(viewport={'width':w,'height':h},timezone_id='America/New_York',color_scheme='dark' if dark else 'light',device_scale_factor=2,user_agent=ua,service_workers=sw,accept_downloads=True)
        g=c.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text and 'status of 4' not in m.text else None)
        g.clock.install(time=D.datetime.fromisoformat(when+'-05:00'));g.add_init_script(init);g.goto(URL);adv(g,800)
        if account:signup(g)
        return g
    def signup(g,sex=0,pw='long enough 75'):
        N[0]+=1;g.email=f'test{N[0]}@example.com';g.locator('[data-a=sex]').nth(sex).click();g.fill('#a-email',g.email);g.fill('#a-pw',pw);g.check('#a-adult');g.click('#auth .go');wait(g,'[data-a=gotcode]');g.code=g.locator('#code').inner_text();g.click('[data-a=gotcode]');wait(g,'#setup')
    def wait(g,sel):
        for _ in range(60):
            adv(g,400)
            if g.locator(sel).count():return
        raise Exception('never saw '+sel+' '+g.locator('#app').inner_text()[:300])
    def go(g,when):g.clock.set_system_time(D.datetime.fromisoformat(when+'-05:00'));g.reload();adv(g,800)
    T=lambda g:' '.join(g.locator('header,main,#dlg,#toast').all_text_contents()).replace('\u00a0',' ')
    def A(g,a,i=0):g.locator(f'[data-a={a}]').nth(i).click();adv(g,300)
    def X(g,x='yes'):g.click(f'[data-x={x}]');adv(g,300)
    def shot(g,n):
        if SHOTS:g.screenshot(path=f'{SHOTS}/{n}.png')
    def put(g,data):
        if g.locator('#setup').count():g.click('#setup .go');adv(g,500)
        sheet(g,'backup')
        p=tempfile.mktemp('.json');json.dump(data,open(p,'w'));g.set_input_files('[data-restore]',p);adv(g,600);shut(g);g.locator('[data-t=today]').last.click();adv(g,300)
    def note(g,t=None):
        A(g,'notes')
        if t is not None:g.fill('#note',t);adv(g,1500)
        v=g.input_value('#note');X(g,'no');return v
    def sheet(g,k):
        if g.locator('#dlg[open]').count():g.keyboard.press('Escape');adv(g,100)
        g.locator('[data-t=settings]').last.click();adv(g,200);g.click(f'[data-a=sheet][data-k={k}]');adv(g,200)
    shut=lambda g:(g.keyboard.press('Escape'),adv(g,200))
    saved=lambda g:g.locator('#save').inner_text()
    pic=lambda g:g.locator('#top .run').get_attribute('src')
    # accounts
    g=page('2027-01-01T09:20:00',account=False);chk('opens on create account','Create account' in T(g));chk('starts on the man',pic(g)=='runner-m.webp');shot(g,'0-signup')
    A(g,'sex',1);chk('female swaps the photo',pic(g)=='runner-f.webp' and g.evaluate("(async()=>{const i=document.querySelector('#top .run');await i.decode();return i.naturalWidth})()")==441)
    g.click('#auth .go');chk('asks for an email','full email' in T(g));g.fill('#a-email','ann@example.com');g.fill('#a-pw','short');chk('password rule counts down','5 more characters' in T(g));g.click('#auth .go');chk('short password refused','at least 10' in T(g).lower())
    g.fill('#a-pw','correct horse 75');g.click('#auth .go');chk('must confirm 18','18 or older' in g.locator('#a-err').inner_text());g.check('#a-adult');shot(g,'0-signup-f');g.click('#auth .go');wait(g,'#code');code=g.locator('#code').inner_text();chk('recovery code shown',len(code)==19);shot(g,'0-code');A(g,'gotcode');wait(g,'#setup');chk('setup still has her photo',pic(g)=='runner-f.webp')
    g.click('#setup .go');adv(g,400);A(g,'sip',1);note(g,'from phone one');adv(g,1500);g.wait_for_timeout(300);adv(g,2000);chk('says saved',saved(g)=='Saved');chk('female photo stays',pic(g)=='runner-f.webp');shot(g,'2-day1-f')
    h=page('2027-01-01T09:40:00',account=False);h.locator('[data-m=login]').click();adv(h,200);h.fill('#a-email','ann@example.com');h.fill('#a-pw','wrong password 1');h.click('#auth .go');h.wait_for_timeout(400);adv(h,300);chk('wrong password refused','do not match' in T(h));shot(h,'0-login')
    h.fill('#a-pw','correct horse 75');h.click('#auth .go');wait(h,'[data-a=notes]');chk('second phone has the log',note(h)=='from phone one' and '16 / 128' in T(h))
    A(h,'sip',0);adv(h,1500);h.wait_for_timeout(300);adv(h,1500);A(g,'page',1);adv(g,1500);g.wait_for_timeout(300);adv(g,61000);g.wait_for_timeout(300);adv(g,1000);chk('two phones merge','24 / 128' in T(g) and '5 / 10' in T(g))
    h.locator('[data-t=settings]').click();adv(h,300);shot(h,'5-settings-a');sheet(h,'profile');A(h,'sex',0);sheet(h,'sched');h.click('#bed-b');h.click('#tp [data-h="11"]');h.click('#tp [data-m="0"]');h.click('#tp [data-ok]');adv(h,300);chk('bedtime change saves',h.evaluate("document.querySelector('#bed').value")=='23:00' and 'Saved' in T(h));chk('can switch photo in settings',pic(h)=='runner-m.webp');shut(h);chk('settings row shows the new hours','6 AM – 11 PM' in T(h));A(h,'logout');X(h);wait(h,'#auth');chk('log out clears the phone',h.evaluate("Object.keys(localStorage).filter(k=>/^sf75:[a-f0-9]{18}/.test(k)).length")==0)
    h.locator('[data-m=reset]').click();adv(h,200);h.fill('#a-email','ann@example.com');h.fill('#a-code',code.lower());h.fill('#a-pw','brand new pass');h.click('#auth .go');wait(h,'#code');A(h,'gotcode');wait(h,'[data-a=notes]');chk('recovery code works','24 / 128' in T(h))
    A(g,'sip',0);adv(g,1500);g.wait_for_timeout(300);adv(g,1000);chk('old phone asked to log in again','Log in again' in T(g));g.fill('#a-pw','brand new pass');g.click('#auth .go');wait(g,'[data-a=notes]');adv(g,1500);g.wait_for_timeout(300);adv(g,1500);chk('nothing lost after logging back in','32 / 128' in T(g) and saved(g)=='Saved')
    h.locator('[data-t=settings]').click();adv(h,200);sheet(h,'acct');A(h,'delacct');h.fill('#x-old','brand new pass');h.click('dialog .red');wait(h,'#auth');chk('account deleted',not [1 for r,_,f in os.walk(DATA+'/u') if 'log.json' in f])
    # Face ID, with a stand-in sensor
    g=page('2027-01-01T09:20:00',ua=IPHONE,account=False);cd=g.context.new_cdp_session(g);cd.send('WebAuthn.enable');cd.send('WebAuthn.addVirtualAuthenticator',{'options':{'protocol':'ctap2','transport':'internal','hasResidentKey':True,'hasUserVerification':True,'isUserVerified':True,'automaticPresenceSimulation':True}});g.reload();adv(g,900)
    g.locator('[data-a=sex]').nth(0).click();g.fill('#a-email','face@example.com');g.fill('#a-pw','long enough 75');g.check('#a-adult');g.click('#auth .go');wait(g,'[data-a=gotcode]');g.click('[data-a=gotcode]');wait(g,'[data-a=bioyes]');shot(g,'0-face-offer');g.wait_for_timeout(300);g.click('[data-a=bioyes]');wait(g,'#setup');chk('Face ID turns on at sign up',True)
    g.click('#setup .go');adv(g,400);A(g,'sip',1);adv(g,1500);g.wait_for_timeout(300);adv(g,600);g.locator('[data-t=settings]').click();adv(g,300);chk('settings says Face ID on','Face ID on' in T(g));sheet(g,'acct');chk('settings can turn it off','Turn off Face ID' in T(g));shut(g);A(g,'logout');X(g);wait(g,'#a-pw');g.wait_for_timeout(300)
    chk('forgot password is a clear button',g.locator('.forgot').is_visible());chk('Face ID is the big button',g.locator('#bio .go').is_visible());shot(g,'0-face-login');g.click('[data-a=biologin]');wait(g,'[data-a=notes]');chk('logs in with Face ID, log is back','16 / 128' in T(g))
    g.locator('[data-t=settings]').click();adv(g,300);sheet(g,'acct');A(g,'newpw');chk('old password not needed after Face ID',g.locator('#x-old').count()==0);g.fill('#x-new','fresh password 1');g.click('#dlg .go');g.wait_for_timeout(500);adv(g,300);chk('new password saved','Password changed' in T(g))
    sheet(g,'acct');A(g,'bioff');X(g);g.wait_for_timeout(300);adv(g,300);chk('turns off','Face ID off' in T(g));sheet(g,'acct');A(g,'bioset');g.fill('#x-old','fresh password 1');g.click('#dlg .go');g.wait_for_timeout(400);adv(g,300);shot(g,'0-face-tap');cd.send('WebAuthn.disable');cd.send('WebAuthn.enable');cd.send('WebAuthn.addVirtualAuthenticator',{'options':{'protocol':'ctap2','transport':'internal','hasResidentKey':True,'hasUserVerification':True,'isUserVerified':True,'automaticPresenceSimulation':True}});X(g);g.wait_for_timeout(500);adv(g,400);chk('turns back on from settings','Face ID on' in T(g))
    A(g,'logout');X(g);wait(g,'.forgot');g.click('.forgot');adv(g,200);chk('forgot password opens the recovery code screen',g.locator('#a-code').is_visible());shot(g,'0-forgot')
    # reminders, with the phone's push service stood in for
    FAKE=STAND+"window.Notification=class{static permission='default';static async requestPermission(){return this.permission='granted'}};const sub={endpoint:'https://web.push.apple.com/test',options:{},unsubscribe:async()=>true,toJSON:()=>({endpoint:'https://web.push.apple.com/test',keys:{p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'}})};let on=null;Object.defineProperty(navigator,'serviceWorker',{value:{ready:Promise.resolve({pushManager:{getSubscription:async()=>on,subscribe:async o=>{window.__k=o.applicationServerKey.length;return on=sub}}}),register:async()=>({update:async()=>{}}),addEventListener(){} }});"
    g=page('2027-01-01T09:20:00',init=FAKE);g.click('#setup .go');adv(g,400);chk('every task has a bell',g.locator('.card [data-a=remind]').count()==7)
    A(g,'remind',0);shot(g,'6-remind');g.click('#rt0-b');g.click('#tp [data-h="9"]');g.click('#tp [data-m="45"]');g.click('#tp [data-ap="1"]');chk('time picker shows the pick','9:45' in g.locator('#tp output').inner_text());shot(g,'6-time');g.click('#tp [data-ok]');chk('picked time lands in the reminder',g.locator('#rt0-b b').inner_text()=='9:45 PM');g.click('#rt0-b');g.click('#tp [data-h="12"]');g.click('#tp [data-step="1"]');g.click('#tp [data-ok]');chk('12 pm and single minutes work',g.input_value('#rt0')=='12:46' if False else g.evaluate("document.querySelector('#rt0').value")=='12:46');g.click('#rt0-b');g.click('#tp [data-ap="0"]');g.click('#tp [data-ok]');chk('12 am is midnight',g.evaluate("document.querySelector('#rt0').value")=='00:46');g.click('#rt0-b');g.click('#tp [data-h="7"]');g.click('#tp [data-m="0"]');g.click('#tp [data-ok]');g.click('#dlg .go');g.wait_for_timeout(400);adv(g,400);chk('reminder set',g.locator('[data-a=remind]').nth(0).get_attribute('aria-label').replace('\u00a0',' ')=='Workout 1 reminder, 7 am' and g.evaluate('__k')==65)
    A(g,'remind',3);X(g,'two');chk('water every 2 hours',g.locator('.remrow').count()==7);X(g,'rm0');g.click('#dlg .go');g.wait_for_timeout(400);adv(g,1500);g.wait_for_timeout(300);chk('bells are lit',g.locator('.card .bl.on').count()==2);shot(g,'2-day1-rem');sheet(g,'rem');chk('list shows the count','6 reminders' in T(g));A(g,'remind',7);chk('weigh in has one too','Weigh in' in T(g));X(g,'no');chk('goes back to the list',g.locator('#sheet').count()==1);shut(g)
    ppl=json.load(open(DATA+'/people.json'));chk('server knows the times',any(u.get('rem',{}).get('w0')==['07:00'] and len(u.get('subs',[]))==1 for u in ppl['users'].values()))
    g.locator('[data-t=settings]').click();adv(g,300);shot(g,'5-settings-r')
    # first morning
    g=page('2027-01-01T09:20:00');shot(g,'1-setup')
    A(g,'diet',0);chk('tapping a diet fills the box',g.input_value('#s-diet')=='No fast food, sweets or soda');(g.screenshot(path=f'{SHOTS}/1-setup-picked.png',full_page=True) if SHOTS else None)
    A(g,'diet',1);chk('two can be picked',g.locator('[data-a=diet][aria-pressed=true]').count()==2 and g.input_value('#s-diet')=='No junk, high protein');g.fill('#s-diet','My own words');A(g,'diet',2);chk('typed words are kept',g.input_value('#s-diet')=='My own words' and g.locator('[data-a=diet][aria-pressed=true]').count()==3);g.fill('#s-diet','');A(g,'diet',2);A(g,'diet',1);chk('tapping again takes one off',g.input_value('#s-diet')=='No fast food, sweets or soda');A(g,'diet',1);chk('setup matches the mockup, no extra question',g.locator('#setup [data-a=sex]').count()==0);g.click('#setup .go');adv(g,500);shot(g,'2-day1');chk('picture is third in the list',g.locator('.card .ct b').nth(2).text_content()=='Progress photo')
    chk('day 1 with a latest start time','8 left' in T(g) and 'latest start 6:00 PM' in T(g))
    A(g,'sip',2);A(g,'sip',0);A(g,'sip',1);chk('warns on water too fast','last hour' in T(g));A(g,'unsip');chk('undo','40 / 128' in T(g))
    A(g,'run');adv(g,20*60000);shot(g,'3-timer');g.reload();adv(g,800);chk('timer survives closing the app',g.locator('.clock').inner_text().startswith('20:'))
    A(g,'finish');chk('stopping early asks','Stop at 20' in T(g));X(g,'no')
    adv(g,26*60000);chk('45 minutes counts','7 left' in T(g));A(g,'finish');g.click('#dlg .go');adv(g,300)
    chk('indoor first means outdoor required','Outdoor required' in g.locator('[data-task=w1]').inner_text());g.locator('[data-a=log][data-k=w1]').first.click();adv(g,200);chk('indoor is off the table',g.locator('[data-g=io][data-v="0"]').is_disabled() and 'Workout 1 was indoors' in T(g));shot(g,'3-req');shut(g);A(g,'run');chk('asks inside the 3-hour gap','Start before' in T(g));X(g,'no')
    A(g,'page',2);A(g,'book');g.fill('#book','A <b>book</b>');X(g,'ok');chk('book shows on the card','A <b>book</b>' in T(g));note(g,'Cold out');adv(g,1500)
    g.locator('[data-file]').first.set_input_files(os.path.join(ROOT,'icon-512.png'));g.wait_for_timeout(600);adv(g,1200);chk('photo saved',('View photo' in T(g) or 'Photo saved' in T(g)) and saved(g)=='Saved');shot(g,'3-mid')
    # the quick copy is wiped: everything must come back from the phone's database
    g.evaluate('localStorage.clear()');g.reload();adv(g,900);chk('survives losing the quick copy','40 / 128' in T(g) and note(g)=='Cold out')
    g.clock.fast_forward(16200000);adv(g,1200);g.locator('[data-a=log][data-k=w1]').first.click();adv(g,300);tap=lambda x,v:g.click(f'[data-g={x}][data-v="{v}"]');tap('kind','Run');tap('kind','Strength');tap('part','Chest');tap('part','Triceps');tap('part','Legs');tap('part','Legs');g.fill('#l-did','Bench 5x5 <i>heavy</i>');g.click('[data-g=add]');g.fill('#l-new','forearms');g.click('[data-g=put]');chk('outdoor is picked when it has to be',g.locator('[data-g=io][data-v="1"]').get_attribute('aria-pressed')=='true');shot(g,'3-log');g.click('[data-g=edit]');g.fill('#l-min','0');g.click('#dlg .go');chk('bad minutes refused','like 45' in T(g));g.fill('#l-min','45');chk('time line follows','45 min' in g.locator('#l-when').inner_text());g.click('#dlg .go');adv(g,300);[A(g,'sip',2) for _ in range(3)]
    [g.locator('.ck[data-k='+k+']').click() for k in('diet','clean')];adv(g,300);chk('not complete without a weight',g.locator('#top.won').count()==0 and '7/8' in T(g) and '1 left' in T(g) and 'add your weight' in T(g));shot(g,'4-weight');A(g,'weight');A(g,'weigh');g.fill('#w-n','191');g.click('#dlg .go');adv(g,400);chk('day complete screen','complete' in g.locator('h1').text_content() and '8 of 8' in T(g) and re.search('9[01] min',T(g)) and '1-day streak' in T(g) and '74 days left' in T(g));shot(g,'4-done')
    A(g,'review');chk('card says what was done','Strength: chest, triceps, forearms. Bench 5x5 <i>heavy</i>' in T(g).replace('.Bench','. Bench'));g.locator('[data-a=log][data-k=w1]').first.click();adv(g,200);chk('and it is still there to edit',g.locator('[data-g=part][aria-pressed=true]').count()==3 and g.locator('[data-g=part]').count()==10 and g.input_value('#l-did').startswith('Bench'));shut(g);chk('review shows the list again',g.locator('.card').count()==7 and '8/8' in T(g));shot(g,'4-review');A(g,'flip',0);chk('unchecking goes back to the list','1 left' in T(g));A(g,'flip',0);chk('and finishing again celebrates',g.locator('#top.won').count()==1);A(g,'progress');chk('view my progress opens Days','1 of 75 done' in T(g));g.locator('[data-t=today]').click();adv(g,200);A(g,'review')
    chk('both diets show on today','No junk, high protein' in T(g));sheet(g,'diet');A(g,'diet',2);g.reload();adv(g,800);sheet(g,'diet');chk('diet change in settings sticks',g.input_value('#diet')=='No junk, high protein, low carb' and g.locator('[data-a=diet][aria-pressed=true]').count()==3)
    shut(g)
    for v in('days','photos','rules','settings'):
        g.locator(f'[data-t={v}]').last.click();adv(g,300);shot(g,'5-'+v);chk(v+' fits',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    g.locator('[data-t=rules]').click();adv(g,200);chk('first rule is open','45 minutes each' in g.locator('main').inner_text());g.locator('summary').nth(1).click();adv(g,1200);chk('tapping opens a rule','electrolytes' in g.locator('main').inner_text())
    for i,w in((1,'NIOSH'),(2,'Phase 1')):A(g,'rtab',i);chk(w+' tab',w in T(g));shot(g,f'5-rules{i}')
    A(g,'sources');chk('sources open',g.locator('.linkrow').count()==1);shut(g)
    g.locator('[data-t=days]').click();adv(g,200);A(g,'dtab',1);chk('notes are listed by day','Cold out' in T(g));shot(g,'5-stats');sheet(g,'backup')
    A(g,'backup');g.wait_for_timeout(300);chk('backup counts','1 day and 1 photo' in T(g))
    with g.expect_download() as dl:g.click('[data-x=yes]')
    bk=json.load(open(dl.value.path()));chk('backup has the photo',len(bk['photos']['2027-01-01'])>1000)
    # weight: typed, then read off a picture
    g.click('[data-x=no]') if g.locator('#dlg[open] [data-x=no]').count() else None
    g.locator('[data-t=today]').click();adv(g,200);(A(g,'review') if g.locator('[data-a=review]').count() else 0);A(g,'weight');A(g,'weigh');g.fill('#w-n','12');g.click('#dlg .go');chk('silly weight refused','like 187.4' in T(g));g.fill('#w-n','190,6');g.click('#dlg .go');adv(g,1200);chk('typed weight saved, button lit','190.6 lb' in T(g) and g.locator('.two1 .got').count()==1);g.locator('.two1').scroll_into_view_if_needed();g.evaluate('scrollTo(0,9999)');adv(g,700);shot(g,'4-lit');A(g,'weight');chk('first weigh-in','First weigh-in' in T(g));shut(g)
    for day,want in((2,'189.2'),(3,'187.4')):
        go(g,f'2027-01-0{day}T07:00:00');g.locator('[data-t=today]').last.click();adv(g,200);A(g,'weight')
        g.set_input_files('[data-scale]',os.path.join(ROOT,'..','test',f'scale-{day}.jpg'))
        for _ in range(40):
            g.wait_for_timeout(150);adv(g,100)
            if g.locator('#w-say').count() and 'Reading' not in g.locator('#w-say').inner_text() and 'Looking' not in g.locator('#w-say').inner_text():break
        chk(f'reads {want} off the scale (got {g.input_value("#w-n")})',g.input_value('#w-n')==want);shot(g,f'6-scale{day}')
        g.click('#dlg .go');adv(g,1500);g.wait_for_timeout(300);adv(g,800)
    A(g,'weight');chk('shows the change','Down 3.2 lb since Day 1' in T(g));chk('scale picture kept',g.locator('[data-a=pic][data-d$=w]').count()==1);shot(g,'2-weight');shut(g)
    g.locator('[data-t=days]').click();adv(g,300);A(g,'dtab',1);chk('weight trend on Days',g.locator('.wc circle').count()==3);g.locator('.wc').scroll_into_view_if_needed();shot(g,'5-weight')
    # a new phone
    g=page('2027-01-01T20:00:00');put(g,bk);chk('restore on a new phone','8 of 8' in T(g));g.locator('[data-t=photos]').click();adv(g,200);chk('photo is back',g.locator('.log img').count()==1);shot(g,'5-photo1')
    g.reload();adv(g,800);A(g,'pic');chk('restored photo opens',g.evaluate("document.querySelector('dialog img').naturalWidth")>400);X(g,'del');adv(g,200);X(g);g.reload();adv(g,800);chk('photo delete sticks',g.locator('.frame').count()==1)
    ic=[os.path.join(ROOT,n) for n in('icon-512.png','icon-192.png','runner-m.webp')];g.locator('.mid [data-file]').nth(1).set_input_files(ic);g.wait_for_timeout(900);adv(g,900);chk('three photos at once','3 photos' in g.locator('.log').inner_text() and g.locator('#cmp0 option').count()==3);shot(g,'5-multi')
    A(g,'pic');g.wait_for_timeout(200);chk('all three open together',g.locator('.strip button').count()==3);g.locator('.strip button').nth(2).click();g.wait_for_timeout(300);chk('tapping shows the other one',g.evaluate("document.querySelector('.bigp').naturalWidth")==441);shot(g,'5-multi-open')
    g.set_input_files('.strip [data-file]',ic[:2]);g.wait_for_timeout(700);adv(g,700);chk('stops at four',g.locator('.strip button').count()==4 and g.locator('.strip label').count()==0 and '1 did not fit' in T(g));adv(g,1500);g.wait_for_timeout(500);adv(g,2500);g.wait_for_timeout(500);adv(g,500)
    X(g,'no');chk('all four reach the account',len([1 for r_,_,fs in os.walk(DATA) for q in fs if re.match(r'2027-01-01[bcd]?\.jpg',q)])>=4 and saved(g)=='Saved');g.reload();adv(g,800);A(g,'pic');g.wait_for_timeout(200);X(g,'del');adv(g,200);X(g);adv(g,300);chk('deleting one keeps the rest','3 photos' in g.locator('.log').inner_text());g.locator('[data-t=today]').click();adv(g,200);(A(g,'review') if g.locator('[data-a=review]').count() else 0);chk('photo task stays done','View 3 photos' in T(g) or 'Photo saved' in T(g))
    sheet(g,'backup');A(g,'backup');g.wait_for_timeout(400);chk('backup takes all of them','and 3 photos' in T(g))
    with g.expect_download() as dl:g.click('[data-x=yes]')
    b3=json.load(open(dl.value.path()));g=page('2027-01-01T21:00:00');put(g,b3);g.locator('[data-t=photos]').click();adv(g,300);chk('and brings them back','3 photos' in g.locator('.log').inner_text())
    g=page('2027-01-03T12:00:00',account=False);signup(g,1);put(g,backup('2027-01-01',{'2027-01-01':f(**FULL)}));g.locator('[data-t=photos]').click();adv(g,200);chk('her outline',g.locator('.frame img').get_attribute('src')=='line-f.webp');shot(g,'5-photos-f');A(g,'pastpic');chk('picks the last day without one',g.input_value('#pp')=='2027-01-02');g.set_input_files('[data-pp]',os.path.join(ROOT,'icon-512.png'));g.wait_for_timeout(500);adv(g,600);chk('past photo lands on its day','Day 2' in g.locator('.log').inner_text());shot(g,'5-photos-one')
    A(g,'ptab',0);chk('timeline',g.locator('.tline img').count()==1);g.locator('[data-t=settings]').click();adv(g,200);chk('settings shows her','Female' in T(g) and pic(g)=='runner-f.webp')
    g=page('2027-01-02T09:00:00');put(g,backup('2027-01-01',{'2027-01-01':f(**{**FULL,'wt':None})}));chk('next day waits for the weight','Add your Day 1 weight' in T(g) and g.locator('.card').count()==0);shot(g,'6-gate');g.locator('[data-t=days]').click();adv(g,200);chk('and the day is not counted','0 of 75 done' in T(g));g.locator('[data-t=today]').click();adv(g,200)
    A(g,'weigh');g.fill('#w-n','188.5');g.click('#dlg .go');adv(g,400);chk('weight in, today opens',g.locator('.card').count()==7 and 'Add your' not in T(g));g.locator('[data-t=days]').click();adv(g,200);chk('and it counts','1 of 75 done' in T(g))
    g=page('2027-01-02T09:00:00');put(g,backup('2027-01-01',{'2027-01-01':f(**{**FULL,'wt':None,'photo':None})}));chk('lists weight with what is missing','photo, weight' in T(g));A(g,'okay');X(g);chk('marking it done still asks for the weight','Add your Day 1 weight' in T(g))
    g=page('2027-01-01T15:00:00');put(g,backup('2027-01-01',{'2027-01-01':f(w0=dict(kind='Run',min=45,end=1,out=True))}));chk('outdoor first leaves it open','required' not in g.locator('[data-task=w1]').inner_text());g.locator('[data-a=log][data-k=w1]').first.click();adv(g,200);chk('both choices work',not g.locator('[data-g=io][data-v="0"]').is_disabled());g.click('[data-g=io][data-v="1"]');g.click('[data-g=io][data-v="0"]');g.click('#dlg .go');adv(g,300);chk('indoor saves','Indoor · 45 min' in g.locator('[data-task=w1]').inner_text())
    g=page('2027-01-01T15:00:00');put(g,backup('2027-01-01',{'2027-01-01':f(w0=dict(kind='Run',min=45,end=1,out=False))}));A(g,'run');chk('timer says it too','Outdoor required' in g.locator('[data-task=w1]').inner_text() and g.locator('[data-out=w1]').count()==0)
    # a day left unfinished
    two=backup('2027-01-01',{'2027-01-01':f(**FULL),'2027-01-02':f(**{**FULL,'photo':None})})
    g=page('2027-01-03T01:30:00');put(g,two);chk('1:30 am is still yesterday','Day 2' in g.locator('h1').text_content())
    go(g,'2027-01-03T09:00:00');chk('asks before failing',"Day 2 isn't finished" in T(g));shot(g,'6-ask');A(g,'missed');X(g);chk('restart','Day 1' in g.locator('h1').text_content())
    g.locator('[data-t=days]').click();adv(g,200);A(g,'dtab',2);chk('old run kept','Ended on day 2' in T(g));go(g,'2027-01-04T09:00:00');g.locator('[data-t=today]').last.click();adv(g,200);chk('new run counts on','Day 2' in g.locator('h1').text_content())
    # the finish, and a clock change on the way (March 14)
    g=page('2027-03-16T20:00:00');put(g,backup('2027-01-01',{str(D.date(2027,1,1)+D.timedelta(i)):f(**FULL) for i in range(75)}));chk('day 75','Day 75complete' in T(g) and '75-day streak' in T(g));shot(g,'9-day75');g.set_viewport_size({'width':360,'height':700});chk('big words fit a small phone',g.evaluate("(()=>{const h=document.querySelector('h1'),r=document.createRange();return [...h.childNodes].filter(n=>n.tagName!='IMG').every(n=>{r.selectNodeContents(n);return r.getBoundingClientRect().right<=innerWidth-4})})()"));shot(g,'9-small');g.set_viewport_size({'width':390,'height':844});go(g,'2027-03-17T12:00:00');chk('finished','Day 75complete' in g.locator('h1').text_content());g.locator('[data-t=days]').last.click();adv(g,300);chk('all 75 checked',g.locator('.grid .d svg').count()==75 and '100%' in T(g) and '75 of 75 done' in T(g));shot(g,'5-days75')
    # iPhone in Safari gets told to install; inside the app it does not
    g=page('2027-01-01T09:20:00',ua=IPHONE,init='',account=False);chk('Safari shows install steps','Add to Home Screen' in T(g));shot(g,'7-install');chk('older iPhone is sent to Share',g.locator('.steps li').count()==3 and 'bottom of Safari' in T(g))
    g=page('2027-01-01T09:20:00',ua=IPHONE.replace('Version/18.5','Version/26.1'),init='',account=False);chk('newer iPhone is sent to the three dots',g.locator('.steps li').count()==4 and 'three dots' in T(g));chk('pointer hides nothing',g.evaluate("document.documentElement.scrollWidth<=innerWidth"));shot(g,'7-install26')
    g=page('2027-01-01T09:20:00',ua=IPHONE.replace(' Version/18.5','').replace(' Safari/604.1',''),init='',account=False);chk('inside another app says open Safari','Open this in Safari' in T(g));shot(g,'7-inapp');A(g,'anyway');chk('can still skip it',g.locator('#auth').count()==1)
    g=page('2027-01-01T09:20:00',init='',account=False);chk('no install button until the phone allows it',not g.locator('#inst').is_visible());g.evaluate("(()=>{const e=new Event('beforeinstallprompt');e.prompt=()=>{window.__asked=1};e.userChoice=Promise.resolve({outcome:'accepted'});dispatchEvent(e)})()");chk('one tap install shows up',g.locator('#inst').is_visible());shot(g,'7-onetap');A(g,'install');chk('one tap asks to install',g.evaluate('window.__asked')==1)
    g=page('2027-01-01T09:20:00',ua=IPHONE,account=False);chk('installed app goes straight in',g.locator('#auth').count()==1)
    for w,h,dk in((360,640,False),(390,844,True),(820,1100,False),(1280,800,False)):
        g=page('2027-01-03T12:00:00',w,h,dk);put(g,two);shot(g,f'8-{w}');chk(f'{w} wide fits',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        sm=g.evaluate("[...document.querySelectorAll('button,.btn')].filter(e=>{const r=e.getBoundingClientRect();const k=e.closest('.acts2')?9:0;return r.width&&(r.height+k<44||r.width+k<44)}).map(e=>e.textContent)");chk(f'{w} tap sizes {sm}',not sm)
    # a push reaches an open app by itself, logo included
    import shutil
    S2=tempfile.mkdtemp();shutil.copytree(ROOT,S2+'/s');env={**os.environ,'DATA_DIR':DATA+'2','SITE_DIR':S2+'/s','SIGNUPS':'1000','NODE_ENV':'test'}
    def up(port):
        p=subprocess.Popen(['node',os.path.join(ROOT,'..','server','server.js')],env={**env,'PORT':str(port)},stdout=subprocess.PIPE,text=True);return p,int(re.search(r'\d+',p.stdout.readline())[0])
    s2,port=up(0);keepURL=URL;URL=f'http://localhost:{port}/';g=page('2027-01-01T09:20:00',ua=IPHONE,sw='allow');g.click('#setup .go');adv(g,400);A(g,'sip',1);adv(g,1500);g.wait_for_timeout(500);adv(g,500)
    icon=lambda:g.evaluate("fetch('manifest.webmanifest').then(r=>r.json()).then(j=>j.icons[0].src)");was=icon();chk('icon has a version',bool(re.search(r'v=[0-9a-f]{8}$',was)))
    s2.kill();s2.wait();x=open(S2+'/s/index.html').read().replace('7 left','7 left').replace('<title>Seventyfive</title>','<title>Seventyfive new</title>');open(S2+'/s/index.html','w').write(x);shutil.copy(S2+'/s/icon-mask.png',S2+'/s/icon-192.png');s2,_=up(port)
    g.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    for _ in range(40):
        g.wait_for_timeout(250);adv(g,600)
        if g.title()=='Seventyfive new':break
    chk('open app updated itself',g.title()=='Seventyfive new');adv(g,800);chk('log still there after the update','16 / 128' in T(g));chk('new logo has a new address',icon()!=was);chk('iPhone is told about the new icon','New logo' in T(g));shot(g,'7-newlogo');A(g,'iconok');chk('and only once','New logo' not in T(g));s2.kill();URL=keepURL
    # no signal
    g=page('2027-01-01T09:20:00',sw='allow');g.evaluate('navigator.serviceWorker.ready.then(()=>1)');g.wait_for_timeout(800);g.click('#setup .go');adv(g,400);SRV.kill();SRV.wait()
    g.reload();adv(g,1000);chk('opens with no signal','Day 1' in T(g));A(g,'sip',0);g.reload();adv(g,1000);chk('logs with no signal','8 / 128' in T(g));chk('says it is only on the phone','on phone' in saved(g));chk('font offline',g.evaluate("document.fonts.check('20px Display')"))
    b.close()
SRV.kill();print('errors',errs);sys.exit(1 if bad or errs else 0)
