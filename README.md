# Project Impact

[Explore Canadian federal assessments](https://coolcode.ca/projectimpact/) · [Browse public comment dates](https://coolcode.ca/projectimpact/?view=comments)

<!-- coolcode:guide -->
Search for a community, proponent or Registry ID and use the filters to narrow the results. If a matching proposal appears only in the comment list, follow **View comment dates and notices**. The inventory can lag behind the official file. Open **Comment dates** to check the Registry’s separate notice list, including new proposals and extensions. The calendar file marks the listed day. Check the official notice for the cutoff time and submission instructions.
<!-- /coolcode:guide -->

## Reading a record

- **Assessments** covers federal assessments under the Impact Assessment Act and continuing cases under the Canadian Environmental Assessment Act, 2012. This is a federal inventory, including some projects outside Canada. It does not cover every local or provincial proposal. Locations may be approximate, abbreviated, missing or shared across regions.
- The status and dates apply to the assessment record. A completed assessment alone cannot establish whether a project was approved, built or is operating. The newest update across the inventory is displayed separately from the time of our download.
- **Comment dates** shows individual notices grouped by project. Different authorities can publish notices for the same project. Extensions and earlier notices stay visible together in the unfiltered view. Filtering by month limits the notices displayed. Always check the latest official notice before taking action.
- The two collections arrive on different schedules. We match by Registry project ID only. New comment notices can precede inclusion in the inventory. A text or ID search checks both lists using your search and region. Proposals missing from the inventory appear separately, even if the inventory has other matches. In Comment dates, an empty search result also checks for matching assessments. Switching lists clears source-specific filters. Missing notices do not indicate whether the public can participate. The project file links to the official history and documents.
- Click **Save date** for a local all-day iCalendar reminder on the listed date. This file has no alarm or subscription. A saved reminder cannot track revised dates. Past dates use the browser’s local calendar day to hide the save button.

## Sources and attribution

The Impact Assessment Agency of Canada publishes the [federal assessment inventory](https://open.canada.ca/data/en/dataset/f4c51eaa-a6ca-48b9-a1fc-b0651da20509). Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). Project Impact is an independent service. The [Registry comment page](https://iaac-aeic.gc.ca/050/evaluations/participation/comment?culture=en-CA) supplies reference numbers, titles, regions, document links and end dates. Individual documents remain on the Registry.

The inventory snapshot includes the English title, place, province codes, sector, proponent, responsible authority, assessment status, start date and record update. We collapse repeated whitespace and retain project IDs as strings. We omit descriptions and map points. No credentials, server database or third-party JavaScript libraries are required for searches.

## Integrity and history

The collector checks all three ArcGIS layers. Temporary OBJECTID values are used only to reconcile each layer against an independent list of requested rows during that run. The checks reject truncation, duplicates, wrong layer labels, mismatched Registry links, missing fields, reversed dates and a large increase in missing locations. Project IDs must be unique across layers.

For the comment list, the importer reconciles document counts with the national and regional totals. It matches every regional document to the national project's ID, notice title and published end date. An empty list, unexpected layout or contradictory notice stops the refresh for review.

Each accepted capture includes UTC collection time, individual response hashes, a file digest and counts in [web/data/index.json](web/data/index.json). The browser checks counts and, where Web Crypto is available, the inventory digest. A lower maximum update date, a regressed project date or loss of more than 1% of previous IDs requires investigation. The build validates the retained data offline. Failed collection or CI checks leave the previous Pages deployment in place. Earlier accepted snapshots remain in Git history. The browser displays only the published snapshot.

## Expand or customize

1. Review [scripts/coverage.json](scripts/coverage.json). It defines the inventory service and layer numbers, English status labels, row floors, expected region codes, maximum fraction of missing places and minimum fraction of previous IDs retained. If a region code is added upstream, add its exact code and official English name to `regions`. For an additional compatible layer, append an object with its `number`, `status` and a verified `minimum`. Additional years, sectors, projects and notice dates populate automatically.
2. Run `python3 scripts/refresh_data.py` from the repository root with Python 3.11+ and internet access. Review changes to both files in `web/data/`. Confirm changed counts, dates, regional coverage and sample official links before changing any thresholds.
3. Test with the commands below. To publish customizations, commit the reviewed config, code, documentation and both validated data files to the repository. Push the tested release to `main` and check the **Browser tool · Check and publish** workflow and the live project and notice links.
4. Pages runs collection daily. For a manual refresh from GitHub Actions, run the Pages workflow on `main` with `refresh_data` enabled. After successful checks the workflow commits `web/data/` and publishes the validated site. Ordinary pushes use the checked-in data. If the source is unavailable or validation fails, investigate the workflow log before retrying. A recent collector run does not establish that upstream records are current.

## Development

Use Python 3.11+, Node 22+ and Chromium. The browser test runs against a local server at a repository subpath. It checks real records, region and status filtering, links, pagination, the phone layout, untrusted input and a corrupted inventory response.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

For an existing Chromium installation, set `CHROME_BIN` to its executable before running the smoke test. The shared CoolCode navigation loads on the live site.

## Linking and privacy

Search locally without an account. No query history or watchlist is saved. The browser fetches the complete snapshot. The CoolCode page uses shared navigation and the standard page counter. Copying a project link includes its public Registry ID. Following the Consultation Watch link passes the displayed subject to that tool. External file and notice links navigate to the Agency’s site.

Examples for linking from other tools include [a project by ID](https://coolcode.ca/projectimpact/?id=80496), [a place search](https://coolcode.ca/projectimpact/?q=Halifax) and [BC comment notices](https://coolcode.ca/projectimpact/?view=comments&region=BC). Other supported filters include `sector`, `year`, `state`, `sort` and `month` (YYYY-MM).
