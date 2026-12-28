/** Lightweight corpus-specific latent semantic retrieval. No network requests,
 * private query persistence, Python runtime, embeddings API or extra tokens. */
import artifact from "./semantic-index.json";
import {checkedAnchor,type Anchor} from "./retrieval";
type SemanticIndex={dims:number;chapters:string[];anchors:number[][];terms:string[];idf:number[];scale:number[];termMatrix:string;passageMatrix:string};
const data=artifact as SemanticIndex;
const dims=data.dims;
let cached:{terms:Map<string,number>;projection:Int8Array;passages:Int8Array}|undefined;
function decode(s:string){const binary=atob(s),out=new Int8Array(binary.length);for(let i=0;i<binary.length;i++)out[i]=binary.charCodeAt(i);return out;}
function index(){
 return cached??=( {terms:new Map(data.terms.map((t,i)=>[t,i])),projection:decode(data.termMatrix),passages:decode(data.passageMatrix)} );
}
export const semanticStats={method:"lsa-96",passages:data.anchors.length,dimensions:dims};
export function project(query:string){
 const {terms,projection}=index();
 const tokens=query.slice(0,5000).normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().match(/[a-z]{2,}/g)||[];
 const counts=new Map<number,number>();
 for(const t of tokens){const i=terms.get(t);if(i!==undefined)counts.set(i,(counts.get(i)||0)+1);}
 if(!counts.size)return null;
 const vector=new Float32Array(dims);
 for(const [i,count] of counts){
  const w=(1+Math.log(count))*data.idf[i]*data.scale[i],offset=i*dims;
  for(let j=0;j<dims;j++)vector[j]+=w*projection[offset+j];
 }
 const length=Math.sqrt(vector.reduce((n,x)=>n+x*x,0));
 if(length<1e-8)return null;
 for(let j=0;j<dims;j++)vector[j]/=length;
 return vector;
}
export function semanticSearch(query:string,limit=8):Anchor[]{
 const vector=project(query);if(!vector)return [];
 const {passages}=index();
 const scored:Array<{i:number;score:number}>=[];
 for(let i=0;i<data.anchors.length;i++){
  let dot=0,norm=0;const offset=i*dims;
  for(let j=0;j<dims;j++){const v=passages[offset+j];dot+=v*vector[j];norm+=v*v;}
  const score=norm?dot/Math.sqrt(norm):0;
  if(score>0.10)scored.push({i,score});
 }
 scored.sort((a,b)=>b.score-a.score);
 const result:Anchor[]=[],books=new Map<string,number>();
 for(const {i} of scored){
  const [ch,start,end]=data.anchors[i],chapter=data.chapters[ch];
  if(result.some(r=>r.chapter===chapter))continue;
  const book=chapter.replace(/ \d+$/,"");
  if((books.get(book)||0)>=2)continue;
  const anchor=checkedAnchor({chapter,start,end});
  if(anchor){result.push(anchor);books.set(book,(books.get(book)||0)+1);}
  if(result.length>=Math.max(1,Math.min(limit,12)))break;
 }
 return result;
}
