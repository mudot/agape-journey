"""Create BibleGraphRAG-compatible parsed records using its MIT-licensed upstream parser.
This export contains only licensed public scripture, never narratives or devotions.
"""
import argparse,json
from pathlib import Path
from vendor.biblegraphrag.parser import parse_text
ROOT=Path(__file__).resolve().parent.parent

def export(path: Path):
    corpus=json.loads((ROOT/"lib/spiritual/bible-blivre.json").read_text())
    raw="\n.\n".join(f"{text} -- {chapter}:{verse}" for chapter, verses in corpus.items() for verse,text in verses.items())
    records,warnings=parse_text(raw)
    if warnings or len(records)!=31102:
        raise ValueError(f"Unexpected parser output: {len(records)} records, {len(warnings)} warnings")
    path.parent.mkdir(parents=True,exist_ok=True)
    with path.open("x",encoding="utf-8") as f:
        json.dump(records,f,ensure_ascii=False,separators=(",",":"))
    print(f"{len(records)} records compatible with BibleGraphRAG.")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("output",type=Path);a=p.parse_args();export(a.output)
