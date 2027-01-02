// Native Brenton source identifiers. Not aliases to the five core editions.
export const lxxEditions=Object.freeze([
 Object.freeze({id:'grcbrent',label:'Brenton Septuagint · Ancient Greek',language:'grc'}),
 Object.freeze({id:'eng-brenton',label:'Brenton Septuagint · English',language:'en'})
])
export const lxxEdition=id=>lxxEditions.find(e=>e.id===id)||null
export const lxxBooks=Object.freeze('GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR JOB PSA PRO ECC SNG ISA JER LAM EZK HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL TOB JDT ESG WIS SIR BAR LJE SUS BEL 1MA 2MA 1ES MAN 3MA 4MA DAG'.split(' '))
export const firstLxxCoordinate='GEN.1.1'
export function lxxCoordinate(value){
 if(typeof value!=='string'||value.length>20)return null
 const match=/^([1-4]?[A-Z]{2,3})\.([0-9]{1,3})(?:\.([0-9]{1,3}[a-z]?))?$/.exec(value)
 if(!match||!lxxBooks.includes(match[1]))return null
 // Actual presence is checked against the edition's pinned chapter inventory.
 return {book:match[1],chapter:match[2],verse:match[3]??null}
}
export function parseLxxRoute(hash){
 if(typeof hash!=='string'||!hash.startsWith('#septuagint/'))return null
 const segments=hash.slice(1).split('/')
 if(!lxxEdition(segments[1]))return null
 if(segments.length===2)return {name:'lxxReader',lxxEditionId:segments[1],lxxAnchor:firstLxxCoordinate}
 if(segments.length===3&&lxxCoordinate(segments[2]))return {name:'lxxReader',lxxEditionId:segments[1],lxxAnchor:segments[2]}
 return {name:'lxxReader',lxxEditionId:segments[1],lxxInvalid:true}
}
export function lxxAddress(panel){
 const edition=lxxEdition(panel?.lxxEditionId)?.id||lxxEditions[0].id
 return '#septuagint/'+edition+(panel?.lxxInvalid?'/unavailable':lxxCoordinate(panel?.lxxAnchor)?'/'+panel.lxxAnchor:'')
}
