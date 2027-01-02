// Run only on an isolated CI emulator; never attach to a user's phone.
import assert from 'node:assert/strict'
import {_android as android} from 'playwright'
import {studyAlongEpisodes,studyAlongSeasons,studyAlongSources,prayerGlossary} from '../src/studyAlongCatalog.js'
import {studyAlongProgressKey} from '../src/studyAlongProgress.js'
import {readFileSync} from 'node:fs'
import {webcrypto} from 'node:crypto'
import {archiveById,verifyArchiveBytes} from '../src/historicalArchiveData.js'
import {dispatchWebViewTouch} from './webview-touch.mjs'
import {captureNativeStartup,packageWebViewPids} from './android-startup-diagnostics.mjs'
const id='io.github.tbols2721.mappaverbi'
const apk='android/app/build/outputs/apk/debug/app-debug.apk'

// Playwright Android discovery, ADB operations and CDP connection/cleanup can
// hang below the usual locator timeout. Bound each stage and the entire test.
// A timeout is a failure, never a successful skipped check.
let current='initializing'
async function stage(label,ms,action){
  current=label
  const start=Date.now()
  console.log('[android] START '+label)
  let timer
  try{
    const value=await Promise.race([
      Promise.resolve().then(action),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Timed out: '+label)),ms)})
    ])
    console.log('[android] PASS '+label+' ('+(Date.now()-start)+' ms)')
    return value
  }catch(error){
    console.error('[android] FAIL '+label+': '+String(error))
    throw error
  }finally{clearTimeout(timer)}
}
const watchdog=setTimeout(()=>{
  console.error('[android] HARD TIMEOUT during '+current)
  process.exit(1)
},330000)

let device
async function run(){
  const devices=await stage('enumerate isolated emulator',15000,()=>android.devices())
  assert.equal(devices.length,1,'Exactly one isolated emulator is required')
  assert.match(devices[0].serial(),/^emulator-\d+$/,'Refuse physical devices')
  device=devices[0]
  const shell=async command=>(await stage('ADB '+command,20000,()=>device.shell(command))).toString()
  await stage('install exact debug APK',60000,()=>device.installApk(apk))
  await stage('disable networking and verify airplane mode',45000,async()=>{
    await shell('svc wifi disable')
    await shell('svc data disable')
    await shell('cmd connectivity airplane-mode enable')
    assert.equal((await shell('settings get global airplane_mode_on')).trim(),'1')
  })
  async function open(label,reference,expectedMode='read'){
    const launch=await shell('am start -W -n '+id+'/.MainActivity')
    assert.doesNotMatch(launch,/Error:|Exception:/i)

    const startupErrors=[]
    const captureStartupError=error=>{
      // This listener is active only before the synthetic reader is ready.
      if(startupErrors.length<4)startupErrors.push({name:String(error.name||'Error').slice(0,60),message:String(error.message||'').replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').slice(0,180)})
    }
    let webview,page,browser
    const events={webviewClosed:false,pageClosed:false,pageCrashed:false,browserDisconnected:false}
    const webviewClosed=()=>{events.webviewClosed=true}
    const pageClosed=()=>{events.pageClosed=true}
    const pageCrashed=()=>{events.pageCrashed=true}
    const browserDisconnected=()=>{events.browserDisconnected=true}
    let selectedPid=null
    try{
      webview=await stage(label+' WebView discovery',65000,()=>device.webView({pkg:id},{timeout:60000}))
      selectedPid=webview.pid()
      webview.on('close',webviewClosed)
      page=await stage(label+' connect CDP page',30000,()=>webview.page())
      page.setDefaultTimeout(30000)
      page.on('close',pageClosed)
      page.on('crash',pageCrashed)
      browser=page.context().browser()
      browser?.on('disconnected',browserDisconnected)
      page.on('pageerror',captureStartupError)
      await stage(label+' reader ready and native boundary',35000,async()=>{
        if(['study','deep'].includes(expectedMode)){await page.getByRole('dialog',{name:'Bible study'}).locator('.choose-reference').filter({hasText:reference}).waitFor()}else await page.getByRole('button',{name:reference,exact:true}).waitFor()
        assert.equal(await page.evaluate(()=>window.Capacitor.isNativePlatform()),true)
        // Inspect plugin registration only. Do not attempt a live HTTP request.
        assert.equal(await page.evaluate(()=>window.Capacitor.isPluginAvailable('CapacitorHttp')),false)
        assert.equal(await page.evaluate(()=>window.Capacitor.isPluginAvailable('CapacitorCookies')),false)
        assert.equal(new URL(page.url()).origin,'https://localhost')
      })
    }catch(error){
      // Independent ADB observations remain available if the Playwright
      // transport has already disappeared. Diagnostic failures never pass acceptance.
      try{
        const native=await captureNativeStartup(device.serial())
        console.error('[android] bounded startup transport diagnostic '+label+': '+JSON.stringify({selectedPid,webViewPids:packageWebViewPids(device),pageWasConnected:!!page,events,native}))
      }catch{console.error('[android] bounded native startup diagnostic unavailable '+label)}
      try{
        const observed=await Promise.race([page.evaluate(()=>({ready:document.readyState,hasApp:!!document.querySelector('.app'),rootChildren:document.getElementById('root')?.childElementCount??0,buttons:document.querySelectorAll('button').length,native:window.Capacitor?.isNativePlatform?.()===true})),new Promise((_,reject)=>{const t=setTimeout(()=>reject(new Error('diagnostic timeout')),2000);t.unref()})])
        console.error('[android] synthetic startup diagnostic '+label+': '+JSON.stringify({observed,startupErrors}))
      }catch{console.error('[android] synthetic startup diagnostic unavailable '+label+': '+JSON.stringify(startupErrors))}
      throw error
    }finally{
      webview?.off('close',webviewClosed)
      page?.off('close',pageClosed)
      page?.off('crash',pageCrashed)
      page?.off('pageerror',captureStartupError)
      browser?.off('disconnected',browserDisconnected)
    }
    return page
  }

  // Android's IME may consume a tap while hiding the keyboard and move
  // the modal target. Inspect only a bounded synthetic-emulator boolean;
  // do not dump IME logs, input text or arbitrary device state.
  async function imeShown(){
    const text=await shell('dumpsys input_method')
    const match=text.match(/\bmInputShown=(true|false)\b/)
    return match?match[1]==='true':null
  }
  let page=await open('cold launch','Psalm 22:2')
  const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:typeof name==='string'})
  const sheet=page.getByRole('dialog')
  // Failure diagnostics are bounded and refer only to this disposable
  // emulator's synthetic fixture. Never print the note text or journal data.
  async function panelDiagnostic(label){
    try{
      const state=await Promise.race([
        page.evaluate(()=>{
          let noteSaved=false,bookmarkSaved=false
          try{
            const saved=JSON.parse(localStorage.getItem('versevale:1')||'{}')
            noteSaved=saved.notes?.['Ps.22.2']?.text==='Synthetic offline mobile note'
            bookmarkSaved=Array.isArray(saved.saved)&&saved.saved.some(row=>row.id==='Ps.22.2')
          }catch{}
          return {
            hash:location.hash.slice(0,160),
            mode:document.querySelector('.app')?.dataset.mode,
            interface:document.querySelector('.app')?.dataset.interface,
            dialogs:[...document.querySelectorAll('dialog[open]')].slice(0,4).map(el=>({
              title:el.querySelector('#title')?.textContent?.slice(0,80)||'',
              visible:el.getBoundingClientRect().width>0
            })),
            activeTag:document.activeElement?.tagName,
            viewportHeight:window.innerHeight,
            visualViewportHeight:window.visualViewport?.height,
            noteSaved,bookmarkSaved,
            noteEvents:window.__syntheticNoteEvents||null,noteGeometry:window.__syntheticNoteGeometry||null
          }
        }),
        new Promise((_,reject)=>{const timer=setTimeout(()=>reject(new Error('diagnostic timeout')),2000);timer.unref()})
      ])
      console.error('[android] synthetic panel diagnostic '+label+': '+JSON.stringify(state))
    }catch{console.error('[android] synthetic panel diagnostic unavailable: '+label)}
  }
  await stage('settings and native Back',40000,async()=>{
    await btn('Settings').click()
    await sheet.getByText('The library is built into this app and available offline.',{exact:true}).waitFor()
    await shell('input keyevent 4')
    await sheet.waitFor({state:'hidden'})
  })
  await stage('synthetic journal note, verse search and chapter',45000,async()=>{
    try{
      await btn('Save').click()
      await btn('Note').click()
      const note=sheet.getByRole('textbox')
      await note.fill('Synthetic offline mobile note')
      assert.equal(await note.inputValue(),'Synthetic offline mobile note')
      // Finish the native keyboard edit as a user would. Only use Back
      // when the emulator actually reports its IME open; never dismiss the
      // Note dialog by guessing. Keep the filled value and require a stable,
      // fully visible, hit-testable Save control before the single real tap.
      const save=btn('Save note',sheet)
      await page.evaluate(()=>{
        const events={pointerdown:0,pointerup:0,click:0,noteBlur:0,resizes:0}
        window.__syntheticNoteEvents=events
        for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>{
          if(e.target instanceof Element&&e.target.closest('button')?.textContent?.trim()==='Save note')events[type]=Math.min(9,events[type]+1)
        },true)
        document.addEventListener('blur',e=>{if(e.target instanceof HTMLTextAreaElement)events.noteBlur=Math.min(9,events.noteBlur+1)},true)
        window.visualViewport?.addEventListener('resize',()=>{events.resizes=Math.min(99,events.resizes+1)})
      })
      const keyboard=await imeShown()
      console.log('[android] synthetic Note initial IME shown: '+String(keyboard))
      if(keyboard===true){
        await shell('input keyevent 4')
        const deadline=Date.now()+5000
        let hidden=false
        do{hidden=(await imeShown())===false;if(hidden)break;await new Promise(resolve=>setTimeout(resolve,150))}while(Date.now()<deadline)
        assert.ok(hidden,'Native IME must be dismissed before Save')
        await sheet.waitFor({state:'visible',timeout:2000})
        assert.equal(await note.inputValue(),'Synthetic offline mobile note')
      }
      await save.scrollIntoViewIfNeeded()
      const geometry=await page.waitForFunction(()=>{
        const dialog=document.querySelector('dialog[open]')
        const el=[...(dialog?.querySelectorAll('button')||[])].find(b=>b.textContent.trim()==='Save note')
        if(!el||el.disabled)return false
        const r=el.getBoundingClientRect(),v=window.visualViewport
        const top=v?.offsetTop||0,left=v?.offsetLeft||0,h=v?.height||innerHeight,w=v?.width||innerWidth
        const hit=el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        const value={x:r.x,y:r.y,width:r.width,height:r.height,visualTop:top,visualHeight:h,hit}
        const prior=window.__syntheticNoteGeometry;window.__syntheticNoteGeometry=value
        return r.width>0&&r.height>0&&r.top>=top-1&&r.bottom<=top+h+1&&r.left>=left-1&&r.right<=left+w+1&&hit&&
          prior&&Object.keys(value).every(k=>value[k]===prior[k])?value:false
      },null,{timeout:5000})
      console.log('[android] synthetic Note stable Save geometry: '+JSON.stringify(await geometry.jsonValue()))
      await save.click()
      // Require the actual state update and modal dismissal before interacting
      // with the reader. If either fails, do not click through the dialog.
      await page.waitForFunction(()=>{
        const saved=JSON.parse(localStorage.getItem('versevale:1')||'{}')
        return saved.notes?.['Ps.22.2']?.text==='Synthetic offline mobile note'&&
          Array.isArray(saved.saved)&&saved.saved.some(row=>row.id==='Ps.22.2')&&
          !document.querySelector('dialog[open]')
      })
      // The combined readiness predicate fits the stage budget; retain an
      // explicit locator assertion without another full 30-second wait.
      await sheet.waitFor({state:'hidden',timeout:2000})
      await btn('Search Scripture').click()
    }catch(error){await panelDiagnostic('note save and reader readiness');throw error}
    await sheet.getByRole('searchbox').fill('2 Maccabees 12:46')
    await btn(/^2 Maccabees 12:46/,sheet).click()
    await btn('2 Maccabees 12:46').waitFor()
    const chapter=btn('Read chapter')
    await chapter.scrollIntoViewIfNeeded()
    const geometry=await chapter.evaluate(e=>{const r=e.getBoundingClientRect(),a=document.querySelector('.reader-flow-links').getBoundingClientRect();return{hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),separated:!a.height||a.bottom<=r.top+1,viewport:[innerWidth,innerHeight],pager:[r.top,r.bottom],links:[a.top,a.bottom]}})
    assert.ok(geometry.hit&&geometry.separated,JSON.stringify(geometry))
    await chapter.click()
    await btn('Mark chapter read',sheet).waitFor()
    await btn('Close',sheet).click()
    await sheet.waitFor({state:'hidden'})
  })
  await stage('Classic offline Atlas canvas and native Back',40000,async()=>{
    await btn('Atlas').click()
    await sheet.getByRole('img',{name:/Map of selected places/}).waitFor()
    await sheet.locator('[data-map-detail="ready"][data-map-level="50"]').waitFor()
    assert.equal(await sheet.locator('.atlas-map .chart').getAttribute('data-local-relief-count'),'0')
    // Measure the *actual* WebView environment and Capacitor CSS values.
    // Older Android WebViews may already be inset natively and report zero.
    const safe=await sheet.evaluate(el=>{
      const probe=document.createElement('div');probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px)'
      document.body.append(probe);const native=getComputedStyle(probe),root=getComputedStyle(document.documentElement)
      const inset=['top','right','bottom','left'].map(edge=>Math.max(parseFloat(native.getPropertyValue('padding-'+edge))||0,parseFloat(root.getPropertyValue('--safe-area-inset-'+edge))||0));probe.remove()
      const close=el.querySelector('.sheet-head .icon:last-child'),cr=close.getBoundingClientRect(),title=el.querySelector('.sheet-head h2').getBoundingClientRect(),scrollEl=el.querySelector('.scroll'),scroll=scrollEl.getBoundingClientRect(),scrollStyle=getComputedStyle(scrollEl)
      return {inset,viewport:[innerWidth,innerHeight],close:[cr.left,cr.top,cr.right,cr.bottom,cr.width,cr.height],title:[title.left,title.top],scroll:[scroll.left+(parseFloat(scrollStyle.paddingLeft)||0),scroll.right-(parseFloat(scrollStyle.paddingRight)||0),scroll.bottom],hit:close.contains(document.elementFromPoint(cr.x+cr.width/2,cr.y+cr.height/2))}
    })
    const [t,r,b,l]=safe.inset
    assert.ok(safe.hit&&safe.close[1]>=t-1&&safe.title[1]>=t-1&&safe.close[3]<=safe.viewport[1]-b+1&&safe.close[2]<=safe.viewport[0]-r+1&&safe.title[0]>=l-1&&safe.scroll[0]>=l-1&&safe.scroll[1]<=safe.viewport[0]-r+1&&safe.scroll[2]<=safe.viewport[1]-b+1&&safe.close[4]>=48&&safe.close[5]>=48,JSON.stringify(safe))
    console.log('[android] Atlas actual system insets '+JSON.stringify(safe.inset))
    const zoomIn=btn('Zoom in',sheet);await zoomIn.scrollIntoViewIfNeeded();const zr=await zoomIn.boundingBox();assert.ok(zr&&zr.width>=48&&zr.height>=48)
    await zoomIn.click()
    await shell('input keyevent 4')
    await sheet.waitFor({state:'hidden'})
  })
  // Verify new reader/atlas interfaces in the installed offline WebView.
  const interfaceMode=(label,value)=>stage('native mode acknowledged: '+label,20000,async()=>{
    await btn('Reading appearance',page.getByRole('banner')).click()
    const appearance=page.getByRole('dialog',{name:'Reading appearance'})
    await btn(label,appearance.getByRole('group',{name:'Interface'})).click()
    await page.waitForFunction(mode=>document.querySelector('.app')?.dataset.interface===mode,value,{timeout:10000})
    await btn('Close',appearance).click()
    await appearance.waitFor({state:'hidden'})
  })
  await interfaceMode('Emerald','emerald')
  await stage('Emerald Atlas Exodus Connections and two native Backs',45000,async()=>{
    try{
      // Repeat the same two rapid native Back transitions after reopening a
      // nested Atlas route; no sleeps, retries, or clicks through the modal.
      for(let i=0;i<2;i++){
        await btn('Atlas').click()
        await sheet.getByRole('heading',{name:'Covenant at Sinai'}).waitFor()
        const map=sheet.locator('.atlas-map canvas')
        await map.waitFor({state:'visible'})
        const canvas=await map.boundingBox()
        assert.ok(canvas&&canvas.width>=200&&canvas.height>=300,JSON.stringify(canvas))
        await btn('Exodus 14 · Crossing',sheet).click()
        await btn('Connections',sheet).click()
        await page.getByRole('dialog',{name:'Bible study'}).getByText(/Cross-references for Exodus 14:21/).waitFor()
        await shell('input keyevent 4')
        await sheet.getByRole('heading',{name:'Crossing the sea'}).waitFor()
        await shell('input keyevent 4')
        await sheet.waitFor({state:'hidden'})
      }
    }catch(error){await panelDiagnostic('Emerald nested native Back');throw error}
  })
  await interfaceMode('Crimson','crimson')
  await interfaceMode('Classic','classic')
  await stage('native clipboard share',35000,async()=>{
    await btn('Share').click()
    await btn('Copy link',sheet).click()
    await sheet.getByText('Copied.',{exact:true}).waitFor()
    // Only read the synthetic clipboard value this isolated emulator just wrote.
    const copied=await page.evaluate(async()=> (await window.Capacitor.Plugins.Clipboard.read()).value)
    assert.equal(copied,'https://tbols2721.github.io/mappaverbi/#2Macc.12.46/drc')
    await btn('Close',sheet).click()
  })
  const priorPid=(await shell('pidof '+id)).trim()
  assert.match(priorPid,/^\d+(?:\s+\d+)*$/)
  await interfaceMode('Crimson','crimson')
  await stage('native Study and Deep mode acknowledged independently of Crimson',20000,async()=>{
    const modes=page.getByRole('banner').getByRole('group',{name:'Reading mode'})
    assert.equal(await modes.getByRole('button').count(),3)
    await btn('Study',modes).click()
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='study',null,{timeout:10000})
    await page.getByRole('dialog',{name:'Bible study'}).waitFor()
    await btn('Deep study',page.getByRole('dialog').getByRole('group',{name:'Reading mode'})).click()
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='deep',null,{timeout:10000})
  })
  // No arbitrary delay: force-stop immediately after the acknowledged mode.
  await shell('am force-stop '+id)
  assert.equal((await shell('pidof '+id)).trim(),'','app process did not stop')
  page=await open('force-stop relaunch','2 Maccabees 12:46','deep')
  const relaunchedPid=(await shell('pidof '+id)).trim()
  assert.match(relaunchedPid,/^\d+(?:\s+\d+)*$/)
  assert.notEqual(relaunchedPid,priorPid,'app process was not relaunched')
  await stage('confirmed persisted Crimson after force-stop',15000,async()=>{
    assert.equal(await page.locator('.app').getAttribute('data-interface'),'crimson')
    assert.equal(await page.locator('.app').getAttribute('data-mode'),'deep')
    const study=page.getByRole('dialog',{name:'Bible study'})
    await btn('Read',study.getByRole('group',{name:'Reading mode'})).click()
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='read',null,{timeout:10000})
    await btn('2 Maccabees 12:46',page).waitFor()
  })
  await interfaceMode('Classic','classic')
  await stage('legacy synthetic journal and bookmark after force-stop',35000,async()=>{
    await btn('Journal',page).click()
    const journal=page.getByRole('dialog')
    await btn(/Notes \(/,journal).click()
    await journal.getByText('Synthetic offline mobile note',{exact:true}).waitFor()
    assert.ok(await page.evaluate(()=>{
      const state=JSON.parse(localStorage.getItem('versevale:1'))
      return state.saved.some(x=>x.id==='Ps.22.2') && state.notes['Ps.22.2']?.text==='Synthetic offline mobile note'
    }))
  })
  // Study Along acceptance uses the real installed offline reader and bounded
  // stages, preserving the baseline force-stop and cleanup checks above/below.
  let along=page.getByRole('dialog',{name:'Study Along',exact:true})
  let editions=along.getByRole('group',{name:'Study Along edition'})
  // Passive observation only: never activate an external source link.
  const externalRequests=[]
  const observeOffline=target=>target.on('request',request=>{
    const url=new URL(request.url())
    if(/^https?:$/.test(url.protocol)&&url.origin!=='https://localhost')externalRequests.push(url.origin)
  })
  observeOffline(page)
  const episodeFor=(season,number)=>studyAlongEpisodes.find(e=>e.season===season&&e.episode===number)
  async function chooseEpisode(season,number){
    const target=episodeFor(season,number)
    assert.ok(target,'Missing expected episode '+season+'/'+number)
    await along.getByRole('combobox',{name:'Choose season'}).selectOption(String(season))
    await along.getByRole('combobox',{name:'Choose episode'}).selectOption(String(number))
    await along.getByRole('heading',{name:target.title,exact:true}).waitFor()
    return target
  }
  async function enterStudyAlong(){
    await btn('Bible',page).click()
    await btn(/^Guided studies/,page.getByRole('dialog')).click()
    await btn(/The Chosen Study Along/,page.getByRole('dialog')).click()
    await along.waitFor()
  }
  async function markStudied(){
    await btn('Mark episode studied',along).click()
    await btn('Mark unstudied',along).waitFor()
    await along.getByText('Episode marked studied on this device.',{exact:true}).waitFor()
  }
  await stage('Study Along real reader entry and episode selection',45000,async()=>{
    await btn('Close',page.getByRole('dialog')).click()
    await enterStudyAlong()
    await along.getByRole('heading',{name:studyAlongEpisodes[0].title,exact:true}).waitFor()
    const episode=along.getByRole('combobox',{name:'Choose episode'})
    await episode.selectOption('7')
    await along.getByRole('heading',{name:studyAlongEpisodes[6].title,exact:true}).waitFor()
    await episode.selectOption('1')
    await along.getByRole('heading',{name:studyAlongEpisodes[0].title,exact:true}).waitFor()
  })
  await stage('Study Along spoiler control, local KJV reading and native Back',45000,async()=>{
    assert.equal(await along.locator('.along-spoilers').getAttribute('open'),null)
    await along.locator('.along-spoilers>summary').click()
    assert.notEqual(await along.locator('.along-spoilers').getAttribute('open'),null)
    await btn('KJV',editions).click()
    const reading=along.locator('.along-reading').first()
    await reading.locator('summary').click()
    assert.ok(await reading.locator('.along-verse').count()>0)
    await reading.getByRole('button',{name:/^Study /}).click()
    await page.getByRole('dialog',{name:'Bible study',exact:true}).waitFor()
    await page.waitForFunction(()=>/^#study\/[^/]+\/kjv(?:\/|$)/.test(location.hash),undefined,{timeout:10000})
    await shell('input keyevent 4')
    await along.getByRole('heading',{name:studyAlongEpisodes[0].title,exact:true}).waitFor()
    assert.equal(await btn('KJV',editions).getAttribute('aria-pressed'),'true')
  })
  await stage('Study Along separate progress, re-entry and retained journal',35000,async()=>{
    await markStudied()
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),studyAlongProgressKey),[studyAlongEpisodes[0].id])
    await shell('input keyevent 4')
    await along.waitFor({state:'hidden'})
    await btn(/The Chosen Study Along/,page.getByRole('dialog')).click()
    await btn('Mark unstudied',along).waitFor()
    assert.ok(await page.evaluate(()=>{
      const state=JSON.parse(localStorage.getItem('versevale:1'))
      return state.saved.some(x=>x.id==='Ps.22.2') && state.notes['Ps.22.2']?.text==='Synthetic offline mobile note'
    }))
  })
  let studiedIds
  await stage('offline all-season selectors and source links',35000,async()=>{
    // Inspect real native select options: published seasons plus specials,
    // never an invented future Season 7 or announced movie as an episode.
    const seasonValues=await along.getByRole('combobox',{name:'Choose season'}).locator('option').evaluateAll(options=>options.map(o=>Number(o.value)))
    assert.deepEqual(seasonValues,[1,2,3,4,5,6,0])
    const expectedSelect=studyAlongSeasons.map(s=>s.season)
    assert.deepEqual(seasonValues,expectedSelect)
    const s2=await chooseEpisode(2,2)
    const episodeOptions=await along.getByRole('combobox',{name:'Choose episode'}).locator('option').count()
    assert.equal(episodeOptions,8)
    // The cleaner interface collapses viewing sources by default. Expand
    // the local disclosure, inspect real accessible links, never activate one.
    const sourcePanel=along.locator('details.along-official-links')
    if(await sourcePanel.getAttribute('open')===null)await sourcePanel.locator('summary').click()
    const s2Link=sourcePanel.getByRole('link',{name:studyAlongSources[s2.episodeSource].label,exact:true})
    assert.equal(await s2Link.getAttribute('href'),studyAlongSources[s2.episodeSource].url)
    assert.equal(await s2Link.getAttribute('target'),'_blank')
    assert.match(await s2Link.getAttribute('rel'),/noopener/)
    assert.match(await s2Link.getAttribute('rel'),/noreferrer/)
    await markStudied()
    const s6=await chooseEpisode(6,3)
    await markStudied()
    const special=await chooseEpisode(0,1)
    assert.equal(special.id,'chosen-special-shepherd')
    assert.equal(await along.getByRole('combobox',{name:'Choose episode'}).locator('option').count(),4)
    if(await sourcePanel.getAttribute('open')===null)await sourcePanel.locator('summary').click()
    const specialLink=sourcePanel.getByRole('link',{name:studyAlongSources[special.episodeSource].label,exact:true})
    assert.equal(await specialLink.getAttribute('href'),studyAlongSources[special.episodeSource].url)
    assert.equal(await specialLink.getAttribute('target'),'_blank')
    assert.match(await specialLink.getAttribute('rel'),/noopener/)
    assert.match(await specialLink.getAttribute('rel'),/noreferrer/)
    await markStudied()
    studiedIds=[studyAlongEpisodes[0].id,s2.id,s6.id,special.id]
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),studyAlongProgressKey),studiedIds)
  })
  await stage('offline prayer library with real mapped Psalm in DRC and KJV',35000,async()=>{
    await btn('Prayer library',along).click()
    await along.getByRole('searchbox',{name:'Search prayers'}).fill('longing for God')
    const entry=prayerGlossary.find(item=>item.id==='prayer-psalm-thirst')
    assert.ok(entry)
    await along.getByRole('combobox',{name:'Choose prayer'}).selectOption(entry.id)
    await along.getByRole('heading',{name:entry.title,exact:true}).first().waitFor()
    await along.getByText('Limits of the evidence',{exact:true}).waitFor()
    await along.getByText('Occurrence in a particular show scene is not verified.',{exact:true}).waitFor()
    await btn('DRC',editions).click()
    const prayer=along.locator('.along-reading').first()
    await prayer.getByText('Psalm 62:2–8',{exact:true}).waitFor()
    await prayer.locator('summary').click()
    assert.equal(await prayer.locator('.along-verse sup').first().innerText(),'Psalm 62:2')
    assert.equal(await prayer.locator('.along-verse sup').last().innerText(),'Psalm 62:8')
    await btn('KJV',editions).click()
    await prayer.getByText('Psalm 63:1–7',{exact:true}).waitFor()
    assert.equal(await prayer.locator('.along-verse sup').first().innerText(),'Psalm 63:1')
    assert.equal(await prayer.locator('.along-verse sup').last().innerText(),'Psalm 63:7')
    await prayer.getByRole('button',{name:'Study Psalm 63:1',exact:true}).click()
    await page.getByRole('dialog',{name:'Bible study',exact:true}).waitFor()
    await page.waitForFunction(()=>/^#study\/Ps\.63\.1\/kjv(?:\/|$)/.test(location.hash),undefined,{timeout:10000})
    await shell('input keyevent 4')
    await along.getByRole('heading',{name:entry.title,exact:true}).first().waitFor()
    assert.equal(await btn('KJV',editions).getAttribute('aria-pressed'),'true')
    // The Catholic-only reference must not quietly substitute another edition.
    await along.getByRole('searchbox',{name:'Search prayers'}).fill('Hanukkah lamp blessings')
    await along.getByRole('combobox',{name:'Choose prayer'}).selectOption(prayerGlossary.find(item=>item.title.startsWith('Hanukkah lamp blessings')).id)
    const omitted=along.locator('.along-reading').filter({hasText:'1 Maccabees 4:52–59'})
    await omitted.getByText(/There is no audited reference mapping for this edition/).waitFor()
    assert.equal(await omitted.getByRole('button').count(),0)
    await btn('DRC',editions).click()
    await omitted.getByRole('button',{name:'Study 1 Maccabees 4:52',exact:true}).waitFor()
  })
  await stage('historical evidence and source limits offline',35000,async()=>{
    await shell('input keyevent 4')
    await along.waitFor({state:'hidden'})
    await btn(/Historical evidence/,page.getByRole('dialog')).click()
    const history=page.getByRole('dialog',{name:'Historical evidence',exact:true})
    await history.getByRole('combobox',{name:'Evidence category'}).selectOption('external-witness')
    await history.getByRole('searchbox',{name:'Search historical evidence'}).fill('josephus james')
    await btn(/Josephus on James/,history).click()
    await history.getByRole('heading',{name:'Josephus on James',exact:true}).waitFor()
    await history.getByRole('heading',{name:'What the source establishes',exact:true}).waitFor()
    await history.getByRole('heading',{name:'Limits and uncertainty',exact:true}).waitFor()
    const link=history.getByRole('link',{name:'Josephus · Jewish Antiquities, book 20',exact:true})
    assert.equal(await link.getAttribute('href'),'https://penelope.uchicago.edu/Josephus/ant-20.html')
    assert.equal(await link.getAttribute('target'),'_blank')
    assert.match(await link.getAttribute('rel'),/noopener/)
    assert.match(await link.getAttribute('rel'),/noreferrer/)
    await btn('Galatians 1:19',history).click()
    await page.getByRole('dialog',{name:'Bible study',exact:true}).waitFor()
    await shell('input keyevent 4')
    await history.getByRole('heading',{name:'Josephus on James',exact:true}).waitFor()
    await btn('All evidence',history).click()
    assert.equal(await history.getByRole('searchbox',{name:'Search historical evidence'}).inputValue(),'josephus james')
    assert.equal(await history.getByRole('combobox',{name:'Evidence category'}).inputValue(),'external-witness')
  })
  await stage('historical document reader verifies exact offline sources and native Back',45000,async()=>{
    const history=page.getByRole('dialog',{name:'Historical evidence',exact:true})
    await btn('Read historical documents',history).click()
    const archive=page.getByRole('dialog',{name:'Historical documents',exact:true})
    await archive.waitFor()
    await archive.getByRole('searchbox',{name:'Search historical documents'}).fill('josephus')
    await btn(/Jewish Antiquities, Book XVIII/,archive).click()
    const text=archive.getByRole('region',{name:'Historical source text'}).locator('.archive-text')
    await text.waitFor()
    await archive.getByRole('combobox',{name:'Source section'}).selectOption('5')
    await archive.getByRole('heading',{name:'Whiston chapter 5',exact:true}).waitFor()
    const expected=async archiveId=>{
      const doc=archiveById(archiveId)
      const prefix=doc.kind==='historical'?'historical/':'jewish-historical/'
      return verifyArchiveBytes(doc,new Uint8Array(readFileSync(new URL('../documents/'+prefix+doc.path,import.meta.url))),webcrypto)
    }
    assert.equal(await text.textContent(),(await expected('antiquities-18')).parts[4].text)
    assert.match(new URL(page.url()).hash,/#learn\/archive\/antiquities-18\/5$/)
    await btn('Full local reuse terms',archive).click()
    assert.notEqual(await archive.locator('#archive-reuse-terms').getAttribute('open'),null)
    await shell('input keyevent 4')
    await archive.getByRole('searchbox',{name:'Search historical documents'}).waitFor()
    assert.equal(await archive.getByRole('searchbox',{name:'Search historical documents'}).inputValue(),'josephus')
    await archive.getByRole('searchbox',{name:'Search historical documents'}).fill('')
    await archive.getByRole('combobox',{name:'Historical document collection'}).selectOption('he')
    await btn(/Mishnah – Pesachim, chapter 10/,archive).click()
    await text.waitFor()
    assert.equal(await text.getAttribute('dir'),'rtl')
    assert.equal(await text.textContent(),(await expected('mishnah-pesachim-10-he')).parts[0].text)
    await shell('input keyevent 4')
    await archive.getByRole('combobox',{name:'Historical document collection'}).waitFor()
    await shell('input keyevent 4')
    await history.getByRole('searchbox',{name:'Search historical evidence'}).waitFor()
    assert.equal(await history.getByRole('searchbox',{name:'Search historical evidence'}).inputValue(),'josephus james')
    assert.deepEqual(externalRequests,[],'No external requests from historical archive')
  })
  await stage('settled multi-season completion and local journal before restart',15000,async()=>{
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),studyAlongProgressKey),studiedIds)
    assert.equal(new URL(page.url()).origin,'https://localhost')
    assert.deepEqual(externalRequests,[],'No external requests during companion study')
    // This preference uses async-on-disk WebView localStorage. The UI receipt
    // confirms the storage API accepted the write; allow a bounded normal-use
    // interval before killing the process. Do not claim immediate-kill durability.
    await new Promise(resolve=>setTimeout(resolve,1500))
  })
  const progressPid=(await shell('pidof '+id)).trim()
  assert.match(progressPid,/^\d+(?:\s+\d+)*$/)
  await shell('am force-stop '+id)
  assert.equal((await shell('pidof '+id)).trim(),'','app process did not stop')
  page=await open('study-progress relaunch','2 Maccabees 12:46')
  assert.notEqual((await shell('pidof '+id)).trim(),progressPid)
  observeOffline(page)
  along=page.getByRole('dialog',{name:'Study Along',exact:true})
  editions=along.getByRole('group',{name:'Study Along edition'})
  await stage('settled multi-season progress survives process restart',35000,async()=>{
    await enterStudyAlong()
    for(const [season,number] of [[1,1],[2,2],[6,3],[0,1]]){
      await chooseEpisode(season,number)
      await btn('Mark unstudied',along).waitFor()
    }
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),studyAlongProgressKey),studiedIds)
    assert.ok(await page.evaluate(()=>{
      const state=JSON.parse(localStorage.getItem('versevale:1'))
      return state.saved.some(x=>x.id==='Ps.22.2') && state.notes['Ps.22.2']?.text==='Synthetic offline mobile note'
    }))
    assert.equal(new URL(page.url()).origin,'https://localhost')
    assert.deepEqual(externalRequests,[],'No external requests during companion study')
  })
  await stage('native offline dictionary person and place preserve edition and Back',45000,async()=>{
    // Return through the existing native Back stack to the same reader.
    for(let n=0;n<5 && await page.getByRole('dialog').count();n++){
      await shell('input keyevent 4')
      await new Promise(resolve=>setTimeout(resolve,150))
    }
    await btn('2 Maccabees 12:46').click()
    const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
    const study=page.getByRole('dialog',{name:'Bible study',exact:true})
    const dictionary=page.getByRole('dialog',{name:'People & Places',exact:true})
    async function select(edition,verse){
      await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption(edition)
      await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption('Gen')
      await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption('33')
      await picker.getByRole('combobox',{name:'Verse',exact:true}).selectOption(verse)
      await btn('Study selected verse',picker).click()
      await study.waitFor()
    }
    await select('cpdv','Gen.33.19')
    const person=btn('Shechem, person — open dictionary',study)
    await person.click()
    await dictionary.getByText(/Son of Hamor, named in Genesis/).waitFor()
    assert.equal(await btn('Show offline map',dictionary).count(),0)
    const sourceLink=dictionary.getByRole('link',{name:/STEP/}).first()
    await sourceLink.waitFor()
    assert.equal(await sourceLink.getAttribute('target'),'_blank')
    assert.match(await sourceLink.getAttribute('rel'),/noopener/)
    await shell('input keyevent 4')
    await person.waitFor()
    assert.match(new URL(page.url()).hash,/#study\/Gen\.33\.19\/cpdv/)
    await shell('input keyevent 4')
    await picker.waitFor()
    await select('web','Gen.33.18')
    const city=btn('Shechem, place — open dictionary',study)
    await city.click()
    await dictionary.getByText(/Tell Balatah · 32\.2136/).waitFor()
    await btn('Show offline map',dictionary).click()
    await dictionary.getByRole('img',{name:/Map of selected places/}).waitFor()
    await shell('input keyevent 4')
    await city.waitFor()
    assert.match(new URL(page.url()).hash,/#study\/Gen\.33\.18\/web/)
    assert.deepEqual(externalRequests,[],'Dictionary navigation must use bundled content only')
  })
  await stage('John the Baptist atlas offline, unlocated evidence and exact edition Back',45000,async()=>{
    for(let n=0;n<5 && await page.getByRole('dialog').count();n++){
      await shell('input keyevent 4')
      await new Promise(resolve=>setTimeout(resolve,150))
    }
    await btn('Atlas').click()
    const atlas=page.getByRole('dialog',{name:'Historical atlas',exact:true})
    await atlas.getByRole('combobox',{name:'Map collection'}).selectOption('john-baptist')
    const filter=atlas.getByRole('combobox',{name:'John atlas evidence'}),event=atlas.getByRole('combobox',{name:'John atlas event'}),edition=atlas.getByRole('combobox',{name:'John atlas edition'})
    await event.selectOption('aenon-witness')
    const map=atlas.locator('.atlas-map')
    assert.equal(await map.getAttribute('data-baptist-marker-count'),'0')
    await atlas.getByText(/No verified mapped location.*General geography only/).waitFor()
    await filter.selectOption('external');await event.selectOption('josephus-john')
    assert.equal(await map.getAttribute('data-baptist-marker-count'),'1')
    await atlas.getByText('Sources and map credits',{exact:true}).click()
    const source=atlas.getByRole('link',{name:/Josephus · Jewish Antiquities 18.5.2/}).first()
    await source.waitFor();assert.equal(await source.getAttribute('href'),'https://lexundria.com/j_aj/18.116-18.119/wst')
    assert.equal(await source.getAttribute('target'),'_blank');assert.match(await source.getAttribute('rel'),/noopener/)
    await filter.selectOption('named');await edition.selectOption('kjv');await event.selectOption('death')
    const verse=atlas.getByRole('group',{name:'Select verse'}).getByRole('button',{name:/^Luke 9:7/})
    await verse.click();await btn('Study selected verse',atlas).click()
    await page.getByRole('dialog',{name:'Luke 9:7',exact:true}).waitFor()
    assert.match(new URL(page.url()).hash,/#study\/Luke\.9\.7\/kjv/)
    await shell('input keyevent 4')
    await atlas.waitFor();assert.equal(await edition.inputValue(),'kjv');assert.equal(await event.inputValue(),'death');assert.equal(await verse.getAttribute('aria-pressed'),'true')
    await edition.selectOption('drc');assert.equal(await atlas.getByRole('group',{name:'Select verse'}).getByRole('button',{name:/^Luke 9:8/}).getAttribute('aria-pressed'),'true')
    await edition.selectOption('kjv');assert.equal(await verse.getAttribute('aria-pressed'),'true')
    assert.deepEqual(externalRequests,[],'No external requests from John atlas')
  })
  await stage('named comparative sources in actual offline native Deep study and Back',45000,async()=>{
    const atlas=page.getByRole('dialog',{name:'Historical atlas',exact:true})
    await shell('input keyevent 4')
    await atlas.waitFor({state:'hidden'})
    await btn('2 Maccabees 12:46').click()
    const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
    await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption('kjv')
    await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption('Gen')
    await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption('9')
    await picker.getByRole('combobox',{name:'Verse',exact:true}).selectOption('Gen.9.12')
    await btn('Study selected verse',picker).click()
    const study=page.getByRole('dialog',{name:'Bible study',exact:true})
    await study.waitFor()
    await btn('Deep study',study.getByRole('group',{name:'Reading mode'})).click()
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='deep')
    const disclosure=study.locator('details.flow-study-section').filter({has:page.getByText('Perspectives & law · reviewed sample',{exact:true})})
    await disclosure.locator(':scope>summary').click()
    const region=study.getByRole('region',{name:'Perspectives and law'})
    const noah=region.getByRole('article',{name:'Noah’s covenant and Christian baptism',exact:true})
    await noah.waitFor()
    await noah.locator('details.pp-group').filter({has:page.getByText('Compare named interpretations',{exact:false})}).locator(':scope>summary').click()
    await noah.getByRole('heading',{name:'Eastern Orthodox (Orthodox Church in America)',exact:true}).waitFor()
    await noah.getByRole('heading',{name:'Southern Baptist Convention',exact:true}).waitFor()
    await noah.getByText(/^Westminster treats baptism.*includes children of believers/).waitFor()
    await noah.getByText(/immersion of a believer/).waitFor()
    const oca=noah.locator('article.pp-item').filter({has:page.getByRole('heading',{name:'OCA · Baptism',exact:true})})
    await oca.locator('details.pp-sources>summary').click()
    const link=oca.getByRole('link',{name:'OCA · Baptism · open source'})
    assert.equal(await link.getAttribute('href'),'https://www.oca.org/orthodoxy/the-orthodox-faith/worship/the-sacraments/baptism')
    assert.equal(await link.getAttribute('target'),'_blank')
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer')
    await btn('Open first verse of 1 Peter 3:18–22',oca).click()
    const related=page.getByRole('dialog',{name:'1 Peter 3:18',exact:true})
    await related.waitFor()
    assert.match(new URL(page.url()).hash,/#study\/1Pet\.3\.18\/kjv/)
    await shell('input keyevent 4')
    await region.waitFor()
    assert.match(new URL(page.url()).hash,/#study\/Gen\.9\.12\/kjv/)
    assert.equal(await disclosure.getAttribute('open'),'')
    assert.deepEqual(externalRequests,[],'No external requests from comparative source layer')
  })
  await stage('Maccabean diplomatic dictionary and contextual atlas preserve exact native edition and Back',45000,async()=>{
    const priorStudy=page.getByRole('dialog',{name:'Bible study',exact:true})
    await btn('Read',priorStudy.getByRole('group',{name:'Reading mode'})).click()
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='read')
    await priorStudy.waitFor({state:'hidden'})
    await btn('Genesis 9:12').click()
    const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
    await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption('cpdv')
    await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption('1Macc')
    await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption('8')
    await picker.getByRole('combobox',{name:'Verse',exact:true}).selectOption('1Macc.8.17')
    await btn('Study selected verse',picker).click()
    const study=page.getByRole('dialog',{name:'Bible study',exact:true})
    const jason=study.locator('.dictionary-name[data-entity-id="person-dc-jason-eleazar-envoy"]')
    await jason.waitFor()
    assert.equal(await jason.textContent(),'Jason')
    assert.equal(await study.locator('.dictionary-name[data-entity-id]').count(),3)
    await jason.click()
    const dictionary=page.getByRole('dialog',{name:'People & Places',exact:true})
    await dictionary.getByRole('heading',{name:'Jason, son of Eleazar',exact:true}).waitFor()
    const cite=dictionary.getByRole('link',{name:/USCCB · 1 Maccabees 8/})
    assert.equal(await cite.getAttribute('href'),'https://bible.usccb.org/bible/1maccabees/8')
    assert.equal(await cite.getAttribute('rel'),'noopener noreferrer')
    await btn('Maccabean diplomacy atlas',dictionary).click()
    const atlas=page.getByRole('dialog',{name:'Historical atlas',exact:true})
    await atlas.getByRole('heading',{name:'Maccabean embassies and Roman alliance',exact:true}).waitFor()
    assert.equal(await atlas.getByRole('combobox',{name:'Old Testament event'}).inputValue(),'maccabean-diplomacy')
    assert.equal(await atlas.locator('.atlas-places button').count(),2)
    await atlas.getByText(/Sparta is named in the text but not mapped/).waitFor()
    await atlas.getByRole('img',{name:/Map of selected places/}).waitFor()
    await btn('Connections',atlas).click()
    await study.waitFor()
    assert.match(new URL(page.url()).hash,/#study\/1Macc\.8\.17\/cpdv/)
    await shell('input keyevent 4')
    await atlas.getByRole('heading',{name:'Maccabean embassies and Roman alliance',exact:true}).waitFor()
    await shell('input keyevent 4')
    await dictionary.getByRole('heading',{name:'Jason, son of Eleazar',exact:true}).waitFor()
    assert.equal(await dictionary.getByRole('combobox',{name:'Dictionary reference edition'}).inputValue(),'cpdv')
    await shell('input keyevent 4')
    await jason.waitFor()
    assert.match(new URL(page.url()).hash,/#study\/1Macc\.8\.17\/cpdv/)
    assert.deepEqual(externalRequests,[],'Maccabean dictionary and atlas use bundled content only')
  })
  await stage('Read chapter and exact annotation popover consume native Back without losing edition or scroll',45000,async()=>{
    const prior=page.getByRole('dialog',{name:'Bible study',exact:true})
    await btn('Read',prior.getByRole('group',{name:'Reading mode'})).click()
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='read')
    await prior.waitFor({state:'hidden'})
    await btn('1 Maccabees 8:17').click()
    const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
    await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption('cpdv')
    await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption('Gen')
    await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption('33')
    await picker.getByRole('combobox',{name:'Verse',exact:true}).selectOption('Gen.33.19')
    await btn('Read selected verse',picker).click()
    const marker=page.locator('h1.verse .read-marker[data-entity-id="person-shechem-gen33-19"]')
    await marker.waitFor();await marker.click()
    const annotation=page.getByRole('dialog',{name:/Annotation:/})
    await annotation.getByText(/Son of Hamor/).waitFor()
    await shell('input keyevent 4')
    await annotation.waitFor({state:'hidden'});assert.match(new URL(page.url()).hash,/#Gen\.33\.19\/cpdv$/)
    await btn('Chapter').click()
    const chapter=page.getByRole('region',{name:'Genesis 33 · CPDV'})
    await chapter.waitFor()
    const cm=chapter.locator('[data-selected=true] .read-marker[data-entity-id="person-shechem-gen33-19"]')
    await cm.click();await annotation.waitFor();const scroll=await chapter.evaluate(el=>el.scrollTop)
    await shell('input keyevent 4');await annotation.waitFor({state:'hidden'});assert.equal(await chapter.evaluate(el=>el.scrollTop),scroll)
    await btn('Verse').click();await marker.waitFor();assert.match(new URL(page.url()).hash,/#Gen\.33\.19\/cpdv$/)
    assert.deepEqual(externalRequests,[],'Read annotations use only bundled sources')
  })
  await stage('Compare edition order keeps reference, primary reading and persisted local preference',45000,async()=>{
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='read')
    assert.match(new URL(page.url()).hash,/#Gen\.33\.19\/cpdv$/)
    await page.getByRole('dialog',{name:'Bible study',exact:true}).waitFor({state:'hidden'})
    await btn('Genesis 33:19').click()
    const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
    await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption('drc')
    await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption('John')
    await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption('3')
    await picker.getByRole('combobox',{name:'Verse',exact:true}).selectOption('John.3.16')
    await btn('Read selected verse',picker).click()
    await btn('Compare').click()
    const compare=page.getByRole('dialog',{name:'Compare editions',exact:true})
    await btn('All editions',compare).click()
    const cards=()=>compare.locator('[data-compare-edition]').evaluateAll(es=>es.map(e=>e.dataset.compareEdition))
    assert.deepEqual(await cards(),['drc','vul','cpdv','kjv','web'])
    await btn('Reorder DRC',compare).click();await btn('Later',compare.getByRole('group',{name:'Move DRC'})).click()
    assert.deepEqual(await cards(),['vul','drc','cpdv','kjv','web'])
    assert.equal(await compare.locator('[data-compare-edition=drc]').getByText('Reading edition',{exact:true}).count(),1)
    await shell('input keyevent 4');await compare.waitFor({state:'hidden'});assert.match(new URL(page.url()).hash,/#John\.3\.16\/drc$/)
    await btn('Compare').click();assert.deepEqual(await cards(),['vul','drc','cpdv','kjv','web'])
    await btn('Compare two',compare).click()
    await compare.getByRole('combobox',{name:'Bible 1',exact:true}).selectOption('kjv')
    assert.deepEqual(await cards(),['kjv','drc'])
    await btn('Later KJV parallel',compare).click();await btn('Reorder KJV',compare).click();await btn('Later',compare.getByRole('group',{name:'Move KJV'})).click();assert.deepEqual(await cards(),['drc','kjv']);assert.match(await compare.locator('[data-compare-edition=kjv]').innerText(),/John 3:17/)
    await compare.getByRole('combobox',{name:'Bible 1',exact:true}).selectOption('web')
    assert.deepEqual(await cards(),['web','kjv']);assert.match(await compare.locator('[data-compare-edition=kjv]').innerText(),/John 3:17/)
    await shell('input keyevent 4');await compare.waitFor({state:'hidden'});assert.match(new URL(page.url()).hash,/#John\.3\.16\/drc$/)
    await btn('Compare').click();assert.deepEqual(await cards(),['web','kjv'])
    assert.match(await compare.locator('[data-compare-edition=kjv]').innerText(),/John 3:16/)
    await shell('input keyevent 4');await compare.waitFor({state:'hidden'});assert.match(new URL(page.url()).hash,/#John\.3\.16\/drc$/)
    assert.deepEqual(externalRequests,[],'Compare reordering stays local')
  })
  await stage('Mark exact native chapter boundary and longer-ending guides offline',45000,async()=>{
    const choose=async(current,edition,chapter,verse,reference)=>{
      await btn(current).click()
      const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
      await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption(edition)
      await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption('Mark')
      await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption(chapter)
      await picker.getByRole('combobox',{name:'Verse',exact:true}).selectOption(verse)
      await btn('Read selected verse',picker).click()
      await btn(reference).waitFor()
      assert.equal(new URL(page.url()).hash,'#'+verse+'/'+edition)
      await btn('Study').click()
      const study=page.getByRole('dialog',{name:'Bible study',exact:true})
      const guide=study.getByRole('region',{name:'What this verse means'})
      await guide.waitFor()
      assert.match(await guide.textContent(),new RegExp(reference+' · '+edition.toUpperCase()))
      return {guide,study}
    }
    const back=async({study},verse,edition,reference)=>{
      await shell('input keyevent 4')
      await study.waitFor({state:'hidden'})
      await btn(reference).waitFor()
      assert.equal(new URL(page.url()).hash,'#'+verse+'/'+edition)
    }
    let view=await choose('John 3:16','drc','8','Mark.8.39','Mark 8:39')
    assert.equal(await view.guide.getAttribute('data-verse-guide'),'mark8-39')
    assert.match(await view.guide.textContent(),/kingdom coming in power/)
    await back(view,'Mark.8.39','drc','Mark 8:39')
    view=await choose('Mark 8:39','kjv','9','Mark.9.1','Mark 9:1')
    assert.equal(await view.guide.getAttribute('data-verse-guide'),'mark8-39')
    assert.match(await view.guide.textContent(),/kingdom coming in power/)
    await back(view,'Mark.9.1','kjv','Mark 9:1')
    view=await choose('Mark 9:1','drc','9','Mark.9.1','Mark 9:1')
    assert.equal(await view.guide.getAttribute('data-verse-guide'),'mark9-2')
    assert.match(await view.guide.textContent(),/transfigured/)
    await back(view,'Mark.9.1','drc','Mark 9:1')
    view=await choose('Mark 9:1','web','16','Mark.16.19','Mark 16:19')
    assert.equal(await view.guide.getAttribute('data-verse-guide'),'mark16-19')
    assert.match(await view.guide.textContent(),/traditional longer ending/)
    await btn('Deep study',view.study.getByRole('group',{name:'Reading mode'})).click()
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='deep')
    await view.guide.waitFor();assert.equal(await view.guide.getAttribute('data-verse-guide'),'mark16-19')
    await view.guide.getByText('Compare named readings (2)',{exact:true}).click()
    const link=view.guide.getByRole('link',{name:/Irenaeus/})
    await link.waitFor();assert.equal(await link.getAttribute('href'),'https://www.newadvent.org/fathers/0103310.htm')
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer')
    await back(view,'Mark.16.19','web','Mark 16:19')
    assert.deepEqual(externalRequests,[],'Mark expanded guides stay local')
  })
  await stage('Luke exact native guide and unavailable WEB verse offline',35000,async()=>{
    await btn('Mark 16:19').click()
    const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
    await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption('Luke')
    await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption('17')
    const edition=picker.getByRole('combobox',{name:'Bible edition',exact:true})
    const verse=picker.getByRole('combobox',{name:'Verse',exact:true})
    await edition.selectOption('web')
    assert.ok(await verse.locator('option[value="Luke.17.36"]').evaluate(option=>option.disabled))
    await edition.selectOption('kjv')
    assert.equal(await verse.locator('option[value="Luke.17.36"]').evaluate(option=>option.disabled),false)
    await verse.selectOption('Luke.17.36')
    await btn('Read selected verse',picker).click()
    await btn('Luke 17:36').waitFor()
    assert.equal(new URL(page.url()).hash,'#Luke.17.36/kjv')
    await btn('Study').click()
    const study=page.getByRole('dialog',{name:'Bible study',exact:true})
    const guide=study.getByRole('region',{name:'What this verse means'})
    await guide.waitFor()
    assert.equal(await guide.getAttribute('data-verse-guide'),'luke17-36')
    assert.match(await guide.textContent(),/Luke 17:36 · KJV/)
    assert.match(await guide.textContent(),/WEB is explicitly unavailable/)
    await shell('input keyevent 4')
    await study.waitFor({state:'hidden'})
    await btn('Luke 17:36').waitFor()
    assert.equal(new URL(page.url()).hash,'#Luke.17.36/kjv')
    assert.deepEqual(externalRequests,[],'Luke expanded guides stay local')
  })
  await stage('John native merged and split edition guides offline',60000,async()=>{
    const choose=async(current,edition,chapter,ref,heading,guideId)=>{
      await btn(current).click()
      const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
      await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption(edition)
      await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption('John')
      await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption(chapter)
      await picker.getByRole('combobox',{name:'Verse',exact:true}).selectOption(ref)
      await btn('Read selected verse',picker).click()
      await btn(heading).waitFor()
      assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
      await btn('Study').click()
      const study=page.getByRole('dialog',{name:'Bible study',exact:true})
      const guide=study.getByRole('region',{name:'What this verse means'})
      await guide.waitFor()
      assert.equal(await guide.getAttribute('data-verse-guide'),guideId)
      assert.match(await guide.textContent(),new RegExp(heading+' · '+edition.toUpperCase()))
      await shell('input keyevent 4')
      await study.waitFor({state:'hidden'})
      await btn(heading).waitFor()
      assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await choose('Luke 17:36','drc','6','John.6.52','John 6:52','john6-52')
    await choose('John 6:52','kjv','6','John.6.52','John 6:52','john6-53')
    await choose('John 6:52','drc','11','John.11.56','John 11:56','john11-56')
    await btn('John 11:56').click()
    const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
    const edition=picker.getByRole('combobox',{name:'Bible edition',exact:true})
    const verse=picker.getByRole('combobox',{name:'Verse',exact:true})
    assert.ok(await verse.locator('option[value="John.11.57"]').evaluate(option=>option.disabled))
    await edition.selectOption('cpdv')
    assert.equal(await verse.locator('option[value="John.11.57"]').evaluate(option=>option.disabled),false)
    await verse.selectOption('John.11.57')
    await btn('Read selected verse',picker).click()
    await btn('John 11:57').waitFor()
    assert.equal(new URL(page.url()).hash,'#John.11.57/cpdv')
    await btn('Study').click()
    const study=page.getByRole('dialog',{name:'Bible study',exact:true})
    const guide=study.getByRole('region',{name:'What this verse means'})
    await guide.waitFor();assert.equal(await guide.getAttribute('data-verse-guide'),'john11-57')
    assert.match(await guide.textContent(),/John 11:57 · CPDV/)
    await shell('input keyevent 4')
    await study.waitFor({state:'hidden'})
    assert.equal(new URL(page.url()).hash,'#John.11.57/cpdv')
    assert.deepEqual(externalRequests,[],'John expanded guides stay local')
  })
  await stage('Acts exact native healing and joy, unavailable row, and Android Back offline',45000,async()=>{
    async function pick(current,edition,chapter,ref,label){
      await btn(current).click()
      const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
      await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption(edition)
      await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption(ref.startsWith('Acts.')?'Acts':'John')
      await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption(chapter)
      const verse=picker.getByRole('combobox',{name:'Verse',exact:true})
      if(edition==='web'&&chapter==='8')assert.ok(await verse.locator('option[value="Acts.8.37"]').evaluate(option=>option.disabled))
      await verse.selectOption(ref);await btn('Read selected verse',picker).click()
      await btn(label).waitFor();assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await pick('John 11:57','drc','8','Acts.8.8','Acts 8:8')
    for(const [edition,id,claim] of [['drc','acts8-7-heal',/not clinical evidence/],['web','acts8-8',/great joy/]]){
      if(edition==='web')await pick('Acts 8:8','web','8','Acts.8.8','Acts 8:8')
      await btn('Study').click();const study=page.getByRole('dialog',{name:'Bible study',exact:true})
      const guide=study.getByRole('region',{name:'What this verse means'})
      await guide.waitFor();assert.equal(await guide.getAttribute('data-verse-guide'),id)
      assert.match(await guide.textContent(),claim)
      await shell('input keyevent 4');await study.waitFor({state:'hidden'})
      assert.equal(new URL(page.url()).hash,'#Acts.8.8/'+edition)
    }
    // Return to the exact anchor expected by existing Book and Tanakh stages.
    await pick('Acts 8:8','cpdv','11','John.11.57','John 11:57')
    assert.deepEqual(externalRequests,[],'Acts expanded guides stay local')
  })
  await stage('Leviticus exact native colophon, unavailable picker and Android Back offline',45000,async()=>{
    async function pick(current,edition,book,chapter,ref,label){
      await btn(current).click();const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
      await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption(edition)
      await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption(book)
      await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption(chapter)
      const verse=picker.getByRole('combobox',{name:'Verse',exact:true})
      if(edition==='drc'&&book==='Lev')assert.ok(await verse.locator('option[value="Lev.26.46"]').evaluate(option=>option.disabled))
      await verse.selectOption(ref);await btn('Read selected verse',picker).click()
      await btn(label).waitFor();assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await pick('John 11:57','drc','Lev','26','Lev.26.45','Leviticus 26:45')
    for(const [edition,ref,id,claim] of [['drc','Lev.26.45','leviticus26-45',/closing Sinai colophon/],['kjv','Lev.26.46','leviticus26-46',/no separate native 26:46/]]){
      if(edition==='kjv')await pick('Leviticus 26:45','kjv','Lev','26',ref,'Leviticus 26:46')
      await btn('Study').click();const study=page.getByRole('dialog',{name:'Bible study',exact:true})
      const guide=study.getByRole('region',{name:'What this verse means'})
      await guide.waitFor();assert.equal(await guide.getAttribute('data-verse-guide'),id)
      assert.match(await guide.textContent(),claim)
      await shell('input keyevent 4');await study.waitFor({state:'hidden'})
      assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await pick('Leviticus 26:46','cpdv','John','11','John.11.57','John 11:57')
    assert.deepEqual(externalRequests,[],'Leviticus expanded guides stay local')
  })
  await stage('Numbers cross-chapter native offset, unavailable picker and Android Back offline',45000,async()=>{
    async function pick(current,edition,book,chapter,ref,label){
      await btn(current).click();const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
      await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption(edition)
      await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption(book)
      await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption(chapter)
      const verse=picker.getByRole('combobox',{name:'Verse',exact:true})
      if(edition==='drc'&&book==='Num'&&chapter==='11')assert.ok(await verse.locator('option[value="Num.11.35"]').evaluate(option=>option.disabled))
      await verse.selectOption(ref);await btn('Read selected verse',picker).click()
      await btn(label).waitFor();assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await pick('John 11:57','drc','Num','11','Num.11.34','Numbers 11:34')
    await pick('Numbers 11:34','drc','Num','13','Num.13.1','Numbers 13:1')
    for(const [edition,ref,label] of [['drc','Num.13.1','Numbers 13:1'],['kjv','Num.12.16','Numbers 12:16']]){
      if(edition==='kjv')await pick('Numbers 13:1','kjv','Num','12',ref,label)
      await btn('Study').click();const study=page.getByRole('dialog',{name:'Bible study',exact:true})
      const guide=study.getByRole('region',{name:'What this verse means'})
      await guide.waitFor();assert.equal(await guide.getAttribute('data-verse-guide'),'numbers13-1')
      assert.match(await guide.textContent(),new RegExp(label+' · '+edition.toUpperCase()))
      await shell('input keyevent 4');await study.waitFor({state:'hidden'})
      assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await pick('Numbers 12:16','cpdv','John','11','John.11.57','John 11:57')
    assert.deepEqual(externalRequests,[],'Numbers expanded guides stay local')
  })
  await stage('Exodus native combined clause, unavailable picker and Android Back offline',45000,async()=>{
    async function pick(current,edition,book,chapter,ref,label){
      await btn(current).click();const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
      await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption(edition)
      await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption(book)
      await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption(chapter)
      const verse=picker.getByRole('combobox',{name:'Verse',exact:true})
      if(edition==='drc'&&book==='Exod'&&chapter==='40')assert.ok(await verse.locator('option[value="Exod.40.38"]').evaluate(option=>option.disabled))
      await verse.selectOption(ref);await btn('Read selected verse',picker).click()
      await btn(label).waitFor();assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await pick('John 11:57','drc','Exod','40','Exod.40.14','Exodus 40:14')
    for(const [edition,id] of [['drc','exodus40-16'],['kjv','exodus40-14']]){
      if(edition==='kjv')await pick('Exodus 40:14','kjv','Exod','40','Exod.40.14','Exodus 40:14')
      await btn('Study').click();const study=page.getByRole('dialog',{name:'Bible study',exact:true}),guide=study.getByRole('region',{name:'What this verse means'})
      await guide.waitFor();assert.equal(await guide.getAttribute('data-verse-guide'),id)
      assert.match(await guide.textContent(),new RegExp('Exodus 40:14 · '+edition.toUpperCase()))
      await shell('input keyevent 4');await study.waitFor({state:'hidden'});assert.equal(new URL(page.url()).hash,'#Exod.40.14/'+edition)
    }
    await pick('Exodus 40:14','cpdv','John','11','John.11.57','John 11:57')
    assert.deepEqual(externalRequests,[],'Exodus expanded guides stay local')
  })
  await stage('Deuteronomy external source numbering and exact Android Back offline',45000,async()=>{
    async function pick(current,edition,book,chapter,ref,label){
      await btn(current).click();const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
      await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption(edition)
      await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption(book)
      await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption(chapter)
      await picker.getByRole('combobox',{name:'Verse',exact:true}).selectOption(ref);await btn('Read selected verse',picker).click()
      await btn(label).waitFor();assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await pick('John 11:57','drc','Deut','12','Deut.12.32','Deuteronomy 12:32')
    for(const [edition,ref,label,id,source] of [['drc','Deut.12.32','Deuteronomy 12:32','deuteronomy12-32',/13:1 in the Hebrew numbering/],['kjv','Deut.29.1','Deuteronomy 29:1','deuteronomy29-1',/28:69/]]){
      if(edition==='kjv')await pick('Deuteronomy 12:32','kjv','Deut','29',ref,label)
      await btn('Study').click();const study=page.getByRole('dialog',{name:'Bible study',exact:true}),guide=study.getByRole('region',{name:'What this verse means'})
      await guide.waitFor();assert.equal(await guide.getAttribute('data-verse-guide'),id)
      assert.match(await guide.textContent(),source);assert.match(await guide.textContent(),new RegExp(label+' · '+edition.toUpperCase()))
      await shell('input keyevent 4');await study.waitFor({state:'hidden'});assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await pick('Deuteronomy 29:1','cpdv','John','11','John.11.57','John 11:57')
    assert.deepEqual(externalRequests,[],'Deuteronomy expanded guides stay local')
  })
  await stage('Genesis exact native offsets, unavailable picker and Android Back offline',45000,async()=>{
    async function pick(current,edition,book,chapter,ref,label){
      await btn(current).click();const picker=page.getByRole('dialog',{name:'Choose a passage',exact:true})
      await picker.getByRole('combobox',{name:'Bible edition',exact:true}).selectOption(edition)
      await picker.getByRole('combobox',{name:'Book',exact:true}).selectOption(book)
      await picker.getByRole('combobox',{name:'Chapter',exact:true}).selectOption(chapter)
      const verse=picker.getByRole('combobox',{name:'Verse',exact:true})
      if(edition==='drc'&&book==='Gen'&&chapter==='49')assert.ok(await verse.locator('option[value="Gen.49.33"]').evaluate(option=>option.disabled))
      await verse.selectOption(ref);await btn('Read selected verse',picker).click()
      await btn(label).waitFor();assert.equal(new URL(page.url()).hash,'#'+ref+'/'+edition)
    }
    await pick('John 11:57','drc','Gen','49','Gen.49.32','Genesis 49:32')
    for(const [edition,id] of [['drc','genesis49-33'],['kjv','genesis49-32']]){
      if(edition==='kjv')await pick('Genesis 49:32','kjv','Gen','49','Gen.49.32','Genesis 49:32')
      await btn('Study').click();const study=page.getByRole('dialog',{name:'Bible study',exact:true}),guide=study.getByRole('region',{name:'What this verse means'})
      await guide.waitFor();assert.equal(await guide.getAttribute('data-verse-guide'),id)
      assert.match(await guide.textContent(),new RegExp('Genesis 49:32 · '+edition.toUpperCase()))
      await shell('input keyevent 4');await study.waitFor({state:'hidden'});assert.equal(new URL(page.url()).hash,'#Gen.49.32/'+edition)
    }
    await pick('Genesis 49:32','cpdv','John','11','John.11.57','John 11:57')
    assert.deepEqual(externalRequests,[],'Genesis expanded guides stay local')
  })
  await stage('Native Brenton Septuagint lazy book and explicit coordinate comparison offline',45000,async()=>{
    assert.equal(new URL(page.url()).hash,'#John.11.57/cpdv')
    await btn('CPDV').click();const editions=page.getByRole('dialog',{name:'Bible editions',exact:true})
    await editions.getByRole('button',{name:/Brenton Septuagint · Ancient Greek/}).click()
    const reader=page.getByRole('dialog',{name:'Septuagint · Brenton',exact:true})
    await reader.locator('.lxx-scripture [data-native-id="GEN.1.1"]').waitFor()
    await reader.getByRole('combobox',{name:'Septuagint book'}).selectOption('PRO')
    await reader.getByRole('combobox',{name:'Septuagint chapter'}).selectOption('30')
    await reader.getByText(/This chapter marker has no numbered source verse markers/).waitFor()
    await reader.getByRole('combobox',{name:'Septuagint edition'}).selectOption('eng-brenton')
    await reader.getByRole('combobox',{name:'Septuagint verse'}).selectOption('1')
    await reader.getByText('Note-only source marker. No Scripture text at this coordinate.',{exact:true}).waitFor()
    await reader.getByRole('button',{name:'Compare same native coordinate',exact:true}).click()
    await reader.getByRole('region',{name:'Native-coordinate comparison'}).getByText('No source verse marker at this coordinate. No text substituted.',{exact:true}).waitFor()
    await shell('input keyevent 4');await editions.waitFor()
    await shell('input keyevent 4');await editions.waitFor({state:'hidden'})
    assert.equal(new URL(page.url()).hash,'#John.11.57/cpdv')
    assert.deepEqual(externalRequests,[],'Both Brenton native editions stay offline')
  })
  await stage('Direct distraction-free Book reading, edition anchor and Android Back offline',45000,async()=>{
    if(await page.locator('.app').getAttribute('data-mode')!=='read'){
      await btn('Read',page.getByRole('group',{name:'Reading mode',exact:true})).click()
      await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='read')
    }
    assert.equal(new URL(page.url()).hash,'#John.11.57/cpdv')
    const views=page.getByRole('group',{name:'Reading view',exact:true})
    const book=page.getByRole('dialog',{name:'Book reading',exact:true})
    // Book Back preserves the explicitly chosen underlying reading view.
    const selection=page.locator('.reader--chapter [data-selected=true]')
    await btn('Chapter',views).click()
    await selection.waitFor()
    assert.equal(await btn('Chapter',views).getAttribute('aria-pressed'),'true')
    assert.equal(await selection.getAttribute('data-verse-id'),'John.11.57')
    assert.equal(new URL(page.url()).hash,'#John.11.57/cpdv')
    await btn('Book',views).click()
    await book.locator('[aria-current=true]').waitFor()
    assert.equal(new URL(page.url()).hash,'#book/John/cpdv/John.11.57')
    assert.equal(await book.locator('[aria-current=true]').getAttribute('aria-label'),'Select John 11:57')
    assert.equal(await btn('Reading controls',book).getAttribute('aria-expanded'),'false')
    await btn('Next page',book).click()
    const next=await book.locator('[data-verse]').first().getAttribute('data-verse')
    assert.match(next,/^John\.12\./)
    assert.equal(new URL(page.url()).hash,'#book/John/cpdv/'+next)
    await shell('input keyevent 4')
    await book.waitFor({state:'hidden'})
    assert.equal(new URL(page.url()).hash,'#'+next+'/cpdv')
    await selection.waitFor()
    assert.equal(await btn('Chapter',views).getAttribute('aria-pressed'),'true')
    assert.equal(await selection.getAttribute('data-verse-id'),next)
    const completed=await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('versevale:1')).completed))
    await btn('Next chapter').click();assert.equal(new URL(page.url()).hash,'#John.13.1/cpdv')
    await btn('Previous chapter').click();assert.equal(new URL(page.url()).hash,'#John.12.1/cpdv')
    assert.equal(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('versevale:1')).completed)),completed)
    await btn('Book',views).click()
    await btn('Reading controls',book).click()
    await btn('Read selected chapter',book).click()
    await page.locator('.reader--chapter [data-selected=true]').waitFor()
    assert.equal(await page.locator('.reader--chapter [data-selected=true]').getAttribute('data-verse-id'),next)
    assert.equal(new URL(page.url()).hash,'#'+next+'/cpdv')
    await btn('Book',views).click()
    await btn('Reading controls',book).click()
    await btn('Read selected verse',book).click()
    await page.locator('.reader:not(.reader--chapter) .verse').waitFor()
    assert.equal(new URL(page.url()).hash,'#'+next+'/cpdv')
    await btn('Deep study',page.getByRole('group',{name:'Reading mode',exact:true})).click()
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='deep')
    await page.evaluate(()=>location.hash='#book/John/cpdv/John.12.1')
    await book.locator('[aria-current=true]').waitFor()
    await btn('Reading controls',book).click()
    await btn('Read selected chapter',book).click()
    await page.waitForFunction(()=>document.querySelector('.app')?.dataset.mode==='read')
    await page.locator('.reader--chapter [data-selected=true]').waitFor()
    assert.equal(await page.locator('.reader--chapter [data-selected=true]').getAttribute('data-verse-id'),'John.12.1')
    assert.equal(new URL(page.url()).hash,'#John.12.1/cpdv')
    assert.deepEqual(externalRequests,[],'Book reading remains offline')
  })
  // Read only the two fixed synthetic emulator slots; never log note text,
  // file URIs, journal bytes or arbitrary native storage. This distinguishes
  // an undelivered tap from a rejected bridge/readback or a missing UI receipt.
  async function tanakhSlotWitness(){
    return Promise.race([page.evaluate(async()=>{
      const fs=window.Capacitor?.Plugins?.Filesystem
      if(!fs)return {available:false,slots:[]}
      const read=async(path)=>{
        const target={path,directory:'LIBRARY_NO_CLOUD'}
        let info
        try{info=await fs.stat(target)}catch(error){return {kind:'stat-error',code:/^OS-PLUG-FILE-\d{4}$/.test(error?.code||'')?error.code:'other'}}
        if(info.type!=='file'||!Number.isSafeInteger(info.size)||info.size<1||info.size>1024*1024)return {kind:'invalid-stat'}
        try{
          const {data}=await fs.readFile({...target,encoding:'utf8'})
          if(typeof data!=='string'||new TextEncoder().encode(data).byteLength!==info.size)return {kind:'read-size-mismatch',size:info.size}
          const state=JSON.parse(data)
          return {kind:'valid-json',size:info.size,revision:Number.isSafeInteger(state.revision)?state.revision:null,
            nativePosition:state.position==='Mal.3.19',noteMatches:state.notes?.['Mal.3.19']==='Native synthetic JPS note',
            bookmarkMatches:Array.isArray(state.saved)&&state.saved.includes('Mal.3.19')}
        }catch(error){return {kind:'read-or-json-error',code:/^OS-PLUG-FILE-\d{4}$/.test(error?.code||'')?error.code:'other'}}
      }
      return {available:true,slots:await Promise.all(['mappaverbi-tanakh-v1-a.json','mappaverbi-tanakh-v1-b.json'].map(read))}
    }),new Promise((_,reject)=>{const t=setTimeout(()=>reject(new Error('synthetic Tanakh readback timeout')),3000);t.unref()})])
  }
  const latestTanakhSlot=witness=>witness.available?witness.slots.filter(slot=>slot.kind==='valid-json'&&slot.revision!==null).sort((a,b)=>b.revision-a.revision)[0]:null
  async function tanakhDiagnostic(label){
    try{
      const diagnostic=await Promise.race([
        Promise.all([tanakhSlotWitness(),page.evaluate(()=>{
          const r=document.querySelector('.tanakh-reader'),field=r?.querySelector('textarea'),save=[...(r?.querySelectorAll('button')||[])].find(b=>b.textContent.trim()==='Save note')
          const message=r?.querySelector('.tanakh-message')?.textContent||''
          return {exists:!!r,activeTag:document.activeElement?.tagName,selected:r?.querySelector('[data-native-id].selected')?.dataset.nativeId==='Mal.3.19',
            draftMatches:field?.value==='Native synthetic JPS note',readOnly:field?.readOnly,saveDisabled:save?.disabled,
            status:message.startsWith('The journal could not be saved')?'save-blocked':message==='Tanakh note saved on this device.'?'saved':message.startsWith('Unsaved Tanakh note retained')?'unsaved-guard':'other',
            events:window.__syntheticTanakhSaveEvents||null,geometry:window.__syntheticTanakhSaveGeometry||null}
        })]),
        new Promise((_,reject)=>{const t=setTimeout(()=>reject(new Error('diagnostic timeout')),2500);t.unref()})
      ])
      console.error('[android] synthetic Tanakh diagnostic '+label+': '+JSON.stringify(diagnostic))
    }catch{console.error('[android] synthetic Tanakh diagnostic unavailable '+label)}
  }
  async function finishTanakhKeyboard(tanakh,note,expected){
    const keyboard=await imeShown()
    console.log('[android] synthetic Tanakh IME shown: '+String(keyboard))
    if(keyboard===true){
      await shell('input keyevent 4')
      const deadline=Date.now()+5000
      let hidden=false
      do{hidden=(await imeShown())===false;if(hidden)break;await new Promise(resolve=>setTimeout(resolve,150))}while(Date.now()<deadline)
      assert.ok(hidden,'Native IME must be dismissed before Tanakh action')
    }
    await tanakh.waitFor({state:'visible',timeout:2000})
    assert.equal(await note.inputValue(),expected)
  }
  let tanakhLegacy
  await stage('JPS native reference, exact source and separate journal receipt',45000,async()=>{
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('versevale:1')||'{}').history?.[0]?.id==='John.12.1')
    tanakhLegacy=await page.evaluate(()=>localStorage.getItem('versevale:1'))
    await page.evaluate(()=>location.hash='#tanakh/jps1917/Mal.3.19')
    const tanakh=page.getByRole('dialog',{name:'Jewish Bible · JPS 1917',exact:true})
    await tanakh.locator('[data-native-id="Mal.3.19"].selected').waitFor()
    await btn('My notes',tanakh).click()
    const note=tanakh.getByLabel('Note for Malachi 3:19 · JPS 1917'),save=btn('Save note',tanakh)
    try{
      await note.fill('Native synthetic JPS note')
      assert.equal(await note.inputValue(),'Native synthetic JPS note')
      await page.evaluate(()=>{
        const events={pointerdown:0,pointerup:0,click:0,pointercancel:0,blur:0,resizes:0,scrolls:0,sequence:[]}
        window.__syntheticTanakhSaveEvents=events
        for(const type of ['pointerdown','pointerup','pointercancel','click'])document.addEventListener(type,e=>{
          const target=e.target instanceof Element?e.target:null
          const inReader=!!target?.closest('.tanakh-reader')
          const isSave=inReader&&target.closest('button')?.textContent?.trim()==='Save note'
          if(isSave)events[type]=Math.min(9,events[type]+1)
          // Capture document-wide delivery, never text, input values or paths.
          if(events.sequence.length<12)events.sequence.push({type,target:isSave?'save':inReader?'reader-other':'outside',trusted:e.isTrusted,pointer:['touch','mouse','pen'].includes(e.pointerType)?e.pointerType:'other'})
        },true)
        document.addEventListener('blur',e=>{if(e.target instanceof HTMLTextAreaElement)events.blur=Math.min(9,events.blur+1)},true)
        window.visualViewport?.addEventListener('resize',()=>{events.resizes=Math.min(99,events.resizes+1)})
        document.addEventListener('scroll',()=>{events.scrolls=Math.min(99,events.scrolls+1)},true)
      })
      // On the failed exact main, a CDP click delivered pointerdown but no
      // pointerup/click, even with an observed IME dismissal. Complete the
      // editor focus separately (without changing the draft or saving),
      // require a settled viewport and use one genuine CDP WebView touch
      // sequence. This is synthetic WebView input, not a physical Android
      // tap or TalkBack test. The isolated diagnostic 53236974346 observed
      // a visible/hit-tested Save button but no accessibility descendant
      // (7 app hierarchy nodes, 1 WebView, 0 buttons and 0 matching labels).
      // No guessed screen offset, forced click, retry or JS handler call.
      await finishTanakhKeyboard(tanakh,note,'Native synthetic JPS note')
      await note.blur()
      assert.equal(await note.evaluate(el=>document.activeElement===el),false)
      assert.equal(await note.inputValue(),'Native synthetic JPS note')
      assert.equal(await imeShown(),false,'Native editor keyboard must be fully hidden')
      await save.scrollIntoViewIfNeeded()
      await page.evaluate(()=>{window.__syntheticTanakhSaveGeometry=null})
      const geometry=await page.waitForFunction(()=>{
        const r=document.querySelector('.tanakh-reader'),el=[...(r?.querySelectorAll('button')||[])].find(b=>b.textContent.trim()==='Save note')
        if(!el||el.disabled||document.activeElement===r.querySelector('textarea'))return false
        const box=el.getBoundingClientRect(),v=window.visualViewport,top=v?.offsetTop||0,left=v?.offsetLeft||0,h=v?.height||innerHeight,w=v?.width||innerWidth
        const hit=el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
        const value={x:box.x,y:box.y,width:box.width,height:box.height,visualTop:top,visualLeft:left,visualHeight:h,visualWidth:w,scale:v?.scale||1,dpr:devicePixelRatio,hit,resizes:window.__syntheticTanakhSaveEvents.resizes,scrolls:window.__syntheticTanakhSaveEvents.scrolls}
        const prior=window.__syntheticTanakhSaveGeometry,now=performance.now()
        const visible=box.width>0&&box.height>=48&&box.top>=top-1&&box.bottom<=top+h+1&&box.left>=left-1&&box.right<=left+w+1&&hit
        if(!visible||!prior||!Object.keys(value).every(k=>value[k]===prior.value[k])){
          window.__syntheticTanakhSaveGeometry={value,since:now}
          return false
        }
        return now-prior.since>=350?value:false
      },null,{timeout:5000})
      const dom=await geometry.jsonValue()
      console.log('[android] synthetic Tanakh stable Save geometry: '+JSON.stringify(dom))
      // A CDP session targets the existing isolated native WebView page;
      // no new browser, emulator APK, network connection or test dependency.
      const cdp=await page.context().newCDPSession(page)
      try{
        assert.equal(await imeShown(),false,'Native editor keyboard must remain hidden before touch')
        const before=await page.evaluate(()=>window.__syntheticTanakhSaveEvents)
        assert.deepEqual([before.pointerdown,before.pointerup,before.click,before.pointercancel],[0,0,0,0])
        const finalGeometry=await save.evaluate(el=>{
          if(el.disabled||document.activeElement instanceof HTMLTextAreaElement)return null
          const b=el.getBoundingClientRect(),v=window.visualViewport
          return {x:b.x,y:b.y,width:b.width,height:b.height,visualTop:v?.offsetTop||0,visualLeft:v?.offsetLeft||0,visualHeight:v?.height||innerHeight,visualWidth:v?.width||innerWidth,scale:v?.scale||1,dpr:devicePixelRatio,hit:el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),resizes:window.__syntheticTanakhSaveEvents.resizes,scrolls:window.__syntheticTanakhSaveEvents.scrolls}
        })
        assert.deepEqual(finalGeometry,dom,'WebView Save bounds moved before synthetic touch')
        // CDP Input.dispatchTouchEvent uses main-frame viewport CSS pixels.
        // Do not convert to Android screen pixels or infer physical offsets.
        const point=await dispatchWebViewTouch(cdp,dom)
        console.log('[android] synthetic Tanakh CDP WebView touch center: '+JSON.stringify(point))
      }finally{await cdp.detach()}
      await page.waitForFunction(()=>window.__syntheticTanakhSaveEvents?.click===1,null,{timeout:3000})
      const delivered=await page.evaluate(()=>window.__syntheticTanakhSaveEvents)
      assert.equal(delivered.pointerdown,1);assert.equal(delivered.pointerup,1);assert.equal(delivered.pointercancel,0)
      assert.deepEqual(delivered.sequence.map(e=>[e.type,e.target,e.trusted]),[['pointerdown','save',true],['pointerup','save',true],['click','save',true]])
      assert.deepEqual(delivered.sequence.slice(0,2).map(e=>e.pointer),['touch','touch'])
      await tanakh.getByText('Tanakh note saved on this device.').waitFor()
      const saved=latestTanakhSlot(await tanakhSlotWitness())
      assert.ok(saved?.nativePosition&&saved.noteMatches,'Latest native slot must contain actual acknowledged synthetic note')
      assert.equal(await page.evaluate(()=>window.__syntheticTanakhSaveEvents?.click),1)
      await btn('Bookmark Malachi 3:19',tanakh).click();await btn('Remove bookmark',tanakh).waitFor()
      const bookmarked=latestTanakhSlot(await tanakhSlotWitness())
      assert.ok(bookmarked?.noteMatches&&bookmarked.bookmarkMatches&&bookmarked.revision>saved.revision,'Latest native slot must contain acknowledged synthetic bookmark and note')
      assert.equal(await page.evaluate(()=>localStorage.getItem('versevale:1')),tanakhLegacy)
    }catch(error){await tanakhDiagnostic('save receipt');throw error}
  })
  const tanakhPid=(await shell('pidof '+id)).trim()
  await shell('am force-stop '+id);assert.equal((await shell('pidof '+id)).trim(),'')
  page=await open('Tanakh journal force-stop relaunch','John 12:1');assert.notEqual((await shell('pidof '+id)).trim(),tanakhPid);observeOffline(page)
  await stage('JPS journal acknowledged save survives native force-stop without legacy identity change',35000,async()=>{
    await btn('CPDV').click();const versions=page.getByRole('dialog',{name:'Bible editions',exact:true});await versions.getByRole('button',{name:/JPS 1917.*Jewish Bible/}).click()
    const tanakh=page.getByRole('dialog',{name:'Jewish Bible · JPS 1917',exact:true});await tanakh.locator('[data-native-id="Mal.3.19"].selected').waitFor();await btn('My notes',tanakh).click()
    assert.equal(await tanakh.getByLabel('Note for Malachi 3:19 · JPS 1917').inputValue(),'Native synthetic JPS note');await btn('Remove bookmark',tanakh).waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('versevale:1')),tanakhLegacy)
    const draft=tanakh.getByLabel('Note for Malachi 3:19 · JPS 1917')
    await draft.fill('Native unsaved synthetic draft')
    // Separate an observed keyboard dismissal from the actual protected Back.
    await finishTanakhKeyboard(tanakh,draft,'Native unsaved synthetic draft')
    await draft.blur()
    await shell('input keyevent 4');await tanakh.getByText(/Unsaved Tanakh note retained/).waitFor()
    assert.equal(await draft.inputValue(),'Native unsaved synthetic draft')
    await btn('Discard draft',tanakh).click();assert.equal(await draft.inputValue(),'Native synthetic JPS note')
    assert.deepEqual(externalRequests,[],'JPS Tanakh stays offline')
  })
  console.log('Installed APK, cold-started offline, read/search, chapter, canvas atlas, all reader interfaces, nested native back, clipboard and synthetic journal retained after force-stop. Study Along seasons 1/2/6, specials, source-link attributes without external navigation, prayer glossary edition mappings, historical evidence, exact historical archive sections and native Back, settled multi-season progress after force-stop, offline dictionary person/place identity, John the Baptist Atlas exact edition, unlocated evidence, comparative Deep study source/Back, and Maccabean diplomacy dictionary/atlas and exact Mark, Luke and John offline native guides passed.')
}

let failed=false
try{await run()}catch(error){
  failed=true
  console.error('[android] acceptance failed:',error)
}finally{
  if(device){
    try{await stage('close isolated emulator connection',15000,()=>device.close())}
    catch(error){failed=true;console.error('[android] cleanup failed:',error)}
  }
  clearTimeout(watchdog)
}
// An unresolved transport or child connection must not keep CI alive after
// the bounded cleanup. Exit only after every required assertion and cleanup.
if(!failed)console.log('[android] COMPLETE: all native assertions and bounded cleanup passed')
process.exit(failed?1:0)
