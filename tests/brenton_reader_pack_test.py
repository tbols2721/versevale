import os,sys,json,gzip,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from brenton_reader_pack import project,segment,IDS
from brenton_import import BOOKS,LOCK,intake
class ReaderProjection(unittest.TestCase):
 def test_segment_preserves_exact_text_tags_and_note_frames(self):
  s={"tags":["f","ft"],"path":["book","d","f","ft"],"frames":[{"tag":"f","ordinal":17}],"text":" ἄλφα\n"}
  self.assertEqual(segment(s),["f.ft",1,17," ἄλφα\n"])
 @unittest.skipUnless(os.environ.get("BRENTON_SOURCE_DIR"),"exact authorized source archives not supplied")
 def test_all_source_segments_and_native_markers_match_generated_assets(self):
  root=Path(os.environ["BRENTON_SOURCE_DIR"])
  manifest,files=project(root)
  for name,value in files.items():self.assertEqual((ROOT/name).read_bytes(),value,name)
  lock=json.loads(LOCK.read_text())
  for source in lock["sources"]:
   imported=intake(root,source);actual=[]
   for code in BOOKS:
    data=json.loads(gzip.decompress(files[f"public/text/lxx-{IDS[source['id']]}-{code}.gz"]))
    for c,rows in data["chapters"]:actual.extend(rows)
   expected=[[r["nativeId"],r["sourceBcv"],r["ordinal"],int(r["markerStartsIn"]=="title"),int(r["hasText"]),[segment(s) for s in r["segments"]]] for r in imported["rows"]]
   self.assertEqual(actual,expected)
if __name__=="__main__":unittest.main()
