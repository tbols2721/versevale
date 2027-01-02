import manifest from './lxxManifest.json' with {type:'json'}
import {compressedAsset} from './mobile.js'
import {lxxEdition,lxxBooks,lxxCoordinate} from './lxxRoutes.js'
const MAX_RAW=2*1024*1024, MAX_GZIP=1024*1024
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
const insist=(ok,message='Brenton source data does not match the reviewed snapshot.')=>{if(!ok)throw new Error(message)}
const int=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
const allowedTags=new Set(['add','f','ft','fqa','fr','xt','sc','x','xo','it','vp','ref','fl','b'])
const hasTag=(s,tag)=>s[0].split('.').includes(tag)
export const lxxNoteSegment=s=>['f','x','vp'].some(t=>hasTag(s,t))
export const lxxSource=edition=>lxxEdition(edition)?manifest.editions.find(e=>e.id===edition)||null:null
export const lxxBook=(edition,code)=>lxxBooks.includes(code)?lxxSource(edition)?.books.find(b=>b.code===code)||null:null
export const lxxChapter=(edition,code,chapter)=>lxxBook(edition,code)?.chapters.find(c=>c[0]===chapter)||null
export const lxxVerses=chapter=>chapter?.[1]?chapter[1].split(','):[]
export function firstLxxChapterCoordinate(edition,code,chapter){
 const c=lxxChapter(edition,code,chapter)
 return c?code+'.'+chapter+(lxxVerses(c).length?'.'+lxxVerses(c)[0]:''):null
}
export function lxxAdjacentChapter(edition,coordinate,direction){
 const at=lxxCoordinate(coordinate),books=lxxSource(edition)?.books
 if(!at||!books||![-1,1].includes(direction))return null
 const i=books.findIndex(b=>b.code===at.book),book=books[i],c=book?.chapters.findIndex(ch=>ch[0]===at.chapter)
 if(!book||c<0)return null
 const adjacent=book.chapters[c+direction]
 if(adjacent)return firstLxxChapterCoordinate(edition,book.code,adjacent[0])
 const other=books[i+direction]
 return other?firstLxxChapterCoordinate(edition,other.code,(direction===1?other.chapters[0]:other.chapters.at(-1))[0]):null
}
function segment(s){
 return Array.isArray(s)&&s.length===4&&typeof s[0]==='string'&&s[0].length<=24&&(!s[0]||s[0].split('.').every(t=>allowedTags.has(t)))&&[0,1].includes(s[1])&&int(s[2],150000)&&typeof s[3]==='string'&&s[3].length<=65536
}
export function indexLxxBook(raw,edition,code){
 const expected=lxxBook(edition,code)
 insist(expected&&exact(raw,['schema','edition','book','chapters','outside'])&&raw.schema===1&&raw.edition===edition&&raw.book===code)
 insist(Array.isArray(raw.chapters)&&raw.chapters.length===expected.chapters.length&&Array.isArray(raw.outside)&&raw.outside.length<=1000)
 let ordinal=0,textRows=0
 const byId=new Map(),chapters=new Map()
 for(const [i,ch] of raw.chapters.entries()){
  insist(Array.isArray(ch)&&ch.length===2&&ch[0]===expected.chapters[i][0]&&Array.isArray(ch[1]))
  const ids=lxxVerses(expected.chapters[i]);insist(ch[1].length===ids.length)
  const rows=[]
  for(const [j,r] of ch[1].entries()){
   const id=code+'.'+ch[0]+'.'+ids[j]
   insist(Array.isArray(r)&&r.length===6&&r[0]===id&&typeof r[1]==='string'&&lxxCoordinate(r[1])?.book===code&&lxxCoordinate(r[1])?.chapter===ch[0]&&lxxCoordinate(r[1])?.verse!==null&&r[2]===++ordinal&&[0,1].includes(r[3])&&[0,1].includes(r[4])&&Array.isArray(r[5])&&r[5].length>0&&r[5].length<=128&&r[5].every(segment)&&!byId.has(id))
   const hasText=r[5].some(s=>!lxxNoteSegment(s)&&s[3].trim())
   insist(Number(hasText)===r[4]);textRows+=r[4]
   const row=Object.freeze({id,sourceBcv:r[1],ordinal:r[2],startsInTitle:!!r[3],hasText:!!r[4],segments:Object.freeze(r[5].map(Object.freeze)),verse:ids[j]})
   byId.set(id,row);rows.push(row)
  }
  chapters.set(ch[0],Object.freeze(rows))
 }
 insist(ordinal===expected.rows&&textRows===expected.textRows)
 const outside=raw.outside.map(s=>{
  insist(Array.isArray(s)&&s.length===4&&(s[0]===null||chapters.has(s[0]))&&int(s[1],ordinal)&&typeof s[2]==='string'&&s[2].length<=100&&segment(s[3]))
  return Object.freeze([s[0],s[1],s[2],Object.freeze(s[3])])
 })
 return Object.freeze({edition,code,get:id=>byId.get(id)||null,chapter:c=>chapters.get(c)??null,outside:Object.freeze(outside)})
}
async function bounded(stream,limit){
 insist(stream,'Brenton local source unavailable.');const reader=stream.getReader(),pieces=[];let size=0
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;insist(value instanceof Uint8Array);size+=value.length;insist(size<=limit,'Brenton shard exceeds its verified size.');pieces.push(value)}
 }catch(error){await reader.cancel().catch(()=>{});throw error}finally{reader.releaseLock()}
 const raw=new Uint8Array(size);let offset=0;for(const piece of pieces){raw.set(piece,offset);offset+=piece.length}
 return raw
}
export async function decodeLxxBook(bytes,edition,code){
 const expected=lxxBook(edition,code)
 insist(expected&&bytes instanceof Uint8Array&&expected.rawBytes<=MAX_RAW&&expected.gzipBytes<=MAX_GZIP)
 let raw=bytes
 if(bytes[0]===31&&bytes[1]===139){
  insist(bytes.length===expected.gzipBytes&&await sha(bytes)===expected.gzipSha256,'Brenton compressed shard integrity mismatch.')
  raw=await bounded(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),expected.rawBytes)
 }
 insist(raw.length===expected.rawBytes&&await sha(raw)===expected.rawSha256,'Brenton decoded shard integrity mismatch.')
 return indexLxxBook(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)),edition,code)
}
// Keep only the current view's book state. Do not persist a global corpus index.
export async function loadLxxBook(edition,code,{signal}={}){
 const expected=lxxBook(edition,code);insist(expected)
 const url=new URL(compressedAsset('./text/lxx-'+edition+'-'+code),location.href)
 insist(url.origin===location.origin&&!url.search&&!url.hash)
 const response=await fetch(url,{redirect:'error',credentials:'same-origin',signal})
 insist(response.ok&&!response.redirected&&response.url===url.href,'Brenton local source unavailable.')
 const bytes=await bounded(response.body,Math.max(expected.gzipBytes,expected.rawBytes))
 return decodeLxxBook(bytes,edition,code)
}
