import sys
from pathlib import Path
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from demand_example import BASE, ROUTE, render, select_example


class DemandExampleTests(unittest.TestCase):
    def test_same_receipt_for_all_hours_and_measure(self):
        data = {'receipts':[], 'observations':{}}
        for day, count, issued in [('2025-08-03',2,'a'),('2025-08-02',24,'b'),('2025-08-02',24,'c')]:
            items=[{'delivery_date':day,'delivery_hour':hour,'target':f'{day}-{hour}','value':20} for hour in range(1,count+1)]
            receipt=dict(entity='ontario',measurement='average-demand',units='MW',issued_at=issued,captured_at=issued,items=items)
            data['receipts'].append(receipt)
            data['observations'].update({'ontario|'+p['target']:{'value':0} for p in items})
        day, receipt, pairs=select_example(data)
        self.assertEqual((day, receipt['issued_at'], len(pairs)), ('2025-08-02','c',24))
        self.assertEqual(pairs[0][1]['value'],0)

    def test_result_directory_and_sitemap_match_published_hours(self):
        with TemporaryDirectory() as temp:
            output = Path(temp)
            p = {"delivery_date":"2026-11-28","delivery_hour":1,"target":"2026-11-28T05:00:00Z","value":25}
            receipt = dict(entity="ontario", measurement="average-demand", units="MW", issued_at="2026-11-27T00:00:00Z",
                           captured_at="2026-11-27T01:00:00Z", file="archive/forecast.gz", provenance="prospective",
                           source_url="https://example.org/forecast", items=[p])
            data = {"receipts":[receipt],"observations":{"ontario|"+p["target"]:{"value":20,"file":"archive/observation.gz"}}}
            render(output, data)
            directory = (output / "results/index.html").read_text()
            self.assertIn("2026-11-28",directory)
            self.assertIn("5.0 MW",directory)
            self.assertIn(f'rel="canonical" href="{BASE}results/"',directory)
            self.assertIn(ROUTE.removeprefix("results/"),directory)
            self.assertEqual([element.text for element in ET.parse(output/"sitemap.xml").findall("./{*}url/{*}loc")],
                             [BASE,BASE+"results/",BASE+ROUTE])
