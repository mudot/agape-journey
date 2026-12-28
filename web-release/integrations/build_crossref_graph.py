"""Compile the separately CC BY-SA 4.0 cross-reference dataset into a compact
verse-neighborhood index for Workers. Inputs can be upstream book JSON or the
equivalent grouped JSON produced by a bounded GitHub import. No Bible text is
copied from the source; only cross-reference identifiers and support counts.
"""
import argparse,collections,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument("directory",type=Path)
args=parser.parse_args()
canon=json.loads((ROOT/"lib/spiritual/canon.json").read_text())
bible=json.loads((ROOT/"lib/spiritual/bible-blivre.json").read_text())
codes={b["ntb"]:b["name"] for b in canon}
for alias,code in {"SOS":"SNG","EZE":"EZK","JOE":"JOL","NAH":"NAM","MAR":"MRK","JOH":"JHN","JAM":"JAS","1JO":"1JN","2JO":"2JN","3JO":"3JN","JDE":"JUD"}.items():
    codes[alias]=codes[code]
chapters=list(bible); index={c:i for i,c in enumerate(chapters)}
def chapter(key):
    c,n=key.split()
    return f"{codes.get(c,'?')} {int(n)}"
def raw_groups(rows):
    groups=collections.defaultdict(lambda:collections.defaultdict(lambda:[0,collections.Counter()]))
    for row in rows:
        m=re.fullmatch(r"([A-Z0-9]+) (\d+) (\d+)",row["v"])
        if not m:continue
        c,ch,v=m.groups(); key=f"{c} {int(ch)} {(int(v)-1)//8*8+1}"
        seen=set()
        for ref in row["r"]:
            dest=re.fullmatch(r"([A-Z0-9]+) (\d+) (\d+)",ref)
            if not dest:continue
            b,n,t=dest.groups(); target=f"{b} {n}"
            if target==f"{c} {ch}":continue
            s=groups[key][target]
            if target not in seen:s[0]+=1;seen.add(target)
            s[1][int(t)]+=1
    return {k:[[target, sorted(stats[1],key=lambda v:(-stats[1][v],v))[0],stats[0]]
              for target,stats in sorted(m.items(),key=lambda x:-(x[1][0]+(.4 if x[0].split()[0]!=k.split()[0] else 0)))[:12]]
            for k,m in groups.items()}
out={};sources=[];rows=0;raw=0
for f in sorted(args.directory.glob("*.json")):
    data=json.loads(f.read_text())
    if isinstance(data,list):
        groups=raw_groups(data);rows+=len(data);raw+=sum(len(r["r"]) for r in data)
    else:
        groups=data["groups"];rows+=data["rows"];raw+=data["raw"];sources.append({"file":data["file"],"sha":data["sha"]})
    for key,targets in groups.items():
        c,n,v=key.split(); source=chapter(f"{c} {n}");start=int(v)
        if source not in bible or not any(str(i) in bible[source] for i in range(start,start+8)):continue
        selected=[]
        for k,verse,score in targets:
            dest=chapter(k)
            if dest not in bible or str(verse) not in bible[dest] or dest==source:continue
            selected.append([index[dest],verse,score])
            if len(selected)>=8:break
        if selected:out.setdefault(str(index[source]),{})[str(start)]=selected
result={"schema":1,"license":"CC BY-SA 4.0","chapters":chapters,"groups":out}
target=ROOT/"lib/spiritual/crossref-graph.json"
target.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":"))+"\n")
edges=sum(len(v) for g in out.values() for v in g.values())
meta={"title":"Ágape Journey compact cross-reference index","source":"https://github.com/calebmpeterson/bible-cross-reference-json","originalSource":"https://github.com/robertrouse/theographic-bible-metadata","license":"CC BY-SA 4.0","licenseUrl":"https://creativecommons.org/licenses/by-sa/4.0/","changes":"Validated against BLIVRE verse identifiers; grouped source verses into neighborhoods of eight; ranked targets by support; selected up to eight target chapters per neighborhood; compact numeric chapter indexes. No translation text included.","sourceVerses":rows,"sourceReferencesProcessed":raw,"indexedChapters":len(out),"neighborhoods":sum(map(len,out.values())),"indexedConnections":edges,"sourceFiles":sources}
(ROOT/"lib/spiritual/crossref-graph.SOURCES.json").write_text(json.dumps(meta,ensure_ascii=False,indent=2)+"\n")
print(json.dumps({k:v for k,v in meta.items() if isinstance(v,int)}))
