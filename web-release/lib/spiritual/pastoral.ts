// Small reviewed pastoral retrieval index, supplementary to the full-canon LSA
// and BGE-M3. The descriptions add contemporary language absent from ancient
// scripture. They supply candidate ranges, never a prewritten final answer.
import {checkedAnchor,resolveAnchors,type Anchor} from "./retrieval";
import {project} from "./semantic";
type Profile={description:string;terms:string;references:Array<[string,number,number]>};
const profiles:Profile[]=[
 {description:"Insegurança material, ansiedade quanto ao sustento da família, necessidade diária, emprego, renda e futuro incerto. Buscar o reino sem confundir confiança com garantia de prosperidade.",terms:"sustento|sustentar|sustente|emprego|desemprego|demissão|renda|dinheiro|financeira|financeiro|prosperidade|contas|provisão|necessidades|trabalho|perder o emprego",references:[["Mateus 6",31,34],["Filipenses 4",10,13],["1 Timóteo 6",6,10]]},
 {description:"Responsabilidades do trabalho e presença afetiva em casa, administrar o tempo e priorizar relacionamentos, escutar a família em vez de viver apenas para produzir.",terms:"presença|presente|ausente|família|filhos|cônjuge|prioridades|tempo|trabalho|emprego|responsabilidades|convívio|equilíbrio",references:[["Lucas 10",38,42],["Efésios 5",15,17],["Colossenses 3",12,15]]},
 {description:"Perdoar quem feriu sem tolerar violência, ressentimento e vingança, verdade e misericórdia, reconciliação responsável e limites seguros.",terms:"perdoar|perdão|perdoou|feriu|ferida|mágoa|ressentimento|vingança|reconciliação|limites|abusivo|abuso|relação prejudicial|relação que me faz mal|injustiça",references:[["Efésios 4",29,32],["Romanos 12",17,21],["Mateus 18",17,22]]},
 {description:"Medo, ansiedade, preocupação, paz e oração, discernimento diante de pensamentos insistentes; não confundir fé com ausência de sofrimento.",terms:"ansiedade|ansioso|ansiosa|preocupação|preocupado|preocupada|inquietação|medo|pânico|paz|angústia|insegurança",references:[["Filipenses 4",4,9],["Salmos 56",3,4],["1 Pedro 5",6,7]]},
 {description:"Dor e luto, perda de alguém querido, saudade e esperança em Cristo; a liberdade para lamentar e o consolo compartilhado.",terms:"luto|morte|falecimento|perdi|saudade|perda|morreu|choro|sofrimento|consolo|tristeza",references:[["João 11",32,36],["Salmos 34",17,18],["2 Coríntios 1",3,5]]},
 {description:"Cansaço profundo, sobrecarga, esgotamento, descanso e mansidão de Jesus, acolher limites e receber ajuda.",terms:"cansaço|cansado|cansada|sobrecarregado|sobrecarga|exaustão|esgotamento|descanso|peso|esforço|burnout",references:[["Mateus 11",28,30],["Marcos 6",30,32],["Salmos 23",1,4]]},
 {description:"Arrependimento, culpa pelo próprio erro, confissão e reparação; a graça de Deus e transformação responsável.",terms:"culpa|culpado|culpada|arrependimento|arrependido|errei|erro|pecado|vergonha|confessar|reparar|pureza",references:[["Salmos 51",1,4],["1 João 1",8,10],["Lucas 19",8,10]]},
 {description:"Discernimento numa decisão difícil, escolher com sabedoria, conselho e prudência, reconhecer que não controlamos o futuro.",terms:"decisão|decidir|escolha|escolher|discernimento|sabedoria|conselho|prudência|caminho|dúvida|incerteza|planos",references:[["Tiago 1",5,8],["Tiago 4",13,17],["Provérbios 15",22,23]]},
 {description:"Solidão e necessidade de amizade, apoio mútuo, pertencimento, compartilhar os fardos sem perder responsabilidade pessoal.",terms:"solidão|sozinho|sozinha|isolado|isolada|amigos|amizade|apoio|rejeição|abandono|companhia|pertencimento",references:[["Eclesiastes 4",9,12],["Gálatas 6",1,5],["Romanos 12",9,15]]},
 {description:"Conflitos e discussões, palavras que ferem, comunicação respeitosa, escuta paciente, ira e reconciliação sem negar a verdade.",terms:"conflito|discussão|discutir|briga|raiva|ira|palavras|ofensa|conversa|comunicação|escutar|desentendimento",references:[["Tiago 1",19,20],["Efésios 4",25,29],["Provérbios 15",1,4]]},
 {description:"Perseverança em tempos difíceis, desânimo e demora, fazer o bem sem desistir e sem promessa de resultados imediatos.",terms:"desânimo|desanimado|desanimada|desistir|perseverança|perseverar|demora|espera|frustração|persistir|dificuldades",references:[["Gálatas 6",7,10],["Romanos 5",1,5],["Hebreus 12",1,3]]},
 {description:"Humildade e serviço, orgulho, comparação e busca por aprovação ou posição, aprender com Cristo e reconhecer a dignidade do próximo.",terms:"orgulho|humildade|humilde|comparação|comparar|aprovação|reconhecimento|vaidade|prestígio|superioridade|servir|ego",references:[["Filipenses 2",3,8],["Marcos 10",42,45],["João 13",12,17]]},
 {description:"Gratidão diante dos dias comuns, alegria sem negar a dor, reconhecer a graça e repartir aquilo que se recebeu.",terms:"gratidão|agradecer|agradecido|agradecida|alegria|louvor|bênçãos|reconhecer|contentamento",references:[["1 Tessalonicenses 5",16,22],["Salmos 103",1,5],["Filipenses 4",11,13]]},
 {description:"Oração sincera, silêncio e aparente distância de Deus, pedir sem encenação, dependência do Pai e escuta atenta.",terms:"oração|orar|orando|silêncio de deus|distante de deus|fé|dúvidas|espiritual|rezar|rezando|resposta de deus",references:[["Mateus 6",9,13],["Salmos 13",1,6],["Lucas 18",1,8]]},
 {description:"Fé em meio a dúvidas e imprevisibilidade, confiança na Palavra, caminhar sem exigir certeza nem prosperidade garantida.",terms:"fé|duvidar|dúvida|crer|acreditar|confiar|confiança|certeza|futuro|incredulidade",references:[["Hebreus 11",1,6],["Marcos 9",21,24],["Salmos 37",3,7]]},
 {description:"Amor ao próximo, compaixão, solidariedade e cuidado, sair da indiferença e agir de modo prático.",terms:"amor|amar|compaixão|caridade|solidariedade|ajudar|cuidado|próximo|generosidade|indiferença",references:[["Lucas 10",33,37],["1 João 4",7,12],["Tiago 2",14,17]]},
 {description:"Casamento, companheirismo familiar e relações de cuidado e respeito mútuo, sem justificar coerção ou abuso.",terms:"casamento|marido|esposa|cônjuge|namoro|relacionamento|família|respeito|amor|convivência",references:[["Colossenses 3",12,17],["Efésios 5",21,25],["Romanos 12",9,18]]},
 {description:"Tentação, hábitos nocivos e domínio próprio, liberdade para viver pelo Espírito, apoio e responsabilidade.",terms:"tentação|vício|hábito|compulsão|impulso|autocontrole|domínio próprio|pecado|dependência|desejos",references:[["Gálatas 5",22,25],["1 Coríntios 10",12,13],["Tiago 1",13,15]]},
 {description:"Injustiça, indignação, limites na defesa do próximo, agir com justiça sem retribuir o mal e buscar apoio responsável.",terms:"injustiça|injusto|injusta|opressão|violência|desrespeito|justiça|maltratado|assédio|humilhação|vingança",references:[["Miqueias 6",6,8],["Romanos 12",17,21],["Isaías 1",16,17]]},
 {description:"Sentido da vida, dons, propósito e vocação, trabalho como possibilidade de servir com humildade e responsabilidade.",terms:"propósito|vocação|chamado|sentido da vida|futuro|dons|talentos|missão|serviço|direção",references:[["1 Pedro 4",7,11],["Romanos 12",4,8],["Efésios 2",8,10]]},
];
const normalize=(s:string)=>" "+s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()+" ";
const prepared=profiles.map(p=>({...p,words:p.terms.split("|").map(normalize),vector:project(p.description+" "+p.terms.replaceAll("|"," ")),anchors:p.references.flatMap(([chapter,start,end])=>{const a=checkedAnchor({chapter,start,end});return a?[a]:[];})}));
export function pastoralAnchors(query:string,limit=4):Anchor[]{
 const normalized=normalize(query),vector=project(query);
 const scored=prepared.flatMap(p=>{
   const hits=p.words.filter(term=>normalized.includes(term)).length;
   let similarity=0;if(vector&&p.vector)for(let j=0;j<vector.length;j++)similarity+=vector[j]*p.vector[j];
   // The term evidence only proposes contextual candidates; neural ranking
   // and the model see the complete input and actual canonical text.
   if(hits<2&&(hits<1||similarity<.45))return [];
   return [{p,score:hits/Math.sqrt(p.words.length)+Math.max(0,similarity)*.65}];
 }).sort((a,b)=>b.score-a.score);
 const selected=scored.slice(0,3);
 const anchors:Anchor[]=[];
 for(let i=0;i<3;i++)for(const {p} of selected){if(p.anchors[i])anchors.push(p.anchors[i]);}
 return resolveAnchors(anchors).slice(0,limit);
}

// Editorial metadata is appended to candidate text solely for semantic ranking;
// the generator receives only the canonical passage, never these labels as facts.
export function pastoralDescription(anchor:Anchor){
 return prepared.filter(p=>p.anchors.some(a=>a.chapter===anchor.chapter&&a.start<=anchor.end&&a.end>=anchor.start)).map(p=>p.description).slice(0,2).join(" ");
}
