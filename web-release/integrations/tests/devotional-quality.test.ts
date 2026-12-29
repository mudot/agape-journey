import assert from "node:assert/strict";
import {assembleEditorialDraft,editorialContract,qualityIssue,validateDraft} from "../../lib/spiritual/engine";
import {editorialLibrarySize,contextualEditorialFallback} from "../../lib/spiritual/editorial-library";
import entries from "../../lib/spiritual/editorial-library.json";
import {pastoralAnchors} from "../../lib/spiritual/pastoral";
import {evalFixtures} from "../../lib/spiritual/eval-fixtures";
import {expandContext,scripture} from "../../lib/spiritual/retrieval";
import {sanitise} from "../../app/devotional-data";
const anchor=expandContext([{chapter:"Filipenses 4",start:6,end:7}]).slice(0,1);
const input="Relato fictício sobre preocupação diante de uma decisão difícil.";
const legacy=[
 "Leia a passagem indicada com calma. Observe quem fala, a quem se dirige e o que está acontecendo. Identifique uma ideia do texto que dialogue com a situação que você apresentou, sem presumir que ela seja uma resposta direta de Deus.",
 "Reflita sobre o que o texto ensina e sobre o que ele não afirma. Anote uma pergunta sincera e considere conversar com uma pessoa de confiança se precisar de apoio ou discernimento.",
 "Escolha uma pequena ação para hoje que seja coerente com a leitura: conversar com alguém, buscar ajuda, rever uma atitude ou reservar tempo para meditar. Você pode tentar gerar a reflexão personalizada novamente quando desejar."
];
const peace=contextualEditorialFallback(anchor,input)!;
assert.equal(peace.source,"editorial");assert.equal(peace.theme,"Paz");assert.match(peace.paragraphs[0],/Paulo.*oração.*preocupações/);
assert(!JSON.stringify(peace).includes(input));
assert.equal(peace.verse,scripture["Filipenses 4"][Number(peace.ref.split(":")[1])]);
const row=entries.find(x=>x.theme==="Paz")!;
const response={title:row.title,theme:row.theme,reflection1:row.paragraphs[0],reflection2:"A instrução de Paulo confronta a ideia de que só podemos descansar depois de resolver todos os problemas. Apresentar uma preocupação a Deus não elimina a responsabilidade de tomar uma decisão. Significa que podemos procurar sabedoria, conversar com alguém de confiança e abandonar a ilusão de que precisamos controlar todas as consequências.",reflection3:"Se há uma decisão difícil diante de você, escreva as duas alternativas possíveis e identifique aquilo que é verdadeiro e justo em cada uma. Apresente suas preocupações ao Pai, depois converse com alguém que conheça a situação. A escolha responsável pode acontecer mesmo quando a certeza completa ainda não chegou.",context:"No encerramento da carta, Paulo encoraja uma comunidade a viver em alegria, concórdia e mansidão. A sequência entre oração, pensamentos e ações mostra que a paz não é tratada como uma emoção isolada, mas como parte da vida cristã.",prayer:row.prayer,question:row.question};
const complete=assembleEditorialDraft(response,anchor,input)!;assert(complete);
assert.equal(qualityIssue({...complete,paragraphs:legacy},input),"generic_guidance");
assert.equal(assembleEditorialDraft({...response,reflection3:undefined},anchor,input),null);
assert.equal(qualityIssue(complete,input),null);
assert.equal(validateDraft(complete,anchor)?.source,"ai");
assert.equal(sanitise({...peace,id:"test",created:"2026-01-01T00:00:00.000Z"})?.source,"editorial");
assert.equal(editorialLibrarySize,34);
const titles=new Set();
for(const entry of entries){
 const match=contextualEditorialFallback([],entry.theme)!;assert(match,entry.theme);
 assert.equal(match.paragraphs.length,5);
 assert.equal(match.source,"editorial");
 assert(match.paragraphs[0].split(/\s+/).length>=30);
 assert(match.paragraphs[3].startsWith("Oração: "));
 titles.add(match.title);
}
assert(titles.size>=30);
assert.equal(contextualEditorialFallback(expandContext([{chapter:"Gênesis 10",start:1,end:3}]).slice(0,1),input),null);
assert.equal(contextualEditorialFallback([],input),null);
const prompt=editorialContract(input,anchor,true,[],"generic_guidance");
assert(prompt.prompt.instructions.includes("não um roteiro de leitura"));
assert(prompt.prompt.instructions.includes("Não escreva instruções ao leitor"));
assert(prompt.format.required.includes("reflection1"));
assert(!prompt.format.required.includes("selection"));
console.log("Devotional quality: rejects reported generic guidance, verified passage-specific teaching and prayer, all 34 catalog alternatives, no unrelated fallback, persistence and recovery contract passed.");

// Real production evaluation showed arbitrary LSA anchors for three cases.
// Reviewed topical candidates supplement, rather than replace, the full canon.
assert.equal(pastoralAnchors(evalFixtures["employment-income"])[0]?.chapter,"Mateus 6");
assert.equal(pastoralAnchors(evalFixtures["employment-presence"])[0]?.chapter,"Lucas 10");
assert.equal(pastoralAnchors(evalFixtures["forgiveness-boundary"])[0]?.chapter,"Efésios 4");
assert.notEqual(pastoralAnchors(evalFixtures["employment-income"])[0]?.chapter,pastoralAnchors(evalFixtures["employment-presence"])[0]?.chapter);
assert.deepEqual(pastoralAnchors("xqz abc"),[]);
assert.equal(qualityIssue({...complete,paragraphs:complete.paragraphs.map(p=>p.split(" ").slice(0,29).join(" "))},input),"too_shallow");
for (const ex of validateDraft(complete,anchor)?.extra??[]) assert(!ex.context.startsWith("Referência cruzada do índice bíblico"));
console.log("Pastoral retrieval, stronger depth threshold and reviewed supplementary passages passed.");

const forgivenessFocus=pastoralAnchors(evalFixtures["forgiveness-boundary"])[0];
assert.equal(forgivenessFocus.chapter,"Efésios 4");assert(forgivenessFocus.start<=32&&forgivenessFocus.end>=32&&forgivenessFocus.end-forgivenessFocus.start<=5);
const forgivenessPassage=expandContext([forgivenessFocus])[0];
assert(forgivenessPassage.start<=25&&forgivenessPassage.end>=32);
assert.equal(qualityIssue({...complete,prayer:"Senhor, ajuda-me."},input),"shallow_prayer");
assert(editorialContract(input,anchor,true,[],"shallow_prayer").prompt.instructions.includes("25 palavras"));
console.log("Central forgiveness verse preserved and incomplete prayer rejected.");

assert.equal(qualityIssue({...complete,context:"Contexto bíblico curto."},input),"shallow_context");
assert(editorialContract(input,anchor,true,[],"shallow_context").prompt.instructions.includes("pelo menos 40 palavras"));
assert(editorialContract(input,anchor,true,[],"too_shallow").prompt.instructions.includes("QUATRO frases de 15–20 palavras"));
