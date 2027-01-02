import { courseById } from './guidedStudies.js'
import { versions } from './scripture.js'
import {parseLxxRoute,lxxAddress} from './lxxRoutes.js'
import {parseTanakhRoute,tanakhAddress} from './tanakhRoutes.js'
import {exactBookVerse} from './bookReading.js'
import { profileHash, profilePath } from './people/index.js'
import { churchHash, churchPath } from './church.js'
import {findStudyAlongEpisode,episodeToken,prayerGlossary} from './studyAlongCatalog.js'
import {historicalEvidenceCards} from './historicalEvidenceData.js'
import {validDictionaryId} from './dictionary.js'
import {validArchiveId,archiveSection} from './historicalArchiveRoutes.js'

export function inPage(db,hash){
  const native=parseTanakhRoute(hash)||parseLxxRoute(hash);if(native)return native
  const [section,verse,edition,view,span]=hash.slice(1).split('/')
  if(section==='book'&&db.books.some(b=>b.code===verse)&&Object.hasOwn(versions,edition)){
    const anchor=view==='intro'||view==='cover'||exactBookVerse(db,verse,edition,view)?view:'cover'
    return {name:'bookReader',bookCode:verse,bookEdition:edition,bookAnchor:anchor}
  }
  if(section==='study'&&Object.hasOwn(versions,edition)&&db.get(verse)?.[edition]){
    const [from,to]=/^\d+-\d+$/.test(span||'')?span.split('-').map(Number):[]
    const v=db.get(verse)
    const bounds=from>0&&from<=v.n&&v.n<=to&&from<to&&db.chapters[v.ci].rows[to-1]?.[edition]?{from,to}:{}
    return {name:'study',verse,edition,...bounds,view:['links','fathers','texts','reading','setting','context'].includes(view)?view:'guide'}
  }
  if(section==='learn'){
    if(verse==='chosen'){
      if(edition==='prayers'){
        const prayer=prayerGlossary.find(entry=>entry.id===view)
        return {name:'studyAlong',section:'prayers',...(prayer?{prayerId:prayer.id}:{})}
      }
      const selected=findStudyAlongEpisode(edition||'S1E1')
      if(!selected||selected.season===1)return {name:'studyAlong',episode:selected?.episode??1}
      return {name:'studyAlong',season:selected.season,episode:selected.episode}
    }
    if(verse==='dictionary')return {name:'dictionary',...(validDictionaryId(edition)?{entityId:edition}:{}),...(Object.hasOwn(versions,view)?{studyEdition:view}:{})}
    if(verse==='archive')return {name:'historicalArchive',...(validArchiveId(edition)?{archiveId:edition,archivePart:archiveSection(edition,view)}:{})}
    if(verse==='history')return {name:'historicalEvidence',...(historicalEvidenceCards.some(card=>card.id===edition)?{cardId:edition}:{})}
    const p=courseById.get(verse)
    const n=Number(edition)
    if(!p)return {name:'paths'}
    return {name:'paths',course:p.id,step:Number.isInteger(n)&&n>=1&&n<=p.steps.length+1?n-1:0}
  }
  if(section==='rosary')return {name:'rosary'}
  if(section==='bible')return {name:'bible'}
  return profileHash(hash)||churchHash(hash)
}
export function addressFor(stack,id,lang){
  const p=stack.findLast(item=>['apostles','church','study','rosary','paths','studyAlong','historicalEvidence','historicalArchive','dictionary','bookReader','tanakhReader','lxxReader'].includes(item.name))
  if(p?.name==='tanakhReader')return tanakhAddress(p)
  if(p?.name==='lxxReader')return lxxAddress(p)
  if(p?.name==='bookReader')return '#book/'+p.bookCode+'/'+p.bookEdition+'/'+(p.bookAnchor||'cover')
  if(p?.name==='dictionary')return '#learn/dictionary'+(validDictionaryId(p.entityId)?'/'+p.entityId+(Object.hasOwn(versions,p.studyEdition)?'/'+p.studyEdition:''):'')
  if(p?.name==='historicalArchive')return '#learn/archive'+(validArchiveId(p.archiveId)?'/'+p.archiveId+'/'+archiveSection(p.archiveId,p.archivePart):'')
  if(p?.name==='historicalEvidence')return '#learn/history'+(p.cardId?'/'+p.cardId:'')
  if(p?.name==='studyAlong'){
    if(p.section==='prayers')return '#learn/chosen/prayers'+(p.prayerId?'/'+p.prayerId:'')
    const token=episodeToken({season:p.season??1,episode:p.episode??1})
    return '#learn/chosen/'+((p.season??1)===1?(p.episode??1):token)
  }
  if(p?.name==='paths')return p.course?'#learn/'+p.course+'/'+((p.step??0)+1):'#learn'
  if(p?.name==='apostles')return profilePath(p)
  if(p?.name==='church')return churchPath(p)
  if(p?.name==='study')return '#study/'+(p.verse||id)+'/'+(p.edition||lang)+(p.view&&p.view!=='guide'||p.from?'/'+(p.view||'guide'):'')+(p.from?'/'+p.from+'-'+p.to:'')
  if(p?.name==='rosary')return '#rosary'
  return '#'+id+'/'+lang
}
