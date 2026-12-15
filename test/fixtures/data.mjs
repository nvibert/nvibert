// A small, fixed dataset for the tests. It deliberately includes awkward titles (quotes,
// ampersands, markup, emoji, CJK, control characters, an em dash) so that the renderers are
// exercised with the kind of text that could one day arrive from a web page.

const weeks = Array.from({ length: 53 }, (_, i) => ({
  start: new Date(Date.UTC(2026, 0, 4 + 7 * i - 365)).toISOString().slice(0, 10),
  count: [0, 3, 12, 40, 1, 0, 7][i % 7],
}));

export const snapshot = {
  generatedAt: '2026-12-15T12:00:00.000Z',
  github: {
    login: 'nvibert',
    followers: 81,
    contributions: { total: weeks.reduce((sum, week) => sum + week.count, 0), weeks },
    mergedPullRequests: {
      total: 9,
      repos: [
        { repo: 'cilium/cilium', count: 5 },
        { repo: 'kubernetes-sigs/gateway-api', count: 2 },
        { repo: 'someone/a-repository-with-a-really-quite-long-name', count: 1 },
        { repo: 'x/y', count: 1 },
      ],
    },
    pinned: [{ repo: 'nvibert/example', stars: 3, description: '' }],
  },
};

const item = (type, date, title, authors = ['Nico Vibert'], extra = {}) => ({
  url: `https://isovalent.com/${type === 'blog' ? 'blog/post' : `${type}s`}/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${date}/`,
  type, title, date, authors, translation: false, ...extra,
});

export const weekly = {
  repo: 'nvibert/cilium-weekly',
  episodes: [
    { episode: 61, date: '2025-08-01', title: 'Cilium 1.18 Highlights (Guest spot by @saintdle)', url: 'https://www.linkedin.com/posts/saintdle_example', category: 'CNI' },
    { episode: 54, date: '2025-02-01', title: 'An Introduction to Cilium', url: 'https://www.ciscolive.com/on-demand/on-demand-library.html?zid=global&search=BRKCLD-2696#/session/1', category: 'General Introduction' },
    { episode: 27, date: '2023-07-01', title: 'BIG TCP for IPv4', url: 'https://www.linkedin.com/posts/nicolasvibert_example-27', category: 'CNI' },
    { episode: 19, date: '2023-05-01', title: 'From FQDN in Network Policy', url: 'https://www.linkedin.com/posts/nicolasvibert_removed', category: 'Enterprise Product' },
    { episode: 1, date: '2022-08-01', title: 'Dual Stack & "quotes" <b>', url: 'https://lnkd.in/example1', category: 'CNI' },
  ],
};

export const isovalent = {
  items: [
    item('blog', '2026-12-08', 'Cilium & "Gateway API": <b>bold</b> \'quotes\'', ['Nico Vibert', 'Dean Lewis']),
    item('blog', '2026-10-01', 'A very long title that keeps going and going to test truncation and wrapping across every layout — with an em dash, an emoji 🚀 and 网络'),
    item('blog', '2026-03-01', '[link](https://evil.example) *stars* _under_ ~~strike~~ #tag'),
    item('brief', '2026-12-14', 'Line one\nLine two'),
    item('report', '2025-11-10', 'Bad\u0001char report'),
    item('blog', '2025-05-05', 'Plain post from 2025'),
    item('blog', '2024-04-04', 'Plain post from 2024'),
    item('book', '2024-04-23', 'A Book'),
    item('book', '2024-04-23', '网络 Book', ['Nico Vibert', 'Someone'], { translation: true }),
    item('blog', '2022-06-16', 'Plain post from 2022'),
  ],
  events: [
    { url: 'https://isovalent.com/events/2027-01-20-future/', title: 'Webinar with "quotes" & ampersands', date: '2027-01-20' },
    { url: 'https://isovalent.com/events/2026-11-25-past/', title: 'Winter ❄️ workshop', date: '2026-11-25' },
    { url: 'https://isovalent.com/events/2026-10-15-older/', title: 'Older webinar', date: '2026-10-15' },
  ],
};
