# How this profile works

The picture at the top of the profile, the lists under it, [PUBLICATIONS.md](../PUBLICATIONS.md) and [ACHIEVEMENTS.md](../ACHIEVEMENTS.md) are all generated. A GitHub Actions workflow rebuilds them every day, so nothing here needs updating by hand except the small file of things only I know about.

## What updates itself

| What | Where it comes from | How often |
| --- | --- | --- |
| Merged open-source pull requests, contributions graph | The GitHub API (public data only) | Daily |
| Blog posts, briefs, reports and books | [My author page on isovalent.com](https://isovalent.com/authors/nico-vibert/) (sitemap plus each page's author tags) | Daily |
| Recent webinars and workshops | The same author page. Older ones are listed by hand in `data/highlights.yml` | Daily |
| Cilium Weekly episodes | The episode table in the README of [nvibert/cilium-weekly](https://github.com/nvibert/cilium-weekly). Add an episode there and it appears here | Daily |
| "Upcoming" versus "past" events | Today's date against the dates in `data/highlights.yml` and on isovalent.com | Daily |

New content appears on its own: publish a post as its author on isovalent.com, and it shows up here the next morning.

## What I add by hand

Everything the sites can't tell the generator lives in [data/highlights.yml](../data/highlights.yml). Edit it, push to `main`, and the workflow rebuilds everything straight away (it also runs when files in `config/`, `scripts/` or `assets/fonts/` change). Each section is a plain list:

| Section | What goes in it | Where it shows |
| --- | --- | --- |
| `featured` | The six cards under "Selected work" | Dashboard, README |
| `elsewhere` | Articles I wrote on other sites, interviews, podcasts, talks and videos hosted elsewhere. `kind` is `article`, `interview`, `podcast`, `talk` or `video`; add `featured: true` to put it on the dashboard | Dashboard ("Elsewhere"), README, publications page, achievements page. Entries with `kind: article` also count towards the articles tile and the publishing chart |
| `events` | Conferences and panels, with `date`, optional `endDate`, `detail` and `badge` | "On stage" timeline, achievements page |
| `labs` | Hands-on labs (they are not author-tagged on Isovalent's site). The number of entries feeds the "hands-on labs" tile | Publications page, tile |
| `videos` | Other videos (YouTube and similar). Add `weekly: 27` to a video that is also episode 27 of Cilium Weekly: it then shows as that episode's second link instead of a separate entry | Publications page |
| `webinars`, `courses`, `books`, `awards` | Self-explanatory | Publications and achievements pages |
| `credentials` | The chips at the foot of the dashboard | Dashboard |

Rules of thumb:

- Public facts only, with a public link. This repository is public.
- Check the byline before choosing `article`: if someone else wrote it and quoted or interviewed me, it is an `interview`.
- Dates are `YYYY-MM-DD`. A conference with an `endDate` stays "upcoming" until its last day.
- House style: British spelling, no em dashes, no hashtags.
- `npm test` checks the file for typos (missing fields, unknown kinds, bad dates, duplicate or malformed links).
- `config/profile.yml` controls the name, tagline, chips, the row of headline numbers, how many webinars appear on the timeline, how many "Elsewhere" and "Selected work" cards are shown, and the Cilium Weekly source (including `brokenLinks`, the episodes whose LinkedIn post has been removed).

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
