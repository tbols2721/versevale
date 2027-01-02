import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Sheet,Source,useApp} from './ui.jsx'
import {lxxEdition,lxxEditions,lxxCoordinate,firstLxxCoordinate} from './lxxRoutes.js'
import {lxxSource,lxxBook,lxxChapter,lxxVerses,firstLxxChapterCoordinate,lxxAdjacentChapter,loadLxxBook,lxxNoteSegment} from './lxxData.js'
import './lxx-reader.css'

function useLxxBook(edition,code,attempt,enabled=true){
 const key=enabled&&code?edition+':'+code+':'+attempt:null
 const [result,setResult]=useState(null)
 useEffect(()=>{
  setResult(null)
  if(!key)return
  const controller=new AbortController();let current=true
  loadLxxBook(edition,code,{signal:controller.signal}).then(book=>{if(current)setResult({key,book})},()=>{if(current)setResult({key,error:true})})
  return()=>{current=false;controller.abort()}
 },[key,edition,code])
 return result?.key===key?result:null
}
function Segment({segment}){
 const [tags,title,,text]=segment
 const classes=[title?'lxx-title-segment':'',tags.includes('sc')?'lxx-smallcaps':'',tags.includes('add')?'lxx-supplied':'',tags.includes('it')?'lxx-italic':''].filter(Boolean).join(' ')
 return <span className={classes||undefined}>{text}</span>
}
function VerseText({row,language}){
 const prose=row.segments.filter(s=>!lxxNoteSegment(s)),notes=row.segments.filter(lxxNoteSegment)
 const groups=[]
 for(const s of notes){
  const previous=groups.at(-1)
  if(previous&&previous.frame===s[2])previous.segments.push(s)
  else groups.push({frame:s[2],segments:[s]})
 }
 return <div lang={language}>
  {row.hasText?<p className="lxx-prose">{prose.map((s,i)=><Segment key={i} segment={s}/>)}</p>:<p className="lxx-unavailable">Note-only source marker. No Scripture text at this coordinate.</p>}
  {row.sourceBcv!==row.id&&<small>Source BCV: {row.sourceBcv} · native marker: {row.id}</small>}
  {row.startsInTitle&&<small>Source verse marker starts in a title. Its following reading text is retained.</small>}
  {notes.length>0&&<details className="lxx-notes"><summary>Source notes and printed labels ({groups.length})</summary>{groups.map((g,i)=><p key={i}>{g.segments.map((s,j)=><Segment key={j} segment={s}/>)}</p>)}</details>}
 </div>
}
function EditionProvenance({edition}){
 const source=lxxSource(edition)
 return <section className="lxx-provenance">
  <h4>{source.title}</h4><p>Publisher designation: public domain, historical Brenton edition. Digital source revision {source.sourceRevision}. Not a modern critical edition or fully collated physical printing.</p>
  <Source href={source.rightsUrl}>Publisher text and rights</Source>
  <Source href={source.sourceUrl}>Pinned USFX source archive</Source>
 </section>
}
export default function LxxReader({lxxEditionId='grcbrent',lxxAnchor,lxxInvalid=false}){
 const {s,amend}=useApp(),edition=lxxEdition(lxxEditionId)||lxxEditions[0],other=lxxEditions.find(e=>e.id!==edition.id)
 const [compare,setCompare]=useState(false),[attempt,retry]=useState(0),selected=useRef(null)
 const coordinate=lxxInvalid?null:lxxCoordinate(lxxAnchor||firstLxxCoordinate)
 const meta=lxxSource(edition.id),book=coordinate&&lxxBook(edition.id,coordinate.book),ch=coordinate&&lxxChapter(edition.id,coordinate.book,coordinate.chapter)
 const primary=useLxxBook(edition.id,book?.code,attempt),secondary=useLxxBook(other.id,book?.code,attempt,compare)
 const primaryRows=primary?.book&&ch?primary.book.chapter(coordinate.chapter):null
 const row=coordinate?.verse&&primary?.book?primary.book.get(lxxAnchor||firstLxxCoordinate):null
 const counterpart=coordinate?.verse&&secondary?.book?secondary.book.get(lxxAnchor||firstLxxCoordinate):null
 const chapterMissing=!!coordinate&&!ch,verseMissing=!!coordinate?.verse&&!!primary?.book&&!row
 const prev=coordinate&&lxxAdjacentChapter(edition.id,lxxAnchor||firstLxxCoordinate,-1),next=coordinate&&lxxAdjacentChapter(edition.id,lxxAnchor||firstLxxCoordinate,1)
 useLayoutEffect(()=>{selected.current?.scrollIntoView({block:'center',behavior:'instant'})},[row?.id,primary?.book])
 function navigate(anchor){if(anchor&&lxxCoordinate(anchor))amend({lxxAnchor:anchor,lxxInvalid:false})}
 function chooseBook(code){const b=lxxBook(edition.id,code);if(b)navigate(firstLxxChapterCoordinate(edition.id,code,b.chapters[0][0]))}
 const displayReference=coordinate?coordinate.book+' '+coordinate.chapter+(coordinate.verse?':'+coordinate.verse:''):'Choose a native reference'
 return <Sheet title="Septuagint · Brenton" wide>
  <section className="lxx-reader" aria-label="Source-native Septuagint reader" style={{'--lxx-size':s.size}}>
   <p className="small">Two historical digital witnesses · 52 source scripture groups each · Independent native numbering. This reader is separate from the five-edition Bible, Tanakh, and journal.</p>
   <div className="lxx-controls">
    <label>Edition (opens the same native coordinate, not a translation alignment)<select aria-label="Septuagint edition" value={edition.id} onChange={e=>amend({lxxEditionId:e.target.value,lxxAnchor:coordinate?lxxAnchor||firstLxxCoordinate:firstLxxCoordinate,lxxInvalid:false})}>{lxxEditions.map(e=><option key={e.id} value={e.id}>{e.label}</option>)}</select></label>
    <label>Book<select aria-label="Septuagint book" value={book?.code||''} onChange={e=>chooseBook(e.target.value)}><option value="" disabled>Choose a book</option>{meta.books.map(b=><option key={b.code} value={b.code}>{edition.id==='grcbrent'?lxxBook('eng-brenton',b.code)?.name+' · '+b.name:b.name} ({b.code})</option>)}</select></label>
    <label>Chapter<select aria-label="Septuagint chapter" value={ch?.[0]||''} disabled={!book} onChange={e=>navigate(firstLxxChapterCoordinate(edition.id,book.code,e.target.value))}><option value="" disabled>Choose a chapter</option>{book?.chapters.map(c=><option key={c[0]} value={c[0]}>{c[0]}{!c[1]?' · no verse markers':''}</option>)}</select></label>
    <label>Verse<select aria-label="Septuagint verse" value={coordinate?.verse&&lxxVerses(ch).includes(coordinate.verse)?coordinate.verse:''} disabled={!lxxVerses(ch).length} onChange={e=>navigate(book.code+'.'+ch[0]+'.'+e.target.value)}><option value="" disabled>Choose a verse</option>{lxxVerses(ch).map(v=><option key={v} value={v}>{v}</option>)}</select></label>
   </div>
   <nav className="lxx-navigation" aria-label="Septuagint chapter navigation"><button className="pill" disabled={!prev} onClick={()=>navigate(prev)}>Previous chapter</button><strong aria-live="polite">{displayReference}</strong><button className="pill" disabled={!next} onClick={()=>navigate(next)}>Next chapter</button></nav>
   <button type="button" className="pill lxx-compare" aria-pressed={compare} onClick={()=>setCompare(x=>!x)}>{compare?'Close coordinate comparison':'Compare same native coordinate'}</button>
   <p className="small">Comparison is deliberate same-coordinate navigation only. Equal numbers do not establish translated-clause equivalence. Other Bible editions are not mapped here.</p>
   {lxxInvalid&&<p role="alert" className="alert">That native reference is invalid. Choose a book; no substitute was opened.</p>}
   {chapterMissing&&<p role="alert" className="alert">This chapter is unavailable in the selected source. No substitute was opened.</p>}
   {primary?.error&&<p role="alert" className="alert">The verified local book could not be opened. <button className="pill" onClick={()=>retry(n=>n+1)}>Retry local book</button></p>}
   {book&&!primary&&<p role="status">Opening this local book…</p>}
   {verseMissing&&<p role="alert" className="alert">No source verse marker at {displayReference} in this edition. No text substituted.</p>}
   {compare&&coordinate&&<section className="lxx-comparison" aria-label="Native-coordinate comparison"><h3>Same coordinate · not verified equivalence</h3>
    <div className="lxx-panes">
     <article><h4>{edition.label}</h4>{row?<VerseText row={row} language={edition.language}/>:primary?.book?<p>No source verse marker selected at this coordinate.</p>:<p>Book not ready.</p>}</article>
     <article><h4>{other.label}</h4>{secondary?.error?<p role="alert">The comparison book could not be verified. <button className="pill" onClick={()=>retry(n=>n+1)}>Retry</button></p>:!secondary?<p role="status">Opening the other local book…</p>:counterpart?<VerseText row={counterpart} language={other.language}/>:<p>No source verse marker at this coordinate. No text substituted.</p>}</article>
    </div>
   </section>}
   {primaryRows&&<article className="lxx-scripture" aria-label={book.name+' '+coordinate.chapter+' · '+edition.label}>
    <h3>{book.name} {coordinate.chapter}</h3>
    {!primaryRows.length&&<p className="alert">This chapter marker has no numbered source verse markers. No verse text is synthesized.</p>}
    {primaryRows.map(v=><div className={'lxx-line'+(v.id===row?.id?' selected':'')} key={v.id} data-native-id={v.id}><button type="button" ref={v.id===row?.id?selected:null} aria-current={v.id===row?.id?'true':undefined} aria-label={'Select '+v.id+' · '+edition.label} onClick={()=>navigate(v.id)}>{v.verse}</button><VerseText row={v} language={edition.language}/></div>)}
   </article>}
   {primary?.book&&<details className="lxx-notes"><summary>Nonverse source material in this book</summary><p>Separate headings, metadata and nonverse material within this source scripture group. Not numbered Scripture.</p>{primary.book.outside.filter(x=>x[0]===null||x[0]===coordinate?.chapter).map((x,i)=><div key={i}><small>{x[0]===null?'Book metadata':'Chapter '+x[0]} · after source verse ordinal {x[1]} · {x[2]}</small><p lang={edition.language}><Segment segment={x[3]}/></p></div>)}</details>}
   <details className="lxx-notes"><summary>Edition, sources and limits</summary><EditionProvenance edition={edition.id}/>{compare&&<EditionProvenance edition={other.id}/>}<p>Native Greek and English publisher editions can differ, including Isaiah 11:2–3, Sirach 7:17a/b and the English additional Kings I 17:12–31 markers. Greek Proverbs 30 has no verse markers; the English 30:1 is note-only. Book order and divisions are the source order, not a claim of a universal canon. No automatic crosswalk to Hebrew, Vulgate or other app editions; no added commentary or journal feature.</p><p>All 52 source scripture groups and all their numbered markers are included. Non-scripture paratext groups of the English archive are not included in this reader. Inline supplied words and source notes are retained; structural typography is not a reproduction of a printed edition.</p><Source href="https://ccat.sas.upenn.edu/ioscs/brenton/">Historical Brenton edition bibliography</Source><Source href="https://archive.org/details/septuagintversio1879bren/page/n862/mode/1up">1879 printed Isaiah 11 witness</Source></details>
  </section>
 </Sheet>
}
