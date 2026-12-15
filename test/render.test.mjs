import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { renderDashboard } from '../scripts/lib/dashboard.mjs';
import {
  dashboardRegion, latestRegion, md, renderAchievements, renderPublications, replaceRegion, textRegion,
} from '../scripts/lib/markdown.mjs';
import { buildModel } from '../scripts/lib/model.mjs';
import { DASHBOARDS, loadModel } from '../scripts/lib/render-all.mjs';
import { readText, readYaml } from '../scripts/lib/store.mjs';
import { escapeXml } from '../scripts/lib/svg-kit.mjs';
import { assertValidSvg } from '../scripts/lib/validate.mjs';
import { isovalent, snapshot, weekly } from './fixtures/data.mjs';

const ASOF = '2026-12-15';
const config = await readYaml('config/profile.yml');
const highlights = await readYaml('data/highlights.yml');
const modelFrom = (data = isovalent, episodes = weekly) => buildModel({ config, highlights, snapshot, isovalent: data, weekly: episodes, asOf: ASOF });
const model = modelFrom();

for (const { file, ...options } of DASHBOARDS) {
  test(`${file} is a valid, self-contained SVG, even with awkward titles`, () => {
    const warnings = [];
    const warn = console.warn;
    console.warn = message => warnings.push(message);
    let svg;
    try {
      svg = renderDashboard(model, options);
    } finally {
      console.warn = warn;
    }
    assertValidSvg(svg, file);
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    assert.equal(doc.documentElement.getAttribute('role'), 'img');
    assert.match(doc.getElementsByTagName('title')[0].textContent, /Nico Vibert/);
    assert.ok(doc.getElementsByTagName('desc')[0].textContent.length > 40, 'has a description');
    assert.ok(warnings.length <= 1, 'characters the fonts cannot draw are skipped with a single warning');
  });
}

test('the validator rejects pictures GitHub could not show safely', () => {
  const good = renderDashboard(model, {});
  assert.throws(() => assertValidSvg(good.replace('</svg>', '<unclosed></svg>'), 'x'), /well-formed/);
  assert.throws(() => assertValidSvg(good.replace('<defs>', '<defs><path d="M0 NaN"/>'), 'x'), /NaN/);
  assert.throws(() => assertValidSvg(good.replace('<defs>', '<script>alert(1)</script><defs>'), 'x'), /script/);
  assert.throws(() => assertValidSvg(good.replace('<defs>', '<defs><image href="https://example.com/x.png"/>'), 'x'), /outside the file|bitmap/);
  assert.throws(() => assertValidSvg(good.replace(/<use href="#[^"]+"/, '<use href="#nope"'), 'x'), /undefined outlines/);
  assert.throws(() => assertValidSvg(good.replace('prefers-reduced-motion', 'nothing'), 'x'), /reduced motion/);
  assert.throws(() => assertValidSvg(good + ' '.repeat(300_000), 'x'), /limit/);
});

test('light and dark variants share one layout, and rendering is deterministic', () => {
  const heightOf = svg => Number(svg.match(/ height="(\d+)"/)[1]);
  for (const compact of [false, true]) {
    assert.equal(heightOf(renderDashboard(model, { compact, theme: 'light' })), heightOf(renderDashboard(model, { compact, theme: 'dark' })));
  }
  assert.equal(renderDashboard(model, {}), renderDashboard(model, {}));
});

test('XML-invalid control characters are stripped from text', () => {
  assert.equal(escapeXml('a\u0001b\u0008c &<>"\''), 'abc &amp;&lt;&gt;&quot;&apos;');
});

test('README regions are replaced in place and the result is stable', () => {
  const template = 'intro\n<!-- profile:x:start -->\nold\n<!-- profile:x:end -->\noutro';
  const once = replaceRegion(template, 'x', 'new');
  assert.equal(once, 'intro\n<!-- profile:x:start -->\nnew\n<!-- profile:x:end -->\noutro');
  assert.equal(replaceRegion(once, 'x', 'new'), once);
  assert.throws(() => replaceRegion('no markers', 'x', 'new'), /markers/);
});

test('the README has every region and each one renders', async () => {
  const readme = await readText('README.md');
  for (const name of ['dashboard', 'latest', 'text']) assert.ok(readme.includes(`<!-- profile:${name}:start -->`), name);
  assert.match(dashboardRegion(model), /gh-light-mode-only[\s\S]+gh-dark-mode-only/);
  assert.match(dashboardRegion(model), /profile-mobile\.svg[\s\S]+profile-mobile-dark\.svg/);
  assert.match(latestRegion(model), /Recently published/);
  assert.match(textRegion(model), /<summary>Text version of the dashboard<\/summary>/);
});

test('titles are made safe for Markdown', () => {
  assert.equal(md('A [link] *and* _more_ <b> ~~gone~~'), 'A \\[link\\] \\*and\\* \\_more\\_ \\<b\\> \\~\\~gone\\~\\~');
  assert.equal(md('Line one\n\n  Line two'), 'Line one Line two');
  const publications = renderPublications(model, model.author);
  assert.ok(!publications.includes('Line one\nLine two'), 'a newline in a title cannot break the list');
  assert.ok(publications.includes('[Line one Line two]'));
  assert.ok(publications.includes('\\[link\\]'));
  assert.ok(!publications.includes('<b>'), 'markup in a title is neutralised');
});

test('links with brackets or spaces in the URL stay valid Markdown', () => {
  const awkward = { ...isovalent, events: [{ url: 'https://example.com/a b/(c)', title: 'Odd', date: '2027-03-01' }] };
  const region = latestRegion(modelFrom(awkward));
  assert.ok(region.includes('(https://example.com/a%20b/%28c%29)'));
});

test('publications and achievements list what the data contains', () => {
  const publications = renderPublications(model, model.author);
  assert.match(publications, /^# Publications/);
  for (const entry of isovalent.items) assert.ok(publications.includes(`](${entry.url})`), `${entry.title} is linked`);
  const blogSection = publications.split('\n## Blog posts')[1].split('\n## ')[0];
  const posts = blogSection.match(/^- \d+ \w+ \d{4} · \[/gm) ?? [];
  assert.equal(posts.length, isovalent.items.filter(entry => entry.type === 'blog' && !entry.translation).length);
  assert.ok(publications.includes('translation'), 'translations are labelled');

  const achievements = renderAchievements(model);
  for (const award of highlights.awards ?? []) assert.ok(achievements.includes(md(award.title)), award.title);
  for (const { repo } of snapshot.github.mergedPullRequests.repos) assert.ok(achievements.includes(repo), repo);
  for (const event of highlights.events) assert.ok(achievements.includes(md(event.title)), event.title);

  // Everything listed by hand in the highlights file appears on the publications page, linked.
  for (const lab of highlights.labs) assert.ok(publications.includes(`](${lab.url})`), `lab ${lab.title} is linked`);
  for (const video of highlights.videos) assert.ok(publications.includes(`](${video.url})`), `video ${video.title} is linked`);
  for (const entry of highlights.elsewhere) {
    assert.ok(publications.includes(`](${entry.url})`), `${entry.title} is linked on the publications page`);
    assert.ok(achievements.includes(`](${entry.url})`), `${entry.title} is linked on the achievements page`);
  }
  assert.match(publications, new RegExp(`## Hands-on labs \\(${highlights.labs.length}\\)`));
  assert.match(publications, /## Articles on other sites/);
  assert.match(publications, /## Interviews, podcasts and talks elsewhere/);
  for (const webinar of highlights.webinars) assert.ok(publications.includes(`](${webinar.url})`), `webinar ${webinar.title} is linked`);
});

test('Cilium Weekly is listed by episode, cross-referenced with the YouTube videos', () => {
  const publications = renderPublications(model, model.author);
  assert.match(publications, /## Cilium Weekly \(5 episodes\)/);
  assert.ok(publications.includes('[nvibert/cilium-weekly](https://github.com/nvibert/cilium-weekly)'));

  // Episode 27 has a YouTube video listed by hand, so it gets two links and is not repeated under "Other videos".
  const episode27 = publications.split('\n').find(line => line.startsWith('- #27 '));
  const youtube = highlights.videos.find(video => video.weekly === 27).url;
  assert.ok(episode27.includes('(https://www.linkedin.com/posts/nicolasvibert_example-27)'));
  assert.ok(episode27.includes(`also on [YouTube](${youtube})`));
  const otherVideos = publications.split('\n## Other videos')[1];
  assert.ok(!otherVideos.includes(youtube), 'a video that is also an episode is not listed twice');

  // Everything else listed by hand still appears under "Other videos", and the count adds up.
  const mappedAndKnown = highlights.videos.filter(video => video.weekly && weekly.episodes.some(entry => entry.episode === video.weekly));
  const others = highlights.videos.filter(video => !mappedAndKnown.includes(video));
  assert.match(publications, new RegExp(`## Other videos \\(${others.length}\\)`));
  for (const video of others) assert.ok(otherVideos.includes(`](${video.url})`), `video ${video.title} is linked`);
  assert.equal(model.videos.total, weekly.episodes.length + others.length);

  // Episode 19 is in the broken-link list, so it is shown without a link.
  assert.ok(publications.split('\n').find(line => line.startsWith('- #19 ')).endsWith('(link unavailable)'));
  assert.ok(!publications.includes('nicolasvibert_removed'));
  // Awkward characters in an episode title are escaped.
  assert.ok(publications.includes('Dual Stack & "quotes" \\<b\\>'));
});

test('the dashboard and the README mention the videos', () => {
  assert.match(textRegion(model), new RegExp(`${model.videos.total} videos, including 5 episodes of \\[Cilium Weekly\\]`));
  const featured = model.featured.find(card => card.kind === 'series');
  assert.equal(featured.meta, '5 short feature demos on LinkedIn');
});

test('the README lists the featured pieces published elsewhere', () => {
  const region = latestRegion(model);
  assert.match(region, /\*\*Elsewhere\*\*/);
  for (const entry of model.elsewhere.shownCompact) assert.ok(region.includes(`](${entry.url})`), entry.title);
  assert.match(textRegion(model), /\*\*Elsewhere\*\*/);
});

test('the dashboard grows with the elsewhere section, and copes without it', () => {
  const heightOf = svg => Number(svg.match(/ height="(\d+)"/)[1]);
  const without = buildModel({ config, highlights: { ...highlights, elsewhere: [] }, snapshot, isovalent, asOf: ASOF });
  for (const compact of [false, true]) {
    const withSection = renderDashboard(model, { compact });
    const withoutSection = renderDashboard(without, { compact });
    assertValidSvg(withoutSection, 'without elsewhere');
    assert.ok(heightOf(withSection) > heightOf(withoutSection) + 150, 'the section adds real height');
  }
});

test('the dashboard lists an upcoming webinar even when many past ones exist', () => {
  const many = { ...isovalent, events: [...isovalent.events, ...Array.from({ length: 6 }, (_, i) => ({ url: `https://isovalent.com/events/2026-0${i + 1}-01-x/`, title: `Past ${i}`, date: `2026-0${i + 1}-01` }))] };
  const rows = modelFrom(many).timeline.rows;
  assert.ok(rows.some(event => event.title.startsWith('Webinar with')), 'the upcoming one is shown');
});

test('house style: no em dashes or hashtags in hand-written copy', async () => {
  for (const file of ['config/profile.yml', 'data/highlights.yml', 'README.md', 'docs/MAINTAINING.md']) {
    const text = await readText(file);
    assert.ok(!text.includes('—'), `${file} contains an em dash`);
    assert.ok(!/(^|\s)#[A-Za-z]/m.test(text.replace(/^#.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '')), `${file} contains a hashtag`);
  }
});

test('our own generated wording has no em dashes', () => {
  // With no scraped content, everything left is our wording plus the curated highlights.
  const ours = modelFrom({ items: [], events: [] });
  const generated = [renderPublications(ours, ours.author), renderAchievements(ours), latestRegion(ours), textRegion(ours)].join('\n');
  assert.ok(!generated.includes('—'));
});

test('the committed data renders to valid dashboards (the same check the daily refresh makes)', async () => {
  const real = await loadModel({ asOf: new Date(`${ASOF}T12:00:00Z`) });
  for (const { file, ...options } of DASHBOARDS) assertValidSvg(renderDashboard(real, options), file);
  assert.match(renderPublications(real, real.author), /^# Publications/);
});
