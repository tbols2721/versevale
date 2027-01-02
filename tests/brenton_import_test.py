"""Offline synthetic plus optional exact public archive acceptance."""
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import brenton_import as br

def fixture(contents):
    return ("<usfx><languageCode>grc</languageCode>" + "".join(
        f'<book id="{book}">{contents if book=="GEN" else ""}</book>' for book in br.BOOKS
    )+"</usfx>").encode()

def parsed(contents,rows=2):
    return br.native_corpus(br.parse_xml(fixture(contents)),{"id":"fixture","language":"grc","rows":rows})

class Synthetic(unittest.TestCase):
    def test_numbered_subverse_and_note(self):
        result=parsed('<c id="1"/><d><v id="1" bcv="GEN.1.1"/>Heading</d><p> body <f caller="+"><fr>1:1</fr><ft>note</ft></f><ve/><v id="1a" bcv="GEN.1.1"/>extra<ve/></p>')
        a,b=result["rows"]
        self.assertEqual((a["nativeId"],b["nativeId"]),("GEN.1.1","GEN.1.1a"))
        self.assertEqual(a["sourceBcv"],b["sourceBcv"])
        self.assertEqual(a["markerStartsIn"],"title")
        self.assertEqual(a["segments"][0]["path"][-1],"d")
        self.assertEqual(a["segments"][1]["path"][-1],"p")
        f=next(x for x in a["segments"] if "ft" in x["tags"])
        self.assertEqual(next(x for x in f["frames"] if x["tag"]=="f")["attributes"],{"caller":"+"})
        self.assertEqual(f["text"],"note")
        self.assertEqual(br.compare(result,result)["semanticAlignment"],"not-asserted")
    def test_malformed_verse_markers(self):
        for fragment in [
            '<c id="1"/><v id="1" bcv="GEN.1.1"/>x<ve/><v id="1" bcv="GEN.1.1"/>y<ve/>',
            '<c id="1"/><v id="1" bcv="GEN.2.1"/>x<ve/>',
            '<c id="1"/><ve/>',
            '<c id="1"/><v id="1" bcv="GEN.1.1"/>x',
            '<c id="1"/><v id="1" bcv="GEN.1.1"><p>hidden</p></v><ve/>',
        ]:
            with self.subTest(fragment=fragment), self.assertRaises(ValueError):
                parsed(fragment)
    def test_forbidden_xml(self):
        for data in [b'<!DOCTYPE usfx [<!ENTITY e "evil">]><usfx>&e;</usfx>',b'<usfx><script/></usfx>',b'<usfx>'+b'<p>'*13+b'</p>'*13+b'</usfx>']:
            with self.assertRaises(ValueError):
                br.parse_xml(data)
    def test_wrong_source_pin(self):
        with tempfile.TemporaryDirectory() as root:
            s=json.loads(br.LOCK.read_text())["sources"][0]
            (Path(root)/(s["id"]+"_usfx.zip")).write_bytes(b"not actual source")
            with self.assertRaisesRegex(ValueError,"pin mismatch"):
                br.intake(root,s)

@unittest.skipUnless(os.environ.get("BRENTON_SOURCE_DIR"),"Explicit local pinned archive directory required")
class Actual(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.g,cls.e=[br.intake(Path(os.environ["BRENTON_SOURCE_DIR"]),s) for s in json.loads(br.LOCK.read_text())["sources"]]
    def test_exact_counts_and_differences(self):
        a=br.compare(self.g,self.e)
        self.assertEqual((len(self.g["rows"]),len(self.e["rows"]),a["sharedCoordinateCount"]),(28597,28616,28595))
        self.assertEqual(a["greekOnly"],["SIR.7.17a","SIR.7.17b"])
        self.assertEqual(a["englishOnly"],[f"1SA.17.{i}" for i in range(12,32)]+["PRO.30.1"])
        for data in (self.g,self.e):
            self.assertEqual(data["counts"]["PSA"]["chapters"],151)
            self.assertEqual(data["counts"]["EZR"]["chapters"],23)
            self.assertTrue(all(b in data["counts"] for b in ("ESG","DAG","SUS","BEL","1ES","MAN","3MA","4MA")))
            self.assertEqual(len({r["nativeId"] for r in data["rows"]}),len(data["rows"]))
        self.assertEqual([r["nativeId"] for r in self.g["rows"] if not r["hasText"]],[])
        self.assertEqual([r["nativeId"] for r in self.e["rows"] if not r["hasText"]],["PRO.30.1"])
        row=next(r for r in self.e["rows"] if r["nativeId"]=="1SA.17.11")
        self.assertIn("Alexandrine codex","".join(s["text"] for s in row["segments"] if "f" in s["tags"]))
    def test_isaiah_clause_boundary_and_psalm_title(self):
        for d,term,inverse in [(self.g,"ἐμπλήσει αὐτὸν",True),(self.e,"shall fill him",False)]:
            rows={r["nativeId"]:r for r in d["rows"]}
            text=lambda id:"".join(s["text"] for s in rows[id]["segments"])
            self.assertEqual(term in text("ISA.11.3"),inverse)
            self.assertEqual(term in text("ISA.11.2"),not inverse)
            if inverse:
                self.assertIn("γνώσεως καὶ εὐσεβείας",text("ISA.11.2"))
                self.assertNotIn("γνώσεως καὶ εὐσεβείας",text("ISA.11.3"))
            self.assertEqual(rows["PSA.151.1"]["markerStartsIn"],"title")
            self.assertNotEqual(rows["PSA.151.1"]["segments"][0]["path"],rows["PSA.151.1"]["segments"][-1]["path"])
            self.assertEqual(rows["GEN.31.50a"]["sourceBcv"],"GEN.31.50")
    def test_english_paratext_not_scripture(self):
        vp=[s for s in self.e["outside"] if "vp" in s["tags"]]
        self.assertEqual(len(vp),73)
        self.assertTrue(all(s["book"]=="BAK" for s in vp))
        self.assertTrue(all(self.e["counts"][b]["rows"]==0 for b in br.PARATEXT))
        self.assertTrue(any("add" in s["tags"] for r in self.e["rows"] for s in r["segments"]))
        self.assertTrue(any("f" in s["tags"] for r in self.e["rows"] for s in r["segments"]))

if __name__=="__main__":
    unittest.main()
