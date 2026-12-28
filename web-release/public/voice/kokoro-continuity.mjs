// Lossless text grouping and gentle waveform joins for on-device Kokoro.
const meaningful=s=>/[\p{L}\p{N}]/u.test(s);
const normalize=s=>s.replace(/\s+/g," ").trim();
export function splitPoint(text){
  // Prefer the natural clause boundary nearest the middle, without deleting punctuation.
  const middle=text.length/2;
  const candidates=[...text.matchAll(/[,;:—–]\s+/g)].map(m=>m.index+m[0].length)
    .filter(i=>i>=text.length*.3&&i<=text.length*.7);
  const spaces=[...text.matchAll(/\s+/g)].map(m=>m.index+m[0].length).filter(i=>i>0&&i<text.length);
  return (candidates.length?candidates:spaces).sort((a,b)=>Math.abs(a-middle)-Math.abs(b-middle))[0]||0;
}
export function pieces(input,maxChars=260){
  const text=normalize(input);if(!meaningful(text))return [];
  let sentences;
  try{sentences=[...new Intl.Segmenter("pt-BR",{granularity:"sentence"}).segment(text)].map(x=>x.segment.trim());}
  catch{sentences=text.match(/[^.!?…]+[.!?…]*|[.!?…]+/g)||[text];}
  const fit=s=>{
    if(s.length<=maxChars)return [s];
    const i=splitPoint(s);if(!i)return [s]; // token limit checked by the actual phonemizer.
    return [...fit(s.slice(0,i).trim()),...fit(s.slice(i).trim())];
  };
  const out=[];let current="";
  for(const part of sentences.flatMap(fit)){
    if(!part)continue;
    if(current&&current.length+1+part.length>maxChars){out.push(current);current=part;}
    else current+=(current?" ":"")+part;
  }
  if(current)out.push(current);
  return out.filter(meaningful);
}
// Normalize composed IPA diacritics rather than silently dropping nasal vowels.
// The tokenizer has a combining nasalization mark and IPA script-g.
export function phonemeIds(phonemes,vocab){
  const ipa=phonemes.join("").replace(/g/g,"ɡ");
  return Array.from(ipa).flatMap(x=>Number.isInteger(vocab[x])?[vocab[x]]:Array.from(x.normalize("NFD")).map(c=>vocab[c]).filter(Number.isInteger));
}
export function polishAudio(source,sampleRate=24000,terminal=true){
  if(!source.length||!source.every(Number.isFinite))throw Error("Síntese neural inválida");
  let peak=0;for(const x of source)peak=Math.max(peak,Math.abs(x));
  if(peak<.0001)throw Error("Síntese neural silenciosa");
  // Trim only unusually long digital silence; retain natural breath/phrase pauses.
  const threshold=Math.max(.001,peak*.007),lead=Math.round(sampleRate*.07),tail=Math.round(sampleRate*(terminal?.28:.15));
  let first=0,last=source.length-1;while(first<last&&Math.abs(source[first])<threshold)first++;
  while(last>first&&Math.abs(source[last])<threshold)last--;
  const start=Math.max(0,first-lead),end=Math.min(source.length,last+1+tail);
  const audio=source.slice(start,end),gain=peak>.94?.94/peak:1;
  const fade=Math.min(Math.round(sampleRate*.006),Math.floor(audio.length/2));
  for(let i=0;i<audio.length;i++){
    let envelope=1;if(i<fade)envelope=i/fade;else if(i>=audio.length-fade)envelope=(audio.length-1-i)/fade;
    audio[i]*=gain*envelope;
  }
  return audio;
}
