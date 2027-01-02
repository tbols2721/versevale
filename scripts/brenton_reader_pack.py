#!/usr/bin/env python3
"""Deterministic reader projection of the pinned Brenton USFX intake."""
import argparse
import gzip
import io
import json
import os
from pathlib import Path
import stat
import zipfile
from brenton_import import BOOKS, LOCK, intake, need, sha, bounded_read, parse_xml

ROOT=Path(__file__).resolve().parents[1]
IDS={"grcbrent":"grcbrent","eng-Brenton":"eng-brenton"}

def json_bytes(value):
    return (json.dumps(value,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n").encode("utf-8")

def compressed(raw):
    out=io.BytesIO()
    with gzip.GzipFile(filename="",mode="wb",fileobj=out,compresslevel=9,mtime=0) as f:
        f.write(raw)
    return out.getvalue()

def segment(s):
    # Complete decoded source text; no normalization or whitespace rewriting.
    # Separate title segments and note/cross-reference frame groups.
    frame=next((x["ordinal"] for x in s["frames"] if x["tag"] in ("f","x")),0)
    return [".".join(s["tags"]),int("d" in s["path"]),frame,s["text"]]

def project(source_dir):
    lock=json.loads(LOCK.read_text(encoding="utf-8"))
    files={}
    manifest={"schema":1,"editions":[]}
    for source in lock["sources"]:
        imported=intake(source_dir,source)
        edition=IDS[source["id"]]
        # Preserve chapter markers even when the source has no verse markers
        # (Greek Proverbs 30); never manufacture a verse to fill the gap.
        archive=bounded_read(source_dir,source["id"]+"_usfx.zip")
        need(sha(archive)==source["sha256"],"chapter shape archive pin")
        with zipfile.ZipFile(io.BytesIO(archive)) as z:
            raw_xml=z.read(source["id"]+"_usfx.xml")
        need(sha(raw_xml)==source["xmlSha256"],"chapter shape XML pin")
        chapter_order={b.get("id"):[x.get("id") for x in b.iter("c")] for b in parse_xml(raw_xml).findall("book") if b.get("id") in BOOKS}
        record={"id":edition,"sourceId":source["id"],"language":source["language"],"title":source["title"],"publisherEditionYear":source["publisherEditionYear"],"sourceRevision":source["sourceRevision"],"rights":source["rights"],"rightsUrl":source["rightsUrl"],"sourceUrl":source["sourceUrl"],"archiveSha256":source["sha256"],"books":[]}
        for code in BOOKS:
            chapters={c:[] for c in chapter_order[code]}
            for r in imported["rows"]:
                b,c,v=r["nativeId"].split(".")
                if b!=code:continue
                chapters[c].append([r["nativeId"],r["sourceBcv"],r["ordinal"],int(r["markerStartsIn"]=="title"),int(r["hasText"]),[segment(s) for s in r["segments"]]])
            # Source nonverse text inside each scripture group, including
            # heading/title metadata; no paratext groups are added to Scripture.
            outside=[[s["chapter"],s["afterOrdinal"],".".join(s["path"]),segment(s)] for s in imported["outside"] if s["book"]==code]
            raw=json_bytes({"schema":1,"edition":edition,"book":code,"chapters":[[c,rows] for c,rows in chapters.items()],"outside":outside})
            packed=compressed(raw)
            name=f"public/text/lxx-{edition}-{code}.gz"
            need(len(raw)<=2*1024*1024 and len(packed)<=1024*1024,"reader shard bound")
            files[name]=packed
            header=next((s["text"].strip() for s in imported["outside"] if s["book"]==code and s["path"][-1]=="h" and s["text"].strip()),None)
            if not header:header=next(s["text"].strip() for s in imported["outside"] if s["book"]==code and s["path"][-1]=="toc" and s["text"].strip())
            entry={"code":code,"name":header,"rawBytes":len(raw),"rawSha256":sha(raw),"gzipBytes":len(packed),"gzipSha256":sha(packed),"chapters":[[c,",".join(r[0].rsplit(".",1)[1] for r in rows)] for c,rows in chapters.items()],"rows":sum(map(len,chapters.values())),"textRows":sum(r[4] for rows in chapters.values() for r in rows)}
            need(entry["rows"]==imported["counts"][code]["rows"] and len(entry["chapters"])==imported["counts"][code]["chapters"],"reader chapter/row count")
            record["books"].append(entry)
        manifest["editions"].append(record)
    files["src/lxxManifest.json"]=json_bytes(manifest)
    return manifest,files

def safe_target(name):
    base=ROOT.resolve()
    target=base/name
    # Explicit fixed generated paths only; reject linked ancestors or targets.
    current=base
    for part in Path(name).parts[:-1]:
        current/=part
        info=current.lstat()
        need(stat.S_ISDIR(info.st_mode) and not current.is_symlink(),"unsafe asset directory")
    if target.exists() or target.is_symlink():
        info=target.lstat()
        need(stat.S_ISREG(info.st_mode) and info.st_nlink==1,"unsafe asset target")
    return target

def write_atomic(target,data):
    temp=target.with_name(target.name+".tmp-brenton")
    fd=os.open(temp,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o644)
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(data)
        os.replace(temp,target)
    finally:
        if temp.exists():temp.unlink()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source_dir",type=Path)
    p.add_argument("--mode",choices=("measure","check","write"),default="measure")
    args=p.parse_args()
    manifest,files=project(args.source_dir)
    if args.mode!="measure":
        targets={name:safe_target(name) for name in files}
        known=set(files)
        extras={p.relative_to(ROOT).as_posix() for p in (ROOT/"public/text").glob("lxx-*.gz")}-known
        need(not extras,"unexpected LXX asset")
        for name,data in files.items():
            if args.mode=="check":need(targets[name].read_bytes()==data,"reader asset mismatch")
            else:write_atomic(targets[name],data)
    for e in manifest["editions"]:
        books=e["books"]
        print(json.dumps({"edition":e["id"],"groups":len(books),"chapters":sum(len(b["chapters"]) for b in books),"rows":sum(b["rows"] for b in books),"textRows":sum(b["textRows"] for b in books),"rawBytes":sum(b["rawBytes"] for b in books),"gzipBytes":sum(b["gzipBytes"] for b in books)},sort_keys=True))
    print("manifestBytes",len(files["src/lxxManifest.json"]),"totalGzipBytes",sum(len(v) for n,v in files.items() if n.endswith(".gz")))
if __name__=="__main__":main()
