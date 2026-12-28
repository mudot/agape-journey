"""Normalize optional Bible Data / Bible JSON/XML datasets for edition review.
Never overwrites the live Almeida corpus. Only import a separately verified edition.
"""
import argparse
import json
from pathlib import Path
import xml.etree.ElementTree as ET

def normalize(data, book_name):
    # Bible Data's edition wrapper uses OSIS identifiers and explicit chapter numbers.
    if isinstance(data, dict) and isinstance(data.get("books"), list):
        return normalize(data["books"], "")
    if isinstance(data, dict) and isinstance(data.get("book"), str) and isinstance(data.get("chapters"), list):
        book_name=book_name or data.get("englishName") or data["book"]
    if isinstance(data, list) and data and isinstance(data[0], dict):
        out = {}
        for book in data:
            current=normalize(book, book.get("name", ""))
            if out.keys() & current.keys():raise ValueError("Duplicate chapter.")
            out.update(current)
        return out
    if not isinstance(data, dict) or not isinstance(data.get("chapters"), list):
        raise ValueError("Unrecognized Bible book schema; supply a single book or list of books.")
    name = book_name or data.get("name") or data.get("book")
    if not isinstance(name, str) or not name.strip():
        raise ValueError("Book name must be provided explicitly.")
    out = {}
    for i, chapter in enumerate(data["chapters"], 1):
        if isinstance(chapter, list):
            num, verses = i, {str(j): v for j, v in enumerate(chapter, 1)}
        else:
            num = chapter.get("chapter", chapter.get("number", i))
            verses = {str(v.get("verse", v.get("number", j))): v["text"] for j, v in enumerate(chapter["verses"], 1)}
        if not all(k.isdigit() and isinstance(v, str) and v.strip() for k, v in verses.items()):
            raise ValueError("Invalid verse data.")
        out[f"{name} {num}"] = verses
    return out

def xml_book(path, name):
    root = ET.parse(path).getroot()
    # thiagobodruk/bible uses b/c/v and n attributes. Keep explicit numbers.
    books=root.findall("b") if root.tag=="bible" else [root] if root.tag=="b" else []
    if books:
        out={}
        for b in books:
            label=name or b.get("n") or b.get("id")
            if not label:raise ValueError("Book name missing.")
            for i,c in enumerate(b.findall("c"),1):
                key=f"{label} {c.get('n', str(i))}"
                if key in out:raise ValueError("Duplicate chapter.")
                out[key]={str(v.get("n",str(j))):"".join(v.itertext()) for j,v in enumerate(c.findall("v"),1)}
        return out
    if not name:raise ValueError("Provide --book with a canonical name for XML.")
    chapters=root.findall(".//chapter")
    if not chapters:raise ValueError("Unsupported XML schema.")
    return {f"{name} {c.get('number', c.get('id', str(i)))}":
            {str(v.get("number",v.get("id",str(j)))):"".join(v.itertext()) for j,v in enumerate(c.findall("verse"),1)}
            for i,c in enumerate(chapters,1)}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("input", type=Path)
    ap.add_argument("output", type=Path)
    ap.add_argument("--book", default="")
    ap.add_argument("--edition", required=True)
    ap.add_argument("--license", required=True)
    ap.add_argument("--source", required=True)
    ap.add_argument("--confirmed-rights", action="store_true")
    args=ap.parse_args()
    if not args.confirmed_rights:
        ap.error("Review and confirm the individual edition's license before importing.")
    if args.output.name in {"bible-arc1911.json","bible-blivre.json"} or args.output.exists():
        ap.error("Output must be a new candidate, not the production Bible corpus.")
    data = xml_book(args.input,args.book) if args.input.suffix.lower()==".xml" else normalize(json.loads(args.input.read_text(encoding="utf8")),args.book)
    if not data or any(not v or not all(k.isdigit() and int(k)>0 and isinstance(t,str) and t.strip() for k,t in v.items()) for v in data.values()):
        ap.error("No valid passages.")
    args.output.write_text(json.dumps({"edition":args.edition,"license":args.license,"source":args.source,"chapters":data},ensure_ascii=False,indent=2),encoding="utf8")
if __name__=="__main__":
    main()
