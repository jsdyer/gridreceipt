"""Index each fixed EST hour across all saved, pre-delivery Ontario issues."""
from collections import defaultdict
from datetime import timedelta, timezone
import json
from common import date

EST = timezone(timedelta(hours=-5))


def delivery_key(target):
    return date(target).astimezone(EST).strftime('%Y-%m-%d-%H')


def timelines(receipts):
    """Reference immutable receipt files. A reported value is pinned to its first save."""
    issues = defaultdict(dict)
    reports = {}
    for record in sorted(receipts, key=lambda r: (r['captured_at'], r['id'])):
        if (record['entity'] != 'ontario' or record['measurement'] != 'average-demand'
                or record['units'] != 'MW'):
            continue
        saved = record['captured_at']
        for item in record['items']:
            target = item['target']
            if record['kind'] == 'observation':
                if target in issues and target not in reports and date(saved) >= date(target) + timedelta(hours=1):
                    reports[target] = (record, item['value'])
            elif record['provenance'] == 'prospective':
                issue = record['issued_at']
                if date(saved) >= date(target) or date(issue) >= date(target):
                    raise ValueError('Non-prospective forecast in rewind')
                # A second retrieval can contain fewer remaining delivery hours.
                # The same report issue should only appear once for each hour.
                previous = issues[target].setdefault(issue, (record, item['value']))
                if previous[1] != item['value']:
                    raise ValueError('Conflicting forecasts at one issue time')

    months = defaultdict(lambda: {'hours': {}, 'receipts': {}})
    for target, (report, observed) in sorted(reports.items()):
        ordered = list(issues[target].values())
        if len(ordered) < 2:
            continue
        key = delivery_key(target)
        month = months[key[:7]]
        for receipt, _ in [*ordered, (report, observed)]:
            month['receipts'][receipt['id']] = {
                k: receipt[k] for k in ('file', 'captured_at', 'issued_at', 'source_sha256', 'source_url')
                if k in receipt
            }
        month['hours'][key] = {
            'target': target, 'report': report['id'], 'observed': observed,
            'forecasts': [[r['id'], value] for r, value in ordered],
        }
    return months


def publish_rewind(receipts, stage):
    folder = stage / 'data' / 'rewind'
    folder.mkdir(parents=True, exist_ok=True)
    days = defaultdict(list)
    for month, payload in timelines(receipts).items():
        for key in payload['hours']:
            days[key[:10]].append(key[-2:])
        (folder / (month + '.json')).write_text(json.dumps(payload, separators=(',', ':')) + '\n')
    (folder / 'days.json').write_text(json.dumps(days, separators=(',', ':')) + '\n')
