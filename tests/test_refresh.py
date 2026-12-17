from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from refresh_data import CONFIG, clean_layer, parse_notices, read_data, refresh, validate


def panel(region, label='Notice', deadline='January 10, 2027'):
    return f"""<section id="panel-{region}"><a href="/050/evaluations/proj/12345?culture=en-CA">Dune - 12345</a>
    <a href="/050/evaluations/document/60001?culture=en-CA">{label}</a>
    <div>(Ends on\n{deadline})</div></section>"""


def example():
    return ('<a data-target="panel-777">All<span>1</span></a><a data-target="panel-3">Nova Scotia<span>1</span></a>'
            +panel('777')+panel('3'))


class RefreshChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.meta,cls.raw=read_data()

    def test_production(self):
        validate(self.meta,self.raw)
        self.assertEqual(len(self.meta['sources']),len(CONFIG['layers'])*2+1)

    def test_notice_region_and_link_agreement(self):
        row=parse_notices(example())[0]
        self.assertEqual((row['id'],row['end'],row['region']),('12345','2027-01-10',['NS']))
        for broken in [example().replace('Dune - 12345','Dune - 90909'),
                       example().replace('January 10','January 15',1),
                       example().replace('All<span>1','All<span>2'),example().replace('60001','60008',1),
                       example().replace('Ends on','Nothing here'),'<html>Access denied</html>']:
            with self.assertRaises(ValueError):
                parse_notices(broken)

    def test_arcgis_duplicate_changed_id_and_truncation(self):
        layer={'minimum':1,'status':'Completed'}
        payload={'features':[{'attributes':{'OBJECTID':9}}]}
        for ids in [[9,9],[8],[]]:
            with self.assertRaisesRegex(ValueError,'partial'):
                list(clean_layer(layer,{'objectIds':ids},payload))
        with self.assertRaisesRegex(ValueError,'limit'):
            list(clean_layer(layer,{'objectIds':[9]},dict(payload,exceededTransferLimit=True)))

    def test_history_comparison_uses_registry_id_and_fails_closed(self):
        rows=json.loads(self.raw)
        rows.reverse()
        def check():
            raw=json.dumps(rows).encode()
            validate(dict(self.meta,sha256=sha256(raw).hexdigest()),raw,(self.meta,self.raw))
        check()
        item=next(p for p in rows if p['updated']>p['start'])
        item['updated']=item['start']
        with self.assertRaisesRegex(ValueError,'regressed'):
            check()
        rows[0]['id']=rows[1]['id']
        with self.assertRaisesRegex(ValueError,'duplicate Registry'):
            check()

    def test_existing_files_survive_failed_collection(self):
        with TemporaryDirectory() as temp:
            path=Path(temp)
            (path/'index.json').write_text(json.dumps(self.meta))
            (path/'projects.json').write_bytes(self.raw)
            with self.assertRaises(ValueError):
                refresh(path,lambda url:b'Bad gateway')
            self.assertEqual(read_data(path),(self.meta,self.raw))

    def test_missing_required_locations_or_corrupt_files_block_build(self):
        with self.assertRaisesRegex(ValueError,'digest'):
            validate(self.meta,self.raw+b' ')
        with patch.dict(CONFIG,maximum_missing_location_fraction=-1):
            with self.assertRaisesRegex(ValueError,'Location'):
                validate(self.meta,self.raw)


if __name__=='__main__':
    unittest.main()
