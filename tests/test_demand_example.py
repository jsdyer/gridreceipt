import sys
from pathlib import Path
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from demand_example import select_example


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
