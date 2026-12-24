# Project Impact

[Explore Canadian federal assessments](https://coolcode.ca/projectimpact/) · [Browse public comment dates](https://coolcode.ca/projectimpact/?view=comments)

<!-- coolcode:guide -->
Open **Which major projects broke ground?** and choose the port expansion at Contrecœur. Compare the referral, the construction announcement and the start of in-water work. Switch to McIlvenna Bay to see how a production target moved.
Search by community, proponent or Registry ID. Try **Comment dates** for newer proposals. Choose **Save to shortlist** on a project, then open **My shortlist** on a later visit to see new notices, revised dates and missing notices across all regions. Check the official notice for cutoff times. A downloaded calendar reminder keeps the original date.
<!-- /coolcode:guide -->

## Reading a record

- **Assessments** covers federal assessments under the Impact Assessment Act and continuing cases under the Canadian Environmental Assessment Act, 2012. This is a federal inventory, including some projects outside Canada. It does not cover every local or provincial proposal. Locations may be approximate, abbreviated, missing or shared across regions.
- The status and dates apply to the assessment record. A completed assessment alone cannot establish whether a project was approved, built or is operating. The newest update across the inventory is displayed separately from the time of our download.
- **Comment dates** shows individual notices grouped by project. Different authorities can publish notices for the same project. Extensions and earlier notices stay visible together in the unfiltered view. Filtering by month limits the notices displayed. Always check the latest official notice before taking action.
- The two collections arrive on different schedules. We match by Registry project ID only. New comment notices can precede inclusion in the inventory. A text or ID search checks both lists using your search and region. Proposals missing from the inventory appear separately, even if the inventory has other matches. In Comment dates, an empty search result also checks for matching assessments. Switching lists clears source-specific filters. Missing notices do not indicate whether the public can participate. The project file links to the official history and documents.
- Click **Save date** for a local all-day iCalendar reminder on the listed date. This file has no alarm or subscription. A saved reminder cannot track revised dates. Past dates use the browser’s local calendar day to hide the save button.

## Following comment dates

Save an assessment or a notice-only proposal to follow the project by Registry ID. All its notices count, including those outside a month or region filter. Opening **My shortlist** compares the current verified snapshot to the one seen when you last opened the list or saved that project. It sets the next comparison and keeps the changes visible in this tab. Loading a page without opening the list leaves the prior comparison intact.

- A new document number appears as a new notice, even when another notice has the same end date. A changed date on the same document shows the previous and current end.
- A notice falling off the list does not establish that a proposal was withdrawn or that comments are closed. The saved project remains available even if both collections omit it. A stale snapshot never replaces a newer saved check.
- The page compares downloaded snapshots. There are no background checks in this browser or email notifications. Reopen the site for the latest available snapshot.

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

Search locally without an account. Search history stays unsaved. Choosing **Save to shortlist** stores the project name and ID, source check time, public document numbers and dates in unencrypted browser storage under `coolcode:projectimpact:shortlist-v1`. Other pages on the same origin can access it. Use **Remove** to delete an entry. A storage failure leaves edits in the tab only. The browser fetches the complete snapshot. The CoolCode page uses shared navigation and the standard page counter. Copying a project link includes its public Registry ID. Following the Consultation Watch link passes the displayed subject to that tool. External file and notice links navigate to the Agency’s site.

Examples for linking from other tools include [a project by ID](https://coolcode.ca/projectimpact/?id=80496), [a place search](https://coolcode.ca/projectimpact/?q=Halifax) and [BC comment notices](https://coolcode.ca/projectimpact/?view=comments&region=BC). Other supported filters include `sector`, `year`, `state`, `sort` and `month` (YYYY-MM).

## Major projects, time filters and archive

[Open the Contrecœur timeline](https://coolcode.ca/projectimpact/milestones/#project=contrecoeur). The gap from the September 11, 2025 referral to the April 9, 2026 construction announcement is 210 days. Preparation and in-water works have separate dates. [Compare earlier targets for McIlvenna Bay](https://coolcode.ca/projectimpact/milestones/#project=mcilvenna) with the later target from Eldorado Gold. First production alone does not establish commercial operation.

The weekly collector follows linked project profiles in the [Major Projects Office directory](https://www.canada.ca/en/privy-council/major-projects-office/projects/national.html) and the [government announcement list](https://www.canada.ca/en/privy-council/major-projects-office/news.html). The first published edition includes 19 projects with a reviewed referral, the project sector, place, proponent and source dates, plus separate dated links for the broader policy. Each capture stores source fingerprints, date references, the official notice links and dated milestones. Text changes on a profile or a newly discovered project trigger a review flag. Dates mentioned on a page are signals for review. Only reviewed milestones reach the timeline. Future targets are recorded separately from observed events. All dates are at the precision supplied by the source. A year with no month enters the event filter in December. The event replay uses the selected capture's project list and does not reconstruct what readers knew historically.

### Expand or customize milestones

1. Install the optional online parser with `python3 -m pip install -r requirements-milestones.txt`. Run `python3 scripts/milestones.py`. Compare the changed fingerprints, years and dates with each linked official profile. Follow the links to proponents and agency documents when available. Offline builds and normal assessment refreshes need no HTML parser.
2. Edit `milestones.json`. Set the directory, minimum coverage floor, news list and default project. Keys are federal profile filenames without their extension. Newly listed projects enter the directory automatically as pending review. For each confirmed match set the referral date and add rows of date, type, description and optional primary HTTPS source. Types are listed in `scripts/milestones.py`. Forecasts take a year, short label and optional source. Cite the changed target and its evidence without overwriting the previous archive. Only enter a Registry ID after checking scope, proponent and location. Use a scope note for related files such as the underlying LNG Canada terminal. For an unmatched item omit the ID. Record the date you completed verification in `verified`. The review flag clears on a new verification date. If a same-day correction is required, revisit that profile on the next check.
3. Run the collector again and inspect `web/data/milestones/status.json` and new files. Run the full offline tests, build and browser checks documented above. The builder gives matching inventory records a link back to their project timeline. Release changes on main with the config, source, tests, guide and complete retained editions. Confirm the deployed source dates and test the link in both directions.
4. Dispatch **Archive Major Projects Office evidence** to check early. It runs each Monday and requests a Pages build after validation. Changed normalized evidence is retained by digest. Failed checks leave the previous deployment intact. A removed project is absent from a later list without implying cancellation, and its earlier record stays accessible. Only public source information is saved. Searches stay local and the shared URL includes project, cutoff and edition.
