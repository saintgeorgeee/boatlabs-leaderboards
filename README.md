# BoatLabs Leaderboards

[Public site](https://saintgeorgeee.github.io/boatlabs-leaderboards/) · [Methods](https://saintgeorgeee.github.io/boatlabs-leaderboards/about/) · [Sitemap](https://saintgeorgeee.github.io/boatlabs-leaderboards/sitemap.xml)

Independent Minecraft ice boat racing statistics from public BoatLabs data. This project was implemented with AI assistance.

## Deployment

GitHub Pages publishes the site artifact. The existing 22:30 UTC job checks finish counts and refreshes the full catalog of results weekly. The three-hour job only retries unresolved builder names. Pushes to main rebuild from the last successful Pages artifact without contacting BoatLabs. Use workflow_dispatch with refresh_data unchecked to republish without scanning.

Run Node 20+ from the repo root. With a trusted prior .leaderboard-cache.json in the working directory, run `node scripts/rebuild-from-cache.mjs` for offline generation into a clean site/ directory. `npm run build` contacts BoatLabs and performs a full scan without a prior cache. Both paths use the same generator and validate links, schema URLs, scores and WR consistency. Browser tests on pushes use Chrome and Playwright; third-party requests are intercepted.

The cache carries historical samples and permanent slug assignments between deployments. It is not a permanent backup: save a copy of the last successful Pages artifact before pausing Actions or changing retention. Restore a missing cache before resuming the schedule. Never commit generated pages or the cache.

## Search

Register the URL prefix including /boatlabs-leaderboards/ and the trailing slash. Optional GitHub Actions repository variables SEARCH_CONSOLE_TOKEN and BING_TOKEN contain just the content values of verification meta tags. Rebuild from cache after changing them. Submit sitemap.xml from that prefix. No project-level robots.txt: only the host root controls crawlers.

Only current pages are emitted. Named builders with an open track, racers with a podium or at least two placements and tracks with a recorded winner enter the sitemap. Other profiles and tracks remain linked but noindex. Search parameters canonicalize to the base page. Removed pages return the Pages 404. Track IDs and unambiguous racer UUIDs, where present, retain their original paths; username-only data cannot prove identity across renames.

## Grand Prix

[Race archive](https://saintgeorgeee.github.io/boatlabs-leaderboards/events/) uses finished, visible GrandPrix events only. The daily scan adds one catalog request and up to 12 missing details, or a single follow-up check of the latest race. Old results are not continually refetched. See Methods for inclusion rules. Two starts or one podium qualify a profile for indexing independently of time trials.

The first offline rebuild needs gp-import.json.gz from the import job if the Pages cache predates GP support. Subsequent builds read cache.gp. Each publication also saves a separate compressed GP backup for 90 days. Preserve both artifacts before pausing the schedule.
