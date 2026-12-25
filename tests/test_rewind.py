import gzip
import json
from pathlib import Path
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'scripts'))
from rewind import delivery_key, timelines


def make(receipt_id, issued, saved, value, *, forecast=True):
    r = dict(entity='ontario', units='MW', measurement='average-demand',
             captured_at='2026-06-01T'+saved+':00Z', id=receipt_id, file='archive/'+receipt_id+'.gz',
             kind='forecast' if forecast else 'observation',
             provenance='prospective' if forecast else 'observed',
             source_sha256='a'*64,source_url='https://example.org/forecast',
             items=[dict(target='2026-06-01T13:00:00Z',value=value)])
    if forecast:
        r['issued_at']='2026-06-01T'+issued+':00Z'
    return r


class RewindTests(unittest.TestCase):
    def setUp(self):
        self.first=make('one','04:00','04:01',9000)
        self.last=make('two','12:00','12:30',9050)
        self.report=make('report',None,'14:15',9000,forecast=False)

    def test_fixed_est_and_cross_year(self):
        self.assertEqual(delivery_key('2026-01-01T04:00:00Z'),'2025-12-31-23')
        self.assertEqual(delivery_key('2026-07-01T04:00:00Z'),'2026-06-30-23')

    def test_distinct_pre_delivery_issues_and_first_saved_report_only(self):
        revised=make('revision',None,'15:00',9100,forecast=False)
        early=make('incomplete',None,'13:59',9600,forecast=False)
        dup=make('repeated','04:00','04:15',9000)
        retro=dict(self.first,provenance='published_archive',id='retro')
        other=dict(self.first,measurement='peak-demand',id='peak')
        self.assertFalse(timelines([self.first,dup,self.report,retro,other]))
        self.assertFalse(timelines([self.first,self.last,early]))
        out=timelines([revised,self.last,early,dup,self.report,self.first,retro,other])['2026-06']
        entry=out['hours']['2026-06-01-08']
        self.assertEqual(entry['observed'],9000)
        self.assertEqual(entry['forecasts'],[['one',9000],['two',9050]])
        self.assertEqual(set(out['receipts']),{'one','two','report'})

    def test_conflicting_versions_and_late_forecasts_fail(self):
        with self.assertRaisesRegex(ValueError,'Conflicting'):
            timelines([self.first,make('bad','04:00','06:10',9444)])
        with self.assertRaisesRegex(ValueError,'Non-prospective'):
            timelines([make('bad','12:00','13:01',9444)])

    def test_late_night_evidence_files(self):
        ids=['bb8cf429c9ed1e3a0b4c','0cbb7a3cbf27abc950d1','94dee028cf334638abd7']
        rows=[]
        for uid in ids:
            path=next((ROOT/'archive/2026-12').glob('*-'+uid+'.json.gz'))
            row=json.loads(gzip.decompress(path.read_bytes()))
            rows.append(dict(row,file=str(path)))
        entry=timelines(rows)['2026-12']['hours']['2026-12-14-23']
        self.assertEqual(entry['observed'],16510)
        self.assertEqual([c[1] for c in entry['forecasts']],[16510,16388])
