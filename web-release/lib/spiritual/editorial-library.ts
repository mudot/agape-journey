import entries from "./editorial-library.json";
import {checkedAnchor,scripture,reference,related,type Anchor,type Passage} from "./retrieval";
import {isPublicTheme,validateDraft,type Draft} from "./engine";
function parse(ref:string):Anchor|null{
 const m=ref.match(/^(.+):(\d+)(?:-(\d+))?$/);
 return m?checkedAnchor({chapter:m[1],start:+m[2],end:+(m[3]||m[2])}):null;
}
const prepared=entries.flatMap(entry=>{
 const base=parse(entry.ref),study=parse(entry.study);
 if(!base||!study||base.chapter!==study.chapter||base.start<study.start||base.end>study.end)return [];
 const draft:Draft={title:entry.title,topic:entry.theme,theme:entry.theme,chapter:study.chapter,baseStart:base.start,baseEnd:base.end,studyStart:study.start,studyEnd:study.end,paragraphs:entry.paragraphs,context:entry.context,prayer:entry.prayer,question:entry.question};
 const passage={...study,text:Array.from({length:study.end-study.start+1},(_,i)=>scripture[study.chapter][study.start+i]).join(" ")};
 const validated=validateDraft(draft,[passage]);
 return validated?[{entry,base,study,devotional:validated}]:[];
});
export const editorialLibrarySize=prepared.length;
// Do not invent interpretation of an arbitrary verse when inference fails.
// Use a genuine authored devotional only when the actual retrieved focus
// intersects its verified study, or for an exact public catalogue theme.
export function contextualEditorialFallback(passages:Passage[],relato:string){
 const exact=isPublicTheme(relato)?prepared.find(x=>x.entry.theme.toLocaleLowerCase("pt-BR")===relato.trim().toLocaleLowerCase("pt-BR")):undefined;
 const match=exact??passages.flatMap(p=>prepared.filter(x=>{
   const focus=p.focus??p;
   return focus.chapter===x.study.chapter&&focus.start<=x.study.end&&focus.end>=x.study.start;
 })).at(0);
 if(!match)return null;
 return {...match.devotional,source:"editorial" as const,fallback:true,extra:related(match.study).filter(x=>!x.context.startsWith("Referência cruzada do índice bíblico")).slice(0,3).map(x=>({ref:reference(x.anchor),context:x.context}))};
}
