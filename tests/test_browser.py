import os, shutil, unittest
from pathlib import Path
from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError
ROOT=Path(__file__).resolve().parents[1]
class BrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.p=sync_playwright().start()
        executable=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium') or shutil.which('chromium-browser')
        engine=os.environ.get('PACK_BROWSER','chromium');kind=getattr(cls.p,engine)
        cls.browser=kind.launch(headless=True,**({'executable_path':executable,'args':['--no-sandbox']} if engine=='chromium' else {}))
    @classmethod
    def tearDownClass(cls):
        cls.browser.close();cls.p.stop()
    def setUp(self):
        self.page=self.browser.new_page(viewport={'width':390,'height':750},reduced_motion='reduce')
        self.page.set_default_timeout(5000);self.errors=[];self.page.on('pageerror',lambda e:self.errors.append(str(e)))
        self.page.set_content((ROOT/'rip-atlas.html').read_text());self.page.wait_for_function('window.animator?.state === "sealed"')
    def tearDown(self):
        self.page.close();self.assertEqual(self.errors,[])
    def state(self):return self.page.evaluate('animator.state')
    def swipe(self,a,b):
        self.page.locator('#first [data-part=stage]').scroll_into_view_if_needed()
        points=self.page.evaluate('''([a,b])=>{const s=animator.svg;return [a,b].map(x=>{const p=s.createSVGPoint();p.x=x;p.y=126;const q=p.matrixTransform(s.getScreenCTM());return [q.x,q.y]})}''',[a,b])
        self.page.mouse.move(*points[0]);self.page.mouse.down();self.page.mouse.move(*points[1],steps=15);self.page.mouse.up()
    def open_pack(self):
        self.page.locator('#first [data-part=open]').click();self.page.wait_for_function('animator.state === "revealed"')
    def test_artwork_and_gallery(self):
        self.page.wait_for_function('animator.$("front-image").naturalWidth > 0 && animator.$("back-image").naturalWidth > 0')
        self.assertEqual(self.page.locator('#first [data-part=wrapper-art]').count(),2)
        self.open_pack();self.assertEqual(self.page.locator('#first [data-part=counter]').inner_text(),'1 / 3')
        self.page.locator('#first [data-part=next]').click();self.assertEqual(self.page.locator('#first [data-part=counter]').inner_text(),'2 / 3')
        self.page.locator('#first [data-part=next]').click();self.assertTrue(self.page.locator('#first [data-part=next]').is_disabled())
        self.page.locator('#first [data-part=prev]').click();self.assertEqual(self.page.evaluate('animator.cards[animator.index].id'),'AT-002')
    def test_partial_bidirectional(self):
        self.swipe(190,290);self.assertEqual(self.state(),'partial');p=self.page.evaluate('animator.progress');self.assertGreater(p,.4);self.assertLess(p,.6)
        self.swipe(192,85);self.page.wait_for_function('animator.state === "revealed"')
    def test_reset(self):
        self.open_pack();self.page.locator('#first [data-part=next]').click();self.page.locator('#first [data-part=reset]').click();self.assertEqual(self.state(),'sealed');self.assertEqual(self.page.evaluate('animator.progress'),0);self.assertEqual(self.page.evaluate('animator.index'),0)
    def test_events(self):
        self.page.evaluate('''() => {window.observedEvents=[];for(const n of ['tearcomplete','reveal','cardchange'])animator.on(n,e=>window.observedEvents.push([n,e.detail.cardId,e.detail.count]));}''')
        self.open_pack();self.page.evaluate('animator.showCard(1)');self.assertEqual(self.page.evaluate('window.observedEvents'),[['tearcomplete',None,None],['reveal','AT-001',3],['cardchange','AT-002',3]])
    def test_destroy(self):
        self.page.evaluate('animator.destroy()');self.page.locator('#first [data-part=open]').click();self.assertEqual(self.state(),'destroyed')
    def test_multiple_instances(self):
        self.open_pack();self.assertEqual(self.page.evaluate('document.querySelector("#second").state'),'sealed')
        self.assertEqual(self.page.evaluate('document.querySelector("#second").progress'),0)
        self.assertEqual(self.page.evaluate('document.querySelector("#second").animator.cards.length'),1)
        self.assertTrue(self.page.evaluate('document.querySelector("#first").shadowRoot !== document.querySelector("#second").shadowRoot'))
    def test_component_events_and_disconnect(self):
        self.page.evaluate("()=>{window.seen=[];document.addEventListener('reveal',e=>seen.push(e.detail.cardId));}")
        self.open_pack();self.assertEqual(self.page.evaluate('seen'),['AT-001'])
        self.page.evaluate("()=>{const el=document.querySelector('#first');window.old=el.animator;el.remove();}")
        self.assertEqual(self.page.evaluate('old.state'),'destroyed')
        self.assertFalse(self.page.evaluate('old.hoverLoop.running'))
    def wait_for_audio(self):
        try:
            self.page.wait_for_function('animator.tearAudio.context?.state === "running"')
        except PlaywrightTimeoutError:
            details=self.page.evaluate("""()=>{const a=animator.tearAudio;return {status:a.status,error:a.lastError,contextState:a.context?.state??null,sampleRate:a.context?.sampleRate??null,currentTime:a.context?.currentTime??null,userActivation:navigator.userActivation?.hasBeenActive??null,visibility:document.visibilityState}}""")
            self.fail(f'AudioContext did not start after explicit opt-in: {details}')
    def test_audio_backend_available(self):
        # Independent real-time Web Audio probe: no PackAnimator audio code involved.
        self.page.evaluate("""()=>{const b=document.createElement('button');b.id='audio-probe';b.textContent='Test audio backend';document.body.prepend(b);window.audioProbe={};b.onclick=()=>{try{const c=new AudioContext(),o=c.createOscillator(),g=c.createGain();window.audioProbe.context=c;g.gain.value=0;o.connect(g);g.connect(c.destination);o.start();c.resume().catch(e=>audioProbe.error=String(e));}catch(e){audioProbe.error=String(e);}};}""")
        try:
            self.page.locator('#audio-probe').click()
            self.page.wait_for_function('audioProbe.context?.state === "running" && audioProbe.context.currentTime > .02')
        except PlaywrightTimeoutError:
            details=self.page.evaluate("""()=>({state:audioProbe.context?.state??null,time:audioProbe.context?.currentTime??null,error:audioProbe.error??null,activation:navigator.userActivation?.hasBeenActive??null})""")
            self.fail(f'Native audio backend did not start after a trusted click: {details}')
        finally:
            self.page.evaluate('()=>{audioProbe.context?.close().catch(()=>{});}')
    def test_reactive_audio(self):
        self.page.locator('#first [data-part=sound]').check()
        self.wait_for_audio()
        self.swipe(90,180)
        self.assertEqual(self.state(),'partial')
        grains=self.page.evaluate('animator.tearAudio.grains');self.assertGreater(grains,0)
        self.swipe(90,170);self.assertEqual(self.page.evaluate('animator.tearAudio.grains'),grains)
        self.page.locator('#first [data-part=sound]').uncheck();self.swipe(180,220)
        self.assertEqual(self.page.evaluate('animator.tearAudio.grains'),grains)
    def test_continuous_audio_reuses_graph_and_fades(self):
        self.page.locator('#first [data-part=sound]').check()
        self.wait_for_audio()
        result=self.page.evaluate("""async()=>{const a=animator.tearAudio,source=a.source,context=a.context,analyser=context.createAnalyser();a.gain.connect(analyser);const samples=new Float32Array(analyser.fftSize);const rms=()=>{analyser.getFloatTimeDomainData(samples);return Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length)};const wait=ms=>new Promise(r=>setTimeout(r,ms));let accepted=0;for(let i=0;i<10;i++){accepted+=Number(a.update({newSegments:1,speed:350}));await wait(10);}const active=rms();await wait(250);const idle=rms();a.gain.disconnect(analyser);return {accepted,active,idle,same:source===a.source}}""")
        self.assertEqual(result['accepted'],10)
        self.assertTrue(result['same'])
        self.assertGreater(result['active'],.001)
        self.assertLess(result['idle'],result['active']*.05)
    def test_config_attribute(self):
        self.page.evaluate("()=>{const el=document.createElement('rip-pack');el.setAttribute('config',JSON.stringify({cards:[{id:'custom',name:'Custom'}]}));document.body.append(el);window.custom=el;}")
        self.assertEqual(self.page.evaluate('custom.animator.cards[0].id'),'custom')
        self.assertEqual(self.page.evaluate('custom.state'),'sealed')
    def test_modular_import(self):
        files={p.name:p.read_text() for p in (ROOT/'src').glob('*.js')}
        self.page.evaluate("""async files=>{const urls={};for(const n of ['scheduler.js','physics.js','effects.js','materials.js','tear-audio.js','template.js','timeline.js','presentation.js','pack-animator.js','rip-pack.js','diagnostics.js','index.js']){let source=files[n];for(const [name,url] of Object.entries(urls))source=source.replaceAll('./'+name,url);urls[n]=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));}try{const m=await import(urls['index.js']);if(typeof m.PackAnimator!=='function'||typeof m.TearAudio!=='function'||typeof m.Spring!=='function')throw Error('Missing exports');}finally{Object.values(urls).forEach(URL.revokeObjectURL);}}""",files)
    def test_explicit_browser_registration(self):
        fresh=self.browser.new_page()
        try:
            files={p.name:p.read_text() for p in (ROOT/'src').glob('*.js')}
            result=fresh.evaluate("""async files=>{const urls={};for(const n of ['scheduler.js','physics.js','effects.js','materials.js','tear-audio.js','template.js','timeline.js','presentation.js','pack-animator.js','rip-pack.js','diagnostics.js','index.js','browser.js']){let source=files[n];for(const [name,url] of Object.entries(urls))source=source.replaceAll('./'+name,url);urls[n]=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));}try{await import(urls['index.js']);const coreClean=!customElements.get('rip-pack');const c=await import(urls['rip-pack.js']);const componentClean=!customElements.get('rip-pack');const registered=c.registerRipPack();const b=await import(urls['browser.js']);const element=document.createElement('rip-pack');document.body.append(element);const state=element.state;element.remove();return {coreClean,componentClean,idempotent:registered===b.registerRipPack(),state};}finally{Object.values(urls).forEach(URL.revokeObjectURL);}}""",files)
            self.assertEqual(result,{'coreClean':True,'componentClean':True,'idempotent':True,'state':'sealed'})
        finally:fresh.close()
    def test_browser_bundle(self):
        fresh=self.browser.new_page(reduced_motion='reduce')
        try:
            result=fresh.evaluate("""async source=>{const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));try{const m=await import(url);const el=document.createElement('rip-pack');document.body.append(el);await el.reveal();const state=el.state;el.remove();return {state,registered:customElements.get('rip-pack')===m.RipPack,pending:m.getFrameScheduler().pending};}finally{URL.revokeObjectURL(url);}}""",(ROOT/'dist/packanimator.browser.js').read_text())
            self.assertEqual(result,{'state':'revealed','registered':True,'pending':0})
        finally:fresh.close()
    def test_sound_opt_in(self):
        self.assertFalse(self.page.locator('#first [data-part=sound]').is_checked());self.page.locator('#first [data-part=sound]').check();self.assertTrue(self.page.evaluate('animator.soundEnabled'));self.page.locator('#first [data-part=sound]').uncheck();self.assertFalse(self.page.evaluate('animator.soundEnabled'))
    def test_normal_motion(self):
        self.page.close();self.page=self.browser.new_page(viewport={'width':390,'height':750},reduced_motion='no-preference');self.page.set_default_timeout(5000);self.page.on('pageerror',lambda e:self.errors.append(str(e)));self.page.set_content((ROOT/'rip-atlas.html').read_text());self.page.wait_for_function('window.animator?.state === "sealed"')
        self.page.locator('#first [data-part=open]').click()
        self.page.wait_for_function('animator.state === "revealed"')
        self.page.locator('#first [data-part=stage]').scroll_into_view_if_needed()
        b=self.page.locator('#first [data-part=card]').bounding_box();self.page.mouse.move(b['x']+20,b['y']+30)
        self.page.wait_for_function('Math.abs(parseFloat(animator.card.style.getPropertyValue("--rx"))) > .1')
        self.assertTrue(self.page.evaluate('animator.hoverLoop.running'))
        self.assertGreater(self.page.evaluate('document.querySelector("#first").diagnostics.frames'),0)
        self.page.locator('#first [data-part=reset]').click();self.assertEqual(self.state(),'sealed')
    def test_effect_plugins_and_cleanup(self):
        self.open_pack()
        self.page.evaluate("animator.use(new GlowEffect({color:'#abcdef',pulse:false})).use(new ParticleEffect())")
        self.assertTrue(self.page.evaluate("animator.effectManager.names.includes('glow')"))
        self.assertEqual(self.page.locator('#first [data-pa-effects]').count(),1)
        self.assertEqual(self.page.locator('#first [data-pa-effects] span').count(),0) # reduced motion
        self.page.evaluate("animator.removeEffect('glow');animator.removeEffect('particles');animator.reset()")
        self.assertEqual(self.page.locator('#first [data-pa-effects]').count(),0)
        self.assertFalse(self.page.evaluate('animator.hoverLoop.running'))
    def test_lab_controls_and_export(self):
        self.page.goto('about:blank')
        self.page.set_content((ROOT/'effects-lab.html').read_text())
        self.page.wait_for_function('window.labManager?.active')
        self.page.locator('#fx-particles-enabled').check()
        self.assertTrue(self.page.evaluate("labManager.names.includes('particles')"))
        self.page.locator('#fx-glow-enabled').uncheck()
        self.assertFalse(self.page.evaluate("labManager.names.includes('glow')"))
        self.page.locator('#fx-hover-amplitude').evaluate("el=>{el.value=12;el.dispatchEvent(new Event('input'))}")
        self.assertEqual(self.page.evaluate("JSON.parse(document.querySelector('#code').value).visualEffects.hover.amplitude"),12)
        self.assertFalse(self.page.evaluate("JSON.parse(document.querySelector('#code').value).visualEffects.glow"))
        self.page.locator('#pause').click();self.assertFalse(self.page.evaluate('labManager.active'))
        self.page.locator('#reset').click();self.assertTrue(self.page.evaluate('labManager.active'))
        self.assertEqual(self.page.evaluate('labManager.names.length'),4)
    def test_lab_normal_motion_particles_and_reduced(self):
        self.page.close();self.page=self.browser.new_page(viewport={'width':980,'height':900},reduced_motion='no-preference');self.page.on('pageerror',lambda e:self.errors.append(str(e)));self.page.set_default_timeout(5000)
        self.page.set_content((ROOT/'effects-lab.html').read_text())
        self.page.wait_for_function('labManager.loop.stats.frames > 2')
        self.page.locator('#fx-particles-enabled').check()
        self.page.wait_for_function("document.querySelectorAll('#target [data-pa-effects] span').length===14")
        self.page.locator('#fx-particles-count').evaluate("el=>{el.value=24;el.dispatchEvent(new Event('input'))}")
        self.page.wait_for_function("document.querySelectorAll('#target [data-pa-effects] span').length===24")
        self.page.locator('#reduced').check();self.assertFalse(self.page.evaluate('labManager.loop.running'))
        self.assertEqual(self.page.locator('#target [data-pa-effects] span').count(),0)
        self.page.locator('#reduced').uncheck();self.assertTrue(self.page.evaluate('labManager.loop.running'))
        self.page.locator('#pause').click();self.assertEqual(self.page.locator('#target [data-pa-effects]').count(),0)
    def test_custom_effect_and_export_round_trip(self):
        self.page.evaluate("animator.use({name:'custom',update(c,f){f.x+=9}})")
        self.open_pack();self.assertEqual(self.page.evaluate("animator.card.style.getPropertyValue('--pa-x')"),'9px')
        self.page.evaluate("animator.removeEffect('custom')")
        self.assertEqual(self.page.evaluate("animator.card.style.getPropertyValue('--pa-x')"),'0px')
        self.page.evaluate("document.querySelector('#second').config={visualEffects:{hover:false,tilt:false,holographic:false,glow:{color:'#abcdef'},particles:false}}")
        self.assertEqual(self.page.evaluate("document.querySelector('#second').animator.effectManager.names"),['glow'])
    def test_presentation_switch_and_selection(self):
        self.page.locator('#layout').select_option('fan');self.assertTrue(self.page.locator('#first [data-part=presentation]').is_hidden());self.open_pack()
        self.assertEqual(self.page.locator('#first [data-card-index]').count(),3)
        self.page.locator('#first [data-card-index="2"]').click();self.assertEqual(self.page.evaluate('animator.index'),2)
        self.assertEqual(self.page.locator('#first [data-card-index="2"]').get_attribute('aria-pressed'),'true')
        for layout in ['stack','grid','showcase']:
            self.page.locator('#layout').select_option(layout);self.assertEqual(self.page.evaluate('animator.presentationLayout'),layout)
            self.assertEqual(self.page.locator('#first [data-card-index]').count(),0 if layout=='showcase' else 3)
        self.page.locator('#layout').select_option('grid');self.page.locator('#first [data-part=reset]').click();self.assertTrue(self.page.locator('#first [data-part=presentation]').is_hidden())
    def test_reveal_cancel_and_reopen(self):
        self.page.emulate_media(reduced_motion='no-preference');self.page.evaluate("window.seen=0;animator.on('reveal',()=>seen++);animator.reveal();animator.reset();")
        self.assertEqual(self.state(),'sealed');self.page.wait_for_timeout(1550);self.assertEqual(self.page.evaluate('seen'),0)
        self.open_pack();self.assertEqual(self.page.evaluate('seen'),1)
    def test_timeline_lab_controls(self):
        self.page.goto('about:blank');self.page.set_content((ROOT/'timeline-lab.html').read_text());self.page.locator('#reduced').uncheck();self.page.locator('#play').click();self.page.wait_for_function('labTimeline.elapsed > 50');self.page.locator('#pause').click();elapsed=self.page.evaluate('labTimeline.elapsed');self.page.wait_for_timeout(100);self.assertEqual(self.page.evaluate('labTimeline.elapsed'),elapsed)
        self.page.locator('#resume').click();self.page.wait_for_function(f'labTimeline.elapsed > {elapsed}');self.page.locator('#cancel').click();self.page.wait_for_function("labTimeline.state==='cancelled'");self.page.locator('#mode').select_option('sequence');self.assertEqual(self.page.locator('#duration').inner_text(),'2530');self.page.locator('#reduced').check();self.page.locator('#play').click();self.page.wait_for_function("labTimeline.state==='completed'");self.assertEqual(self.page.locator('#elapsed').inner_text(),'2530');self.page.locator('#reset').click();self.assertEqual(self.page.locator('#elapsed').inner_text(),'0')
    def test_material_lab_export_and_live_pack(self):
        self.page.goto('about:blank');self.page.set_content((ROOT/'material-lab.html').read_text())
        self.page.locator('#preset').select_option('paper')
        self.assertEqual(self.page.evaluate("document.querySelector('#material-pack').animator.material.preset"),'paper')
        self.assertEqual(self.page.evaluate("JSON.parse(document.querySelector('#code').value).material.audio.lowpass"),3700)
        self.page.locator('#m-reflectivity').evaluate("el=>{el.value=.4;el.dispatchEvent(new Event('input'))}")
        self.page.locator('#apply').click()
        self.assertAlmostEqual(self.page.evaluate("Number(document.querySelector('#material-pack').animator.$('reflection').querySelector('stop').getAttribute('stop-opacity'))"),.22)
        self.page.locator('#fast').click();self.page.wait_for_function("['Test complete.','Audio unavailable'].some(s=>document.querySelector('#audio-status').textContent.startsWith(s))")
        self.assertEqual(self.page.locator('#audio-status').inner_text(),'Test complete.')
        self.assertNotEqual(self.page.locator('#level').inner_text(),'—')
        self.page.locator('#paused').click();self.page.locator('#stop').click();self.page.wait_for_timeout(350)
        self.assertEqual(self.page.locator('#audio-status').inner_text(),'Audio idle.')
    def test_material_lab_audio_startup_timeout_and_cancel(self):
        self.page.goto('about:blank');self.page.set_content((ROOT/'material-lab.html').read_text())
        # Simulate a browser whose resume promise never settles; real audio is tested separately.
        self.page.evaluate('()=>{TearAudio.prototype.unlock=()=>new Promise(()=>{});}')
        self.page.locator('#fast').click()
        self.page.wait_for_function("document.querySelector('#audio-status').textContent.startsWith('Audio unavailable')")
        self.page.locator('#fast').click();self.page.locator('#stop').click()
        self.assertEqual(self.page.locator('#audio-status').inner_text(),'Audio idle.')
        self.page.wait_for_timeout(100)
        self.assertEqual(self.page.locator('#audio-status').inner_text(),'Audio idle.')
    def test_material_resistance_and_reset(self):
        self.page.evaluate("()=>{let p=document.querySelector('#first');p.config={...p.config,material:'cardboard'};window.animator=p.animator;}")
        self.swipe(85,295);self.assertEqual(self.state(),'partial');self.assertEqual(self.page.evaluate('animator.progress'),0)
        self.swipe(295,85);self.page.wait_for_function('animator.state === "revealed"')
        self.page.locator('#first [data-part=reset]').click();self.assertEqual(self.page.evaluate('animator.effort.reduce((a,b)=>a+b,0)'),0)
    def test_fast_audio_update(self):
        self.page.locator('#first [data-part=sound]').check();self.wait_for_audio()
        result=self.page.evaluate("""async()=>{const a=animator.tearAudio,c=a.context,n=c.createAnalyser(),samples=new Float32Array(n.fftSize);a.gain.connect(n);let source=a.source;const rms=()=>{n.getFloatTimeDomainData(samples);return Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length)};a.update({speed:2000,newSegments:44,totalSegments:48});await new Promise(r=>setTimeout(r,45));const active=rms(),hold=a.lastParameters.hold;await new Promise(r=>setTimeout(r,250));const idle=rms();a.gain.disconnect(n);return {active,idle,hold,same:a.source===source};}""")
        self.assertGreater(result['active'],.001);self.assertLess(result['idle'],result['active']*.05);self.assertGreater(result['hold'],.07);self.assertTrue(result['same'])
    def test_touch_emulated(self):
        if os.environ.get('PACK_BROWSER','chromium')!='chromium':self.skipTest('CDP touch swipes are Chromium-specific')
        page=self.browser.new_page(viewport={'width':390,'height':750},has_touch=True,is_mobile=True,reduced_motion='reduce')
        try:
            page.set_content((ROOT/'rip-atlas.html').read_text());page.wait_for_function('window.animator?.state === "sealed"');cdp=page.context.new_cdp_session(page)
            points=page.evaluate('''()=>[85,292].map(x=>{const p=animator.svg.createSVGPoint();p.x=x;p.y=126;const q=p.matrixTransform(animator.svg.getScreenCTM());return {x:q.x,y:q.y}})''')
            cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[points[0]]})
            for i in range(1,16):
                pt={k:points[0][k]+(points[1][k]-points[0][k])*i/15 for k in ['x','y']};cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[pt]})
            cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});page.wait_for_function('animator.state === "revealed"')
        finally:page.close()
    def test_shared_scheduler_and_offscreen_resume(self):
        self.page.evaluate("""()=>{const root=document.createElement('div');root.style.cssText='position:fixed;top:10px;left:10px;width:60px;height:60px';document.body.append(root);const manager=new EffectManager(root,{reducedMotion:false});manager.use(new HoverEffect());manager.start();window.visibilityProbe={root,manager};}""")
        def wait_for_state(condition,description):
            try:
                self.page.wait_for_function(condition)
            except PlaywrightTimeoutError:
                details=self.page.evaluate("""()=>{const {root,manager}=visibilityProbe;const b=root.getBoundingClientRect();return {visible:manager.visible,paused:manager.loop.paused,running:manager.loop.running,frames:manager.loop.stats.frames,top:b.top,bottom:b.bottom,viewport:innerHeight}}""")
                self.fail(f'{description}: {details}')
        try:
            wait_for_state('visibilityProbe.manager.loop.stats.frames > 0','Visible effect never started')
            self.page.evaluate("visibilityProbe.root.style.top='-2000px'")
            wait_for_state('!visibilityProbe.manager.visible && visibilityProbe.manager.loop.paused','Off-screen effect never paused')
            at=self.page.evaluate('visibilityProbe.manager.loop.stats.frames')
            self.page.evaluate("""async()=>{for(let i=0;i<6;i++)await new Promise(r=>requestAnimationFrame(r));}""")
            self.assertEqual(self.page.evaluate('visibilityProbe.manager.loop.stats.frames'),at,'Paused effect advanced')
            self.page.evaluate("visibilityProbe.root.style.top='10px'")
            wait_for_state(f'visibilityProbe.manager.visible && !visibilityProbe.manager.loop.paused && visibilityProbe.manager.loop.stats.frames > {at}','Visible effect did not resume')
        finally:
            self.page.evaluate('visibilityProbe.manager.destroy();visibilityProbe.root.remove()')
        self.assertFalse(self.page.evaluate('visibilityProbe.manager.loop.running'),'Destroyed effect still running')
        self.assertIsNone(self.page.evaluate('visibilityProbe.manager.loop.frame'),'Destroyed effect left a frame queued')
    def test_performance_lab_stress_and_cleanup(self):
        page=self.browser.new_page(viewport={'width':1000,'height':800},reduced_motion='no-preference')
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        try:
            page.set_content((ROOT/'performance-lab.html').read_text());page.wait_for_function('window.performanceLab')
            page.locator('#offscreen').uncheck();page.locator('#count').select_option('4');page.locator('#start').click()
            page.wait_for_function('performanceLab.snapshot().active===4');page.wait_for_function('performanceLab.snapshot().count>5')
            s=page.evaluate('performanceLab.snapshot()');self.assertEqual(s['instances'],4);self.assertGreater(s['callbacks'],s['nativeFrames']);self.assertGreater(s['fps'],0)
            page.locator('#stop').click();self.assertEqual(page.evaluate('performanceLab.snapshot().instances'),0)
            self.assertEqual(page.evaluate('getFrameScheduler().pending'),0);self.assertEqual(errors,[])
        finally:page.close()
    def test_performance_lab_gesture_probe(self):
        page=self.browser.new_page(viewport={'width':800,'height':1000},reduced_motion='reduce')
        try:
            page.set_content((ROOT/'performance-lab.html').read_text());page.locator('#probe-pack [data-part=stage]').scroll_into_view_if_needed()
            points=page.evaluate("""()=>{const a=document.querySelector('#probe-pack').animator,s=a.svg;return [90,190].map(x=>{const p=s.createSVGPoint();p.x=x;p.y=126;const q=p.matrixTransform(s.getScreenCTM());return [q.x,q.y]})}""")
            page.mouse.move(*points[0]);page.mouse.down();page.mouse.move(*points[1],steps=10);page.mouse.up()
            page.wait_for_function('performanceLab.snapshot().gestureCount>0 && performanceLab.snapshot().nextFrameP95Ms!==null')
            self.assertGreaterEqual(page.evaluate('performanceLab.snapshot().gestureP95Ms'),0)
            self.assertEqual(page.evaluate('document.querySelector("#probe-pack").state'),'partial')
            page.locator('#reset').click();self.assertEqual(page.evaluate('performanceLab.snapshot().gestureCount'),0)
        finally:page.close()
    def test_portable_touch_button(self):
        page=self.browser.new_page(viewport={'width':390,'height':750},has_touch=True,reduced_motion='reduce')
        try:
            page.set_content((ROOT/'rip-atlas.html').read_text());page.locator('#first [data-part=open]').tap();page.wait_for_function('animator.state === "revealed"')
        finally:page.close()
if __name__=='__main__':unittest.main()
