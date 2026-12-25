# Grid Receipt

Keep Ontario hourly average electricity-demand forecasts and compare them with subsequently reported demand.

Open https://coolcode.ca/gridreceipt/.

<!-- coolcode:guide -->
Would you trust a forecast saved nearly a week ahead? For 11 p.m. EST on December 14, 2026, the first of 25 saved forecasts matched Ontario’s reported average of 16,510 MW. The last came in 122 MW low. Switch to **Breakfast** on December 1 for the opposite result. Move the slider, check each saved forecast and see how often the later forecast was closer that month.
Select a saved forecast issue. Positive error means the forecast exceeded reported demand. Archived source issues are marked separately from forecasts captured live; both use the same hourly average demand series.
The dated Ontario results directory links to the latest saved comparison. Each result compares the forecast with reported hourly demand in MW, then links to monthly electricity production by source in MWh.
<!-- /coolcode:guide -->

## One hour, many forecasts

[Replay December 14 at 11 p.m.](https://coolcode.ca/gridreceipt/?at=2026-12-14-23#rewind) or [December 1 at 8 a.m.](https://coolcode.ca/gridreceipt/?at=2026-12-01-08#rewind). Both use 2026 fixed EST (UTC−5). Each point is one distinct IESO issue captured before delivery, sorted by when CoolCode saved it. Equal spacing represents order. Elapsed time is shown separately. Consecutive issues can give the same number. Choose **Biggest gap** to inspect the largest absolute difference, breaking ties at the first save. Any archived day with an eligible hour is available.

For 2026-12-15 04:00 UTC (December 14, 11 p.m. EST), the first save was on December 8 at 05:17:48 UTC, nearly seven days ahead. The lowest forecast was 15,888 MW, 622 MW below the first saved report. The last was 16,388 MW. On December 1 at 8 a.m. EST, the first save was 18,000 MW and the last matched the reported 18,400 MW. These contrasting examples illustrate what is possible. For context the monthly bar counts each eligible hour once, comparing the first and last absolute errors, with ties separate. Coverage and lead times can vary, and the first and last days of a month can be partial.

The offline build recreates `data/rewind/days.json` and one file per delivery month from the full immutable archive. Only IESO Ontario [Adequacy3](https://reports-public.ieso.ca/public/Adequacy3/) AverageDemand forecasts saved prospectively qualify. The build requires at least two distinct issue times and the first saved [Ontario Demand](https://reports-public.ieso.ca/public/Demand/) report after the hour ended. A repeated issue is counted once. A conflicting value at the same issue time fails the build. We preserve the first reported figure to keep the replay reproducible as newer reports arrive. The recent full-day chart instead uses the latest saved value. Attribution belongs to the Independent Electricity System Operator.

The link accepts `at=YYYY-MM-DD-HH` (00–23 fixed EST) and an optional one-based `save` index. Use **Link to this forecast** to open the selected step. Only these controls enter the link. The browser loads saved public files by month. No third-party telemetry or additional scheduled collection is required. To change the suggested hours edit `examples` in `web/rewind-model.mjs` with valid archived hour keys and labels, run the tests and build below, and push to main. The latest hour shortcut follows the archive automatically.

[dated Ontario results directory](https://coolcode.ca/gridreceipt/results/)


## Collection

No API key is required. Forecasts come from `OntarioDemand/AverageDemand` in IESO Adequacy3 XML. Outcomes come from the `Ontario Demand` column in the Hourly Demand CSV. Peak demand, ForecastOntDemand (which can switch to peak), and Market Demand are deliberately excluded. All IESO delivery hours and CreatedAt values are fixed EST (UTC−5), even in summer. Hour 1 begins at 00:00 EST. Forecast points must be future at capture time. The one-time `--bootstrap` option imports the earliest available versioned reports for the preceding three delivery days, labelled `published_archive`; only points after the source issue time are included.

Schedule: **Every three hours at minute 41 (UTC)**. GitHub schedules are best effort, not a precise timer. Scheduled and manual runs collect; code pushes and pull requests only validate/build the saved archive.

```sh
python3 scripts/collect.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
```

The default build is offline. Collectors validate before saving; failed collection does not replace the good deployment. All dated normalized receipts are permanent tracked files under `archive/YYYY-MM/*.json.gz`. Each includes the capture time, source URL, SHA-256 of the downloaded response, selected values and provenance. These files preserve the selected data, not necessarily the full upstream response. Identical receipts deduplicate; old receipts are never overwritten. No Zenodo configuration is needed.

The recent full-day explorer loads the most recent 14 days of captures. The single-hour replay indexes the complete archive. Older receipts remain downloadable through `data/archive.json` and retained in Git history. Observation revisions remain in their dated source receipts. The recent full-day explorer uses the latest saved reading for each hour, while the replay uses the first saved reading. CSV export covers the selected receipt and filter. JSON and individual compressed receipt downloads preserve source links.

## Reading the hourly chart

Full day opens the most recent delivery date with 24 reported hours for a
single saved forecast. For that date, the latest eligible issue is used.
Latest match chooses the most recently captured receipt with one or more
observations. Newest opens the latest capture even when every reading is
pending. Without a complete day the page falls back to those choices in order.

The chart uses the start of each interval in fixed EST (UTC−5). Hour 1 begins
at 00:00 and hour 24 begins at 23:00. Choose a point or use the slider and arrow
keys. Largest gap compares absolute differences. Highest reported selects the
largest observed value. Ties select the first matching hour. The table gives
the UTC start, delivery hour, forecast lead, original observation CSV and
saved evidence. The filter applies to the chart, table and CSV export. Scores
always describe the entire selected receipt.

## Interpretation

A blank score means outcomes are missing, not zero error. A selected receipt's mean absolute difference is the mean of absolute matched differences; signed bias retains direction. Different receipts can refer to the same outcome, so points across receipts are not independent events. Live lead time is measured from capture to target. Historical IESO issues use source issue time and are explicitly labelled.

## Publishing and monitoring

The main workflow checks models, collection logic, the static builder and browser behaviour, then commits new source receipts before deploying. Set repository Pages source to **GitHub Actions**. PRs cannot collect, commit or deploy. No Cloudflare Worker changes are required.

Optionally add an Actions secret **HEALTHCHECKS_PING_URL**. Scheduled/manual collection sends start/success/failure pings; the collector itself does not send email or accuracy reports. Match the Healthchecks schedule to the cron above and allow enough grace for GitHub queue delays (90 minutes is reasonable). A success ping confirms archive collection and commit; it does not certify forecast accuracy or Pages deployment.

Optional monitoring is inactive without the secret. The site reports the last successful collection and marks it overdue when stale.

## Privacy

Visitors load public saved data from this site. Filtering and CSV export run in the browser without accounts, storage or upstream API calls. The shared CoolCode counter records aggregate page opens without filter values. Source collection happens in GitHub Actions.

## Sources and attribution

IESO data directory: https://www.ieso.ca/en/power-data/data-directory

Field definitions: https://reports-public.ieso.ca/docrefs/helpfile/Adequacy3_h2.pdf

Data is provided by the Independent Electricity System Operator. This project is independent of IESO. Outcomes are reported operational demand and may be revised; they are not an immutable final settlement series.

## Software

Application code is MIT licensed. Upstream datasets retain their original licences. Browser screenshots are saved as seven-day CI artifacts; all data receipts remain in the repository.

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [pages.yml](.github/workflows/pages.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/gridreceipt/actions) with the [published freshness data](https://coolcode.ca/gridreceipt/data/index.json).
<!-- /schedule-reliability -->
