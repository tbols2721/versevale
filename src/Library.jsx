import {pilotBook} from './MeaningEntry.jsx'
import {CompareWorkspace as Compare} from './CompareWorkspace.jsx'
import {AnnotatedVerse} from './AnnotatedVerse.jsx'
import { parseSpan } from './verseStudy.js'
import { Dropdown } from './Dropdown.jsx'
import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, CalendarDays, Search, ScrollText, ChevronLeft, ChevronRight, LibraryBig, Bookmark, Check, ArrowLeft, Languages, Cross, BookMarked } from 'lucide-react'
import { Sheet, useApp, Source, Row, Refs, Choice, Toggle } from './ui.jsx'
import { versions, catholic, editionFor } from './scripture.js'
import {nativeEditions} from './tanakhRoutes.js'
import {lxxEditions} from './lxxRoutes.js'

const canon='https://www.vatican.va/content/catechism/en/part_one/section_one/chapter_two/article_3/iv_the_canon_of_scripture.html'
const readings='https://bible.usccb.org/daily-bible-reading'
const intro='https://bible.usccb.org/bible/psalms/0'
export const mass='https://bible.usccb.org/'
function Bible() {
  const {open,row,lang,db}=useApp()
  return <Sheet title="Sacred Scripture">
    <Row icon={BookMarked} title="Study this verse" sub={row.ref+' · History, Catholic interpretation and cross-references'} onClick={()=>open('study',{verse:row.id,edition:lang})}/>
    <Row icon={BookMarked} title="Guided studies" sub="Study library: Scripture, episodes, prayers and historical evidence" onClick={()=>open('paths')}/>
    <Row icon={BookOpen} title={row.ref} sub={'Open '+db.chapters[row.ci].label+' · '+lang.toUpperCase()} onClick={()=>open('chapter')}/>
    <Row icon={BookOpen} title="Read a book" sub="Cover, optional introduction and page-by-page reading" onClick={()=>open('picker')}/>
    <Row icon={LibraryBig} title="Choose a passage" sub="Browse books, chapters and verses" onClick={()=>open('picker')}/>
    {nativeEditions.map(edition=><Row key={edition.id} icon={BookOpen} title={edition.label} sub="Read Torah, Prophets and Writings in native Jewish order" onClick={()=>open('tanakhReader',{tanakhEdition:edition.id})}/>)}
    <Row icon={BookOpen} title="Septuagint · Brenton" sub="Ancient Greek and historical English native witnesses" onClick={()=>open('lxxReader',{lxxEditionId:'grcbrent'})}/>
    <Row icon={Languages} title="Bible editions" sub={versions[lang]} onClick={()=>open('version')}/>
    <Row icon={Search} title="Search Scripture" sub="Look up a reference, word or phrase" onClick={()=>open('search')}/>
    <Row icon={CalendarDays} title="Today & reading plans" sub="Daily readings, guided study and progress" onClick={()=>open('today')}/>
    <Row icon={BookMarked} title="Catholic study paths" sub="Eucharist, Mary, the papacy and more" onClick={()=>open('topics')}/>
    <Row icon={ScrollText} title="The Catholic canon" sub="The 73 books and their numbering" onClick={()=>open('canon')}/>
  </Sheet>
}
function Canon() {
  const {open}=useApp()
  return <Sheet title="The Catholic canon">
    <p>The Church receives 46 books of the Old Testament and 27 of the New. The Catholic editions here follow the Vulgate tradition. The KJV and WEB editions here contain 66 books.</p>
    <h3>The deuterocanonical books</h3>
    <p>These seven books belong to the Catholic Old Testament. Read them in Douay–Rheims, the Clementine Vulgate or the CPDV.</p>
    <Refs ids={['Tob.1.1','Jdt.1.1','Wis.1.1','Sir.1.1','Bar.1.1','1Macc.1.1','2Macc.1.1']}/>
    <h3>Esther and Daniel</h3>
    <p>These Catholic editions also preserve the Greek additions, including Esther’s prayer, the song in the furnace, Susanna, and Bel and the dragon.</p>
    <Refs ids={['Esth.14.1','Dan.3.52','Dan.13.1','Dan.14.1']}/>
    <h3>Which Psalm?</h3>
    <p>Look for the shepherd in Psalm 22 here and Psalm 23 in many modern editions. The Greek and Latin tradition joins some psalms and divides others. Titles can also occupy a numbered verse. Compare suggests a nearby parallel and lets you adjust it.</p>
    <p>The book picker uses familiar English names. Tobias is Tobit, Ecclesiasticus is Sirach, and the Apocalypse is Revelation. The older four books of Kings correspond to 1–2 Samuel and 1–2 Kings.</p>
    <button className="primary" onClick={()=>open('picker')}>Browse Scripture</button>
    <div className="sources"><Source href={canon}>Catechism §§120–130</Source><Source href={intro}>USCCB · Psalms</Source><Source href="https://www.usccb.org/offices/new-american-bible/do-translations-matter">Translations and canon</Source></div>
  </Sheet>
}
function PassageHit({span}){
  const {open}=useApp()
  return <Row icon={BookMarked} title={'Study '+span.label+' · '+span.edition.toUpperCase()}
      sub={span.first[span.edition]} onClick={()=>openSpan(open,span)}/>
}
function openSpan(open,span){
  open('study',{verse:span.first.id,edition:span.edition,from:span.first.n,to:span.last.n})
}
function Picker({pickBook,pickChapter,pickVerse,pickEdition,pickQuery=''}){
  const {db,row,go,lang,open,amend}=useApp()
  const edition=Object.hasOwn(versions,pickEdition)?pickEdition:lang
  const book=db.books.find(b=>b.code===pickBook)||db.books[row.b]
  const chapter=book.chapters.find(ch=>ch.c===(pickChapter??row.c))||book.chapters[0]
  const available=chapter.rows.filter(v=>v[edition])
  const selected=available.find(v=>v.id===(pickVerse===undefined?row.id:pickVerse))
  const q=pickQuery
  const hit=db.lookup(q),span=parseSpan(db,q,edition)
  function setBook(code){const next=db.books.find(b=>b.code===code);if(next)amend({pickBook:code,pickChapter:next.chapters[0].c,pickVerse:null})}
  function setChapter(value){amend({pickChapter:Number(value),pickVerse:null})}
  function setEdition(value){amend({pickEdition:value,pickVerse:null})}
  function openChapter(){if(available.length)open('chapter',{start:available[0].id,edition})}
  function chooseHit(){if(span&&span.edition===edition)openSpan(open,span);else if(hit?.[edition])go(hit,edition)}
  return <Sheet title="Choose a passage">
    <div className="flow-hub-head"><span className="overline">Bible passage</span><h3>Read by book, chapter or verse</h3><p>Choose the edition and passage. Open a book, read the full chapter, or select one verse.</p></div>
    <label className="along-select-label">Bible edition<select value={edition} onChange={e=>setEdition(e.target.value)}>{Object.entries(versions).map(([key,name])=><option key={key} value={key}>{key.toUpperCase()} · {name}</option>)}</select></label>
    <div className="picker-fields">
      <label>Book<select value={book.code} onChange={e=>setBook(e.target.value)}>
        {['Old Testament','New Testament'].map((label,i)=><optgroup key={label} label={label}>{db.books.filter((b,n)=>i===(n<46?0:1)).map(b=><option key={b.code} value={b.code}>{b.name}{!b.chapters.some(ch=>ch.rows.some(v=>v[edition]))?' (not in '+edition.toUpperCase()+')':''}</option>)}</optgroup>)}
      </select></label>
      <label>Chapter<select value={chapter.c} onChange={e=>setChapter(e.target.value)}>{book.chapters.map(ch=><option key={ch.c} value={ch.c}>{ch.c}{!ch.rows.some(v=>v[edition])?' (unavailable)':''}</option>)}</select></label>
      <label>Verse<select value={selected?.id||''} onChange={e=>amend({pickVerse:e.target.value||null})}><option value="">Whole chapter</option>{chapter.rows.map(v=><option key={v.id} value={v.id} disabled={!v[edition]}>{v.n}{!v[edition]?' (unavailable)':''}</option>)}</select></label>
    </div>
    <p className="small" role="status">{available.length?chapter.label+' · '+available.length+' available verses in '+edition.toUpperCase():chapter.label+' is not available in '+edition.toUpperCase()+'. Choose another edition. No substitute will open automatically.'}</p>
    <div className="actions">
      <button className="pill" disabled={!book.chapters.some(ch=>ch.rows.some(v=>v[edition]))} onClick={()=>open('bookReader',{bookCode:book.code,bookEdition:edition,bookAnchor:'cover'})}><BookOpen size={17}/>Open book</button>
      <button className="primary" disabled={!available.length} onClick={openChapter}><BookOpen size={17}/>Read chapter</button>
      <button className="pill" disabled={!selected} onClick={()=>go(selected,edition)}>Read selected verse</button>
      <button className="pill" disabled={!selected} onClick={()=>open('study',{verse:selected.id,edition})}><BookMarked size={16}/>Study selected verse</button>
      {!!available.length&&pilotBook(db,available[0].id)&&<button className="pill" onClick={()=>open('meaning',{verse:available[0].id,edition,level:'book'})}>About this book</button>}
    </div>
    <hr/>
    <label className="along-select-label">Find a reference<input type="search" value={q} maxLength={120} aria-label="Book or reference" placeholder="John 1:14 or John 3:1–21" onChange={e=>amend({pickQuery:e.target.value})} onKeyDown={e=>{if(e.key==='Enter')chooseHit()}}/></label>
    {span&&span.edition===edition?<PassageHit span={span}/>:hit?.[edition]?<Row icon={BookOpen} title={hit.ref+' · '+edition.toUpperCase()} sub={hit[edition]} onClick={()=>go(hit,edition)}/>:q&&<p className="small">{hit||span?'This reference is not available in the selected edition.':'Enter a complete reference or select a book above.'}</p>}
    {q&&<button className="link" onClick={()=>open('search',{initial:q})}>Search all Scripture for “{q}”</button>}
  </Sheet>
}
function SearchPanel({initial='',exact=false}) {
  const {db,lang,go,open}=useApp()
  const [q,query]=useState(initial),[filter,scope]=useState('all'),[n,more]=useState(35)
  const [whole,setWhole]=useState(exact),[version,choose]=useState(lang)
  const phrase=useDeferredValue(q.trim())
  const ref=db.lookup(phrase),span=parseSpan(db,phrase,version)
  const found=useMemo(()=>ref?[ref]:parseSpan(db,phrase,version)?[]:db.search(phrase,version,filter,whole),[db,ref,phrase,version,filter,whole])
  return <Sheet title="Search Scripture">
    <input type="search" data-focus placeholder="John 3:16, John 3:14–21 or a phrase" aria-label="Search text or reference" value={q} onChange={e=>{query(e.target.value);more(35)}}
      onKeyDown={e=>{if(e.key==='Enter'&&phrase===q.trim()){if(span)openSpan(open,span);else if(ref)go(ref,editionFor(ref,version))}}}/>
    <div className="actions">
      <Dropdown label="Search edition" value={version} style={{flex:1}} change={v=>{choose(v);scope('all');more(35)}} items={Object.keys(versions).map(k=>({value:k,label:k.toUpperCase()}))}/>
      <Dropdown label="Limit search" value={filter} style={{flex:2}} change={v=>{scope(v);more(35)}} items={[
        {value:'all',label:'All books'},{value:'ot',label:'Old Testament'},{value:'nt',label:'New Testament'},
        ...db.books.filter(b=>b.chapters[0].rows[0][version]).map(b=>({value:b.code,label:b.name}))]}/>
    </div>
    <Toggle checked={whole} change={setWhole}>Match whole words</Toggle>
    {span?<PassageHit span={span}/>:phrase?<><small role="status">{found.length.toLocaleString()} {ref?'reference':found.length===1?'result':'results'}</small>
      {!found.length&&<p className="small">Try a shorter phrase or a different edition. Check the book and verse numbers.</p>}
      {ref&&!ref[version]&&<p className="small">No separate verse at this number in {version.toUpperCase()}. Showing {versions[editionFor(ref,version)]}. Verse divisions can differ.</p>}
      {found.slice(0,n).map(v=>{
        const target=editionFor(v,version)
        return <div className="search-study" key={v.id}><Row title={v.ref+' · '+target.toUpperCase()} sub={v[target]} onClick={()=>go(v,target)}/>
          <button className="link" aria-label={'Study '+v.ref} onClick={()=>open('study',{verse:v.id,edition:target})}><BookMarked size={16}/>Study</button></div>
      })}
      {found.length>n&&<button className="link" onClick={()=>more(n+35)}>Show more</button>}</>:
    <><h3>Try a passage</h3><Refs ids={['John.1.14','Luke.1.28','Matt.16.18','2Macc.12.46']}/><p className="small">Search is local. For Latin, “caelum” also finds “cælum”.</p></>}
  </Sheet>
}
function Version() {
  const {lang,db,row,go,open}=useApp()
  return <Sheet title="Bible editions">
    {[true,false].map(c=><section key={String(c)}>
      <h3>{c?'Catholic canon · 73 books':'Other editions · 66 books'}</h3>
      {Object.entries(versions).filter(([k])=>catholic(k)===c).map(([k,name])=>{
        const target=db.parallel(row,lang,k)
        return <Row key={k} title={name} active={k===lang} sub={k.toUpperCase()+' · '+(k==='vul'?'Latin':'English')+' · '+(target?.ref || 'Opens at Genesis 1:1 — passage unavailable')}
          end={k===lang?<Check/>:null} onClick={()=>go(target||db.rows[0],k)}/>
      })}</section>)}
    <section><h3>Jewish Bible · 24 traditional books</h3>{nativeEditions.map(edition=><Row key={edition.id} title={edition.label} sub="Independent native numbering · Torah, Prophets, Writings" onClick={()=>open('tanakhReader',{tanakhEdition:edition.id})}/>)}</section>
    <section><h3>Septuagint · source-native editions</h3>{lxxEditions.map(edition=><Row key={edition.id} title={edition.label} sub="Independent native numbering · 52 source groups" onClick={()=>open('lxxReader',{lxxEditionId:edition.id})}/>)}</section>
    <p className="small">Book and verse divisions vary. Read the full chapter when comparing. These texts are for personal study. The CPDV is a private translation. No Church approval is claimed for this app.</p>
    <div className="actions"><button className="pill" onClick={()=>open('canon')}>Canon & numbering</button><Source href="https://bible.usccb.org/bible">NABRE online</Source></div>
    <div className="sources"><Source href="https://www.usccb.org/offices/new-american-bible/approved-translations-bible">USCCB editions</Source><Source href="./NOTICES.txt">Text credits</Source></div>
  </Sheet>
}
function Chapter({start,edition,namesEnabled,chapterNames,chapterCi}) {
  const {db,go,s,row,lang,update,open,amend,mode}=useApp()
  const selected=start?db.get(start):row,k=edition||lang
  const ci=db.chapters[chapterCi]?.rows.some(v=>v[k])?chapterCi:selected.ci,chapter=db.chapters[ci]
  const jump=value=>amend({chapterCi:value})
  const names=chapterNames??namesEnabled??['study','deep'].includes(mode)
  const focus=useRef(null)
  const done=s.completed.includes(ci)
  function nearby(d) {
    let i=ci+d
    while (db.chapters[i]&&!db.chapters[i].rows.some(v=>v[k])) i+=d
    return db.chapters[i]?.ci
  }
  useLayoutEffect(()=>{
    focus.current?.scrollIntoView({block:'center'})
  },[ci])
  const lines=chapter.rows.filter(v=>v[k])
  return <Sheet title={chapter.label+' · '+k.toUpperCase()} interfaceControl>
    <div className="actions"><button className="pill" onClick={()=>open('study',{verse:(ci===selected.ci?selected:lines[0]).id,edition:k,from:lines[0].n,to:lines.at(-1).n})}><BookMarked/>Study this chapter</button>{pilotBook(db,lines[0]?.id)&&<><button className="pill" onClick={()=>open('meaning',{verse:lines[0].id,edition:k,level:'chapter'})}>Chapter overview</button><button className="pill" onClick={()=>open('meaning',{verse:lines[0].id,edition:k,level:'book'})}>About this book</button></>}<button className="pill" aria-pressed={names} onClick={()=>amend({chapterNames:!names})}>Names &amp; places</button></div>
    {lines.map((v,i)=>{
      const current=v===selected
      return <div className="chapter-verse" key={v.id}>{names?<div className={'line '+(current?'current':'')} lang={k==='vul'?'la':'en'} style={{fontSize:23*s.size}}><button ref={current||(!i&&ci!==selected.ci)?focus:null} className="verse-number-control" aria-label={'Read '+v.ref} onClick={()=>go(v,k)}>{v.n}</button><span><AnnotatedVerse verseId={v.id} edition={k} text={v[k]} enabled/></span></div>:<button ref={current||(!i&&ci!==selected.ci)?focus:null} key={v.id} lang={k==='vul'?'la':'en'} className={'line '+(current?'current':'')} style={{fontSize:23*s.size}} onClick={()=>go(v,k)}><sup>{v.n}</sup>{v[k]}</button>}
        <button className="icon study-line" aria-label={'Study '+v.ref} title="Study verse" onClick={()=>open('study',{verse:v.id,edition:k})}><BookMarked size={17}/><span>Study</span></button></div>
    })}
    <div className="bar pin"><button className="icon" aria-label="Previous chapter" disabled={nearby(-1)==null} onClick={()=>jump(nearby(-1))}><ChevronLeft/></button>
    <button className={done?'pill':'primary'} onClick={()=>update({completed:done?s.completed.filter(i=>i!==ci):[...s.completed,ci]})}>
      {done&&<Check/>}{done?'Read · Undo':'Mark chapter read'}</button>
    <button className="icon" aria-label="Next chapter" disabled={nearby(1)==null} onClick={()=>jump(nearby(1))}><ChevronRight/></button></div>
  </Sheet>
}
export const libraryPanels={bible:Bible,picker:Picker,search:SearchPanel,version:Version,compare:Compare,chapter:Chapter,canon:Canon}
