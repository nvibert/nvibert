# How this profile works

The picture at the top of the profile, the lists under it, [PUBLICATIONS.md](../PUBLICATIONS.md) and [ACHIEVEMENTS.md](../ACHIEVEMENTS.md) are all generated. A GitHub Actions workflow rebuilds them every day, so nothing here needs updating by hand except the small file of things only I know about.

## What updates itself

| What | Where it comes from | How often |
| --- | --- | --- |
| Merged open-source pull requests, contributions graph | The GitHub API (public data only) | Daily |
| Blog posts, briefs, reports and books | [My author page on isovalent.com](https://isovalent.com/authors/nico-vibert/) (sitemap plus each page's author tags) | Daily |
| Webinars and workshops | The same author page | Daily |
| "Upcoming" versus "past" events | Today's date against the dates in `data/highlights.yml` and on isovalent.com | Daily |

New content appears on its own: publish a post as its author on isovalent.com, and it shows up here the next morning.

## What I add by hand

Everything the sites can't tell the generator lives in [data/highlights.yml](../data/highlights.yml): books, courses, labs, conference talks, awards, credentials and the six "Selected work" cards. Edit it, push to `main`, and the workflow rebuilds everything straight away (it also runs when files in `config/`, `scripts/` or `assets/fonts/` change).

Rules of thumb:

- Public facts only. This repository is public.
- Dates are `YYYY-MM-DD`. A conference with an `endDate` stays "upcoming" until its last day.
- House style: British spelling, no em dashes, no hashtags.
- `config/profile.yml` controls the name, tagline, chips, the row of headline numbers and how many webinars appear on the timeline.

## Working on it locally

```sh
npm install
npm test                                   # unit tests plus checks on the generated SVGs
npm run render                             # rebuild from the data already in the repo (no network)
GITHUB_TOKEN=$(gh auth token) npm run update   # fetch fresh data, then rebuild
ASOF=2027-02-10 npm run render             # see the page as it will look on another day
```

`npm run render` is the one to use while tweaking the design: it is instant and offline.

## How the picture is made

GitHub shows README images in a sandbox: no web fonts, no scripts, nothing fetched from elsewhere. So the SVGs are built to be completely self-contained:

- Every character is drawn as a vector path from the bundled fonts (Inter and JetBrains Mono, both under the SIL Open Font License), so the text looks identical on every device. Each glyph outline is defined once and re-used.
- There are four files: desktop and mobile, each in light and dark. The README picks the right one for the screen size and the viewer's GitHub theme.
- The packet travelling across the honeycomb is a small SVG animation. It switches itself off for anyone who prefers reduced motion.
- The README repeats everything as text and links, because an image can't be clicked or read aloud.

Code map: `scripts/lib/dashboard.mjs` (layout), `typeset.mjs` (text to paths), `charts.mjs`, `art.mjs` (hero), `model.mjs` (what to show), `markdown.mjs` (README and pages), `github.mjs` and `isovalent.mjs` (data).

## Good to know

- **Quiet days don't create commits.** The "updated" date only moves when the data does.
- **Scheduled workflows pause after 60 days of no activity** in a public repository. After 30 quiet days the generator forces a refresh, which keeps the schedule alive.
- **If a run fails**, nothing is committed and the next run tries again. The usual cause is isovalent.com changing how it lists authors; the generator refuses to overwrite the data when the number of posts suddenly drops.
- **Icons** come from Lucide (ISC) and Simple Icons (CC0). `npm run icons` regenerates `scripts/lib/icons.mjs`. Brand marks belong to their owners and are only used to name the technologies I work with.
