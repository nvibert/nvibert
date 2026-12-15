// Palettes for the dashboard. "honey" is a nod to Cilium's yellow; `*Ink` variants are the
// darker shades used for text so that it stays readable on the card background.
export const THEMES = {
  light: {
    paper: '#ffffff',
    card: '#f5f7fb',
    line: '#e4e9f1',
    ink: '#0f172a',
    muted: '#566377',
    honey: '#f5b800',
    honeyInk: '#8f5f00',
    blue: '#2f6bed',
    blueInk: '#2457d1',
    green: '#12a06b',
    greenInk: '#0c7a52',
    violet: '#7c5cff',
    violetInk: '#5f3fe0',
  },
  dark: {
    paper: '#0d1117',
    card: '#151b23',
    line: '#27303d',
    ink: '#e6edf3',
    muted: '#97a4b6',
    honey: '#ffc933',
    honeyInk: '#ffc933',
    blue: '#6ea8ff',
    blueInk: '#8dbbff',
    green: '#3fdc98',
    greenInk: '#5ee6a8',
    violet: '#a78bfa',
    violetInk: '#bba5ff',
  },
};

// Colour and icon used for each kind of featured work and of piece published elsewhere.
export const KINDS = {
  book: { label: 'BOOK', color: 'honey', ink: 'honeyInk', icon: 'book-open' },
  course: { label: 'COURSE', color: 'blue', ink: 'blueInk', icon: 'graduation-cap' },
  lab: { label: 'LAB', color: 'green', ink: 'greenInk', icon: 'flask-conical' },
  paper: { label: 'WHITE PAPER', color: 'violet', ink: 'violetInk', icon: 'file-text' },
  report: { label: 'REPORT', color: 'violet', ink: 'violetInk', icon: 'file-text' },
  article: { label: 'ARTICLE', color: 'honey', ink: 'honeyInk', icon: 'pen-line' },
  interview: { label: 'INTERVIEW', color: 'violet', ink: 'violetInk', icon: 'users' },
  podcast: { label: 'PODCAST', color: 'green', ink: 'greenInk', icon: 'mic' },
  talk: { label: 'TALK', color: 'blue', ink: 'blueInk', icon: 'presentation' },
  video: { label: 'VIDEO', color: 'blue', ink: 'blueInk', icon: 'video' },
  series: { label: 'VIDEO SERIES', color: 'blue', ink: 'blueInk', icon: 'video' },
};
