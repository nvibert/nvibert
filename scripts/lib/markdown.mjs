import { formatDate, formatMonth, formatRange, number } from './model.mjs';
import { escapeXml } from './svg-kit.mjs';
import { KINDS } from './theme.mjs';

const TYPE_LABELS = { blog: 'Blog', brief: 'Brief', report: 'Report', book: 'Book' };

/** Makes text safe to use as a Markdown link label: one line, with Markdown punctuation escaped. */
export const md = text => String(text).replace(/\s+/g, ' ').trim().replace(/([\\`*_[\]<>|~])/g, '\\$1');

const safeUrl = url => String(url).trim().replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');

const link = (title, url) => (url ? `[${md(title)}](${safeUrl(url)})` : md(title));

/** "Oct 2024 · [Title](url) · The New Stack · article". */
const elsewhereLine = entry => `- ${formatMonth(entry.date)} · ${link(entry.title, entry.url)} · ${md(entry.outlet)} · ${(KINDS[entry.kind]?.label ?? entry.kind).toLowerCase()}`;

/** "#27 · Jul 2023 · [BIG TCP for IPv4](url) · CNI · also on YouTube". */
const weeklyLine = entry => {
  const youtube = entry.youtube ? ` · also on [YouTube](${safeUrl(entry.youtube)})` : '';
  return `- #${entry.episode} · ${formatMonth(entry.date)} · ${link(entry.title, entry.url)} · ${md(entry.category)}${youtube}${entry.url ? '' : ' (link unavailable)'}`;
};

const coAuthors = (item, author) => {
  const others = item.authors.filter(name => name !== author);
  return others.length ? ` · with ${others.join(', ')}` : '';
};

export function replaceRegion(source, name, content) {
  const start = `<!-- profile:${name}:start -->`;
  const end = `<!-- profile:${name}:end -->`;
  const from = source.indexOf(start);
  const to = source.indexOf(end);
  if (from === -1 || to === -1 || to < from) throw new Error(`README.md is missing the ${start} ... ${end} markers`);
  return `${source.slice(0, from + start.length)}\n${content.trim()}\n${source.slice(to)}`;
}

function summary(model) {
  return `${model.profile.name}. ${model.profile.tagline} ${model.tiles.map(tile => `${tile.value} ${tile.label}`).join(', ')}.`;
}

function picture(file, mobileFile, alt, theme) {
  return `<a href="./PUBLICATIONS.md#gh-${theme}-mode-only">
<picture>
  <source media="(max-width: 620px), (min-width: 768px) and (max-width: 1023px)" srcset="./assets/${mobileFile}" />
  <img src="./assets/${file}" alt="${escapeXml(alt)}" width="100%" />
</picture>
</a>`;
}

/** The dashboard images. The `#gh-*-mode-only` suffix makes GitHub show the one that matches the viewer's theme. */
export function dashboardRegion(model) {
  const alt = `${summary(model)} The links and numbers are repeated as text below.`;
  return [
    picture('profile.svg', 'profile-mobile.svg', alt, 'light'),
    picture('profile-dark.svg', 'profile-mobile-dark.svg', alt, 'dark'),
  ].join('\n');
}

/** Visible, clickable version of what the dashboard shows, plus the freshest items. */
export function latestRegion(model) {
  const lines = [];
  lines.push(`**Selected work:** ${model.featured.map(item => link(item.title, item.url)).join(' · ')}`, '');

  const recent = model.publications.filter(item => !item.translation && item.type !== 'book').slice(0, 4);
  lines.push('**Recently published**', '');
  for (const item of recent) {
    lines.push(`- ${link(item.title, item.url)} · ${TYPE_LABELS[item.type]}, ${formatDate(item.date)}`);
  }
  lines.push('', `[Everything I have published](./PUBLICATIONS.md) · [Awards, talks and credentials](./ACHIEVEMENTS.md)`);

  if (model.elsewhere.shownCompact.length) {
    lines.push('', '**Elsewhere**', '');
    for (const entry of model.elsewhere.shownCompact) {
      lines.push(`- ${link(entry.title, entry.url)} · ${md(entry.outlet)}, ${formatMonth(entry.date)} (${(KINDS[entry.kind]?.label ?? entry.kind).toLowerCase()})`);
    }
  }

  const upcoming = model.timeline.upcoming;
  if (upcoming.length) {
    lines.push('', '**Coming up**', '');
    for (const event of upcoming) {
      lines.push(`- ${formatRange(event.date, event.endDate)} · ${link(event.title, event.url)}${event.kind === 'conference' ? ` · ${md(event.detail)}` : ''}`);
    }
  }
  return lines.join('\n');
}

/** A plain-text rendering of the dashboard for screen readers and search. */
export function textRegion(model) {
  const lines = ['<details>', '<summary>Text version of the dashboard</summary>', ''];
  lines.push('**By the numbers**', '');
  for (const tile of model.tiles) lines.push(`- ${tile.value} ${tile.label} (${tile.note})`);

  lines.push('', '**Publishing per year**', '');
  lines.push(model.publishing.map(year => `${year.year}: ${year.blog + year.other}`).join(' · '));

  const repos = model.openSource.repos.slice(0, 5);
  lines.push('', '**Open source**', '');
  lines.push(`${number(model.openSource.total)} merged pull requests in ${model.openSource.repos.length} public repositories, most of them in ${repos.map(r => `${r.repo} (${r.count})`).join(', ')}.`);
  lines.push(`${number(model.openSource.contributions.total)} GitHub contributions in the past year.`);

  const weeklyRepo = model.videos.repo || 'nvibert/cilium-weekly';
  const since = model.videos.weekly.length ? ` since ${formatMonth(model.videos.weekly.at(-1).date)}` : '';
  lines.push('', '**Videos**', '');
  lines.push(`${model.videos.total} videos, including ${model.videos.weekly.length} episodes of [Cilium Weekly](https://github.com/${weeklyRepo}), a short feature demo on LinkedIn${since}.`);

  lines.push('', '**Elsewhere**', '');
  for (const entry of model.elsewhere.shown) {
    lines.push(`- ${formatMonth(entry.date)} · ${link(entry.title, entry.url)} · ${md(entry.outlet)} · ${(KINDS[entry.kind]?.label ?? entry.kind).toLowerCase()}`);
  }

  lines.push('', '**On stage**', '');
  for (const event of model.timeline.rows) {
    const extra = event.badge ? ` · ${event.badge}` : '';
    lines.push(`- ${formatRange(event.date, event.endDate)} · ${link(event.title, event.url)} · ${md(event.detail)}${extra}`);
  }
  lines.push('', '**Credentials**', '', model.credentials.map(item => item.label).join(' · '), '', '</details>');
  return lines.join('\n');
}

function byYear(items) {
  const years = new Map();
  for (const item of items) {
    const year = item.date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(item);
  }
  return [...years].sort(([a], [b]) => b.localeCompare(a));
}

export function renderPublications(model, author) {
  const { highlights, publications } = model;
  const real = publications.filter(item => !item.translation);
  const intro = `Blog posts, briefs, reports, books and recent webinars are discovered automatically from [my Isovalent author page](https://isovalent.com/authors/nico-vibert/), and the Cilium Weekly episodes from [that series' own repository](https://github.com/nvibert/cilium-weekly). Courses, labs, other videos, articles and interviews on other sites come from [data/highlights.yml](./data/highlights.yml).`;
  const lines = [
    '# Publications',
    '',
    `Everything I have written, published or built, kept up to date by a [workflow](./.github/workflows/update-profile.yml). Last data refresh: ${formatDate(model.updated)}.`,
    '',
    intro,
    '',
  ];

  const books = [
    ...(highlights.books ?? []).map(book => `- **${link(book.title, book.url)}** · ${md(book.detail)}`),
    ...publications.filter(item => item.type === 'book').map(item => {
      const note = item.translation ? ' · translation' : '';
      return `- ${link(item.title, item.url)} · ${formatDate(item.date)}${coAuthors(item, author)}${note}`;
    }),
  ];
  lines.push('## Books', '', ...books, '');

  if (highlights.courses?.length) {
    lines.push('## Courses', '', ...highlights.courses.map(course => `- ${link(course.title, course.url)} · ${md(course.detail)}`), '');
  }
  if (model.labs.length) {
    lines.push(`## Hands-on labs (${model.labs.length})`, '', ...model.labs.map(lab => `- ${formatMonth(lab.date)} · ${link(lab.title, lab.url)} · ${md(lab.detail)}`), '');
  }

  const papers = real.filter(item => item.type === 'brief' || item.type === 'report');
  lines.push('## Reports, briefs and white papers', '', ...papers.map(item => `- ${link(item.title, item.url)} · ${TYPE_LABELS[item.type]}, ${formatDate(item.date)}`), '');

  const posts = real.filter(item => item.type === 'blog');
  lines.push(`## Blog posts (${posts.length})`, '');
  for (const [year, items] of byYear(posts)) {
    lines.push(`### ${year}`, '', ...items.map(item => `- ${formatDate(item.date)} · ${link(item.title, item.url)}${coAuthors(item, author)}`), '');
  }

  const written = model.elsewhere.all.filter(entry => entry.kind === 'article');
  const talked = model.elsewhere.all.filter(entry => entry.kind !== 'article');
  if (written.length) {
    lines.push(`## Articles on other sites (${written.length})`, '', ...written.map(elsewhereLine), '');
  }
  if (talked.length) {
    lines.push('## Interviews, podcasts and talks elsewhere', '', ...talked.map(elsewhereLine), '');
  }

  const webinars = model.timeline.past.concat(model.timeline.upcoming).filter(event => event.kind === 'webinar')
    .sort((a, b) => b.date.localeCompare(a.date));
  if (webinars.length) {
    lines.push('## Webinars and workshops', '', ...webinars.map(event => `- ${formatDate(event.date)} · ${link(event.title, event.url)}`), '');
  }
  const { weekly, other } = model.videos;
  if (weekly.length) {
    const first = formatMonth(weekly.at(-1).date);
    lines.push(
      `## Cilium Weekly (${weekly.length} episodes)`, '',
      `A short video on a new Cilium feature, posted on LinkedIn since ${first}. The episode list lives in [${model.videos.repo}](https://github.com/${model.videos.repo}), and episodes I also published on YouTube link to both.`, '',
    );
    for (const [year, episodes] of byYear(weekly)) lines.push(`### ${year}`, '', ...episodes.map(weeklyLine), '');
  }
  if (other.length) {
    lines.push(`## Other videos (${other.length})`, '', ...other.map(video => `- ${formatDate(video.date)} · ${link(video.title, video.url)} · ${md(video.channel)}`), '');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

export function renderAchievements(model) {
  const { highlights } = model;
  const lines = [
    '# Achievements',
    '',
    `A running record of the talks, awards and credentials behind the profile, kept up to date by a [workflow](./.github/workflows/update-profile.yml). Last data refresh: ${formatDate(model.updated)}.`,
    '',
    'Conferences, awards and credentials live in [data/highlights.yml](./data/highlights.yml). Numbers marked "live" come straight from GitHub and isovalent.com.',
    '',
    '## By the numbers',
    '',
    ...model.tiles.map(tile => `- **${tile.value}** ${tile.label} (${tile.note})`),
    '',
  ];

  if (highlights.awards?.length) {
    lines.push('## Awards', '', ...highlights.awards.map(award => `- ${formatDate(award.date)} · **${md(award.title)}** · ${md(award.detail)}`), '');
  }

  const events = model.timeline.upcoming.concat(model.timeline.past).filter(event => event.kind === 'conference');
  lines.push('## Conferences and panels', '');
  for (const [year, items] of byYear(events)) {
    lines.push(`### ${year}`, '', ...items.map(event => {
      const badge = event.badge ? ` · ${event.badge}` : '';
      const status = event.upcoming ? ' · upcoming' : '';
      return `- ${formatRange(event.date, event.endDate)} · ${link(event.title, event.url)} · ${md(event.detail)}${badge}${status}`;
    }), '');
  }

  lines.push('## Credentials', '', ...model.credentials.map(item => `- ${item.label}`), '');

  if (model.elsewhere.all.length) {
    lines.push('## In print, on air and on other sites', '', ...model.elsewhere.all.map(elsewhereLine), '');
  }

  const { openSource } = model;
  lines.push('## Open source (live)', '', `${number(openSource.total)} pull requests merged into other people's public repositories:`, '');
  for (const { repo, count } of openSource.repos) {
    const search = `https://github.com/${repo}/pulls?q=is%3Apr+is%3Amerged+author%3A${model.profile.login}`;
    lines.push(`- [${repo}](${search}) · ${count}`);
  }
  lines.push('');
  return `${lines.join('\n').trimEnd()}\n`;
}
