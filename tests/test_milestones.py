from pathlib import Path
import tempfile
import unittest
import json
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import milestones as m


class Milestones(unittest.TestCase):
    def test_published(self):
        idx=m.check()
        latest=json.loads((m.OUT/idx['editions'][-1]['file']).read_text())
        port=latest['projects']['contrecoeur']
        self.assertEqual(port['registry']['id'],'80116')
        self.assertIn(['2026-04-09','construction'],[r[:2] for r in port['events']])
        self.assertEqual(latest['projects']['lng-canada']['registry']['id'],'80038')
        self.assertIn('Phase 2',latest['projects']['lng-canada']['scope'])
        self.assertTrue(all(url.startswith('https://') for _,_,url in latest['news']))

    def test_archive_and_revision(self):
        with tempfile.TemporaryDirectory()as d:
            out=Path(d)
            a={'projects':{'new':{'name':'Example','events':[],'review':True}},'news':[]}
            m.archive(out,a,'2026-01-02T00:00:00Z',{'default':'new'})
            m.archive(out,a,'2026-01-03T00:00:00Z',{'default':'new'})
            self.assertEqual(len(m.check(out)['editions']),1)
            a['projects']['new']['name']='Revised'
            m.archive(out,a,'2026-02-01T00:00:00Z',{'default':'new'})
            versions=m.check(out)['editions']
            self.assertEqual(len(versions),2)
            file=out/versions[0]['file']
            self.assertEqual(json.loads(file.read_text())['projects']['new']['name'],'Example')
            file.write_text('{}')
            with self.assertRaises(ValueError):m.check(out)

    def test_unknown_profile_and_ambiguous_steps(self):
        self.assertTrue(m.events({},None,{}, {})['review'])
        with self.assertRaises(ValueError):m.validate({'events':[['2025-11-31','investment','Event','https://example.org']]})
        with self.assertRaises(ValueError):m.validate({'events':[['2026','rumour','Event','https://example.org']]})
        rules={'verified':'2026-10-12','referral':'2026-01-11','events':[]}
        row=m.events({'fingerprint':'first','source':'https://example.com'},rules,{}, {})
        revised=m.events({'fingerprint':'changed','source':'https://example.com'},rules,{}, row)
        self.assertTrue(revised['review'])
        self.assertEqual(row['events'],revised['events'])
