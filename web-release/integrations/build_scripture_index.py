"""Build a small, edition-preserving index from the verified Bible Data book files.
No user input or account data enters the scripture index.
NTB-BR section headings supply structural boundaries only; the exact text comes from BLIVRE.
"""
from pathlib import Path
import hashlib, json

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "public/bible/almeida-livre"
NTB = ROOT / "public/bible/ntb-br"
OUT = ROOT / "lib/spiritual"

def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

def build():
    metadata = json.loads((SOURCE / "metadata.json").read_text())
    assert metadata["sourceVerified"] is True and metadata["license"] == "cc-by"
    edition = json.loads((NTB / "edition.json").read_text())
    names = [b["name"] for b in edition["books"]]
    codes = [b["code"] for b in edition["books"]]
    books = sorted((json.loads(p.read_text()) for p in SOURCE.glob("*.json") if p.name != "metadata.json"), key=lambda b:b["bookId"])
    assert [b["bookId"] for b in books] == list(range(1,67))
    corpus, structure, canon = {}, {}, []
    for book, name, code in zip(books,names,codes):
        ntb=json.loads((NTB/(code+".json")).read_text())
        sections={c["numero"]:c["versiculos"] for c in ntb["capitulos"]}
        canon.append({"name":name,"osis":book["book"],"ntb":code,"english":book["englishName"],"chapters":len(book["chapters"])})
        for chapter in book["chapters"]:
            cn=chapter["chapter"]; label=f"{name} {cn}"
            verses={str(v["number"]):v["text"] for v in chapter["verses"]}
            assert len(verses)==len(chapter["verses"]) and all(v.strip() for v in verses.values())
            corpus[label]=verses
            # Only use editorial headings as boundary hints, never as scripture words.
            boundaries=[];last=""
            for v in sections.get(cn,[]):
                title=v.get("titulo") or v.get("subtitulo")
                if title and title != last and str(v["numero"]) in verses:
                    boundaries.append(v["numero"]);last=title
            structure[label]=sorted(set([min(map(int,verses)),*boundaries]))
    assert (len(canon),len(corpus),sum(map(len,corpus.values()))) == (66,1189,31102)
    dump(OUT/"bible-blivre.json",corpus)
    dump(OUT/"canon.json",canon)
    dump(OUT/"pericopes.json",structure)
    print("Books:",len(canon),"chapters:",len(corpus),"verses:",sum(map(len,corpus.values())),"boundaries:",sum(map(len,structure.values())))
if __name__ == "__main__":
    build()
