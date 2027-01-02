import { createRoot } from 'react-dom/client'
import { useEffect, useLayoutEffect, useState, useRef, useCallback, lazy, Suspense } from 'react'
import { loadBible, versions } from './scripture.js'
import { defaults, key, restore, dateKey } from './storage.js'
import { nativePlatform, handleAndroidBack } from './mobile.js'
import { AppContext } from './ui.jsx'
import { capturePanelView,restorePanelView,amendOriginPanel } from './panelView.js'
import { Paths } from './Paths.jsx'
import { Reader,ReaderHeader } from './Reader.jsx'
import { libraryPanels } from './Library.jsx'
import { journalPanels } from './Journal.jsx'
import { studyPanels } from './Study.jsx'
import { Rosary } from './Rosary.jsx'
import { Atlas } from './Atlas.jsx'
import { Apostles } from './Apostles.jsx'
import { Church } from './Church.jsx'
import { BibleStudy } from './BibleStudy.jsx'
import { StudyAlong } from './StudyAlong.jsx'
import { HistoricalEvidence } from './HistoricalEvidence.jsx'
import { Dictionary } from './Dictionary.jsx'
import { inPage, addressFor } from './routes.js'
import './style.css'
import './sheets.css'
import './additions.css'
import './rosary.css'
import './study.css'
import './paths.css'
import './interface.css'
import { readInterface, writeInterface, validInterface, getNativeInterfaceStore } from './interface.js'
import {readReadingMode,writeReadingMode,validReadingMode,effectiveReadingMode,getNativeReadingModeStore} from './readingMode.js'
import './reading-mode.css'
import './parchment.css'
const MeaningPanel=lazy(()=>import('./MeaningPanel.jsx'))
const ResearchDesk=lazy(()=>import('./ResearchDesk.jsx'))
const HistoricalArchive=lazy(()=>import('./HistoricalArchive.jsx'))
const BookReader=lazy(()=>import('./BookReader.jsx'))
const LxxReader=lazy(()=>import('./LxxReader.jsx'))
const TanakhReader=lazy(()=>import('./TanakhReader.jsx'))


const panels={lxxReader:LxxReader,tanakhReader:TanakhReader,bookReader:BookReader,meaning:MeaningPanel,paths:Paths,studyAlong:StudyAlong,historicalEvidence:HistoricalEvidence,historicalArchive:HistoricalArchive,dictionary:Dictionary,...libraryPanels,...journalPanels,...studyPanels,rosary:Rosary,atlas:Atlas,apostles:Apostles,church:Church,study:BibleStudy}
function fromHash(db) {
  const [id,lang] = location.hash.slice(1).split('/')
  return Object.hasOwn(versions,lang) && db.get(id)?.[lang] ? {id,lang} : null
}
function loadState(db) {
  try {
    const raw=localStorage.getItem(key)
    return raw ? restore(raw,db) : defaults
  } catch { return {...defaults, temporary:true} }
}

function App({db,nativeStore,nativeModeStore,initialInterface,initialMode,isNative}) {
  const [s,set] = useState(()=>({...loadState(db),...fromHash(db)}))
  const [interfaceMode,chooseInterface]=useState(initialInterface)
  const [readingMode,chooseMode]=useState(initialMode)
  const [wide,setWide]=useState(()=>matchMedia('(min-width:1100px)').matches)
  const mode=effectiveReadingMode(readingMode,wide,isNative)
  const researchAvailable=wide&&!isNative
  const [presentation,setPresentation]=useState(null)
  const [readerView,setReaderView]=useState('verse')
  const modeRequest=useRef({sequence:0,pending:false})
  useEffect(()=>{const media=matchMedia('(min-width:1100px)');const changed=()=>setWide(media.matches);media.addEventListener('change',changed);return ()=>media.removeEventListener('change',changed)},[])

  const viewSequence=useRef(0)
  const views=useRef(new Map())
  const panelId=useCallback(panel=>({...panel,_viewId:++viewSequence.current}),[])
  const [stack,setStack]=useState(()=>{const initial=inPage(db,location.hash);if(initial)return [panelId(initialMode==='research'&&initial.name==='study'?{...initial,_researchRoot:true}:initial)];return ['study','deep'].includes(initialMode)&&!location.hash?[panelId({name:'study',verse:s.id,edition:s.lang})]:[]})
  const [toast,tell]=useState('')
  const setInterfaceMode=useCallback(value=>{
    const mode=validInterface(value)
    if(!isNative){
      chooseInterface(mode);writeInterface(mode);return
    }
    if(!nativeStore){tell('Could not save interface preference. Try again.');return}
    nativeStore.save(mode).then(saved=>{
      if(saved)chooseInterface(mode)
      else tell('Could not save interface preference. Try again.')
    })
  },[isNative,nativeStore])
  const [speaking,playing]=useState(false)
  const speech=useRef(null)
  const [speechTarget,setSpeechTarget]=useState(null)
  const {id,lang}=presentation||s
  const row=db.get(id)

  const panel=stack.at(-1)
  const tanakhOpen=stack.some(item=>item.name==='tanakhReader'||item.name==='lxxReader')
  const researchRoot=stack.find(item=>item._researchRoot&&item.name==='study')
  const isResearch=mode==='research'
  const Panel=isResearch&&panel?._researchRoot?null:panels[panel?.name]

  const update=useCallback(patch=>set(prev=>({...prev,...(typeof patch==='function'?patch(prev):patch)})),[])
  const readerDismiss=useRef(null),tanakhLeaveGuard=useRef(null)
  const closeReaderPopover=()=>readerDismiss.current?.()===true
  const back=()=>{if(tanakhLeaveGuard.current?.()===true||closeReaderPopover())return;if(panel)views.current.delete(panel._viewId);setStack(old=>old.slice(0,-1))}
  const dismiss=()=>{if(tanakhLeaveGuard.current?.()===true)return;if(panel?.name==='study'&&['study','deep'].includes(mode)&&mode===readingMode){setReadingMode('read');return}views.current.clear();if(isResearch&&researchRoot){setStack([researchRoot]);return}setStack([])}
  useLayoutEffect(()=>{
    if(!panel)return
    const saved=views.current.get(panel._viewId)
    if(saved){restorePanelView(document,saved);views.current.delete(panel._viewId)}
  },[panel?._viewId])
  const amend=patch=>setStack(old=>amendOriginPanel(old,panel?._viewId,patch))
  const address=addressFor(stack,id,lang)
  function setReadingMode(value,bookReturn=null){
    const next=validReadingMode(value)
    // An explicit Book return is a mode transition, not a Research go()
    // anchor update. Require the exact current Book selection and edition.
    if(bookReturn&&(next!=='read'||panel?.name!=='bookReader'||panel.bookAnchor!==bookReturn.verse||panel.bookEdition!==bookReturn.edition||!['verse','chapter'].includes(bookReturn.view)||!db.get(bookReturn.verse)?.[bookReturn.edition]))return
    const owner=modeRequest.current
    if(!bookReturn&&!owner.pending&&next===mode&&next===readingMode&&(next==='research'||next==='read'&&(!panel||panel.name==='chapter')||['study','deep'].includes(next)&&panel?.name==='study'))return
    if(next==='research'&&!researchAvailable)return
    const sequence=++owner.sequence
    owner.pending=true
    if(speech.current)stop()
    const current=stack.findLast(item=>item.name==='study')
    const chapter=panel?.name==='chapter'?panel:null
    const chapterStart=chapter&&(db.get(chapter.start)||row)
    const chapterEdition=chapter?.edition||lang
    const chapterRows=chapter&&db.chapters[chapter.chapterCi??chapterStart.ci]?.rows.filter(x=>x[chapterEdition])
    const chapterVerse=chapterRows?.find(x=>x.id===chapterStart.id)||chapterRows?.[0]
    const verse=chapterVerse?.id||current?.verse||id,edition=chapter?chapterEdition:current?.edition||lang
    const remembered=presentation?.anchor?.verse===verse&&presentation.anchor.edition===edition?presentation.anchor:null
    const span=chapter?(chapterRows?.length>1?{from:chapterRows[0].n,to:chapterRows.at(-1).n}:null):current||remembered
    const anchor={name:'study',verse,edition,view:chapter?'guide':current?.view||remembered?.view||'guide',from:span?.from,to:span?.to}
    function apply(){
      if(sequence!==owner.sequence)return
      owner.pending=false
      chooseMode(next)
      if(bookReturn){
        // Apply only after the existing native reading-mode save succeeds.
        // Explicitly leave the prior research/study presentation and open
        // the requested Read view at the exact Book anchor.
        views.current.clear();setStack([]);setPresentation(null)
        setReaderView(bookReturn.view)
        update({id:bookReturn.verse,lang:bookReturn.edition})
        return
      }
      // Study depth changes the presentation, not the selected route or panel.
      // Keeping the panel mounted also preserves its scroll, disclosures and Back stack.
      if(['study','deep'].includes(mode)&&['study','deep'].includes(next)&&panel?.name==='study')return
      if(next==='read'){
        if(db.get(verse)?.[edition])setPresentation({id:verse,lang:edition,anchor})
        const selected=db.get(verse),lines=selected&&db.chapters[selected.ci].rows.filter(x=>x[edition])
        views.current.clear()
        if(anchor.from&&lines?.length>1&&anchor.from===lines[0].n&&anchor.to===lines.at(-1).n)setStack([panelId({name:'chapter',start:verse,edition,chapterCi:selected.ci,namesEnabled:false})])
        else setStack([])
      }else if(next==='research'){
        views.current.clear();setStack([panelId({...anchor,_researchRoot:true})])
      }else{
        views.current.clear();setStack([panelId(anchor)])
      }
    }
    if(!isNative){writeReadingMode(next);apply()}
    else if(nativeModeStore)nativeModeStore.save(next).then(ok=>{if(sequence!==owner.sequence)return;if(ok)apply();else{owner.pending=false;tell('Could not save reading mode. Try again.')}})
    else{owner.pending=false;tell('Could not save reading mode. Try again.')}
  }
  function navigateResearch(next){
    if(!db.get(next.id)?.[next.edition])return
    setStack(old=>{
      const at=old.findIndex(item=>item._researchRoot&&item.name==='study')
      const row=db.get(next.id),validSpan=Number.isSafeInteger(next.from)&&Number.isSafeInteger(next.to)&&next.from>0&&next.to>next.from&&row.n>=next.from&&row.n<=next.to&&db.chapters[row.ci].rows.slice(next.from-1,next.to).length===next.to-next.from+1&&db.chapters[row.ci].rows.slice(next.from-1,next.to).every(v=>v[next.edition]);const root={name:'study',verse:next.id,edition:next.edition,view:'guide',from:validSpan?next.from:undefined,to:validSpan?next.to:undefined,_researchRoot:true}
      return at<0?[panelId(root)]:old.map((item,i)=>i===at?{...item,...root}:item)
    })
  }
  useEffect(()=>{
    // A stored Research mode can reopen the exact last verse without rewriting
    // the reading/journal state, and a narrow viewport presents the Study shell.
    if(mode==='research'&&!researchRoot){
      const current=stack.findLast(item=>item.name==='study')
      setStack(old=>current?old.map(item=>item===current?{...item,_researchRoot:true}:item):[panelId({name:'study',verse:id,edition:lang,_researchRoot:true}),...old])
    }
  },[mode,researchRoot,stack,id,lang,panelId])

  const stop=useCallback(()=>{
    if (speech.current) {
      speech.current=null
      window.speechSynthesis?.cancel()
    }
    playing(false)
    setSpeechTarget(null)
  },[])
  const open=useCallback((name,args={})=>{
    stop()
    const panel=name==='passage'?{name:'study',verse:args.id,edition:'drc',linked:true}:{name,...args}
    // Snapshot the departing panel before React unmounts it.
    const previous=stack.at(-1)
    if(previous){const state=capturePanelView(document);if(state)views.current.set(previous._viewId,state)}
    setStack(prev=>[...prev,panelId(panel)])
  },[stop,stack,panelId])
  const rememberBookVerse=useCallback((target,edition)=>{
    if(!target?.[edition]||!Object.hasOwn(versions,edition)||db.get(target.id)!==target)return
    const code=db.books[target.b]?.code
    if(!code)return
    setPresentation(null)
    update(prev=>({id:target.id,lang:edition,bookPositions:{...prev.bookPositions,[code+'/'+edition]:target.id}}))
  },[db,update])
  const go=useCallback((target,edition=lang)=>{
    if (!target?.[edition]) return
    stop()
    views.current.clear()
    if(isResearch&&researchRoot){setStack([{...researchRoot,verse:target.id,edition,view:'guide',from:undefined,to:undefined}]);return}
    setStack([]);setPresentation(null)
    update({id:target.id,lang:edition})
  },[lang,stop,update,isResearch,researchRoot])

  useEffect(()=>{
    if (!toast) return
    const t=setTimeout(()=>tell(''),3200)
    return ()=>clearTimeout(t)
  },[toast])
  useEffect(()=>{
    if (s.temporary) return
    try {localStorage.setItem(key, JSON.stringify(s))}
    catch { update({temporary:true}) }
  },[s,update])
  useEffect(()=>{
    if (location.hash!==address) history.replaceState(null,'',address)
    const title={septuagint:'Septuagint · Brenton',book:'Book reading',learn:'Guided studies',church:'Fathers, popes and councils',study:'Bible study',apostles:'Apostles and witnesses',rosary:'Holy Rosary'}[address.slice(1).split('/')[0]]
    document.title=(title||row.ref+' · '+lang.toUpperCase())+' | Mappa Verbi'
  },[address,row,lang])
  useEffect(()=>{
    if(presentation||tanakhOpen)return
    const timer=setTimeout(()=>{
      const today=dateKey()
      update(prev=>({
        history:[{id,lang},...prev.history.filter(x=>x.id!==id)].slice(0,120),
        days:prev.days.includes(today)?prev.days:[...prev.days,today]
      }))
    },1600)
    return ()=>clearTimeout(timer)
  },[id,lang,row,update,presentation,tanakhOpen])
  useEffect(()=>{
    const follow=()=>{
      if(tanakhLeaveGuard.current?.()===true){history.replaceState(null,'',address);return}
      const person=inPage(db,location.hash)
      if(person){stop();views.current.clear();setStack([panelId(mode==='research'&&person.name==='study'?{...person,_researchRoot:true}:person)]);return}
      const link=fromHash(db)
      if(link)go(db.get(link.id),link.lang)
      else {views.current.clear();setStack([])}
    }
    window.addEventListener('hashchange',follow)
    window.addEventListener('pagehide',stop)
    return ()=>{window.removeEventListener('hashchange',follow);window.removeEventListener('pagehide',stop)}
  },[db,go,stop,panelId,mode,address])
  useEffect(()=>{
    const inlineStudy=false
    if(mode==='research')return
    if (panel&&!inlineStudy) return
    function keydown(e) {
      if(document.querySelector('.read-note-popover.pinned'))return
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='k'){e.preventDefault();open('search');return}
      if (e.altKey||e.ctrlKey||e.metaKey||e.shiftKey) return
      if(e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true]'))return
      if (e.key==='/') {e.preventDefault();open('search')}
      if (e.key==='Escape') {if(closeReaderPopover()){e.preventDefault();return}if(inlineStudy)back();else stop();return}
      if(inlineStudy)return // The study workspace owns its verse navigation.
      if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
        if(e.target instanceof Element&&e.target.closest('.read-chapter-flow,.read-note-popover'))return
        if (e.target.closest('.verse') && e.target.scrollHeight>e.target.clientHeight) return
        // Long scenic verses scroll in the outer reading page, not the quote.
        if(['ArrowUp','ArrowDown'].includes(e.key)&&document.querySelector('.reader--long-verse'))return
        e.preventDefault()
        go(db.step(row,lang,['ArrowLeft','ArrowUp'].includes(e.key)?-1:1))
      }
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  },[db,panel,row,lang,open,go,stop,mode])
  // Keep the native bridge listener alive through panel amendments and
  // nested Back transitions; read only the latest committed panel state.
  const nativeBackState=useRef({back,atRoot:!panel})
  useLayoutEffect(()=>{nativeBackState.current={back,atRoot:!panel}})
  useEffect(()=>handleAndroidBack(()=>({...nativeBackState.current,atRoot:nativeBackState.current.atRoot&&!readerDismiss.current})),[])
  function listen(at=row,{scope='reader'}={}) {
    const explicit=scope==='verse'||scope==='chapter'
    if(speech.current){
      if(!explicit||speechTarget?.scope===scope&&speechTarget.edition===lang&&(scope==='chapter'?speechTarget.ci===at.ci:speechTarget.id===at.id))return stop()
      stop()
    }
    if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return tell('Speech is unavailable on this device.')
    const queue=scope==='chapter'?db.chapters[at.ci].rows.filter(v=>v[lang]):[at]
    if(!queue.length||!at[lang])return
    const language=lang==='vul'?'la':'en'
    const voices=speechSynthesis.getVoices()
    const voice=voices.find(v=>v.localService&&(v.lang.toLowerCase()===language||v.lang.toLowerCase().startsWith(language+'-')))
    // New chapter controls require a confirmed local voice; legacy verse
    // playback retains the existing browser-default English behavior.
    if(!voice&&(explicit||voices.length||language==='la')){
      stop();tell('Install a local '+(language==='la'?'Latin':'English')+' voice to listen.');return
    }
    const speak=(current,index=0)=>{
      try{
        const utterance=new SpeechSynthesisUtterance(current[lang])
        if(voice)utterance.voice=voice
        utterance.lang=voice?.lang||'en-US';utterance.rate=s.rate
        speech.current=utterance
        setSpeechTarget({scope,id:current.id,ci:current.ci,edition:lang})
        playing(true)
        utterance.onend=()=>{
          if(speech.current!==utterance)return
          const next=scope==='chapter'?queue[index+1]:scope==='reader'&&s.continuous&&db.step(current,lang,1)
          if(!next){speech.current=null;playing(false);setSpeechTarget(null);return}
          if(scope==='reader'){setPresentation(null);update({id:next.id,lang})}
          speak(next,index+1)
        }
        utterance.onerror=()=>{
          if(speech.current===utterance){stop();tell('Voice unavailable. Check the speech voices on this device.')}
        }
        speechSynthesis.speak(utterance)
      }catch{stop();tell('Voice unavailable. Check the speech voices on this device.')}
    }
    speak(queue[0])
  }
  function returnFromBook(target,edition,view){
    if(!target?.[edition]||db.get(target.id)!==target||panel?.name!=='bookReader'||panel.bookAnchor!==target.id||panel.bookEdition!==edition||!['verse','chapter'].includes(view))return
    if(mode==='read'&&readingMode==='read'){setReaderView(view);go(target,edition);return}
    setReadingMode('read',{verse:target.id,edition,view})
  }
  const app={s,db,row,lang,open,amend,stack,panel,dismiss,back,go,rememberBookVerse,returnFromBook,update,tell,listen,speaking,speechTarget,stopListening:stop,interfaceMode,setInterfaceMode,mode,readingMode,setReadingMode,researchAvailable,readerDismiss,tanakhLeaveGuard,readerView,setReaderView}
  return <AppContext.Provider value={app}>
    <div className={'app '+s.theme} data-face={s.face} data-interface={interfaceMode} data-mode={mode} style={{'--reading-size':s.size}}>
      {isResearch?<><div className="reader research-reader-header"><ReaderHeader/></div><Suspense fallback={<p role="status">Opening local research desk…</p>}><ResearchDesk anchor={{id:researchRoot?.verse||id,edition:researchRoot?.edition||lang,from:researchRoot?.from,to:researchRoot?.to,view:researchRoot?.view}} navigate={navigateResearch}/></Suspense></>:<Reader/>}
      {Panel && <Suspense fallback={<p role="status">Opening local source…</p>}><Panel key={panel._viewId} {...panel}/></Suspense>}
      {(toast||s.temporary) && <div role="status" className="toast">{toast||'Temporary session · Export before leaving'}</div>}
    </div>
  </AppContext.Provider>
}

const root=createRoot(document.getElementById('root'))
const isNative=nativePlatform()
if (import.meta.env.PROD && !isNative && 'serviceWorker' in navigator) {
    let controller=navigator.serviceWorker.controller
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      const previous=controller
      controller=navigator.serviceWorker.controller
      if(!previous||!controller||previous===controller)return
      if(document.querySelector('.release-banner'))return
      const button=document.createElement('button')
      button.className='release-banner'
      button.textContent='New edition ready · Reload'
      button.onclick=()=>location.reload()
      document.body.append(button)
    })
}
Promise.all([loadBible(),isNative?getNativeInterfaceStore().catch(()=>null):null,isNative?getNativeReadingModeStore().catch(()=>null):null]).then(async ([db,nativeStore,nativeModeStore])=>{
  const initialInterface=nativeStore?await nativeStore.read():readInterface()
  const initialMode=nativeModeStore?await nativeModeStore.read():readReadingMode()
  root.render(<App db={db} nativeStore={nativeStore} nativeModeStore={nativeModeStore} initialInterface={initialInterface} initialMode={initialMode} isNative={isNative}/>)
  if (import.meta.env.PROD && !isNative && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
      window.addEventListener('pageshow',()=>reg.update().catch(()=>{}))
    }).catch(()=>{})
  }
}).catch(()=>root.render(<main className="error">
  <h1>Mappa Verbi</h1><p>Scripture could not load. Use a recent browser and reconnect for the first visit.</p>
  <button className="primary" onClick={()=>location.reload()}>Try again</button></main>))
