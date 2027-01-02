import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {lxxEdition,lxxEditions,lxxBooks,lxxCoordinate,lxxAddress,parseLxxRoute} from '../src/lxxRoutes.js'
import {lxxSource,lxxBook,lxxChapter,lxxVerses,lxxAdjacentChapter,decodeLxxBook,indexLxxBook,lxxNoteSegment} from '../src/lxxData.js'
import {compressedAsset} from '../src/mobile.js'
const blob=(e,c)=>new Uint8Array(readFileSync(new URL('../public/text/lxx-'+e+'-'+c+'.gz',import.meta.url)))
const ids=new Map()
test('All exact 104 whole source book assets decode and match their independent native shape and SHA pins',async()=>{
 assert.equal(readdirSync(new URL('../public/text/',import.meta.url)).filter(x=>x.startsWith('lxx-')).length,104)
 for(const e of lxxEditions.map(e=>e.id)){
  const source=lxxSource(e),all=new Set();let text=0,chapters=0
  assert.deepEqual(source.books.map(b=>b.code),lxxBooks)
  for(const b of source.books){
   assert.ok(b.name.length>0);const data=await decodeLxxBook(blob(e,b.code),e,b.code)
   for(const ch of b.chapters){chapters++;const rows=data.chapter(ch[0]);assert.deepEqual(rows.map(r=>r.verse),lxxVerses(ch))
    for(const row of rows){assert.ok(!all.has(row.id));all.add(row.id);assert.equal(data.get(row.id),row);text+=Number(row.hasText)}
   }
  }
  assert.equal(chapters,1104)
  assert.equal(all.size,e==='grcbrent'?28597:28616);assert.equal(text,e==='grcbrent'?28597:28615);ids.set(e,all)
 }
 const g=ids.get('grcbrent'),e=ids.get('eng-brenton')
 assert.deepEqual([...g].filter(x=>!e.has(x)),['SIR.7.17a','SIR.7.17b'])
 assert.deepEqual([...e].filter(x=>!g.has(x)),[...Array.from({length:20},(_,i)=>'1SA.17.'+(i+12)),'PRO.30.1'])
 assert.equal([...g].filter(x=>e.has(x)).length,28595)
})
test('Native boundaries, differing BCV and title/body marker, empty and note-only chapters are preserved',async()=>{
 const [g,e,ps,proG,proE,isaG,isaE]=await Promise.all([
  decodeLxxBook(blob('grcbrent','GEN'),'grcbrent','GEN'),decodeLxxBook(blob('eng-brenton','GEN'),'eng-brenton','GEN'),
  decodeLxxBook(blob('eng-brenton','PSA'),'eng-brenton','PSA'),
  decodeLxxBook(blob('grcbrent','PRO'),'grcbrent','PRO'),decodeLxxBook(blob('eng-brenton','PRO'),'eng-brenton','PRO'),
  decodeLxxBook(blob('grcbrent','ISA'),'grcbrent','ISA'),decodeLxxBook(blob('eng-brenton','ISA'),'eng-brenton','ISA')])
 for(const book of [g,e]){assert.notEqual(book.get('GEN.31.50'),book.get('GEN.31.50a'));assert.equal(book.get('GEN.31.50a').sourceBcv,'GEN.31.50')}
 const title=ps.get('PSA.151.1');assert.equal(title.startsInTitle,true);assert.equal(title.hasText,true)
 assert.ok(title.segments.some(s=>s[1]===1&&!lxxNoteSegment(s))&&title.segments.some(s=>s[1]===0&&!lxxNoteSegment(s)&&s[3].includes('sheep')))
 assert.deepEqual(proG.chapter('30'),[]);assert.equal(proG.get('PRO.30.1'),null)
 const note=proE.get('PRO.30.1');assert.equal(note.hasText,false);assert.ok(note.segments.some(s=>lxxNoteSegment(s)&&s[3].includes('chapter 24')))
 assert.ok(isaG.get('ISA.11.3').segments.some(s=>s[3].includes('ἐμπλήσει')))
 assert.ok(isaE.get('ISA.11.2').segments.some(s=>s[3].includes('fill him')))
 assert.equal(lxxAdjacentChapter('grcbrent','PRO.29.1',1),'PRO.30')
 assert.ok(lxxAdjacentChapter('grcbrent','PRO.30',1)?.startsWith('PRO.31.'))
})
test('Reject corrupt, mismatched and oversized source representations; accept only exact raw or gzip',async()=>{
 const compressed=blob('eng-brenton','GEN'),raw=new Uint8Array(gunzipSync(compressed))
 const decoded=await decodeLxxBook(raw,'eng-brenton','GEN');assert.ok(decoded.get('GEN.1.1'))
 const wrong=compressed.slice();wrong[wrong.length-1]^=1
 await assert.rejects(()=>decodeLxxBook(wrong,'eng-brenton','GEN'),/integrity mismatch/)
 const altered=raw.slice();altered[20]^=1
 await assert.rejects(()=>decodeLxxBook(altered,'eng-brenton','GEN'),/integrity mismatch/)
 await assert.rejects(()=>decodeLxxBook(compressed,'grcbrent','GEN'))
 await assert.rejects(()=>decodeLxxBook(new Uint8Array(2*1024*1024+1),'eng-brenton','GEN'))
 const parsed=JSON.parse(new TextDecoder().decode(raw));parsed.chapters[0][1][0][0]='GEN.1.999';assert.throws(()=>indexLxxBook(parsed,'eng-brenton','GEN'))
 assert.equal(compressedAsset('./text/lxx-eng-brenton-GEN',true),'./text/lxx-eng-brenton-GEN.bin')
 assert.equal(compressedAsset('./text/lxx-eng-brenton-GEN',false),'./text/lxx-eng-brenton-GEN.gz')
})
test('Native routing distinguishes suffix and missing coordinates without crossing the core edition registry',()=>{
 for(const hash of ['#septuagint/grcbrent/GEN.31.50a','#septuagint/eng-brenton/PRO.30.1','#septuagint/grcbrent/PRO.30']){
  const route=parseLxxRoute(hash);assert.equal(route.name,'lxxReader');assert.equal(lxxAddress(route),hash)
 }
 assert.equal(parseLxxRoute('#septuagint/kjv/GEN.1.1'),null)
 assert.equal(parseLxxRoute('#Gen.1.1/drc'),null)
 assert.equal(lxxCoordinate('../GEN.1.1'),null);assert.equal(lxxCoordinate('GEN.1.1/../../x'),null)
 assert.equal(lxxEdition('drc'),null);assert.equal(lxxBook('grcbrent','__proto__'),null)
 assert.deepEqual(lxxVerses(lxxChapter('grcbrent','PRO','30')),[])
 assert.deepEqual(lxxVerses(lxxChapter('eng-brenton','PRO','30')),['1'])
})
