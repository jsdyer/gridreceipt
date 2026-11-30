"""A saved Ontario demand comparison computed from the dashboard's source receipts."""
from collections import defaultdict
from html import escape
from statistics import mean
from xml.etree import ElementTree as ET

BASE = "https://coolcode.ca/gridreceipt/"
ROUTE = "results/ontario-electricity-demand-forecast/"
GENERATION = "https://coolcode.ca/gridpulse/monthly-generation/ontario/"


def select_example(data):
    selected = None
    best = None
    for receipt in data["receipts"]:
        if (receipt.get("entity"),receipt.get("measurement"),receipt.get("units")) != ("ontario","average-demand","MW"):
            continue
        days = defaultdict(list)
        for point in receipt["items"]:
            observation = data["observations"].get("ontario|" + point["target"])
            if observation is None:
                continue
            days[point["delivery_date"]].append((point, observation))
        for day, rows in days.items():
            hours = {p["delivery_hour"] for p, _ in rows}
            if len(hours) != len(rows):
                raise ValueError("Repeated Ontario delivery hour")
            complete = hours == set(range(1,25))
            key = (complete, day, len(rows), receipt.get("issued_at") or receipt["captured_at"], receipt["captured_at"])
            if best is None or key > best:
                selected = (day, receipt, sorted(rows, key=lambda pair: pair[0]["delivery_hour"]))
                best = key
    return selected


def render_directory(output, entry=""):
    directory = output / "results"
    directory.mkdir(exist_ok=True)
    contents = entry or "<p>No captured forecast has a matching demand observation in the current dashboard.</p>"
    html = f"""<!doctype html><html lang="en-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Ontario electricity demand forecast results · Grid Receipt</title>
<meta name="description" content="Browse dated comparisons of IESO electricity demand forecasts and reported demand for Ontario delivery hours.">
<link rel="canonical" href="{BASE}results/"><link rel="stylesheet" href="../style.css"></head>
<body><header class="top"><a class="brand" href="https://coolcode.ca/">CoolCode.ca</a><nav><a href="../">Grid Receipt</a></nav></header>
<main><h1>Ontario electricity demand forecast results</h1><p>Read the hourly forecasts alongside the demand IESO reported for the same delivery day.</p>
{contents}<p><a href="../#explorer">Browse individual forecast receipts</a></p></main>
<footer><a href="https://coolcode.ca/report/?tool=gridreceipt">Report an issue</a></footer>
<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></body></html>"""
    (directory / "index.html").write_text(html)
    sitemap = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    urls = [BASE, BASE + "results/"]
    if entry:
        urls.append(BASE + ROUTE)
    for url in urls:
        ET.SubElement(ET.SubElement(sitemap, "url"), "loc").text = url
    ET.ElementTree(sitemap).write(output / "sitemap.xml", encoding="utf-8", xml_declaration=True)


def render(output, data):
    selected = select_example(data)
    if not selected:
        render_directory(output)
        return
    day, receipt, pairs = selected
    diffs = [p["value"] - obs["value"] for p,obs in pairs]
    mae = mean(abs(error) for error in diffs)
    rows = ''.join(f'<tr><th scope="row">{int(p["delivery_hour"]):02d}</th><td>{p["value"]:,.0f}</td>'
                   f'<td>{obs["value"]:,.0f}</td><td>{diff:+,.0f}</td></tr>'
                   for (p, obs), diff in zip(pairs,diffs))
    sources = {obs["file"] for _, obs in pairs}
    source_links = ' · '.join(f'<a href="../../{escape(path)}">Observation receipt {i}</a>' for i,path in enumerate(sorted(sources),1))
    archived = 'Archived issue retrieved after publication.' if receipt["provenance"] == "published_archive" else 'Forecast captured before the delivery hours shown.'
    issue = escape(receipt.get("issued_at") or receipt["captured_at"])
    html = f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ontario electricity demand forecast versus actual hourly demand · Grid Receipt</title>
<meta name="description" content="Compare an IESO demand forecast with reported Ontario electricity demand, hour by hour, including the delivery date, forecast issue and differences in megawatts.">
<link rel="canonical" href="{BASE+ROUTE}"><link rel="stylesheet" href="../../style.css"></head>
<body><header class="top"><a class="brand" href="https://coolcode.ca/">CoolCode.ca</a><nav><a href="../../">Grid Receipt</a> · <a href="../">Forecast results</a></nav></header><main>
<h1>Ontario electricity demand forecast versus reported demand</h1>
<p class="intro">On {day}, the forecast and reported hourly demand differed by <strong>{mae:,.1f} MW</strong> on average in absolute terms across {len(pairs)} matched hours.</p>
<p><small>No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></small></p>
<p>Forecast issued {issue} and saved {escape(receipt["captured_at"])}. {archived} The table uses hourly average demand in megawatts. A positive difference means the forecast exceeded the reported value.</p>
<div class="table-wrap"><table><caption>IESO Ontario delivery hours for {day}. Hour 1 begins at midnight EST (UTC−5).</caption>
<thead><tr><th scope="col">Delivery hour</th><th scope="col">Forecast (MW)</th><th scope="col">Reported (MW)</th><th scope="col">Forecast − reported (MW)</th></tr></thead><tbody>{rows}</tbody></table></div>
<p>The example uses the most recent delivery day with a full set of 24 matched hours in a single forecast, and the latest eligible issue for that day. If no complete day is available, the most recent day with observations is shown. Observations use the latest revision in the dashboard snapshot.</p>
<p><a href="../../{escape(receipt["file"])}">Saved forecast receipt</a> · {source_links} · <a href="{escape(receipt["source_url"])}">Original IESO forecast</a> · <a href="../../#explorer">Browse the demand archive</a></p>
<h2>Where Ontario’s electricity came from</h2><p>Grid Pulse compares monthly energy produced by generation source in megawatt hours (MWh). This page measures average demand during individual hours in megawatts (MW).</p>
<p><a href="{GENERATION}">Ontario’s monthly electricity production by source</a></p>
</main><footer><a href="https://coolcode.ca/report/?tool=gridreceipt">Report an issue</a></footer><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></body></html>'''
    target = output / ROUTE
    target.mkdir(parents=True, exist_ok=True)
    (target / "index.html").write_text(html)
    entry = (f'<section><h2><a href="./{ROUTE.removeprefix("results/")}">Forecast versus reported demand for {day}</a></h2>'
             f'<p>{len(pairs)} matched delivery hours. Mean absolute difference: {mae:,.1f} MW.</p></section>')
    render_directory(output, entry)
