#!/usr/bin/env python3
"""Pinned Brenton Greek/English USFX intake. Offline, source-native, no reader mapping."""
from __future__ import annotations
import argparse
from collections import Counter
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

from original_language_import import bounded_read

LOCK = Path(__file__).resolve().parents[1] / "docs/brenton-import/source-lock.json"
BOOKS = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR JOB PSA PRO ECC SNG ISA JER LAM EZK HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL TOB JDT ESG WIS SIR BAR LJE SUS BEL 1MA 2MA 1ES MAN 3MA 4MA DAG".split()
PARATEXT = "FRT INT BAK OTH XXA XXB XXC".split()
TAGS = set("usfx languageCode book id h toc p c v ve d s add f ft fqa fr xt sc x xo it vp tc tr table ref fl b".split())
MAX_XML = 9 * 1024 * 1024

def need(ok, why):
    if not ok:
        raise ValueError(why)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def parse_xml(raw):
    need(len(raw) <= MAX_XML, "XML size")
    text = raw.decode("utf-8-sig", errors="strict")
    need(not re.search(r"<!\s*(DOCTYPE|ENTITY)\b", text, re.I), "XML declaration refused")
    parser = ET.XMLPullParser(("start", "end"))
    root = None
    depth = count = 0
    for offset in range(0, len(text), 8192):
        parser.feed(text[offset:offset+8192])
        for event, node in parser.read_events():
            if event == "start":
                depth += 1
                count += 1
                if root is None:
                    root = node
                need(depth <= 12 and count <= 150000 and node.tag in TAGS, "XML shape limit")
                need(all(len(k)<128 and len(v)<4096 for k,v in node.attrib.items()), "XML attribute limit")
            else:
                depth -= 1
    parser.close()
    need(root is not None and depth == 0 and root.tag == "usfx", "XML root")
    need(all(len(s or "") <= 65536 for node in root.iter() for s in (node.text,node.tail)), "XML field limit")
    return root

def intake(root, source):
    name = source["id"]
    archive = bounded_read(root, name + "_usfx.zip")
    need(len(archive) == source["bytes"] and sha(archive) == source["sha256"], "archive pin mismatch")
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        entries = z.infolist()
        need(len(entries)==9 and len({x.orig_filename for x in entries})==9, "archive shape")
        need(all(x.orig_filename==x.filename and re.fullmatch(r"[A-Za-z0-9_.-]+",x.filename) and x.file_size<=MAX_XML and not x.is_dir() for x in entries), "archive member")
        need(sum(x.file_size for x in entries)<=10*1024*1024, "archive expanded size")
        def member(filename, digest):
            value = z.read(filename)
            need(sha(value)==digest, "member pin mismatch")
            return value
        raw = member(name+"_usfx.xml",source["xmlSha256"])
        meta = member(name+"metadata.xml",source["metadataSha256"])
        rights = member("copr.htm",source["rightsSha256"])
        need(b"<dateCompleted>1851</dateCompleted>" in meta and b"Public Domain" in rights, "edition rights metadata")
    return native_corpus(parse_xml(raw),source)

def native_corpus(root, source):
    need(root.findtext("languageCode")==source["language"], "native language")
    books = root.findall("book")
    expected = (PARATEXT[:2]+BOOKS+PARATEXT[2:]) if source["language"]=="eng" else BOOKS
    need([b.get("id") for b in books]==expected, "native book sequence")
    rows, outside, counts = [], [], {}
    for b in books:
        book=b.get("id")
        chapter=None
        active=None
        seen=set()
        chapters=[]
        book_rows=[]
        node_ordinal=0
        def emit(value, tags, path, frames):
            if not value or not value.strip():
                # Whitespace within verse can be semantically relevant at inline boundaries.
                if active is not None and value:
                    active["segments"].append({"tags":list(tags),"path":list(path),"frames":list(frames),"text":value})
                return
            if active is not None:
                active["segments"].append({"tags":list(tags),"path":list(path),"frames":list(frames),"text":value})
            else:
                outside.append({"book":book,"chapter":chapter,"afterOrdinal":len(book_rows),"path":list(path),"frames":list(frames),"tags":list(tags),"text":value})
        def walk(node,tags=(),path=(),frames=()):
            nonlocal chapter,active,node_ordinal
            node_ordinal+=1
            tag=node.tag
            path=path+(tag,)
            if tag=="c":
                need(active is None and not len(node) and not (node.text or "").strip() and re.fullmatch(r"[0-9]{1,3}", node.get("id","")), "chapter marker")
                chapter=node.get("id")
                need(chapter not in chapters,"duplicate chapter")
                chapters.append(chapter)
                return
            if tag=="v":
                verse=node.get("id","")
                bcv=node.get("bcv","")
                need(active is None and not len(node) and not (node.text or "").strip() and chapter is not None and re.fullmatch(r"[0-9]{1,3}[a-z]?",verse) and re.fullmatch(rf"{book}\.{chapter}\.[0-9]{{1,3}}[a-z]?",bcv), "verse marker")
                native=f"{book}.{chapter}.{verse}"
                need(native not in seen, "duplicate native verse")
                seen.add(native)
                active={"nativeId":native,"sourceBcv":bcv,"ordinal":len(book_rows)+1,"segments":[],"markerStartsIn":"title" if "d" in path else "verse"}
                return
            if tag=="ve":
                need(active is not None and not len(node) and not (node.text or "").strip(),"unpaired verse end")
                need(active["segments"],"empty native verse")
                active["hasText"]=any(s["text"].strip() and not set(s["tags"]) & {"f","x","vp"} for s in active["segments"])
                book_rows.append(active);active=None
                return
            nexttags=tags+((tag,) if tag in {"add","f","ft","fqa","fr","xt","sc","x","xo","it","vp","ref","fl","b"} else ())
            nextframes=frames+({"tag":tag,"ordinal":node_ordinal,"attributes":dict(node.attrib)},) if tag in {"p","d","s","f","x","table","tr","tc","add","it","sc","ref","vp"} else frames
            emit(node.text,nexttags,path,nextframes)
            for child in node:
                walk(child,nexttags,path,nextframes)
                emit(child.tail,nexttags,path,nextframes)
        walk(b)
        need(active is None,"unclosed verse")
        rows.extend(book_rows)
        counts[book]={"chapters":len(chapters),"rows":len(book_rows)}
    need(len(rows)==source["rows"], "native row count")
    return {"edition":source["id"], "language":source["language"],"rows":rows,"outside":outside,"counts":counts}

def compare(greek,english):
    def ids(data): return {r["nativeId"] for r in data["rows"]}
    g,e=ids(greek),ids(english)
    # Inventory of coordinate availability only. Matching native ID is not a semantic mapping.
    return {"greekOnly":sorted(g-e),"englishOnly":sorted(e-g),"sharedCoordinateCount":len(g&e),
            "semanticAlignment":"not-asserted"}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source_dir",type=Path)
    p.add_argument("--json",action="store_true",help="Write full separate native edition records to stdout (no files modified)")
    args=p.parse_args()
    try:
        lock=json.loads(LOCK.read_text(encoding="utf-8"))
        g,e=[intake(args.source_dir,s) for s in lock["sources"]]
        comparison=compare(g,e)
        output={"editions":[g,e],"comparison":comparison} if args.json else {"counts":{d["edition"]:d["counts"] for d in [g,e]},"comparison":comparison}
        print(json.dumps(output,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False))
    except (ValueError,OSError,ET.ParseError,zipfile.BadZipFile,KeyError) as exc:
        print("Brenton import rejected: "+type(exc).__name__,file=sys.stderr)
        return 1
    return 0

if __name__=="__main__":
    sys.exit(main())
