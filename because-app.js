#!/usr/bin/env node
/* Because: a giving toolkit. Fixed rules only, no AI. Needs Node 18 or newer and nothing else.

   Start the app:       node because-app.js            then open http://localhost:8080
   Check one website:   node because-app.js check https://example.org --name "Group" --revenue 320000 */
'use strict';
const nodeRequire=require;const MOD=(function(){const M={
'index.js':function(module,exports,require){'use strict';
/* Joins the parts: pages -> sentences -> detectors -> findings. Fixed rules only, no AI. */
const { splitSentences, textToPage } = require('core/sentences.js');
const { profile } = require('core/profile.js');
const { score } = require('core/score.js');
const { questions } = require('core/questions.js');
const DETECTORS = [require('detect/organizing.js'), require('detect/wins.js'), require('detect/causes.js'), require('detect/service.js'), require('detect/led.js'), require('detect/governance.js'), require('detect/lived.js'), require('detect/outside.js'), require('detect/sources.js'), require('detect/barriers.js'), require('detect/spanish.js'), require('detect/durability.js')];
const MIN_WORDS = 60;
function setup(input, o = {}) {
  const pages = typeof input === 'string' ? [textToPage(input, o.url || '')] : input || [];
  let revenue = o.revenue == null || o.revenue === '' ? null : o.revenue;
  if (typeof revenue === 'number') revenue = { amount: revenue, year: null, source: '' };
  const ctx = { name: String(o.name || '').trim(), year: o.year, revenue };
  return { pages, ctx, sentences: splitSentences(pages) };
}
function run(sentences, ctx, notes) {
  const out = [], seen = new Set();
  for (const d of DETECTORS) {
    let got = [];
    try { got = d.detect(sentences, ctx); } catch (e) { if (notes) notes.push(`One rule set (${d.name}) could not run.`); else throw e; }
    for (const s of got) { const k = s.code + ':' + s.i; if (!seen.has(k)) { seen.add(k); out.push(s); } }
  }
  return out.sort((a, b) => a.i - b.i || (a.code < b.code ? -1 : 1));
}
function signalsFor(text, o) { const { ctx, sentences } = setup(text, o); return run(sentences, ctx); }
function check(input, o) {
  const notes = [], { pages, ctx, sentences } = setup(input, o), signals = run(sentences, ctx, notes);
  const findings = score(signals, sentences, ctx), prof = profile(sentences, ctx);
  const count = sentences.reduce((n, s) => n + s.norm.split(' ').length, 0);
  return { name: ctx.name, about: prof.about, profile: prof, findings, questions: questions(findings, signals, prof, ctx.year), read: pages.map(p => ({ url: p.url, title: p.title })), enough: count >= MIN_WORDS, notes };
}
module.exports = { check, signalsFor, textToPage };

},
'core/sentences.js':function(module,exports,require){'use strict';
const { norm } = require('core/normalize.js');

const MAX = 700;
const set = (s) => new Set(s.split(' '));
// Titles and the like: a name almost always follows, so never end a sentence here.
const NEVER = set('dr mr mrs ms mx prof rev fr hon gov sen rep sgt lt col gen capt pres supt atty mt ft vs v e.g i.e cf sra srta dra lic ing av');
const MONTHS = set('jan feb mar apr jun jul aug sep sept oct nov dec');
// These can end a sentence, but only believe it when a typical opener follows.
const MAYBE = set('st inc co corp ltd llc jr sr ave blvd rd etc dept assn bros approx est');
const STARTERS = set('We We\'re We\'ve They The Our It Its In On At This That These Those He She I A An You Your Join Today Now Since But And So If When Then There Here Their His Her For With From As After Before Donate Learn Read All Each Every Nosotros Somos Nuestro Nuestra El La Los Las En Este Esta');
const CLOSERS = '"\')]}\u201d\u2019\u00bb';
const OPENERS = '"\'([{\u201c\u2018\u00ab\u00bf\u00a1';
const BULLETS = /[\u2022\u25cf\u25aa\u25e6\u2023\u2219\u25a0\u25ba]| \u00b7 /;

const isLower = (c) => c !== c.toUpperCase();

// Word just before the period at `at`, without leading brackets or quotes.
function tokenBefore(s, at) {
  let a = at;
  while (a > 0 && at - a < 24 && s[a - 1] !== ' ') a--;
  while (a < at && OPENERS.indexOf(s[a]) >= 0) a++;
  return { word: s.slice(a, at), start: a };
}

// Is the single period at `at` part of an abbreviation, initial or list number?
function holds(s, at, next, sentenceStart) {
  const t = tokenBefore(s, at);
  const w = t.word.toLowerCase();
  if (!w) return false;
  if (NEVER.has(w)) return true;
  const digit = /[0-9]/.test(s[next]);
  if (w === 'no' || w === 'núm' || MONTHS.has(w)) return digit;
  if (/^[0-9]{1,3}$/.test(w)) return t.start === sentenceStart;
  const m = /^[A-Za-z\u00c0-\u024f'\u2019]{1,20}/.exec(s.slice(next, next + 24));
  // "J. A. Smith": an "A" followed by a period is another initial, not an opener.
  const opener = !!m && STARTERS.has(m[0].replace('\u2019', "'")) && s[next + m[0].length] !== '.';
  const initial = w.length === 1 && w !== t.word;
  const dotted = w.length <= 12 && /^(?:[a-z]\.){1,5}[a-z]$/.test(w);
  if (initial || dotted || MAYBE.has(w)) return !opener;
  return false;
}

// Cut one bullet-free run of text into sentences.
function cut(s) {
  const out = [];
  const end = /[.!?\u2026]+/g;
  let from = 0;
  let m;
  while ((m = end.exec(s))) {
    let j = m.index + m[0].length;
    while (j < s.length && CLOSERS.indexOf(s[j]) >= 0) j++;
    if (j >= s.length) break;
    if (s[j] !== ' ') continue;
    let k = j + 1;
    const first = k;
    while (k < s.length && k - first < 4 && OPENERS.indexOf(s[k]) >= 0) k++;
    if (k >= s.length || isLower(s[k])) continue;
    if (m[0] === '.' && j === m.index + 1 && holds(s, m.index, k, from)) continue;
    out.push(s.slice(from, j));
    from = j + 1;
  }
  if (from < s.length) out.push(s.slice(from));
  return out;
}

// Last `mark` followed by a space inside the window, or -1.
function lastBreak(win, mark) {
  const at = win.lastIndexOf(mark + ' ');
  return at > 100 ? at + 1 : -1;
}

function cap(s) {
  const out = [];
  let from = 0;
  while (s.length - from > MAX) {
    const win = s.slice(from, from + MAX + 1);
    let n = lastBreak(win, ';');
    if (n < 0) n = lastBreak(win, ',');
    if (n < 0) n = win.lastIndexOf(' ');
    if (n <= 0) n = MAX;
    out.push(win.slice(0, n).trim());
    from += n;
    while (s[from] === ' ') from++;
  }
  if (from < s.length) out.push(s.slice(from));
  return out;
}

function worthKeeping(s) {
  if (/[0-9]/.test(s)) return true;
  let n = 0;
  for (const w of s.split(' ')) {
    if (w.toLowerCase() !== w.toUpperCase() && ++n >= 3) return true;
  }
  return false;
}

function splitSentences(pages) {
  const out = [];
  const seen = new Set();
  let block = -1;
  for (const page of pages || []) {
    for (const b of (page && page.blocks) || []) {
      block++;
      for (const part of String(b.text || '').split(BULLETS)) {
        const flat = part.replace(/\s+/g, ' ').trim().replace(/^[-*\u2013\u00b7] /, '');
        for (const whole of cut(flat)) {
          // Compare whole sentences, so repeated clauses inside one long sentence survive.
          const key = whole.trim();
          if (seen.has(key)) continue;
          seen.add(key);
          for (const piece of cap(key)) {
            const text = piece.trim();
            if (!text || !worthKeeping(text)) continue;
            out.push({ i: out.length, text, norm: norm(text), url: page.url || '', heading: b.heading || '', block });
          }
        }
      }
    }
  }
  return out;
}

const BULLET_LINE = /^(?:[-*\u2013\u2022\u25cf\u25aa\u25e6\u2023\u00b7]|[0-9]{1,3}[.)])\s/;

function looksLikeHeading(line) {
  return line.length <= 70 && !BULLET_LINE.test(line) && !/[.!?\u2026;,]["')\]\u201d\u2019]{0,3}$/.test(line) &&
    line.split(/\s+/).length <= 9 && !isLower(line[0]);
}

function textToPage(text, url = '') {
  const lines = String(text || '').split(/\r\n|\r|\n|\u2028|\u2029/).map((l) => l.trim()).filter(Boolean);
  const blocks = [];
  let heading = '';
  let title = '';
  lines.forEach((line, n) => {
    const next = lines[n + 1];
    // A run of short lines is a list, so a heading needs real text right after it.
    if (next && looksLikeHeading(line) && !looksLikeHeading(next)) {
      heading = line.replace(/:$/, '');
      if (!title) title = heading;
      return;
    }
    blocks.push({ text: line, heading, tag: BULLET_LINE.test(line) ? 'li' : 'p' });
  });
  return { url, title, blocks };
}

module.exports = { splitSentences, textToPage };

},
'core/normalize.js':function(module,exports,require){'use strict';

// Accents are kept: Spanish words change meaning without them.
function norm(text) {
  return String(text == null ? '' : text)
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '') // invisible marks sit inside words
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u02BC\uFF07]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033\u00AB\u00BB\uFF02]/g, '"')
    .replace(/[\u2010-\u2015\u2212\u2E3A\u2E3B\uFE58\uFE63\uFF0D]/g, '-')
    .replace(/\s+/g, ' ') // \s covers non-breaking spaces
    .trim();
}

// Hyphenated and apostrophe words stay whole ("member-led").
function words(text) {
  return norm(text).match(/[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*/gu) || [];
}

const list = (s) => new Set(s.split(' '));

// Look like plurals or verb forms but are not, or would collide with another word.
const KEEP = list('news series species always perhaps its this is as was has his gas bus yes ' +
  'texas does thing during morning evening nothing something anything everything ceiling ' +
  'sibling pudding shilling hundred sacred naked wicked embed');

const IRREGULAR = new Map(Object.entries({
  // "unit" must stay apart from "unite"
  united: 'unite', uniting: 'unite',
  agreed: 'agree', agreeing: 'agree', freed: 'free', goes: 'go',
  controlled: 'control', controlling: 'control',
  buses: 'bus', statuses: 'status', campuses: 'campus', movies: 'movie',
  aches: 'ache', headaches: 'headache', caches: 'cache', niches: 'niche',
  changed: 'change', changing: 'change', arranged: 'arrange', arranging: 'arrange',
  exchanged: 'exchange', challenged: 'challenge', challenging: 'challenge',
  created: 'create', creating: 'create', completed: 'complete', completing: 'complete',
  competed: 'compete', competing: 'compete', restored: 'restore', restoring: 'restore',
  explored: 'explore', exploring: 'explore', ignored: 'ignore', ignoring: 'ignore',
  compared: 'compare', comparing: 'compare', declared: 'declare', declaring: 'declare',
  prepared: 'prepare', preparing: 'prepare', combated: 'combat', combating: 'combat'
}));

// "-er" is only a suffix on known verbs; "member", "corner" and "matter" are not.
const AGENTS = list('work lead found own farm rent build fund support help teach clean ' +
  'employ lend borrow organize vote drive provide advocate manage serve produce');

// Decides whether a stripped verb lost a final "e".
const NEEDS_E = new RegExp([
  '^[^aeiou]*[aeiou][^aeiouwxy]$', // vot, mak, us
  '(?:iz|v|c|ag|rg|dg|bl|tl|ais|aus|ous|eas|os)$',
  '[^aeiou](?:at|ut|id|ur|ir)$',
  '(?:[^aeiou]u|lu)(?:at|d)$', // evaluat, includ
  '[^aeiou]u$', // issu, continu
  '^.{3,}[^aeiou]in$',
  '^.{4,}is$' // organis(ing)
].join('|'));

function repair(base) {
  // Short words such as "add" and "egg" keep both letters.
  if (base.length >= 4 && /([bdgmnprt])\1$/.test(base)) return base.slice(0, -1);
  return NEEDS_E.test(base) ? base + 'e' : base;
}

function singular(w) {
  if (w.length < 4) return w;
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (/(?:sses|ches|shes|xes|zzes)$/.test(w)) return w.slice(0, -2);
  return /[^siu]s$/.test(w) ? w.slice(0, -1) : w;
}

// British "-ise" joins "-ize"; the length floor leaves "raise" and "rise" alone.
const american = (w) => w.replace(/^(.{4,})ise$/, '$1ize');

function stem(word) {
  let w = norm(word).replace(/'s?$/, '');
  if (!/^[a-z]+$/.test(w) || KEEP.has(w)) return w;
  if (IRREGULAR.has(w)) return IRREGULAR.get(w);
  w = singular(w);
  if (KEEP.has(w)) return w;
  if (IRREGULAR.has(w)) return IRREGULAR.get(w);

  const verb = /^(.*[aeiouy].*?)(ing|ed)$/.exec(w);
  if (verb && verb[1].length >= 2 && !w.endsWith('eed')) return american(repair(verb[1]));

  if (w.endsWith('er')) {
    const base = american(repair(w.slice(0, -2)));
    if (AGENTS.has(base) || /.{4,}ize$/.test(base)) return base;
  }
  return american(w);
}

module.exports = { norm, words, stem };

},
'core/profile.js':function(module,exports,require){'use strict';
// Who the group says it is. Fixed rules only; blank is better than a wrong guess.

const MAX_ABOUT = 259;

const low = (s) => String(s || '').toLowerCase()
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
  .replace(/[\u2010-\u2015]/g, '-').replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ASK = /\b(donate|donating|donation today|give today|make a gift|chip in|support us|sign up|subscribe|click|read more|learn more|join us|rsvp|register (now|today|here)|tickets?|tax[- ]deductible|your (gift|support|contribution|donation))\b/;
const EVENT = /\b(join us|rsvp|doors open|save the date|will be held|this (mon|tues|wednes|thurs|fri|satur|sun)day|\d{1,2}(:\d\d)? ?[ap]\.?m\b)/;
const QUOTE = /^["']|"[^"]{25,}"|\b(said|says)\b[^.!?]{0,40}$|^(i|my)\b/;
const VOICES = /\b(testimonials?|stories|story|what (people|members|they) (say|are saying)|quotes?|events?|calendar|news|press)\b/;

const quoted = (s, n) => QUOTE.test(n) || !!(s.block && s.block.tag === 'blockquote') ||
  VOICES.test(low(s.heading));

function namePattern(name) {
  const base = low(name).replace(/^the /, '').replace(/,? (inc|llc|incorporated)\.?$/, '').trim();
  return base ? '(?:the )?' + esc(base) + '(?:,? inc\\.?)?(?: \\([a-z&]{2,10}\\))?' : '(?!)';
}

function about(list, name) {
  const who = namePattern(name);
  const tiers = [
    new RegExp('^(?:(?:founded|established) in \\d{4}, )?' + who + '(?:, [^,.]{0,60},)? is an? '),
    /^(we are|we're) an? /,
    /^our mission is to /,
  ];
  // "is a sponsor of" or "we are a little behind" do not describe the group
  const weak = /\b(is|are|we're) an? (proud )?(little|lot|bit|few|couple|sponsor|partner|member of|recipient|finalist|great (time|way|day|place))\b/;
  let best = null;
  list.forEach((s, pos) => {
    const text = String(s.text || '').trim();
    const n = low(text);
    if (text.length > MAX_ABOUT || n.split(' ').length < 6) return;
    if (/[!?]$/.test(text) || ASK.test(n) || EVENT.test(n) || quoted(s, n) || weak.test(n)) return;
    const tier = tiers.findIndex((re) => re.test(n));
    if (tier < 0) return;
    // tax status alone says nothing about what they do
    if (/501 ?\(?c\)? ?\(?\d\)?/.test(n) && n.split(' ').length < 12) return;
    const onAbout = /about|mission|who we are/.test(low(s.url) + ' ' + low(s.heading)) ? 0 : 1;
    const key = [tier, onAbout, pos];
    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && key[1] < best.key[1])) best = { key, text };
  });
  return best ? best.text : '';
}

function founded(list, name, now) {
  const self = '(?:we|our (?:organization|group|union|coalition|center|cooperative|co-op)|' + namePattern(name) + ')';
  const verb = '(?:founded|established|formed|incorporated|started)';
  const res = [
    new RegExp('^' + self + '(?:, [^,.]{0,60},)? (?:was |were |is |has been )?(?:first |originally |officially )?' + verb + ' (?:in |back in )(\\d{4})\\b'),
    new RegExp('^' + self + ' (?:was|were) ' + verb + ' by [^.]{0,80}? in (\\d{4})\\b'),
    new RegExp('^' + verb + ' in (\\d{4})(?: by [^,.]{0,80})?, ' + self + '\\b'),
    /\b(?:since (?:our|its) founding in|since we were founded in|we (?:began|started) (?:organizing )?in) (\d{4})\b/,
    new RegExp('^' + self + ' (?:began|started) (?:organizing )?in (\\d{4})\\b'),
  ];
  const seen = new Map();
  for (const s of list) {
    const n = low(s.text);
    if (quoted(s, n)) continue;
    for (const re of res) {
      const m = n.match(re);
      if (!m) continue;
      const y = Number(m[1]);
      if (y >= 1700 && y <= now) seen.set(y, (seen.get(y) || 0) + 1);
      break;
    }
  }
  const top = [...seen].sort((a, b) => b[1] - a[1]);
  if (!top.length || (top[1] && top[1][1] === top[0][1])) return null;
  return top[0][0];
}

const STATES = ('Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|Puerto Rico');
const STATE = new RegExp('\\b(?:' + STATES + ')\\b');
const ABBR = /, (?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|PR|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/;
const AREA = /\b(County|Counties|Valley|Delta|Parish|Borough|Coast|Region|Side|Appalachia)\b/;
const CAP = "(?!(?:January|February|March|April|May|June|July|August|September|October|November|December|Spanish|English|Partnership|Coalition|Solidarity)\\b)[A-Z][A-Za-z'.-]{0,30}";
const WORDS = CAP + '(?: (?:of |the )?' + CAP + '){0,4}';
const PLACE = new RegExp('\\b([Bb]ased in|[Ll]ocated in|[Ii]n|[Aa]cross|[Tt]hroughout|[Ss]erv(?:e|es|ing))\\s+(?:the )?((?:(?:greater|rural|western|eastern|northern|southern|central) )?' +
  WORDS + '(?: (?:of|in) (?:the )?' + WORDS + ')?(?:, (?:' + STATES + '|[A-Z]{2}\\b))?)', 'g');

function place(list, name) {
  const who = namePattern(name);
  // the sentence has to be the group talking about where it works
  const self = new RegExp("^(?:we\\b|we're\\b|our (?:mission|work|members|organization|group)\\b|based in\\b|serving\\b|" + who + '\\b)|\\bwe (?:work|organize|serve|are)\\b');
  const verb = /\b(work|works|working|organiz\w*|serv(?:e|es|ing)|based|located|build\w*|fight\w*|is an?|are an?|we're an?)\b/;
  const found = new Map();
  for (const s of list) {
    const n = low(s.text);
    if (!self.test(n) || !verb.test(n) || quoted(s, n) || ASK.test(n) || EVENT.test(n)) continue;
    if (/\b(not|no longer|hope to|plan to|will)\b/.test(n)) continue;
    for (const m of String(s.text).matchAll(PLACE)) {
      const p = m[2].replace(/[.'-]+$/, '');
      if (/United States|^America\b/.test(p)) continue;
      const sure = STATE.test(p) || ABBR.test(p) || AREA.test(p) || /^(based|located) in$/i.test(m[1]);
      if (sure) found.set(p, (found.get(p) || 0) + 1);
    }
  }
  const stateOf = (p) => (p.match(STATE) || [''])[0];
  const top = [...found].sort((a, b) => b[1] - a[1] || !!stateOf(b[0]) - !!stateOf(a[0]) || b[0].length - a[0].length);
  if (!top.length) return '';
  const [a, b] = top;
  if (b && a[1] === b[1] && stateOf(a[0]) && stateOf(b[0]) && stateOf(a[0]) !== stateOf(b[0])) return '';
  return a[0];
}

const ISSUES = [
  ['housing', /\b(housing|tenants?|renters?|rents?|evictions?|evicted|landlords?|homeless(ness)?)\b/],
  ['work', /\b(workers?|wages?|labor|workplaces?|jobs|unemployment|wage theft)\b/],
  ['immigration', /\b(immigrants?|immigration|migrants?|deportations?|deported|refugees?|undocumented|asylum)\b/],
  ['food', /\b(food|hunger|hungry|groceries|meals)\b/],
  ['schools', /\b(schools?|students?|classrooms?|public education)\b/],
  ['prisons', /\b(prisons?|jails?|incarcerat\w{0,6}|parole|bail|re-?entry|decarceration)\b/],
  ['health', /\b(health ?care|health (insurance|clinics?|centers?|services|equity)|(mental|public|community|maternal) health|medicaid|medicare|clinics?|hospitals?)\b/],
  ['climate', /\b(climate|pollution|polluters?|emissions|environmental|clean (energy|air|water)|air quality)\b/],
  ['land', /\b(farmland|land trusts?|land (rights|back|use|access|ownership|loss)|stolen land)\b/],
  ['safety', /\b(public safety|community safety|gun violence|violence prevention|police|policing)\b/],
  ['voting', /\b(voters?|voting rights|register(ed)? to vote|get out the vote|ballot (measures?|initiatives?|box)|(local|state|fair) elections)\b/],
  ['disability', /\b(disability|disabilities|disabled (people|person|residents?|workers?|members?|adults|children))\b/],
];

function issues(list) {
  const seen = new Set();
  const count = new Map();
  for (const s of list) {
    const n = low(s.text);
    // repeated footers count once; asks and event notices do not describe the work
    if (seen.has(n) || ASK.test(n) || EVENT.test(n) || quoted(s, n)) continue;
    seen.add(n);
    if (/\b(we (do not|don't)|not a |food (and drinks? )?(is |will be )?(provided|served))\b/.test(n)) continue;
    for (const [code, re] of ISSUES) if (re.test(n)) count.set(code, (count.get(code) || 0) + 1);
  }
  return ISSUES.map(([c]) => c).filter((c) => count.get(c) >= 2)
    .sort((a, b) => count.get(b) - count.get(a)).slice(0, 3);
}

function profile(sentences, ctx) {
  const list = sentences || [];
  const name = (ctx && ctx.name) || '';
  return {
    about: about(list, name),
    founded: founded(list, name, (ctx && ctx.year) || 0),
    place: place(list, name),
    issues: issues(list),
  };
}

module.exports = { profile };

},
'core/score.js':function(module,exports,require){'use strict';

const { pickEvidence } = require('core/rank.js');
const { why, caveat } = require('core/explain.js');

// RULES (a signal is "strong" at strength 2 or more)
// dim  | Clear                                  | Partly                              | otherwise
// root | strong organizing AND strong win,      | one strong side, or positive root   | Don't know yet
//      | from different sentences               | strengths adding up to 2+           |
// lead | strong leadership AND strong vote,     | one strong side                     | Don't know yet
//      | or two different strength 3 kinds      |                                     |
// fund | revenue under 500k                     | revenue under 2M                    | Probably not
// fund | (no revenue: never Clear)              | strong barrier or member dues       | Don't know yet
// A strong barrier moves Probably not up to Partly, never further.
// Negative signals never lower a status; they only reach the wording and caveat.

const THRESHOLDS = Object.freeze({
  STRONG: 2,
  TOP: 3,
  WEAK_TOTAL: 2,
  TOP_KINDS: 2,
  REVENUE_CLEAR_UNDER: 500000,
  REVENUE_PARTLY_UNDER: 2000000,
  MAX_EVIDENCE: 3,
});

const CODES = Object.freeze({
  organizing: ['organizing', 'base-building', 'member-action'],
  win: ['win-law', 'win-contract', 'win-campaign'],
  leadership: ['led-by-affected', 'member-led', 'affected-owned', 'lived-experience-staff',
    'lived-experience-founder', 'affected-on-board'],
  governance: ['leaders-elected', 'members-vote'],
  barrier: ['refuses-funding', 'lost-funding', 'controversial-to-funders'],
  dues: ['member-dues'],
});

const CLEAR = 'Clear';
const PARTLY = 'Partly';
const UNKNOWN = "Don't know yet";
const UNLIKELY = 'Probably not';

const positive = (list) => list.filter((s) => s.polarity !== -1);
const strong = (list, codes) =>
  list.filter((s) => s.strength >= THRESHOLDS.STRONG && codes.includes(s.code));

function rootStatus(signals) {
  const pos = positive(signals);
  const org = strong(pos, CODES.organizing);
  const win = strong(pos, CODES.win);
  // One sentence saying both is one claim, not two pieces of support.
  if (org.some((a) => win.some((b) => a.i !== b.i))) return CLEAR;
  if (org.length || win.length) return PARTLY;
  // A repeated detector hit on one sentence must not add up.
  const best = new Map();
  for (const s of pos) {
    const key = s.i + ':' + s.code;
    best.set(key, Math.max(best.get(key) || 0, s.strength));
  }
  let total = 0;
  for (const n of best.values()) total += n;
  return total >= THRESHOLDS.WEAK_TOTAL ? PARTLY : UNKNOWN;
}

function leadStatus(signals) {
  const pos = positive(signals);
  const leads = strong(pos, CODES.leadership).length > 0;
  const votes = strong(pos, CODES.governance).length > 0;
  const kinds = CODES.leadership.concat(CODES.governance);
  const top = new Set(pos
    .filter((s) => s.strength >= THRESHOLDS.TOP && kinds.includes(s.code))
    .map((s) => s.code));
  if ((leads && votes) || top.size >= THRESHOLDS.TOP_KINDS) return CLEAR;
  return leads || votes ? PARTLY : UNKNOWN;
}

function fundStatus(signals, revenue) {
  const pos = positive(signals);
  const barrier = strong(pos, CODES.barrier).length > 0;
  if (!revenue) return barrier || strong(pos, CODES.dues).length ? PARTLY : UNKNOWN;
  if (revenue.amount < THRESHOLDS.REVENUE_CLEAR_UNDER) return CLEAR;
  if (revenue.amount < THRESHOLDS.REVENUE_PARTLY_UNDER) return PARTLY;
  return barrier ? PARTLY : UNLIKELY;
}

// A broken amount is missing information, not a small or large budget.
function usableRevenue(r) {
  return r && Number.isFinite(r.amount) && r.amount >= 0 ? r : null;
}

function factsFor(signals, revenue) {
  const years = signals.map((s) => s.year).filter(Number.isFinite);
  return {
    codes: new Set(signals.map((s) => s.code)),
    revenue,
    count: signals.length,
    against: new Set(signals.filter((s) => s.polarity === -1).map((s) => s.code)),
    newestYear: years.length ? Math.max(...years) : null,
  };
}

function score(signals, sentences, ctx) {
  const revenue = usableRevenue(ctx && ctx.revenue);
  return ['root', 'lead', 'fund'].map((dim) => {
    const own = (signals || []).filter((s) => s.dim === dim);
    const status = dim === 'root' ? rootStatus(own)
      : dim === 'lead' ? leadStatus(own)
        : fundStatus(own, revenue);
    const facts = factsFor(own, revenue);
    return {
      dim,
      status,
      why: why(dim, status, facts),
      evidence: pickEvidence(own, sentences || [], THRESHOLDS.MAX_EVIDENCE),
      caveat: caveat(dim, status, facts),
    };
  });
}

module.exports = { score, THRESHOLDS, CODES };

},
'core/rank.js':function(module,exports,require){'use strict';

const LIMIT = 220;
const SHORT = 40;

// Words that mark a concrete result rather than a general aim.
const RESULT = /\b(?:won|passed|signed|secured|ratified|enacted|overturned|blocked|ordinance|contract|law|bill|act|measure|ganamos|aprobó|ley|contrato)\b/gi;

function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

function specificity(quote) {
  const years = quote.match(/\b(?:19|20)\d\d\b/g) || [];
  const numbers = (quote.match(/\d[\d,.]{0,15}/g) || []).length - years.length;
  const results = (quote.match(RESULT) || []).length;
  // A capitalized run after a lower-case word is usually a named law, employer or place.
  const named = /[a-z,] (?:the )?[A-Z][a-z]{1,30} [A-Z][a-z]{1,30}/.test(quote) ? 1 : 0;
  return 40 * Math.min(numbers, 2) + (years.length ? 40 : 0) + 40 * Math.min(results, 2) + 30 * named;
}

// Strength outweighs the other traits; diversity is handled during selection.
function score(signal, quote) {
  const year = typeof signal.year === 'number' ? signal.year : 0;
  const recency = Math.max(0, Math.min(60, year - 1990));
  const readable = quote.length >= SHORT && quote.length <= LIMIT ? 50 : 0;
  return 1000 * (signal.strength || 1) + specificity(quote) + 2 * recency + readable;
}

function compare(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

function candidate(signal, byI) {
  const sentence = byI.get(signal.i) || {};
  const quote = clean(signal.quote || sentence.text);
  const words = new Set(quote.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  return {
    signal, quote, words,
    url: sentence.url || '',
    page: (sentence.url || '').split('#')[0],
    heading: sentence.heading || '',
    score: score(signal, quote)
  };
}

function nearDuplicate(a, b) {
  if (a.quote.toLowerCase() === b.quote.toLowerCase()) return true;
  let shared = 0;
  for (const w of a.words) if (b.words.has(w)) shared++;
  const small = Math.min(a.words.size, b.words.size);
  if (!small) return false;
  if (shared / (a.words.size + b.words.size - shared) >= 0.75) return true;
  // One quote repeated inside a longer one; very short quotes are too generic to judge this way.
  return small >= 6 && shared / small >= 0.9;
}

// Greedy: unused code first, then unused page, then best score, then fixed tie-breaks.
function select(pool, count) {
  const chosen = [];
  const codes = new Map();
  const pages = new Map();
  let left = pool;
  while (chosen.length < count && left.length) {
    let best = null;
    let bestKey = null;
    for (const c of left) {
      const key = [codes.get(c.signal.code) || 0, pages.get(c.page) || 0, -c.score,
        c.signal.i, String(c.signal.code), c.quote, String(c.signal.match), c.url];
      let order = 0;
      for (let k = 0; best && !order && k < key.length; k++) order = compare(key[k], bestKey[k]);
      if (!best || order < 0) { best = c; bestKey = key; }
    }
    chosen.push(best);
    codes.set(best.signal.code, (codes.get(best.signal.code) || 0) + 1);
    pages.set(best.page, (pages.get(best.page) || 0) + 1);
    left = left.filter(c => c !== best && !nearDuplicate(c, best));
  }
  return chosen;
}

// signal.match comes from norm text, so fold the quote the same way and keep an index map back.
function locate(quote, match) {
  const fold = ch => ch.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2010-\u2015]/g, '-').toLowerCase();
  let folded = '';
  const map = [];
  for (let i = 0; i < quote.length; i++) {
    for (const ch of fold(quote[i])) { folded += ch; map.push(i); }
  }
  const needle = fold(clean(match));
  const at = needle ? folded.indexOf(needle) : -1;
  return at < 0 ? [0, 0] : [map[at], map[at + needle.length - 1] + 1];
}

// Cut to LIMIT characters (ellipses included) at word edges, never through the match if it fits.
function trim(quote, match) {
  if (quote.length <= LIMIT) return quote;
  const [from, to] = locate(quote, match);
  let start = 0;
  if (to > LIMIT - 1) {
    const room = LIMIT - 2;
    start = Math.max(0, from - Math.max(0, Math.floor((room - (to - from)) / 2)));
    start = Math.min(start, quote.length - (LIMIT - 1));
    if (start > 0 && quote[start - 1] !== ' ') {
      const space = quote.indexOf(' ', start);
      start = space >= 0 && space < from ? space + 1 : from;
    }
  }
  let end = start + LIMIT - (start > 0 ? 1 : 0);
  if (end < quote.length) {
    end -= 1; // room for the closing ellipsis
    const space = quote.lastIndexOf(' ', end);
    if (space > start && (space >= to || to > end)) end = space;
    else if (/[\uD800-\uDBFF]/.test(quote[end - 1])) end -= 1;
  } else end = quote.length;
  const body = quote.slice(start, end).trim();
  return (start > 0 ? '…' : '') + body + (end < quote.length ? '…' : '');
}

function evidence(c, against) {
  const out = { quote: trim(c.quote, c.signal.match), url: c.url, heading: c.heading, code: c.signal.code };
  if (typeof c.signal.year === 'number') out.year = c.signal.year;
  if (against) out.against = true;
  return out;
}

function pickEvidence(signals, sentences, max = 3) {
  if (!(max >= 1)) return [];
  const limit = Math.floor(max);
  const byI = new Map((sentences || []).map(s => [s.i, s]));
  const all = (signals || []).map(s => candidate(s, byI)).filter(c => c.quote);
  const pro = all.filter(c => c.signal.polarity !== -1);
  const con = all.filter(c => c.signal.polarity === -1);

  let chosen = select(pro, con.length ? limit - 1 : limit);
  // The same words must not appear both for and against.
  const counter = select(con.filter(c => !chosen.some(p => nearDuplicate(c, p))), 1)[0];
  if (!counter && con.length) chosen = select(pro, limit);
  const out = chosen.map(c => evidence(c, false));
  if (counter) out.push(evidence(counter, true));
  return out;
}

module.exports = { pickEvidence };

},
'core/explain.js':function(module,exports,require){'use strict';
// Fixed templates for the words a user may read aloud. Everything is "what they say", never fact.

// Order is priority: the first two matches are the ones we say.
const GOOD = {
  root: [
    ['organizing', 'they organize people'],
    ['win-law', 'they won a new law or rule'],
    ['win-contract', 'they won a better contract'],
    ['win-campaign', 'they won a campaign'],
    ['win-defended', 'they stopped a win from being undone'],
    ['base-building', 'they are bringing more people in'],
    ['member-action', 'their members take action'],
    ['active-campaign', 'they are pushing for a change'],
    ['root-analysis', 'they look at why the problem happens'],
  ],
  lead: [
    ['led-by-affected', 'the people affected lead'],
    ['affected-owned', 'the people affected own it'],
    ['member-led', 'their members lead'],
    ['leaders-elected', 'members elect the leaders'],
    ['members-vote', 'members vote on choices'],
    ['affected-on-board', 'people affected are on the board'],
    ['lived-experience-founder', 'the founder has lived with the problem'],
    ['lived-experience-staff', 'some staff have lived with the problem'],
  ],
  fund: [
    ['refuses-funding', 'they turn down some kinds of money'],
    ['member-dues', 'their members pay dues'],
    ['small-donors', 'they count on small gifts'],
    ['no-paid-staff', 'they have no paid staff'],
    ['lost-funding', 'they lost some funding'],
    ['bank-refused', 'a bank turned them away'],
    ['controversial-to-funders', 'some funders avoid their kind of work'],
    ['fiscally-sponsored', 'another group handles their money'],
  ],
};

const BAD = {
  root: [
    ['win-reversed', 'at least one win was later undone'],
    ['service-only', 'their work is direct help'],
    ['direct-service', 'they give direct help'],
  ],
  lead: [
    ['outside-led', 'some leaders come from outside the community'],
    ['appointed-board', 'their board is appointed'],
  ],
  fund: [
    ['large-endowment', 'they have a large fund saved up'],
    ['government-funded', 'they get government money'],
    ['foundation-funded', 'foundations give them money'],
    ['corporate-funded', 'companies give them money'],
  ],
};

const UNKNOWN = {
  root: 'What we read does not say enough about how they work for lasting change.',
  lead: 'What we read does not say enough about who leads them.',
  fund: 'What we read does not say enough about how they get money.',
};
const SERVICE_ONLY = 'What we read is about direct help. That matters too, but it is a different kind of work.';
const OWN_WORDS = 'This comes from their own words. We did not check it.';
const SMALL = 500000; // below this yearly revenue we call a group small
const WINS = ['win-law', 'win-contract', 'win-campaign', 'win-defended'];

const has = (facts, code) => Boolean(
  (facts.codes && facts.codes.has(code)) || (facts.against && facts.against.has(code)));

const pick = (table, dim, facts) =>
  (table[dim] || []).filter(([code]) => has(facts, code)).map(([, words]) => words);

const say = (parts) => `They say ${parts.slice(0, 2).join(', and that ')}.`;

function money(revenue) {
  if (!revenue || !Number.isFinite(revenue.amount) || revenue.amount < 0) return null;
  // Manual commas: output must not depend on the machine's locale.
  const n = String(Math.round(revenue.amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const year = revenue.year ? ` in ${revenue.year}` : '';
  return { small: revenue.amount < SMALL, text: `Their yearly revenue was $${n}${year}.` };
}

const revenueLine = (m) => (m.small ? `They are small. ${m.text}` : m.text);

function why(dim, status, facts) {
  const f = facts || {};
  const good = pick(GOOD, dim, f);
  const bad = pick(BAD, dim, f);
  const rev = dim === 'fund' ? money(f.revenue) : null;

  if (status === 'Probably not' && dim === 'fund') {
    if (bad.length) return `${say(bad)} Others may already fund them.`;
    if (rev) return `${rev.text} Others may already fund them.`;
    return 'What we read suggests other funders may already support them.';
  }
  if (status === 'Clear' || status === 'Partly') {
    if (good.length) return say(good);
    if (rev) return revenueLine(rev);
    if (dim === 'root' && has(f, 'service-only')) return SERVICE_ONLY;
    if (dim === 'fund' && has(f, 'budget-mentioned')) return 'They share some facts about their budget.';
    return status === 'Clear'
      ? 'What they say points to a yes on this question.'
      : 'What they say answers only part of this question.';
  }
  // Don't know yet (and any status we do not expect).
  if (dim === 'root' && !good.length && (has(f, 'service-only') || has(f, 'direct-service'))) {
    return SERVICE_ONLY;
  }
  if (good.length) return `${say(good.slice(0, 1))} We need more to tell.`;
  if (bad.length) return `${say(bad.slice(0, 1))} We need more to tell.`;
  if (rev) return revenueLine(rev);
  return UNKNOWN[dim] || 'What we read does not say enough to tell.';
}

function caveat(dim, status, facts) {
  const f = facts || {};
  const good = pick(GOOD, dim, f);
  const bad = pick(BAD, dim, f);
  const noAnswer = status !== 'Clear' && status !== 'Partly' && !(status === 'Probably not' && dim === 'fund');

  if (dim === 'root') {
    if (has(f, 'win-reversed')) return 'They say at least one win was later undone.';
    if (WINS.some((c) => has(f, c))) return "We can't tell if these wins are still in effect.";
    if (has(f, 'active-campaign')) return "We can't tell if this campaign is still going.";
    if (good.length && (has(f, 'direct-service') || has(f, 'service-only'))) return 'They also say they give direct help.';
  } else if (dim === 'lead') {
    if (good.length && bad.length) return `They also say ${bad[0]}.`;
    if (good.length) return "We can't tell how much say these people have day to day.";
  } else if (dim === 'fund') {
    // why() already spoke the revenue when it had nothing else to say
    const rev = money(f.revenue);
    const spoken = status === 'Probably not' ? !bad.length : !good.length && (!noAnswer || !bad.length);
    if (status === 'Probably not' && good.length) return `They also say ${good[0]}.`;
    if (status !== 'Probably not' && good.length && bad.length) return `They also say ${bad[0]}.`;
    if (rev && !spoken) return rev.text;
    if (has(f, 'budget-mentioned')) return 'A budget alone does not show how hard it is to raise money.';
    if (!noAnswer) return 'Funding can change from year to year.';
  }
  if (noAnswer) return 'That does not mean the answer is no. You could ask them.';
  return OWN_WORDS;
}

module.exports = { why, caveat };

},
'core/questions.js':function(module,exports,require){'use strict';
// Questions a giver can send to the group. Fixed rules; at most one per topic.

const WINS = ['win-law', 'win-contract', 'win-campaign'];
const CLAIMS = ['led-by-affected', 'member-led', 'affected-owned'];
const GOVERNANCE = ['leaders-elected', 'members-vote'];
const OUTSIDE = ['appointed-board', 'outside-led'];
const OLD_AFTER = 3; // years
const LAST = 'What would more money let you do?';

// Keeps the list at three when little is missing; easy for a volunteer to answer.
const FILLERS = [
  'How can people get involved, besides giving money?',
  'What is the hardest part of your work right now?',
];

// Lower rank is asked first: things that changed, then gaps, then follow-ups.
const q = (rank, text) => ({ rank, text });

// Questions that assume something happened need more than a hint.
const firm = (signals, code) => signals.some(s => s.code === code && !(s.strength < 2));

function rootQuestion(status, signals, codes, year) {
  if (firm(signals, 'win-reversed')) return q(0, 'What are you doing now that the win was undone?');

  let win = null;
  for (const s of signals) {
    if (WINS.includes(s.code) && s.year && !(s.strength < 2) && (!win || s.year > win.year)) win = s;
  }
  // Without today's year we cannot call a win recent, so we just ask.
  const defended = win && signals.some(s => s.code === 'win-defended' && s.year >= win.year);
  if (win && !defended && (!year || year - win.year >= OLD_AFTER)) {
    return q(2, `Is the ${win.year} win still in effect?`);
  }

  if (codes.has('direct-service') || codes.has('service-only')) {
    return q(1, 'What do you think causes the need you see, and what could change it?');
  }
  if (status === "Don't know yet") {
    return q(1, 'Are you working to change what causes the problem? If so, how?');
  }
  if (status === 'Partly' && !codes.has('active-campaign')) {
    return q(3, 'What change are you working toward right now?');
  }
  return null;
}

function leadQuestion(status, codes) {
  const has = list => list.some(c => codes.has(c));
  if (has(OUTSIDE)) return q(0, 'How do the people most affected have a say in big decisions?');
  if (has(GOVERNANCE)) return null;
  if (has(CLAIMS)) return q(2, 'How are your leaders chosen?');
  // Staff or founder experience does not say who decides.
  if (status !== 'Clear') return q(1, 'Who makes the big decisions?');
  return null;
}

function fundQuestion(status, signals, codes) {
  if (firm(signals, 'lost-funding')) return q(0, 'How has losing funding affected your work?');
  // A budget figure alone says nothing about where money comes from.
  const sourced = [...codes].some(c => c !== 'budget-mentioned');
  if (!sourced || status === "Don't know yet") return q(1, 'Where does most of your money come from?');
  if (status === 'Probably not') return q(3, 'What is hardest to find funding for?');
  return null;
}

// year is optional: today's year, used to tell old wins from recent ones.
function questions(findings, signals, profile, year) {
  const all = (signals || []).filter(Boolean);
  const info = dim => {
    const mine = all.filter(s => s.dim === dim);
    const found = (findings || []).find(f => f && f.dim === dim);
    return {
      status: found ? found.status : (mine.length ? '' : "Don't know yet"),
      signals: mine,
      codes: new Set(mine.map(s => s.code)),
    };
  };
  const root = info('root'), lead = info('lead'), fund = info('fund');
  const now = year || (profile && profile.year);

  const picked = [
    rootQuestion(root.status, root.signals, root.codes, now),
    leadQuestion(lead.status, lead.codes),
    fundQuestion(fund.status, fund.signals, fund.codes),
  ].filter(Boolean).sort((a, b) => a.rank - b.rank).map(x => x.text);

  for (const f of FILLERS) if (picked.length < 2) picked.push(f);
  return [...picked, LAST];
}

module.exports = { questions };

},
'detect/organizing.js':function(module,exports,require){'use strict';
// Fixed rules for organizing / base-building / member action. Precision first:
// every pattern needs words that fix the people-power sense of "organize".

const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');

// People who can be organized. Deliberately no "volunteers", "events", "donors".
const WHO = '(?:tenants?|renters?|workers?|riders?|cleaners|janitors|nannies|farmers|fishers|vendors|survivors|grandparents|residents?|neighbors?|neighbours?|parents?|immigrants?|farmworkers?|drivers?|students|youth|young people|seniors|families|communities|community members|people|homeowners|domestic workers|day laborers|voters|patients|riders|members)';
const ADJ = '(?:(?:low[- ]income|low[- ]wage|working[- ]class|public[- ]housing|local|black|latino|latina|latinx|asian|immigrant|disabled|young|directly affected|our own) ){0,3}';
// "organize people to clean up" is volunteer work, not organizing
const NOT_CHORE = '(?![^.!?]{0,60}\\b(?:clean[- ]?ups?|gala|fundraiser|bake sale|food drive|potluck|festival|fun run|carpools?|field trips?|schedules?|paperwork|closets?)\\b)';

const MEMBER = '(?:members|tenants|residents|workers|parents|leaders|renters|neighbors)';

const COLL = '(?:committees?|unions?|associations?|councils?|chapters?)';
const N = '(?:(?:over |more than |nearly |about )?(?:[\\d,]+|a dozen|dozens of|hundreds of) )?';
const PRE = '(?:(?:the|their|our|fellow|other) )?(?:[\\w-]+ ){0,3}?';
// Who acts. "they" is checked against this sentence and the one before.
const ACT = `(?:we|our members|members|they|${MEMBER}|(?:our )?(?:riders|drivers|cleaners|janitors|farmers|fishers|vendors|families|youth|students|seniors|neighbours))`;
const HAVE = '(?:(?:have|has|had|then|all|also|again|\\w+ly) )?';
const PUBLIC = '(?:city hall|town hall|the capitol|the statehouse|(?:the )?(?:\\w+ )?(?:council|hearing|board meeting|commission|legislature))';
// parades, charity walks and friendly rallies are not pressure on anyone
const FUN = '(?![^.!?]{0,50}\\b(?:parade|5k|walk[- ]?a[- ]?thon|fun run|band|festival|concert)\\b)';

const RULES = [
  ['organizing', 3, `\\b(?:we|who|to|and) (?:\\w+ly )?organiz(?:e|es) (?:with )?${ADJ}${WHO}\\b${NOT_CHORE}`],
  // "The Project organizes the app delivery riders"
  ['organizing', 3, `\\b(?:organizes|we organize|organizing) ${PRE}${WHO}\\b(?!')${NOT_CHORE}`],
  ['organizing', 3, `\\b${WHO} (?:are |have been )?organiz(?:e|ing) (?:for (?:power|justice|change|their rights|our rights|better)|to (?:win|demand|fight|stop|change|pass))\\b`],
  ['organizing', 3, `\\b(?:help|helps|helping|train|trains|support|supports) ${PRE}${WHO} (?:to )?(?:form|start|build|run|launch)(?:ing)? (?:(?:their|a|an) )?(?:own )?(?:[\\w'-]+ )?${COLL}\\b`],
  ['organizing', 3, `\\b(?:${WHO}|we) (?:(?:are|have been|have) )?(?:form|forms|formed|forming) (?:(?:their|our|a|an) )?(?:own )?(?:tenants?'?|renters?'?|workers?'?|building|shop|block) ${COLL}\\b`],
  ['organizing', 3, `\\b(?:sign|signs|signing|signed) up (?:their |our )?(?:neighbors|coworkers|co-workers)\\b|\\b(?:talk|talks|talking) (?:to|with) (?:their )?(?:neighbors|coworkers|co-workers) about (?:\\w+ )?(?:union|organizing|acting together)\\b`],
  ['organizing', 2, '\\b(?:community|tenant|worker|labor|grassroots|youth|parent) organizing\\b(?! (?:committee for the (?:gala|event)))'],
  ['organizing', 2, '\\b(?:we are|is|as) an? (?:\\w+[- ]){0,2}organizing (?:group|project|center|network|collective|institute)\\b'],
  ['organizing', 2, "\\bour (?:(?!event|professional|party|wedding|closet|conference|gala|festival)[\\w-]+ )?organizers (?:(?:also|then) )?(?:help|helps|went|go|knock|meet|work with|train|sign|visit)\\b(?![^.!?]{0,60}\\b(?:events?|closets?|weddings?|conference)\\b)"],
  ['organizing', 2, `\\b(?:build|builds|building) (?:tenant|worker|renter|community|people|parent|youth|neighborhood) power\\b|\\bbring(?:s|ing)? ${PRE}${WHO} together to (?:demand|fight|win|pressure|push|stop|change)\\b`],
  ['organizing', 2, '\\b(?:we (?:are )?|we\\x27re )(?:register|registering) (?:new )?(?:voters|people, one [^.!?]{0,40}at a time)\\b'],
  ['base-building', 3, '\\bbase[- ]building\\b|\\b(?:build|builds|building) (?:a|our|the|their) (?:(?:mass|grassroots|member) )?base of (?:members|leaders)\\b'],
  ['base-building', 3, `\\b(?:we are|we're|we have|we've built|we built|building|builds|grown (?:in)?to) (?:now )?(?:a|our) base of ${N}(?:(?!customer|donor|client|tax)[\\w-]+ ){0,3}?${WHO}\\b`],
  ['base-building', 3, '\\b(?:member[- ]based|membership[- ]based|base[- ]building) (?:community )?(?:organization|group|union)\\b'],
  ['base-building', 3, "\\b(?:tenants?'?|workers'?|renters'?) unions?\\b(?! (?:station|building|hall rental))", 'self'],
  ['base-building', 2, '\\bdoor[- ]?knock(?:ing|ed|s)?\\b(?![^.!?]{0,60}\\b(?:sales|donations?|fundrais\\w*|canned|food drive)\\b)|\\bknock(?:ing|ed|s)? (?:on )?(?:\\d[\\d,]* )?doors\\b(?![^.!?]{0,60}\\b(?:sales|donations?|fundrais\\w*|deliver\\w*|carol\\w*)\\b)'],
  ['base-building', 2, `\\bdoor by door\\b[^.!?]{0,80}\\b(?:knocking|signing up|listening)\\b|\\b(?:our organizers|our members|members|we) (?:go|goes|went) door[- ]to[- ]door\\b(?![^.!?]{0,60}\\b(?:sell\\w*|sales|collect\\w*|deliver\\w*|carol\\w*|donat\\w*)\\b)`],
  ['base-building', 2, `\\bleadership (?:development|trainings?) (?:of|for|among) (?:our )?(?:members|tenants|residents|workers|parents|renters|neighbors)\\b(?![^.!?]{0,40}\\b(?:hospital|medical|physicians?)\\b)|\\b(?:develop|develops|developing|train|trains|training) (?:our )?(?:members|tenants|residents|workers|parents) (?:as|to become|into) (?:\\w+ )?(?:leaders|organizers)\\b`],
  ['base-building', 2, '\\bcommittees in (?:\\w+ )?(?:buildings|shops|workplaces|worksites|warehouses|neighborhoods|trailer parks)\\b|\\b(?:worker|tenant|renter|rider|building|shop) committees (?:meet|in|run|decide|advise)\\b'],
  ['base-building', 2, '\\b[\\d,]+ dues[- ]paying (?:tenant|worker|renter|resident|parent|family) (?:members|households)\\b'],
  ['member-action', 3, `\\b${ACT} ${HAVE}(?:testified|picketed|went on strike|walked off the job|lobbied|protested|occupied)\\b${FUN}`],
  ['member-action', 3, `\\b${ACT} ${HAVE}(?:rallied(?! (?:around|round|behind|to (?:raise|help|collect|support|save the (?:date|garden))))|marched)\\b${FUN}`],
  ['member-action', 3, `\\b${ACT} ${HAVE}(?:packed|filled|crowded) (?:(?:the|a|every) )?(?:buses|${PUBLIC}|hearing room|chambers?)\\b`],
  ['member-action', 3, `\\b${ACT} ${HAVE}(?:spoke|spoke out|showed up|turned out|lined up to speak) (?:at|before) ${PUBLIC}\\b`],
  ['member-action', 3, `\\b${ACT} ${HAVE}(?:delivered|brought|presented|hand[- ]delivered) (?:their|our) (?:demands|petitions?)\\b|\\b${ACT} ${HAVE}(?:wrote|gave|delivered) testimony\\b|\\b${ACT} ${HAVE}(?:confronted|met face to face with) (?:the |their |our )?(?:mayor|landlord|lawmakers|legislators|council)\\b`],
  ['member-action', 3, `\\b(?:rent strikes?|rent[- ]striking)\\b|\\b${ACT} ${HAVE}(?:stopped paying|withheld|are withholding) (?:(?:their|our|the) )?rent\\b`],
  ['member-action', 2, '\\b(?:picket lines?|picketed|picketing|(?:held|holds|hold) (?:a )?pickets?|(?:we|members|workers|tenants|residents) (?:\\w+ )?picket)\\b'],
].map(([code, strength, src, need]) => ({ code, strength, need, re: new RegExp(src, 'g') }));

// Sentences about who a funder gives to, not what the group does
const FUNDED = /\b(?:grantees?|we (?:fund|make grants to|give grants to)|our partners?)\b/;
const PEOPLE = new RegExp(`\\b${WHO}\\b`);

// History lessons, job ads and hobby senses that share the words
const SENTENCE_SKIP = /\b(?:organized crime|(?:history|book|film|exhibit|lecture|course|class|museum) (?:of|on|about)[^.!?]{0,60}(?:rent strike|organizing|picket|tenant union)|picket fences?)\b/;

function detect(sentences, ctx) {
  const out = [];
  let prev = null;
  for (const s of sentences) {
    const t = s.norm;
    const before = prev && (prev.block === s.block || prev.heading === s.heading) ? prev.norm : '';
    prev = s;
    if (SENTENCE_SKIP.test(t)) continue;
    // hyphenated words read as a quote signature in subject.js
    const who = subject({ text: s.text.replace(/(\w)-(?=\w)/g, '$1 ') }, ctx);
    if (who === 'other') continue;
    const seen = new Set();
    for (const { code, strength, need, re } of RULES) {
      if (seen.has(code) || (need === 'self' && who !== 'self')) continue;
      if (code !== 'organizing' && FUNDED.test(t)) continue;
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(t))) {
        // "they" counts only when people were just named
        if (m[0].startsWith('they ') && !PEOPLE.test(`${before} ${t.slice(0, m.index)}`)) continue;
        const c = scope(t, m.index, m.index + m[0].length);
        if (c.negated || c.planned || c.hypothetical || c.asked) continue;
        seen.add(code);
        out.push({ dim: 'root', code, polarity: 1, strength, i: s.i, quote: s.text, match: m[0], lang: 'en' });
        break;
      }
    }
  }
  return out;
}

module.exports = { name: 'organizing', detect };

},
'core/scope.js':function(module,exports,require){'use strict';
// Is the match really a claim about now? Looks only at nearby words, so cost per call is fixed.

const BACK = 300;

// Phrases that hold a negator but do not negate. Blanked at equal length so offsets hold.
const HARMLESS = /\bnot (?:only|just|merely|simply|to mention)\b|\bno (?:doubt|matter|wonder)\b|\bwithout (?:a doubt|question|exception|fail)\b|\bnothing about us,? (?:- )?without us\b|\b(?:never|not|won't|will not|haven't|have not) (?:stop|stops|stopped|give up|given up|gave up|back(?:ed)? down)\b/g;

// Where one clause stops and the next begins.
const EDGE = /[;!?]|[.:](?= )| - |\b(?:but|however|although|though|whereas|except|until)\b|, (?:yet|while|which|so|because)\b|,? and (?=(?:we|our|they)\b)|, (?=(?:we|our|they|members|tenants|workers|residents|today|now|instead)\b)/g;
// "if we ..., we ..." stays conditional across the comma.
const HARD_EDGE = /[;!?]|\.(?= )|\b(?:but|however)\b/g;

const NOT_VERB = /\b(?:not|never|cannot|nobody|none|nor|neither|(?:fail|fails|failed|failing|unable|refuse|refuses|refused|yet) to|stopped|ceased)\b|n't\b/;
// These negate only the phrase that follows, so any comma ends them.
const NOT_PHRASE = /\b(?:no|without|lack|lacks|lacking|rather than|instead of|in place of)\b[^,]*$/;
const NOT_AFTER = /^,? (?:is|are|was|were|has|have)(?: not|n't| never) (?:been )?(?:our|something|part|what|how|a goal|a priority|possible|yet)\b/;

const PLAN = /\b(?:(?:hope|hopes|hoping|plan|plans|planning|aim|aims|aiming|intend|intends|intending|strive|strives|striving|aspire|aspires|aspiring|seek|seeks|seeking|want|wants|looking|going|preparing|about) to|(?:goal|aim|hope|dream|plan|vision) (?:is|was)|(?:work|works|working|build|builds|building) towards?|dream of|dreams of|envision|envisions|in the future|someday|one day)\b|\bwill\b(?! (?:continue|keep|of|power)\b)|'ll\b(?! (?:continue|keep)\b)/;
const PLAN_AFTER = /^,? (?:will\b(?! (?:continue|keep)\b)|is (?:our|the) (?:goal|aim|hope|dream|plan|next step)\b)/;
// "will" as a noun is not a plan.
const WILL_NOUN = /\b(?:political|free|good|living|popular|collective|the|their|our|at) will\b/g;

const MAYBE = /\b(?:could|would|should|might|imagine|imagines|suppose|may be able)\b/;
const MAYBE_AFTER = /^,? (?:could|would|should|might)\b/;
const IF = /\bif (?:we|our|the|enough|every|all|more)\b|\bwhat if\b|\bwhether\b/;

const VERB = '(?:join|donate|give|sign|support|help|volunteer|become|get involved|take action|rsvp|register|call|contact|tell|email|stand with|chip in|pledge|attend|come|subscribe|organize with|fight with)';
const COMMAND = new RegExp('^["\'(* ]{0,4}(?:(?:please|so|now|today|and)[, ]{1,2})?' + VERB + '\\b');
const INVITE = /\b(?:join us|please (?:join|donate|give|sign|support|help)|we invite you|we need you|we need your|you can|your (?:gift|donation|support) (?:will|can|helps)|(?:will|can|would) you)\b/;

function clauseStart(norm, start, edge) {
  const lo = Math.max(0, start - BACK);
  // Read a little past start: some edges are only known by the word that follows.
  const win = norm.slice(lo, start + 20);
  let from = lo;
  edge.lastIndex = 0;
  for (let m; (m = edge.exec(win)) && lo + m.index < start;) from = Math.min(start, lo + m.index + m[0].length);
  return from;
}

function isQuestion(norm, start) {
  const hit = /[?!.](?=["')]{0,3}(?: |$))/.exec(norm.slice(start, start + 600));
  return !!hit && hit[0] === '?';
}

function scope(norm, start, end) {
  const from = clauseStart(norm, start, EDGE);
  const clean = (s) => s.replace(HARMLESS, (m) => '_'.repeat(m.length));
  // Negators inside the match are left alone: "no paid staff" is the claim itself.
  const before = clean(norm.slice(from, start));
  const span = norm.slice(from, end).replace(WILL_NOUN, ' ');
  const after = norm.slice(end, end + 60);
  const wide = norm.slice(clauseStart(norm, start, HARD_EDGE), end);
  return {
    negated: NOT_VERB.test(before) || NOT_PHRASE.test(before) || NOT_AFTER.test(after),
    planned: PLAN.test(span) || PLAN_AFTER.test(after),
    hypothetical: MAYBE.test(span) || MAYBE_AFTER.test(after) || IF.test(wide),
    asked: isQuestion(norm, start) || COMMAND.test(norm.slice(from, from + 60)) || INVITE.test(norm.slice(from, end)),
  };
}

module.exports = { scope };

},
'core/subject.js':function(module,exports,require){'use strict';
// Who a sentence credits. Precision matters: praising a group for another's win is the worst error.

// Words that end an organization-style proper name.
const KIND = '(?:Coalition|Alliance|Union|Association|Federation|Network|Foundation|Fund|Center|Centre|Project|Council|Institute|Society|Committee|League|Collective|Cooperative|Co-op|Partnership|Trust|Initiative|Organization|Organisation|Services|Ministries|Caucus|Campaign|Workers|Tenants|Church|Clinic)';
const NAMED = new RegExp('\\b((?:[A-Z][\\w\'&-]{0,30} ){0,4}' + KIND + '\\b(?: (?:of|for) (?:the )?[A-Z][\\w-]{0,30}(?: [A-Z][\\w-]{0,30}){0,2})?)', 'g');
// "Our partner X", "grantees such as": the actor is someone we know, not us.
const OTHER_ROLE = /\b(?:our|a) (?:partners?|grantees?|allies|member organi[sz]ations?|affiliates?|funders?|sponsors?|friends at)\b(?! (?:and|&) (?:we|i)\b)|\b(?:grantees?|partners?|groups|organi[sz]ations) (?:such as|like|including)\b|\bwe (?:fund|funded|support|supported|award|awarded|grant|granted)(?: \w+){0,3} (?:groups|organi[sz]ations|nonprofits) (?:that|who|which)\b/;
const GOV_ACTOR = /\b(?:led|passed|launched|introduced|organi[sz]ed|created|championed|won|filed) by (?:the |a )?(?:[\w-]+ ){0,3}(?:city council|council|legislature|mayor|governor|county|state|senator|representative|department|agency|commission|board of supervisors|company|university)\b|^(?:the )?(?:[\w-]+ ){0,2}(?:city council|legislature|mayor|governor|county commission|board of supervisors|state senate|senator \w+) (?:has |have )?(?:passed|approved|voted|signed|adopted|introduced|launched|announced|created)\b/;
// Staff biography of jobs held elsewhere.
const PAST_JOB = /\b(?:before (?:joining|coming to|working (?:at|with|for))|prior to (?:joining|coming|working|her|his|their)|previously,? (?:s?he|they) |(?:s?he|they) (?:previously|formerly)\b|in (?:her|his|their) (?:previous|prior|former|last) (?:role|job|position)|(?:s?he|they) (?:also )?(?:spent (?:\w+ ){0,3}(?:years|decade)|worked (?:as|at|for)|served as|got (?:her|his|their) start))/i;
// A news quote or report about someone.
const SAID = /["\u201d],? (?:said|says) |\b(?:said|says|according to|reported) (?:the )?(?:mayor|senator|councilmember|council member|governor|representative|spokesperson|[A-Z]\w+ (?:[A-Z]\w+ )?of the\b)/;
const PERSONAL = /^["\u201c'](?=.*\b(?:i|my|me)\b)/i;
// Signature after a quote: the dash must stand apart, so "dues-paying tenant" is not one.
const THEY_HELPED = /(?:["\u201d.!?] ?[-\u2013\u2014]{1,2}| (?:--?|\u2013|\u2014)|\u2014) ?[A-Z][a-z]+(?: [A-Z]\.?[a-z]*)?, (?:a |an )?(?:[a-z]+ )?(?:[Cc]lient|[Rr]esident|[Pp]articipant|[Pp]arent|[Tt]enant|[Vv]olunteer|[Dd]onor|[Nn]eighbor|[Mm]ember)\b[^.!?]{0,40}[.!?]?$/;
// The group talking about itself without "we".
const OWN = /^(?:this (?:group|organi[sz]ation|union|coalition|co-?op|cooperative)\b|(?:the|our) (?:membership|members)\b|neighbou?rs here\b|members\b)|\bour (?:residents|members|neighbou?rs)\b/i;
// "Join the Lantern Society", "give through X": an invitation, not credit to someone.
const INVITE = /^(?:join|give|donate|become|visit|come)\b|^you can\b/i;

const SELF_WORD = /\b(?:we|our|ours|us|we've|we're|we'll|we'd)\b/i;
// "US" the country must not read as "us".
const COUNTRY = /\b(?:U\.S\.(?:A\.)?|US(?:A)?)(?![\w'])/g;
const ALLIED = /\b(?:with|alongside|together with|joined by|joining)\b[^.!?]{0,90}\b(?:we|our)\b|\b(?:we|our members)\b[^.!?]{0,90}\b(?:with|alongside|together with)\b|\b(?:and|&) (?:we|our)\b|\bwe (?:and|&|joined|helped|co-)/i;

const SKIP = new Set(['the', 'of', 'for', 'and', 'a', 'an', '&', 'in', 'on', 'inc', 'inc.', 'llc']);
const GENERIC = new Set(['community', 'center', 'coalition', 'alliance', 'union', 'project', 'network', 'foundation', 'fund', 'association', 'council', 'city', 'county', 'united', 'north', 'south', 'east', 'west', 'eastside', 'westside', 'northside', 'southside', 'neighborhood', 'people', 'family', 'national', 'american', 'new', 'action', 'justice', 'workers', 'tenants']);

const flat = s => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z0-9'&]+/g, ' ').trim();

// Full name, name without leading "The"/trailing "Inc", acronym, and distinctive two-word or long one-word starts.
function aliases(name) {
  const clean = String(name || '').replace(/[,.]? +(?:inc|llc|ltd)\.?$/i, '').trim();
  const out = { loose: [], exact: [] };
  if (!clean) return out;
  const full = flat(clean).replace(/^the /, '');
  if (full.length > 2) out.loose.push(full);
  const parts = clean.split(/[\s-]+/).filter(w => w && w.toLowerCase() !== 'the');
  const main = parts.filter(w => !SKIP.has(w.toLowerCase()));
  if (main.length >= 3) {
    out.exact.push(main.map(w => w[0].toUpperCase()).join(''));
    const all = parts.filter(w => w !== '&').map(w => w[0].toUpperCase()).join('');
    if (!out.exact.includes(all)) out.exact.push(all);
    out.loose.push(flat(main.slice(0, 2).join(' ')));
  }
  if (main.length >= 2) {
    const first = main[0].toLowerCase();
    if (first.length >= 5 && !GENERIC.has(first)) out.exact.push(main[0]);
    if (main.length === 2 && GENERIC.has(first)) out.loose.push(flat(main.join(' ')));
  }
  return out;
}

function findSelfName(text, al) {
  const f = ' ' + flat(text) + ' ';
  for (const a of al.loose) {
    const at = f.indexOf(' ' + a + ' ');
    const poss = at < 0 ? f.indexOf(' ' + a + "'s ") : at;
    if (poss >= 0) return true;
  }
  return al.exact.some(a => new RegExp('\\b' + a.replace(/[^\w]/g, '') + '\\b').test(text));
}

// Capitalized organization names that are not this group.
function otherNames(text, al) {
  const found = [];
  for (const m of text.matchAll(NAMED)) {
    const n = m[1].replace(/^(?:(?:The|Our|We|In|At|With|And|A|An|When|After|Today|Now) )+/, '');
    if (!n.includes(' ')) continue; // a lone "Tenants" or "Council" is not a name
    // "Our Organizing Committee" is ours; partners were already caught above.
    if (/^Our /.test(m[1])) continue;
    if (!findSelfName(n, al)) found.push({ name: n, at: m.index });
  }
  return found;
}

function subject(sentence, ctx) {
  const s = sentence || {};
  const text = String(typeof s === 'string' ? s : s.text || s.norm || '').slice(0, 2000);
  if (!text) return 'unknown';
  const al = aliases(ctx && ctx.name);
  const low = text.toLowerCase().replace(/[\u2018\u2019]/g, "'");

  if (PERSONAL.test(text) || THEY_HELPED.test(text)) return 'other';
  if (PAST_JOB.test(text)) return 'other';
  if (OTHER_ROLE.test(low)) return 'other';

  const named = findSelfName(text, al);
  const we = SELF_WORD.test(text.replace(COUNTRY, ' '));
  if (SAID.test(text)) return 'other';
  if (GOV_ACTOR.test(low) && !/\b(?:we|our members)\b/i.test(text)) return 'other';

  const others = otherNames(text, al);
  if (INVITE.test(text) && !we) return named ? 'self' : 'unknown';
  if (others.length && !we && !named && OWN.test(text)) return 'unknown';
  if (others.length) {
    if (named) return 'self';
    // Allies are fine when we are also an actor.
    if (we && (ALLIED.test(text) || /\bwe\b/i.test(text.slice(0, others[0].at)))) return 'self';
    if (we) return 'unknown';
    return 'other';
  }
  return named || we ? 'self' : 'unknown';
}

module.exports = { subject };

},
'detect/wins.js':function(module,exports,require){'use strict';
// Concrete changes a group says it won. A goal, a gift or another group's win emits nothing.
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');
const { when } = require('core/dates.js');

// Result nouns. "law" results change rules; "deal" results bind a company or owner.
const LAW = /\b(?:laws?(?! (?:school|firm|clinic|enforcement|office|student))|ordinances?|legislation|bills?(?: of rights)?|(?:hb|sb|ab|house bill|senate bill|assembly bill) ?\d{1,5}|ballot (?:measure|initiative|question)s?|(?:proposition|measure) \d{1,4}[a-z]?|amendment|moratorium|rent (?:control|stabilization|cap)|just[- ]cause(?: eviction)?|right to counsel|(?:pay|wage|safety|labor) standard|(?:ban|cap|limit) on [a-z]{3,20}|[a-z]{2,20} act)\b/;
const DEAL = /\b(?:(?:community[- ])?(?:benefits?|binding|written|signed|legally binding) agreements?|collective bargaining agreements?|agreements?|contracts?|settlement|(?:a|the) deal)\b/;
const GAIN = /\b(?:repairs|fix (?:the|our|their) (?:heat|roof|elevators?|boiler|plumbing|leaks|mold)|new (?:boilers?|roofs?|elevators?|windows|crosswalks?)|back ?(?:wages|pay)|(?:stolen|unpaid) (?:wages|tips)|polic(?:y|ies)|paid (?:sick|family) (?:leave|days|time)|sick days|living wage|wage floor|minimum (?:wage|pay)|\$\d{1,3}(?:\.\d\d)? (?:an hour|per hour|wage|minimum)|(?:pay |wage )?raises?|rent (?:reductions?|freeze|rollback)|voting rights|crosswalks?|bus (?:route|line|service)|air conditioning|translat(?:ors|ion services)|restorative [a-z]+|(?:\d[\d,]{0,8} )?affordable (?:units|homes|apartments))\b/;
const THING = /\b(?:pipeline|incinerator|landfill|(?:new )?(?:jail|prison)(?: expansion)?|detention center|data center|compressor station|stadium|highway (?:expansion|widening)|(?:power|gas|asphalt|chemical|cement) plant|plant|warehouse|quarry|mine|(?:air |water |building |zoning )?permit|rezoning|project|development|demolition|privatization|sell[- ]off|(?:school |clinic |hospital |library |branch )?closures?|(?:rent|fare|rate|fee|toll) (?:increases?|hikes?)|(?:budget |service )?cuts|mass evictions?|(?:plan|proposal) to [a-z]+)\b/;

// Past tense only: "we fight to win" is a goal.
const GET = /\b(?:won|secured|passed(?! (?:away|out|on|by|over|down|up|along|around)\b)|enacted|adopted|approved|ratified|negotiated|recovered|forced|got|signed|reached|set|created|banned|restored|agreed to|extracted|pressured|made|wrung|clawed back)\b/g;
const STOP = /\b(?:stopped(?! (?:by|in|at|to)\b)|blocked|defeated|halted|killed|beat back|beat|shut down|derailed|overturned|repealed|denied|rejected|withdrew|cancell?ed|scrapped|dropped|pulled|fought off|turned back|saved)\b/g;
// Result first: "the ordinance is now law", "the permit was denied".
const PASSIVE = /\b(?:(?:was |were |been |got )(?:finally |later )?(?:passed|enacted|ratified|approved|adopted|signed|secured|won|extracted|restored|stopped|blocked|defeated|halted|cancell?ed|scrapped|withdrawn|denied|rejected|dropped|killed)|signed into law|became law|is now (?:the )?law|passed|will not be built|won't be built|is (?:dead|off the table))\b/g;
const STOPPED_IT = /\b(?:stopped|blocked|defeated|killed|beat|halted) (?:it|them|that|this)\b/;

const NOT_A_WIN = /\b(?:awards?|award-winning|grants?(?! permits?)|prizes?|championships?|raffles?|trophy|tournament|scholarships?|recognition|hearts|lottery|bid|milestone|win-win|cook-off|contest|game|match)\b/;
const REVERSED = /\b(?:struck down|no longer in (?:force|effect)|(?:was|were|been) (?:later )?(?:repealed|overturned|reversed|gutted)|rolled it back)\b/;
const BEFORE_BAD = /\b(?:to|will|would|could|should|must|may|might|can|if|until|unless|hope[sd]?|not|never|no|nearly|almost)\b(?: [a-z']{1,15}){0,2} ?$/;
const WISH = /\b(?:we (?:need|want|demand|seek|aim|hope|plan)|fight(?:ing)? (?:for|to)|push(?:ing)? (?:for|to)|asking|calling (?:for|on)|urg(?:e|ing)|help us|join us|our goals?|next up|working (?:for|to|toward)|campaign(?:ing)? for|should|must|would|could|if)\b/;
const MONEY_BILL = /\b(?:medical|utility|water|electric|energy|gas|phone|hospital|heating|their|his|her|my|unpaid|pay|paid|paying) (?:\w{1,12} )?bills?\b/;
const OFFICIAL = /\b(?:congress|legislature|lawmakers|council(?:members)?|voters|governor|mayor|senate|assembly|board|state|city|county|commission(?:ers)?|court|judge|agency|department|district)\b/;
const COMPANY = /\b(?:company|employer|landlord|owners?|management|developer|corporation|university|hospital|school|district|boss(?:es)?|contractor|chain)\b/;
const US = /\b(?:we|our|us|members|neighbors|tenants|workers|residents|parents|students|riders|drivers|renters|organizers|campaign|coalition)\b/;
const ACTION = /\b(?:we|our|members|neighbors|tenants|workers|residents|parents|students|riders|drivers|renters|organizers)\b[^.!?]{0,90}\b(?:testif|rall|march|organiz|campaign|petition|packed|filled|knock|struck|strike|wrote|pushed|pressur|fought|showed up|turned out|lobb|picket)|\b(?:after|thanks to) (?:[a-z0-9,']{1,15} ){0,6}(?:testif|rall|march|organiz|petition|pressure|campaign|strike|picket|protest)/;
const ALLY = /\b(?:our|a) (?:partners?|allies|grantees?)\b|\b(?:grantees?|partners) /;
const WIN_HEAD = /\b(?:what we(?:'ve| have)? won|we won|wins?|victor(?:y|ies)|what we(?:'ve| have) (?:changed|done together))\b/;
const NOT_WIN_HEAD = /\b(?:award|want|how to|help|next|will|to win|win-win|prize|raffle)\b/;

const winHeading = (h) => WIN_HEAD.test(h) && !NOT_WIN_HEAD.test(h);

function lawHit(obj, text) {
  const m = LAW.exec(obj);
  if (!m) return null;
  const w = m[0];
  if (/\bbills?\b/.test(w) && !/bill of rights|(?:house|senate|assembly) bill \d/.test(w)) {
    // "Bill" the person or an invoice: need an article or a lawmaking word in front.
    if (MONEY_BILL.test(obj) || !/\b(?:the|a|an|this|that|our|first|state|senate|house|reform|\d{4}|[a-z]+(?:ing|tion)) (?:[a-z'-]{1,20} ){0,3}bills?\b|^ ?bills\b/.test(obj)) return null;
  }
  if (/ act$/.test(w) && !/[A-Z][A-Za-z]+ Act\b/.test(text)) return null;
  return m;
}

// Which code does a gained result earn? verb may be '' for list items.
function gained(verb, obj, s, around) {
  const n = s.norm;
  let m;
  if ((m = DEAL.exec(obj))) {
    // A service or business contract is not a win; a deal needs workers, an owner or pressure.
    if (/contracts? (?:to (?:provide|run|operate|deliver)|from|with the (?:city|county|state) to)|\b(?:state|government|service|federal) contracts\b/.test(n)) return null;
    const party = /\b(?:union|bargaining|first contract|workers|local \d+)\b/.test(around) || (COMPANY.test(n) && US.test(around) && /\b(?:tenants|workers|residents|neighbors|drivers|riders|students|renters|after|pressur\w*|campaign|organiz\w*|strike|forced|wrung|extracted)\b/.test(around));
    return party ? ['win-contract', m] : null;
  }
  if ((m = /\b(?:back ?(?:wages|pay)|(?:stolen|unpaid) (?:wages|tips))\b/.exec(obj))) return /\bclients?\b/.test(n) ? null : ['win-campaign', m];
  if ((m = lawHit(obj, s.text))) return ['win-law', m];
  if ((m = GAIN.exec(obj))) {
    if (/\b(?:insurance|privacy|cookie|refund) polic/.test(obj)) return null;
    if (/^(?:repairs|fix |new )/.test(m[0]) && !/\b(?:landlords?|tenants?|management|owner|housing authority|city|district)\b/.test(around) && !winHeading(around)) return null;
    // "We adopted a policy" or "we created a program" is the group's own housekeeping.
    if (/^(?:adopted|approved|enacted|passed|set|created|signed|made|reached)$/.test(verb) && !/\b(?:our campaign|we won|after|pressur|organiz)/.test(n) && !OFFICIAL.test(n) && !COMPANY.test(n)) return null;
    return ['win-campaign', m];
  }
  return null;
}

function stopped(verb, obj, n) {
  const m = THING.exec(obj) || (/^(?:overturned|repealed|defeated|killed|blocked)$/.test(verb) && LAW.exec(obj));
  if (!m) return null;
  // "dropped off at the project", "saved for the development" are not victories.
  const lead = obj.slice(0, m.index);
  if (/\b(?:off|by|at|for|into|over|our)\b/.test(lead)) return null;
  if (verb === 'saved' && !/closure|cuts|demolition/.test(m[0])) return null;
  if (/^(?:dropped|pulled|denied|rejected|saved)$/.test(verb) && !OFFICIAL.test(n) && !COMPANY.test(n) && !/closure|cuts/.test(m[0])) return null;
  return [LAW.test(m[0]) && !THING.test(m[0]) ? 'win-law' : 'win-campaign', m];
}

function strength(found, s, year, credited) {
  // Vague plurals ("we passed laws") are only a hint.
  if (/^(?:laws|bills|ordinances|contracts|policies|agreements|project|repairs)$/.test(found) && !/\b(?:\d{1,4}|two|three|four|five|six)\b/.test(s.norm)) {
    if (found !== 'repairs' && found !== 'project') return 1;
  }
  const place = /\b(?:[Ii]n|[Aa]t|[Aa]cross|[Oo]n) (?:the )?(?!(?:January|February|March|April|May|June|July|August|September|October|November|December|Spring|Summer|Fall|Winter|The|Our|This)\b)[A-Z][a-z]+/.test(s.text)
    || /\b(?:citywide|statewide|countywide|city|county|state|school district)\b/.test(s.norm);
  return year || place || credited ? 3 : 2;
}

function detect(sentences, ctx) {
  const out = [];
  sentences.forEach((s, at) => {
    const n = s.norm;
    if (!n || s.text.trim().endsWith('?') || REVERSED.test(n)) return;
    const head = (s.heading || '').toLowerCase().replace(/[’]/g, "'");
    const listed = winHeading(head) || /^(?:victory|we won|our wins?|big win)\s*[:!-]/.test(n);
    const near = (k) => {
      const o = sentences[at + k];
      return o && o.url === s.url && (o.heading || '') === (s.heading || '') ? o.norm : '';
    };
    const prev = near(-1);
    const around = n + ' ' + head + ' ' + prev;
    // "Our board adopted a bylaw" is internal business.
    if (/\bbylaws?\b|\bour (?:board|staff) (?:adopted|approved|passed)\b/.test(n)) return;
    // Did the group (or its people) have a hand in it?
    const credit = listed || ACTION.test(n) || ACTION.test(near(1)) || ACTION.test(prev);
    const seen = new Set();
    let who;

    const emit = (hit, start, end) => {
      if (!hit) return;
      const [code, m] = hit;
      if (seen.has(code)) return;
      const sc = scope(n, start, end);
      // "will not be built" reports a stop, so its own words must not veto it.
      const built = /(?:will not|won't) be built/.test(n.slice(start, end));
      if (!built && (sc.negated || sc.planned || sc.hypothetical || sc.asked)) return;
      if (who === undefined) who = subject(s, ctx);
      // Officials do the signing; that is still a win when the group shows its part.
      const official = OFFICIAL.test(n) && (credit || US.test(n)) && !ALLY.test(n);
      if (who === 'other' && !official && !listed) return;
      if (ALLY.test(n)) return;
      seen.add(code);
      const year = when(n, ctx.year).year || (listed ? when(head, ctx.year).year : null);
      const sig = { dim: 'root', code, polarity: 1, strength: strength(m[0], s, year, listed), i: s.i, quote: s.text, match: n.slice(start, end) };
      if (year) sig.year = year;
      out.push(sig);
    };

    const scan = (re, pick) => {
      for (const v of n.matchAll(re)) {
        const i = v.index, after = i + v[0].length;
        const before = n.slice(Math.max(0, i - 40), i);
        if (BEFORE_BAD.test(before)) continue;
        const obj = n.slice(after, after + 90).split(/[.!?;]/)[0];
        const hit = pick(v[0], obj);
        if (!hit) continue;
        const lead = obj.slice(0, hit[1].index);
        if (NOT_A_WIN.test(lead) || /\b(?:case|lawsuit)\b/.test(lead)) continue;
        // Officials acting on their own is news, not this group's win.
        if (OFFICIAL.test(before) && !US.test(n) && !credit) continue;
        emit(hit, i, after + hit[1].index + hit[1][0].length);
      }
    };

    scan(GET, (verb, obj) => {
      if (verb === 'got' && !/\bpassed\b|\bto (?:make|fix|adopt|pay|pass|sign|agree|drop|install|hire)\b|^ (?:us |our |the |a |an )?(?:\w+ ){0,3}(?:ordinance|law|raise|contract)|^ (?:\w+ )?repairs/.test(obj)) return null;
      if (/^(?:set|made|created|reached|signed)$/.test(verb) && !(OFFICIAL.test(n) || COMPANY.test(n) || listed || /\b(?:city|harbor)\b/.test(n))) return null;
      return gained(verb, obj, s, around);
    });
    scan(STOP, (verb, obj) => stopped(verb, obj, n));

    for (const v of n.matchAll(PASSIVE)) {
      const from = Math.max(0, v.index - 90);
      const lead = n.slice(from, v.index).split(/[.!?;]/).pop();
      const begin = v.index - lead.length;
      if (NOT_A_WIN.test(lead) || BEFORE_BAD.test(lead) || !(US.test(n) || US.test(prev) || US.test(near(1)) || listed)) continue;
      if (/\b(?:hope[sd]?|wants?|needs?|get|getting|will|would|could|should|must|if|until|not|never)\b/.test(lead)) continue;
      const stop = /stopped|blocked|defeated|halted|cancel|scrapped|withdrawn|denied|rejected|dropped|killed|built|dead|table/.test(v[0]);
      const hit = stop ? stopped('blocked', lead, n) : gained('', lead, s, around);
      if (hit) emit(hit, begin + hit[1].index, v.index + v[0].length);
    }

    // "Neighbors here stopped it": the thing is named earlier in this sentence or the last.
    const it = STOPPED_IT.exec(n);
    if (it && (US.test(n) || credit) && !BEFORE_BAD.test(n.slice(Math.max(0, it.index - 40), it.index))) {
      const earlier = n.slice(0, it.index);
      const m = THING.exec(earlier) || THING.exec(prev);
      if (m) emit(['win-campaign', m], it.index, it.index + it[0].length);
    }

    // Under "What we won", a bare result is the claim: "Paid sick days for school staff."
    if (listed && !seen.size && !WISH.test(n)) {
      const item = gained('', n, s, around + ' ' + n);
      if (item) emit(item, item[1].index, item[1].index + item[1][0].length);
    }
  });
  return out;
}

module.exports = { name: 'wins', detect };

},
'core/dates.js':function(module,exports,require){'use strict';
// Finds years and timing in normalized text. A false year makes old work look new, so doubtful numbers are dropped.

const MIN = 1850;
const NUMS = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const TIME_PREP = /\b(?:in|since|during|until|early|late|mid-?|spring|summer|fall|winter|of the year|the year) ?$/;
const BILL = /(?:\b(?:hb|sb|ab|hr|h\.r\.|s\.b\.|h\.b\.|bill|act|law|ordinance|resolution|measure|prop|proposition|initiative|section|chapter|number|no\.|box|suite|ste\.?|room|unit|item|ein|ext\.?)|#|§) ?$/;
const MONEY = /(?:\$|€|£|\busd) ?(?:[\d,.]{1,15} ?(?:-|to|and) ?\$?)?$/;
const AMOUNT = /\b(?:over|more than|nearly|approximately|some|serves?|served|serving|reach(?:es|ed)?) $/;
const COUNT = /^(?:\+| ?(?:dollars|million|thousand|percent|%)| (?:[a-z-]{1,20} ){0,2}?(?:members|member families|families|people|households|residents|workers|students|tenants|children|kids|youth|meals|pounds|lbs|homes|units|acres|miles|signatures|volunteers|donors|supporters|individuals|neighbors|jobs|hours|trees|participants|clients|patients|petitions|doors|calls|letters|attendees|leaders|renters|voters|seniors|women|men|immigrants|farmers|parents|drivers|copies|books|backpacks|animals|dogs|cats|square feet)\b)/;
const STREET = /^ (?:[nsew]\.? )?(?:[a-z0-9']{1,20}\.? ){1,3}?(?:street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|pike|highway|hwy|parkway|pkwy|court|ct)\b/;
const FOUNDED = /(?:\b(?:founded|established|incorporated|est\.)[^.!?\d]{0,40}|\b(?:started|began|formed|born) (?:back )?(?:in )?(?:the )?)$/;

// True when the four digits at [s,e) are really a year and not part of some other number.
function isYear(t, s, e) {
  const before = t.slice(Math.max(0, s - 48), s);
  const after = t.slice(e, e + 70);
  if (/[a-z0-9_]$/.test(before)) return false;
  if (/^(?:[0-9a-rt-z_]|s[a-z0-9])/.test(after)) return false;
  if (/\d[,.]$/.test(before) && !/\d{1,2}, $/.test(before)) return false;
  if (/^[,.]\d/.test(after)) return false;
  if (MONEY.test(before) || BILL.test(before)) return false;
  // Dashes: allow year ranges and ISO dates, reject phone numbers and ZIP+4.
  if (/\d ?-$|\d- $/.test(before) && !/(?:^|[^\d.-])(?:18|19|20)\d\d ?- ?$/.test(before)) return false;
  if (/^-\d/.test(after) &&
      !/^-(?:(?:18|19|20)\d\d(?![-.]?\d)|(?:0[1-9]|1[0-2])-\d\d(?!\d)|\d\d(?![-.]?\d))/.test(after)) return false;
  // Slashes: allow 3/15/2019 and 2018/19, reject web paths.
  if (/\/$/.test(before) && !/(?:\b\d{1,2}\/(?:\d{1,2}\/)?|\b(?:19|20)\d\d\/)$/.test(before)) return false;
  if (AMOUNT.test(before)) return false;
  if (!TIME_PREP.test(before) && (COUNT.test(after) || STREET.test(after))) return false;
  return true;
}

// All year mentions with position, so when() can tell a founding year from a later one.
function mentions(norm, ctxYear) {
  const t = String(norm || '').toLowerCase().replace(/[\u2013\u2014]/g, '-').replace(/\u2019/g, "'");
  const out = [];
  const add = (year, at) => {
    if (year >= MIN && year <= ctxYear) out.push({ year, founding: FOUNDED.test(t.slice(Math.max(0, at - 60), at)) });
  };
  let m;
  const full = /(?:18|19|20)\d\d/g;
  while ((m = full.exec(t))) {
    const s = m.index, e = s + 4;
    if (!isYear(t, s, e)) continue;
    const y = Number(m[0]);
    add(y, s);
    const short = /^[-\/](\d\d)(?![-\/.]?\d)/.exec(t.slice(e, e + 5)); // 2018-19
    if (short) {
      const end = y - (y % 100) + Number(short[1]);
      if (end > y && end - y < 10) add(end, s);
    }
  }
  const decade = /(?<![a-z0-9$])'(\d0)'?s\b/g;
  while ((m = decade.exec(t))) {
    const n = Number(m[1]);
    add((n > ctxYear % 100 ? 1900 : 2000) + n, m.index);
  }
  const rel = /\b(?:(last|this) (year|spring|summer|fall|winter|month)|(\d{1,3}|a|one|two|three|four|five|six|seven|eight|nine|ten) years? ago)\b/g;
  while ((m = rel.exec(t))) {
    if (m[3]) add(ctxYear - (NUMS[m[3]] || Number(m[3])), m.index);
    else add(m[1] === 'last' && m[2] === 'year' ? ctxYear - 1 : ctxYear, m.index);
  }
  return out;
}

function years(norm, ctxYear) {
  return mentions(norm, ctxYear).map((x) => x.year);
}

const ONGOING = [
  /\bsince (?:(?:early |late |mid-?)?(?:the )?(?:18|19|20)\d\d|then\b|(?:our |its )?(?:founding|inception)|(?:january|february|march|april|may|june|july|august|september|october|november|december)\b)/,
  /\b(?:ongoing|continues?|continuing|currently|still|today|to this day|to date|right now)\b/,
  /(?:18|19|20)\d\d ?(?:-|to) ?(?:present|now|today)\b/,
  // Present progressive; the excluded words are adjectives and plans, not current work.
  /\b(?:we are|we're|they are|they're|members are|is|are) (?:now |also |actively )?(?!(?:going|planning|hoping|looking forward|nothing|something|anything|everything|amazing|interesting|exciting|outstanding|inspiring|missing|willing|during|according|lasting|daunting|striking)\b)[a-z]{2,20}ing\b/,
];

function when(norm, ctxYear) {
  const all = mentions(norm, ctxYear);
  const later = all.filter((x) => !x.founding);
  const pool = later.length ? later : all;
  const year = pool.length ? Math.max(...pool.map((x) => x.year)) : null;
  const t = String(norm || '').toLowerCase().replace(/[\u2013\u2014]/g, '-').replace(/\u2019/g, "'");
  const ongoing = ONGOING.some((re) => re.test(t));
  const past = !ongoing && ((year !== null && year < ctxYear) || /\b(?:previously|formerly|used to|years ago|back then)\b/.test(t));
  return { year, past, ongoing, stale: !ongoing && year !== null && ctxYear - year > 5 };
}

module.exports = { years, when };

},
'detect/causes.js':function(module,exports,require){'use strict';
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');
const { when } = require('core/dates.js');
const { norm } = require('core/normalize.js');

// Look-alikes are blanked (same length, so offsets still fit norm) before matching.
const LOOKALIKE = /\b(?:capital|fund-?raising|marketing|advertising|awareness|annual fund|annual giving|annual|giving|pledge|membership drive|donor|endowment|end[- ]of[- ](?:the[- ])?year|year[- ]end) campaigns?\b|\bcampaigns? finance reports?\b|\broot (?:canals?|vegetables?|cause analysis)\b|\bfighting (?:cancer|disease|hunger pangs)\b|\b(?:privacy|refund|return|cancellation|attendance|photo) polic(?:y|ies)\b|\b(?:house|ground|parking) rules\b|\bbudget[- ](?:friendly|tips|classes|class|counseling|workshops?)\b/g;
const mask = (s) => s.replace(LOOKALIKE, (m) => '_'.repeat(m.length));

// A push only counts if it aims at a rule, law, budget, a public fight, or someone who decides.
const TARGET = /\b(?:laws?|bills?|ordinances?|legislation|polic(?:y|ies)|budgets?|rules?|regulations?|ballot (?:measure|initiative|question)s?|amendments?|moratorium|ban(?:ning)?|contracts?|minimum wage|living wage|fair (?:wages?|pay)|pay standard|rent (?:control|stabilization|freeze|hikes?|increases?)|paid (?:sick|family) leave|just[- ]cause|(?:legal |tenant |heat |worker )?protections?|zoning|permits?|evictions?|shut-?offs?|closures?|(?:service|funding|budget) cuts|rate (?:hikes?|increases?)|tax (?:hikes?|breaks?|abatements?)|cash bail|new jail|fines and fees|old fines|suspensions?|pipeline|incinerator|fare[- ]free|bus(?:es| service| lines?| routes?| shelters?)?|transit|city|county|state|statehouse|capitol|city council|council|county (?:board|commission(?:ers)?)|school board|school district|district|legislature|legislators|lawmakers|congress|governor|mayor|city hall|corporations?|the company|landlords?|employers?|universit(?:y|ies))\b/;

const WHO = '(?:we|our (?:members|families|coalition|alliance|union|tenants|workers|riders|parents|youth|neighbors|leaders|organization|group)|(?:neighbors|residents|tenants|parents|members|workers|riders|students|families) here|the (?:alliance|coalition|union))';
const ADV = '(?:(?:currently|now|also|actively|still|busy|back to) ){0,2}';
const GOAL = '(?:pass|win|stop|repeal|change|end|ban|block|save|secure|get|make|keep|close|clear|raise|fund|restore|protect|freeze|expand)';
const VERBS = '(?:fight(?:ing|s)?|campaign(?:ing|s)?|organiz(?:e|es|ing) (?:for|to ' + GOAL + '|against|around)|push(?:ing|es)?|demand(?:ing|s)?|call(?:ing|s)? (?:on|for)|urg(?:e|es|ing)|press(?:ing|es) (?:for|the)|advocat(?:e|es|ing)|lobby(?:ing)?|(?:work(?:ing|s)?|organizing) to ' + GOAL + ')';
const PUSH = [
  new RegExp('\\b' + WHO + ' (?:(?:are|is|keep|keeps) )?' + ADV + VERBS + '\\b'),
  new RegExp("\\bwe're " + ADV + VERBS + '\\b'),
  // "asking" alone is too common, so it needs a decision maker right after it
  /\b(?:we are|we're|members are|parents are|tenants are) (?:now |also |)(?:asking|telling|pressuring) (?:the )?(?=(?:city|county|state|council|school|mayor|governor|legislature|lawmakers|landlord|company|district|university))/,
  new RegExp("\\b(?:we want|we need|we won't (?:stop|rest) until|we will not (?:stop|rest) until) (?:the )?(?=(?:city|county|state|council|school board|mayor|governor|legislature|lawmakers|landlords?|company|district|university)\\b[^.!?]{0,30}\\b(?:to " + GOAL + '|passes|ends|stops|funds|signs)\\b)'),
  /\b(?:our (?:current |new |latest |next |)(?:campaigns?|fight|push) (?:to|for|against|is for|is to)|we (?:are|have) (?:launch(?:ing|ed)|running|leading) (?:a|our|the) (?:new )?campaign (?:to|for|against)|we(?:'re| are) running a campaign)\b/,
  /\b(?:the |our )?(?:fight|push|campaign) (?:for|to|against)\b(?=[^.!?]{0,80}\b(?:continues|goes on|is on|is not over|isn't over|is underway|is just (?:beginning|starting))\b)/,
  // headline and list style, where the group is left out
  new RegExp('^(?:(?:right now|this (?:year|spring|summer|fall|winter)|next up|now)[,:] )?(?:currently )?(?:pushing|fighting|campaigning|organizing|working) (?:for|against|to ' + GOAL + ')\\b'),
  new RegExp('\\b(?:we (?:will|plan to|intend to) ' + ADV + '(?:fight|campaign|push|demand|organize (?:for|to|against)))\\b'),
];
// Without "we", only trust it under a heading that says these are their current fights.
const LISTED = new RegExp('\\bcampaign (?:to (?:' + GOAL.slice(3) + '|for|against)\\b|^(?:' + GOAL + '|pass|no more) ');
const LIST_HEADING = /\b(?:(?:current|our|active) (?:campaigns?|demands|fights?)|what we(?: are|'re) (?:fighting for|working to (?:win|change)|demanding)|(?:what )?we(?: are|'re) fighting)\b/;
// The push is aimed at "it": the thing itself was named one sentence earlier.
const BACKREF = new RegExp('\\b' + WHO + '(?: (?:are|is)|\'re)? ' + ADV + "(?:fighting (?:to (?:stop|pass|repeal|end|block) )?|pushing to (?:stop|pass|repeal|end|block) |working to (?:stop|pass|repeal|end|block) |campaigning (?:for|against) )(?:it|this|that|them)\\b");

const READER = /^(?:please |now,? )?(?:join|sign|tell|email|call|contact|urge|help|support|donate|take action|stand with|add your|make your|vote|rsvp|come)\b|\b(?:join (?:us|our)|sign (?:the|our) petition|will you|you can)\b/;
const OVER = /\b(?:we won(?!')|was won|victory|passed in|ended in|concluded|back then|used to)\b/;
// Fundraising dressed as a campaign, or somebody else's fight far away.
const NOT_PUSH = /\bto (?:buy|purchase|replace our|renovate|raise (?:\$|funds|money))|\breached (?:its|our|the) goal\b|\b(?:across the country|nationwide|around the world)\b|\bfor and against\b/;

function findPush(s, ctx, text, prev) {
  const back = BACKREF.exec(text);
  if (back && prev && (prev.block === s.block && prev.heading === s.heading) && TARGET.test(mask(prev.norm))) return { m: back, back: true };
  for (const re of PUSH) {
    const m = re.exec(text);
    if (m) return { m };
  }
  const name = norm(ctx.name || '');
  if (name && text.includes(name)) {
    const m = new RegExp('\\b(?:is|are) ' + ADV + VERBS + '\\b').exec(text);
    if (m && text.slice(0, m.index).trim().endsWith(name)) return { m };
  }
  if (LIST_HEADING.test(norm(s.heading || ''))) {
    const m = LISTED.exec(text);
    if (m) return { m };
  }
  return null;
}

function campaign(s, ctx, text, prev) {
  if (/\?\s*["')]*$/.test(text) || READER.test(text) || OVER.test(text) || NOT_PUSH.test(text)) return null;
  const hit = findPush(s, ctx, text, prev);
  if (!hit) return null;
  const { m } = hit;
  let end = m.index + m[0].length;
  if (!hit.back) {
    // the target must be close to the push, not elsewhere in a long sentence
    const t = TARGET.exec(text.slice(m.index, end + 100));
    // a blanked look-alike between push and target means the push was about that
    if (!t || text.slice(m.index, m.index + m[0].length + t.index).includes('_')) return null;
    // "our budget" is their own housekeeping
    if (/\bour (?:own )?$/.test(text.slice(0, m.index + t.index))) return null;
    end = Math.max(end, m.index + t.index + t[0].length);
  }
  if (!usable(s, ctx, m.index, m.index + m[0].length, true)) return null;
  const w = when(s.norm, ctx.year);
  // "we are" reads as ongoing, so an old year without "since" still marks an archived page
  if (w.stale || (w.past && !w.ongoing) || (w.year && w.year < ctx.year - 2 && !/\bsince\b/.test(text))) return null;
  return signal(s, 'active-campaign', /campaign/.test(m[0]) ? 3 : 2, m.index, end);
}

const ILL = '(?:poverty|hunger|homelessness|eviction|evictions|displacement|inequality|violence|pollution|incarceration|low wages|high rents?|food deserts?)';
const CAUSE = [
  { re: /\broot causes?\b(?! of (?:your |the )?(?:acne|pain|illness|disease|fatigue|symptoms|hair|tooth|outage|error|failure|defect))/ },
  { re: /\bsystemic (?:racism|change|inequalit(?:y|ies)|inequit(?:y|ies)|injustices?|barriers|oppression|poverty|issues|problems|causes|discrimination|solutions|reforms?)\b/ },
  { re: /\bstructural (?:racism|inequalit(?:y|ies)|inequit(?:y|ies)|injustices?|oppression|poverty|causes|change)\b/ },
  { re: /\b(?:systems? change|institutional racism|underlying causes of (?:poverty|hunger|homelessness|inequality|violence|injustice))\b/ },
  { re: /\bwhy (?:people|families|our neighbors|so many (?:people|families)) (?:are|stay|remain|become) (?:poor|hungry|homeless|in poverty)\b/ },
  { re: /\bchang(?:e|es|ing) the (?:conditions|systems|policies|rules) that\b/, acts: true },
  { re: new RegExp('\\b' + ILL + " (?:is|are)(?: not|n't) (?:an accident|accidents|inevitable|(?:a )?(?:personal|individual) (?:failure|failing|choice)s?)\\b") },
  { re: new RegExp('\\b' + ILL + ' (?:is|are) (?:a )?(?:policy (?:choice|failure|decision)s?|by design|(?:the )?(?:result|product)s? of (?:policy|policies|decisions|laws|rules|decades of))\\b') },
  { re: new RegExp('\\b' + ILL + ' (?:is|are|was|were) rooted in\\b') },
  { re: /\b(?:causes?,? not (?:just |only )?(?:the )?symptoms|not (?:just |only )(?:the )?symptoms)\b/, acts: true },
  { re: /\bcharity (?:alone )?(?:is not|isn't|will not be|won't be) enough\b|\bcharity alone (?:will not|won't|cannot|can't) (?:fix|solve|end)\b/ },
  { re: /\b(?:the )?(?:system|rules) (?:is|are) (?:rigged|stacked against|written against|built to (?:keep|fail|exclude))\b/ },
  { re: /\bwhy (?:rents? (?:keeps? )?(?:rise|rising|go(?:es)? up)|wages (?:stay|are) (?:so )?low|(?:our|this) (?:neighborhood|community) (?:is|stays) (?:poor|polluted))\b/ },
  { re: /\bupstream (?:causes|solutions)\b/ },
];
const ACTION = /\b(?:address(?:es|ing)?|tackl(?:e|es|ing)|dismantl(?:e|es|ing)|organiz(?:e|es|ing)|chang(?:e|es|ing)|challeng(?:e|es|ing)|confront(?:s|ing)?|fight(?:s|ing)?|end(?:s|ing)?|transform(?:s|ing)?|advocat(?:e|es|ing)|eliminat(?:e|es|ing)|solv(?:e|es|ing))\b/;

function usable(s, ctx, start, end, allowPlanned) {
  const sc = scope(s.norm, start, end);
  if (sc.negated || sc.hypothetical || sc.asked || (sc.planned && !allowPlanned)) return false;
  if (/\bother (?:groups|organi[sz]ations|nonprofits)\b/.test(s.norm.slice(0, start))) return false;
  return subject(s, ctx) !== 'other';
}

function signal(s, code, strength, start, end) {
  return { dim: 'root', code, polarity: 1, strength, i: s.i, quote: s.text, match: s.norm.slice(start, end) };
}

function analysis(s, ctx, text) {
  for (const { re, acts } of CAUSE) {
    const m = re.exec(text);
    if (!m) continue;
    const end = m.index + m[0].length;
    if (/\?\s*["')]*$/.test(text) || !usable(s, ctx, m.index, end, false)) continue;
    const rest = text.slice(Math.max(0, m.index - 80), m.index) + ' | ' + text.slice(end, end + 80);
    return signal(s, 'root-analysis', acts || ACTION.test(rest) ? 2 : 1, m.index, end);
  }
  return null;
}

module.exports = {
  name: 'causes',
  detect(sentences, ctx) {
    const out = [];
    sentences.forEach((s, n) => {
      const text = mask(s.norm);
      for (const sig of [campaign(s, ctx, text, sentences[n - 1]), analysis(s, ctx, text)]) if (sig) out.push(sig);
    });
    return out;
  },
};

},
'detect/service.js':function(module,exports,require){'use strict';
// Spots direct help (meals, shelter, tutoring...). Polarity -1 answers the root question only; not a criticism.
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');

// Phrases that borrow service words. Blanked at equal length so match positions still line up.
const LOOKALIKE = /\bservice[- ](?:workers?|industry|sector|employees?|members?)\b|\b(?:military|customer|worship|public|civil|community service hours|terms of|food service)[- ]?(?:services?)?\b(?: services?\b)?|\bserv(?:e|es|ed|ing) (?:on|as|in)(?: the| our| a| an)? (?:board|committee|council|army|navy|marines|air force|military|chair|president|director|volunteer)\b|\bserved? (?:two|three|\d) terms?\b/g;

const PEOPLE = '(?:people|persons|individuals|clients|families|households|children|kids|students|youth|seniors|veterans|residents|neighbors|patients|women|men|adults)';
const NUM = '(?:\\d[\\d,.]{0,12}\\+?(?: (?:thousand|million))?)';

const THINGS = '(?:meals?|groceries|food|produce|lunches|dinners|breakfasts|sandwiches|soup|diapers|coats|clothing|clothes|blankets|backpacks|school supplies|hygiene kits|food (?:boxes|bags)|furniture)';

// [strength, pattern]: 2 = plainly a service they run, 1 = a hint
const TERMS = [
  [2, `\\b(?:serv(?:e|es|ed|ing)|provid(?:e|es|ed|ing)|deliver(?:s|ed|ing)?|distribut(?:e|es|ed|ing)|cook(?:s|ed|ing)?)\\b[^.!?;]{0,40}?\\b(?:meals?|groceries|food boxes)\\b`],
  [2, `\\b${NUM} (?:hot |free )?meals\\b`],
  [2, '\\b(?:food pantry|food bank|soup kitchen|meal delivery|meal program)\\b'],
  [2, '\\b(?:emergency|overnight|homeless|temporary) shelters?\\b|\\btransitional housing\\b|\\b(?:provid(?:e|es|ing)|offer(?:s|ing)?) (?:safe )?shelter\\b'],
  [2, '\\bcase (?:management|managers?)\\b'],
  [2, '\\b(?:tutoring|after[- ]school programs?)\\b'],
  [2, '\\b(?:free|health|dental|medical|legal|mobile|walk-in|weekly|monthly) clinics?\\b'],
  [2, '\\bscholarships?\\b'],
  [2, '\\b(?:clothing|coat|food|backpack|toy|diaper|school supply) drives?\\b'],
  [2, '\\bfree legal (?:aid|help|services|assistance|representation|advice)\\b|\\blegal (?:aid|services|representation) (?:to|for) (?:low[- ]income )?(?:individuals|families|people|tenants|immigrants|seniors|clients|survivors)\\b'],
  [2, `\\b(?:serv(?:e|es|ed|ing)|help(?:s|ed|ing)?|assist(?:s|ed|ing)?)(?: over| more than| nearly| about)? ${NUM} ${PEOPLE}\\b`],
  [2, `\\b${NUM} (?:clients|${PEOPLE} (?:were )?served)\\b`],
  // Everyday wording: plain verbs with the thing handed over
  [2, `\\b(?:hand(?:s|ed|ing)? out|g(?:ive|ives|ave|iven|iving) (?:out|away)|drop(?:s|ped|ping)? off|pack(?:s|ed|ing)?|stock(?:s|ed|ing)?|bring(?:s|ing)?|brought)\\b[^.!?;]{0,40}?\\b${THINGS}\\b`],
  [2, `\\b(?:serv(?:e|es|ed|ing)|cook(?:s|ed|ing)?|deliver(?:s|ed|ing)?|distribut(?:e|es|ed|ing)|provid(?:e|es|ed|ing)|offer(?:s|ed|ing)?)\\b[^.!?;]{0,40}?\\b(?:${THINGS}|breakfast|lunch|dinner|supper)\\b`],
  [2, `\\b${THINGS} (?:are |is |get )?(?:handed out|given (?:out|away)|delivered|distributed|served)\\b`],
  [2, `\\b(?:fed|feeds?|feeding|shelter(?:s|ed|ing)|hous(?:es|ed))\\b(?: over| more than| nearly| about)?(?: ${NUM})?(?: of)?(?: our| local| hungry| homeless)? ${PEOPLE}\\b`],
  [2, `\\b${NUM} (?:${PEOPLE} )?(?:were |got )?(?:fed|sheltered|tutored|housed|treated)\\b`],
  [2, `\\b${NUM} (?:free )?(?:(?:bags|boxes|pounds) of (?:food|groceries|produce|diapers)|(?:food|grocery|produce) (?:bags|boxes)|rides|lunches|dinners|breakfasts|backpacks|coats|diapers|nights of shelter|(?:patient|clinic|pantry) visits)\\b`],
  [2, '\\b(?:drive|drives|driving|give|gives|offer|offers|provide|provides)\\b[^.!?;]{0,30}?\\brides? (?:to|for)\\b|\\bfree rides\\b'],
  [2, '\\b(?:we|volunteers?) (?:also )?(?:tutor|mentor|read with|shelter|feed)s?\\b'],
  [2, '\\b(?:free|weekly|nightly|evening|after[- ]school) (?:english|esl|ged|citizenship|computer|literacy|homework)(?: language)? (?:classes|lessons|help)\\b|\\b(?:homework help|esl classes|ged classes)\\b'],
  [2, '\\b(?:offer|offers|offering|provide|provides|providing|run|runs|running)\\b[^.!?;]{0,40}?\\b(?:counseling|mentoring|job training|health screenings?|primary care|medical care|dental care|child ?care|respite care|summer camp|home repairs?|rent(?:al)? assistance|utility assistance|emergency (?:cash|assistance)|tax (?:help|preparation)|hotline|drop[- ]in (?:center|hours)|beds?)\\b'],
  [2, '\\b(?:drop[- ]in center|crisis (?:hot)?line|warming (?:center|shelter)|cooling center|diaper bank|clothing closet|coat closet|community (?:fridge|closet))\\b'],
  [1, '\\b(?:beds? for the night|a (?:warm |safe )?(?:bed|place to sleep)|hot (?:meal|lunch|dinner|breakfast)s?|free groceries)\\b'],
].map(([s, p]) => [s, new RegExp(p)]);

// Words that mean the help may be part of building power or changing rules
const ADVOCACY = /\b(?:organiz(?:e|es|ed|ing) (?!(?:a |an |our |the )?(?:[a-z]{1,15} ){0,2}(?:drives?|events?|fundraisers?|galas?)\b)|organizers?\b|base[- ]building|build(?:s|ing)? (?:collective |people |tenant |worker )?power|advoca(?:te|tes|ted|ting|cy)|campaign(?:s|ed|ing)? (?:for|to|against)|fight(?:s|ing)?\b|fought\b|demand(?:s|ed|ing)?\b|legislat|ballot|lobby|policy|policies|systemic|root causes?|unions?\b|push(?:es|ed|ing)? (?:the|for)\b|rally|rallies|protest|movement|won\b(?!')|pass(?:ed)? (?:a |the )?(?:law|bill|ordinance)|chang(?:e|es|ing) (?:the )?(?:laws?|rules|systems?)|justice|liberation|mobiliz)/;
// Footer and donor boilerplate that only sounds political
const BOILER = /\b(?:privacy|cookie|refund|return|nondiscrimination|non-discrimination|gift acceptance|conflict of interest) polic(?:y|ies)\b|\ball rights reserved\b|\b(?:capital|fundraising|annual|giving) campaigns?\b|\bcredit unions?\b|\bstudent union\b|\b(?:department|system) of justice\b|\bcriminal justice (?:degree|major)\b/g;

const MUTUAL = /\bmutual aid\b|\b(?:member[- ](?:run|led)|run by (?:our )?members|by and for (?:our )?members|members (?:cook|feed|help|support) (?:each other|one another))\b/;

const MISSION = /\b(?:our mission(?: is)?|(?:the )?mission of [^.!?]{1,60}? is|our purpose is|we exist)\s?:?\s?(?:is )?to (?:provide|serve|feed|offer|deliver|distribute|shelter|house|tutor)\b/;
const HELP = /\b(?:soup|pantry|meals?|food|groceries|feed|shelter|housing|house|tutor(?:ing)?|scholarships?|clothing|clothes|case management|health ?care|medical care|dental care|counseling|legal (?:aid|services|help)|diapers|transportation)\b/;

// Saying help is free is not a "no"; blank it so scope() does not read one
const FREE_NO = /\b(?:at )?no[- ](?:cost|charge|fee)\b|\bwithout (?:charge|cost|insurance)\b|\b(?:no one|nobody) is (?:ever )?turned away\b|\bnever turns? (?:anyone|anybody) away\b|\bno (?:appointment|questions|id|insurance)(?: is)?(?: needed| required| asked)?\b/g;

// "That is all we do": the group itself rules out anything more
const ONLY = /\b(?:that(?:'s| is) (?:all|the whole of what|everything) we do|(?:that|this) is (?:our|the) (?:only|whole) (?:job|work|purpose|focus)|we do one thing|our (?:only|sole) (?:job|work|purpose|focus|aim) is|(?:all|the only thing) we do is|we (?:simply|just|only) (?:feed|serve|provide|hand out|shelter|tutor|deliver|give))\b/;
// Purpose statements beyond the textbook "our mission is to"
const PURPOSE = /\b(?:our (?:mission|purpose|job|work)(?: is|:| -)|we (?:exist|are here|were founded|are (?:dedicated|committed|devoted))|(?:exists?|was founded|is (?:dedicated|committed|devoted)))\s?(?:to |is )?(?:to )?(?:provid(?:e|ing)|serv(?:e|ing)|feed(?:ing)?|offer(?:ing)?|deliver(?:ing)?|distribut(?:e|ing)|shelter(?:ing)?|hous(?:e|ing)|tutor(?:ing)?)\b/;
// "X is a food pantry": naming itself as a service is its whole description
const IDENTITY = /(?:^we are|^we're|\bis) (?:a|an) (?:[a-z-]{1,15} ){0,3}?(?:food pantry|food bank|soup kitchen|free clinic|homeless shelter|emergency shelter|tutoring program|clothing closet|diaper bank)\b/;
const FOOD_BEFORE = /\b(?:meals?|groceries|food|lunches|dinners|sandwiches|coats|diapers|backpacks|produce)\b/;
const PASS_ON = /\b(?:deliver(?:s|ed)?|hand(?:s|ed)? (?:them|it) out|hand(?:s|ed)? out|drop(?:s|ped)? (?:them|it) off|gives? (?:them|it) (?:away|out)|bring(?:s)?|brought) (?:them|it)\b|\b(?:they|these) (?:go|are delivered) to\b/;

// subject() leaves these 'unknown', but a government's program is plainly not theirs
const GOV = /^(?:the )?(?:city|county|state|government) (?:runs|operates|provides|offers|funds)\b/;

const lookalikes = (t) => t.replace(LOOKALIKE, (m) => ' '.repeat(m.length));
const advocates = (t) => ADVOCACY.test(t.replace(BOILER, ' '));

function counts(sentence, ctx, start, end) {
  if (GOV.test(sentence.norm)) return false;
  const s = scope(sentence.norm.replace(FREE_NO, (m) => '_'.repeat(m.length)), start, end);
  // "Join our coat drive" invites, but it also says the drive is theirs
  const theirs = !sentence.norm.endsWith('?') && /\bour\b[^.!?]{0,30}\b(?:drive|pantry|kitchen|clinic|shelter)\b/.test(sentence.norm);
  if (s.negated || s.planned || s.hypothetical || (s.asked && !theirs)) return false;
  if (/\bno (?:food|meals?|groceries|shelter)\b/.test(sentence.norm.slice(start, end))) return false;
  return subject(sentence, ctx) !== 'other';
}

function signal(s, code, strength, match) {
  return { dim: 'root', code, polarity: -1, strength, i: s.i, quote: s.text, match, lang: 'en' };
}

function detect(sentences, ctx) {
  const texts = sentences.map((s) => lookalikes(s.norm));
  const anyAdvocacy = texts.some(advocates);
  // Mutual aid members run, or a site that says it organizes, is never "service only"
  const protectedSite = texts.some((t) => MUTUAL.test(t) || /\b(?:organizers?|base[- ]building|(?:we|members) organize|community organizing|tenant organizing)\b/.test(t));
  const out = [];
  const helpSentences = new Map();
  let mission = false;

  sentences.forEach((s, n) => {
    const t = texts[n];
    const prev = sentences[n - 1];
    const near = prev && (prev.block === s.block || prev.heading === s.heading) ? texts[n - 1] : '';
    const only = () => {
      const o = ONLY.exec(t);
      if (o && (HELP.test(t) || HELP.test(near))) return { m: o, strength: 3 };
      let m = MISSION.exec(t) || PURPOSE.exec(t);
      // Under a "Our mission" heading the sentence may start at "To feed..."
      if (!m && /\bmission\b/i.test(s.heading || '')) m = /^to (?:provide|serve|feed|offer|deliver|shelter|house|tutor)\b/.exec(t);
      if (m && HELP.test(t.slice(m.index))) return { m, strength: 3 };
      const id = !anyAdvocacy && IDENTITY.exec(t);
      return id ? { m: id, strength: 2 } : null;
    };
    const o = !protectedSite && !advocates(t) && !/\bempower/.test(t) && only();
    if (o && counts(s, ctx, o.m.index, o.m.index + o.m[0].length)) {
      out.push(signal(s, 'service-only', o.strength, o.m[0]));
      mission = true;
      return;
    }
    // Help inside an organizing or law-change sentence is not evidence of service work
    if (advocates(t) || MUTUAL.test(t)) return;
    const add = (hit, strength) => {
      const sig = signal(s, 'direct-service', strength, hit[0]);
      out.push(sig);
      if (!helpSentences.has(t)) helpSentences.set(t, sig);
    };
    for (const [strength, re] of TERMS) {
      const hit = re.exec(t);
      if (!hit || !counts(s, ctx, hit.index, hit.index + hit[0].length)) continue;
      add(hit, strength);
      return;
    }
    // "them" is the food or goods named one sentence back
    const p = PASS_ON.exec(t);
    if (p && FOOD_BEFORE.test(near) && counts(s, ctx, p.index, p.index + p[0].length)) add(p, 1);
  });

  // Many help sentences and no organizing words anywhere: say it once
  if (!mission && !anyAdvocacy && !protectedSite && helpSentences.size >= 4) {
    const first = helpSentences.values().next().value;
    out.push({ ...first, code: 'service-only', strength: 2 });
  }
  return out;
}

module.exports = { name: 'service', detect };

},
'detect/led.js':function(module,exports,require){'use strict';
// Who leads or owns the group. Precision first: the people named must live the problem.
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');

// Only these may sit between "by" and the people, so names, titles and "experts" never slip through.
const MOD = "(?:(?:the|our|its|their|a|an|and|own|local|very|same|actual|low-income|low-wage|working-class|poor|young|black|brown|latino|latina|latinx|indigenous|native|asian|queer|trans|lgbtq\\+?|disabled|undocumented|immigrant|refugee|public housing|working|formerly incarcerated|formerly homeless|currently and formerly incarcerated|currently|formerly|directly|most) ){0,6}";

// Heads that clearly live a problem.
const STRONG = "(?:renters?|tenants?|residents?|workers?|farmworkers?|day laborers?|drivers?|immigrants?|refugees?|survivors?|patients?|caregivers?|parents?|youth|young people|students?|seniors|elders|veterans|sex workers|riders|couriers|cleaners|farmers|people with (?:records|convictions)|people who (?:have been |were )(?:incarcerated|in prison|evicted|homeless|unhoused|deported|detained)|people who use drugs|drug users|formerly incarcerated (?:people|persons?|individuals?|women|men|leaders)|incarcerated people|(?:people|persons) with (?:disabilities|lived experience)|disabled people|unhoused (?:people|neighbors)|homeless people|people experiencing (?:homelessness|poverty)|(?:people|those|folks|individuals) (?:who are )?(?:directly |most )?(?:affected|impacted)|(?:people|those|folks) closest to the (?:problem|pain|issues?)|(?:people|those|folks|individuals) who (?:have )?(?:experienced|survived|lived through|been through) [a-z ]{3,30}?|directly (?:affected|impacted) (?:people|communities|families|residents)|(?:people|those) who live (?:here|there)|women of color|people of color)";
const MEMBER = "(?:members(?! of)|member-leaders)";
const COMMUNITY = "(?:community members|members of (?:the|our) community|the community|neighbors|families|women)";
const HEAD = `(?:(${STRONG})|(${MEMBER})|(${COMMUNITY}))`;

// What may follow the head. A further noun ("immigrant rights groups", "parent volunteers") fails.
const END = "(?=$|[^a-z0-9' -]| (?:who|and|or|in|of|from|across|themselves|here|with|that|since|for|on|to|at|living|like|most|directly|by|is|are)\\b)";
// Mixed leadership with non-affected people is only a hint.
const MIXED = /^[^.!?;]{0,40}\b(?:and|with|alongside) (?:our |the |a )?(?:\w+ )?(?:staff|experts?|executives?|professionals?|board|directors?|officials|leaders)\b/;

const ACT = "(?:tours?|walks?|workshops?|class(?:es)?|sessions?|discussions?|trainings?|events?|research|stud(?:y|ies)|panels?|conferences?|worship|services?|prayers?|devotions?|bible|clubs?|drills?|practices?|activit(?:y|ies)|performances?|projects?|hikes?|reports?|games?|fundraisers?)";
const ACT_AFTER = new RegExp(`^ (?:[a-z]+ )?${ACT}\\b`);
const ACT_BEFORE = new RegExp(`\\b${ACT} (?:is |are |was |were )?$`);
// Youth-led inside a sports or church program says nothing about who runs the group.
const YOUTHY = /^(?:youth|young|students?|teens?|peers?)/;
const PROGRAM = /\b(?:church|ministry|worship|sunday|soccer|basketball|baseball|football|athletic|sports?|league|team|camp|tour|chapel|congregation)\b/;
const MEDICAL = /\b(?:medical|physician|hospital|residency|surgery|doctors?)\b/;
// The group describes someone else it helps, or what ought to be.
const OTHERS = /\b(?:support(?:s|ing)?|fund(?:s|ing)?|partner(?:s|ing)? with|work(?:s|ing)? with|help(?:s|ing)?|train(?:s|ing)?|start(?:s|ing)?|build(?:s|ing)?|creat(?:e|es|ing)|grants? to|loans? to|lend(?:s|ing)? to|serv(?:e|es|ing)|invest(?:s|ing)? in|back(?:s|ing)|promot(?:e|es|ing)|uplift(?:s|ing)?|amplif(?:y|ies|ying)|connect(?:s|ing)? with|donat(?:e|es|ing) to)\b[^.!?;]{0,50}$/;
const SELF = /\b(?:we are|we're|is|as|proudly) (?:a |an )?(?:[a-z-]+,? ){0,3}$/;
// Talk about someone else's clause, or about what groups claim.
const ASIDE = /^(?:after|when|once) (?!we\b|our\b)[^,]*$|\b(?:easy to say|claims? to be|say(?:s)? (?:a|any|every) )[^.!?]{0,40}$/;
const OUGHT = /\b(?:should|must|ought to|deserves? to|need(?:s)? to|we (?:hope|want|wish|dream)|so that|imagine)\b[^.!?;]{0,40}$/;

const VERB = "(?:(?:led|run|governed|directed|controlled)(?: (?:and|&) (?:led|run|governed|owned|staffed))?(?: by and for)?(?: entirely| primarily| directly| democratically)?)";
const OBJ = "(?:our|the|this|every|all) (?:of our )?(?:work|organization|group|union|coalition|co-?op|cooperative|campaigns?|decisions|movement|center|collective|everything)";
const ADJ = "(renter|tenant|resident|worker|immigrant|refugee|survivor|patient|parent|youth|student|member|community|women|people of color|peer|black|latina|indigenous|queer|trans|disabled)";

// [regex, kind]; kind decides code and strength.
const RULES = [
  [new RegExp(`\\b${VERB} (?:(?:for and )?by |(?<=by and for ))${MOD}${HEAD}${END}`, 'g'), 'by'],
  [new RegExp(`\\b(?:for and by|by and for) ${MOD}${HEAD}${END}`, 'g'), 'forby'],
  [new RegExp(`\\b${HEAD} (?:themselves )?(?:lead|leads|run|runs|govern|governs|are leading|make the decisions in|set the agenda for) ${OBJ}\\b`, 'g'), 'lead'],
  [new RegExp(`\\b${ADJ}[- ](led|run|governed)\\b`, 'g'), 'adj'],
  [/\b(worker|employee|tenant|resident|member|community)[- ]owned\b/g, 'own'],
  [new RegExp(`\\bowned(?: and (?:run|operated|governed|controlled))? by ${MOD}${HEAD}${END}`, 'g'), 'ownby'],
];

// Round 2: everyday wording. Each entry is [regex, code, strength].
const WHO = `${MOD}(?:delivery |app |member )?(?:renters|tenants|residents|workers|farmworkers|drivers|riders|couriers|cleaners|farmers|immigrants|refugees|survivors|parents|families|youth|students|seniors|neighbors|patients|caregivers|veterans|day laborers|worker-owners|members|people who live (?:here|there))(?! of the public)`;
const BODY = '(?:board|committee|council|leadership|steering committee|coordinating committee|seats?)';
const CHOICES = '(?:(?:our|the) (?:priorities|campaigns?|budget|agenda|direction|strategy|rules|work)|what (?:we|the group) (?:do|does|work|works|fight|fights|take|takes)\\b|rates|routes|which (?:fights|campaigns|issues))';
const LEADERS = '(?:board|committee|steering committee|council|leaders|leadership|officers|president|chair|coordinators?|coordinating committee|dispatcher-manager)';
const DOERS = '(?:renters|tenants|workers|drivers|riders|couriers|cleaners|farmworkers|farmers|immigrants|refugees|survivors|parents(?: and grandparents)?|residents|day laborers|people with (?:records|convictions)|people who (?:have been|were) (?:incarcerated|evicted|homeless|deported))';
// A self-description ends or goes on to say who they are; "tenant advocates" or "parents and teachers" do not count.
const GOES_ON = '(?=$|[.,!:;]| (?:who|in|from|at|on|with|living|whose)\\b| of (?!the (?:nonprofit|field|industry|sector)))(?!,? (?:and )?(?:teachers|nurses|volunteers|donors|professionals|advocates|allies|staff|experts)\\b)';
const re = (x) => new RegExp(x, 'g');
const PLAIN = [
  [re(`\\b(?:we are|we're)(?: all)? (?:(?:a )?(?:group|union|association|organization|network|committee|base|cooperative|crew) of (?:over |more than )?(?:\\d[\\d,]* )?|made up of )?(?:${MOD})(?:delivery |app )?${DOERS}${GOES_ON}`), 'led-by-affected', 2],
  [re(`\\b(?:is|are) (?:a |an )?(?:union|association|organization|group) (?:of|made up of|run by) (?:${MOD})(?:delivery |app )?${DOERS}${GOES_ON}`), 'led-by-affected', 2],
  [re(`\\b(?:renter|tenant|resident|worker|parent|immigrant|survivor|youth|member|neighbor) leaders (?:run|lead|govern|direct) ${OBJ}\\b`), 'led-by-affected', 2],
  [re(`\\b${WHO} (?:themselves )?(?:call the shots|make the (?:decisions|calls)|are in charge|have the (?:final say|last word)|(?:decide|set|choose|pick|vote on) ${CHOICES}|(?:run|lead) (?:the show|things|it themselves))`), 'led-by-affected', 2],
  [re(`\\b(?:members|member [a-z]+|worker-owners) (?:elect|vote in|pick|choose) (?:the|a|our|an|their)(?: [a-z-]+){0,3}? ${LEADERS}\\b`), 'member-led', 1],
  [re(`\\b${BODY} (?:is|are) (?:all|entirely|made up (?:entirely |only )?of|composed of|reserved for|held by) (?:${MOD})${DOERS}\\b`), 'led-by-affected', 2],
  [re(`\\b(?:majority of (?:the |our )?|most of (?:the |our )?|every seat on (?:the |our )?|all of (?:the |our )?)${BODY}(?: seats)? (?:is|are|must be|goes to) (?:${MOD})${DOERS}\\b`), 'led-by-affected', 2],
  [re(`\\bonly (?:${MOD})${DOERS}[^.!?;]{0,60}? (?:may|can) (?:serve|sit|run for|vote)\\b`), 'led-by-affected', 2],
  [re(`\\b(?:in the hands of|under the control of) (?:${MOD})${DOERS}\\b`), 'led-by-affected', 2],
  [re(`\\bgrants? (?:are |is )?(?:chosen|picked|decided) by (?:a )?(?:committee|panel) of (?:[a-z]+ and )?(?:residents|organizers and residents|tenants|workers)\\b`), 'led-by-affected', 2],
  [re('\\b(?:campaign|effort|fight) was (?:built|driven|run) by (?:riders|tenants|workers|drivers|residents|parents|members)\\b'), 'led-by-affected', 2],
  [re(`\\b(?:the )?(?:person|people) (?:who [a-z]+(?: [a-z]+){0,3}?|[a-z]+ing (?:your|the) [a-z]+) (?:owns?|co-own) (?:the|this) (?:company|business|shop|bakery|store|co-?op)\\b`), 'affected-owned', 3],
  [re(`\\bbelongs to (?:the )?(?:[a-z0-9]+ )?(?:people who [a-z]+|(?:workers|drivers|riders|bakers|cleaners|residents|tenants|farmers) who)\\b`), 'affected-owned', 2],
  [re(`\\b(?:workers|drivers|riders|couriers|cleaners|bakers|residents|tenants|farmers|employees)(?: here)? (?:(?:jointly|collectively|together) )?(?:own|co-own) (?:the|this|our) (?:company|business|shop|bakery|store|co-?op|cooperative|building|park|land|firm)\\b`), 'affected-owned', 3],
  [re(`\\b(?:our )?(?:workers|drivers|riders|cleaners|bakers|employees) are (?:the|also the) owners\\b`), 'affected-owned', 3],
  [re('\\b(?:every|each) (?:worker-)?owner (?:has|gets) (?:one|an equal) (?:vote|say)\\b|\\bborrower-members own\\b|\\bwe own it together\\b'), 'affected-owned', 2],
];
// "All nine rent in the neighborhood" only means leadership when the talk is about who decides.
const LOCALS = /\ball (?:\w+ )?(?:of (?:them|whom) )?(?:rent|live) (?:in (?:the|this) (?:neighborhood|buildings?|park|community)|here)\b/g;
const DECIDING = /\b(?:board|committee|council|who decides|who runs|leadership|how we are run)\b/;

function read(kind, m, s) {
  const after = s.slice(m.index + m[0].length);
  if (kind === 'own') {
    const strength = m[1] === 'community' ? 1 : m[1] === 'employee' || m[1] === 'member' ? 2 : 3;
    return { code: 'affected-owned', strength, who: m[1] };
  }
  if (kind === 'adj') {
    const who = m[1];
    if (m[0].includes(' ')) return null; // unhyphenated "parent led" is too often a verb phrase
    if (/^ by\b/.test(after)) return null; // "community-led by our staff"
    if (who === 'community') return { code: 'led-by-affected', strength: 1, who };
    if (who === 'member') return { code: 'member-led', strength: ACT_AFTER.test(after) ? 1 : 2, who };
    return { code: 'led-by-affected', strength: ACT_AFTER.test(after) ? 1 : 2, who };
  }
  const [, strong, member, community] = m;
  const who = strong || member || community;
  let code = member ? 'member-led' : 'led-by-affected';
  let strength = community ? 1 : /of color/.test(who) || kind === 'forby' ? 2 : 3;
  if (kind === 'ownby') code = 'affected-owned';
  if (MIXED.test(after)) strength = 1;
  return { code, strength, who };
}

// Wording-based matches, each with its own code and strength.
function hits(s, heading) {
  const list = [];
  for (const [rx, kind] of RULES) {
    rx.lastIndex = 0;
    for (let m; (m = rx.exec(s));) {
      const h = read(kind, m, s);
      if (h) list.push({ ...h, index: m.index, match: m[0] });
    }
  }
  for (const [rx, code, strength] of PLAIN) {
    rx.lastIndex = 0;
    for (let m; (m = rx.exec(s));) list.push({ code, strength, who: m[0], index: m.index, match: m[0], plain: true });
  }
  LOCALS.lastIndex = 0;
  const local = LOCALS.exec(s);
  if (local && DECIDING.test(`${heading} ${s}`)) list.push({ code: 'led-by-affected', strength: 2, who: '', index: local.index, match: local[0] });
  return list;
}

function detect(sentences, ctx) {
  const out = [];
  for (const sent of sentences) {
    const s = sent.norm;
    if (!/\b(?:led|run|runs|lead|leads|leading|own|owns|owned|owner|owners|govern|governs|governed|directed|controlled|by and for|for and by|decisions|decide|set|choose|pick|vote|elect|shots|calls|charge|say|word|we are|we're|is|are|rent|live|belongs|serve|sit|chosen|picked|built|driven|hands|goes|must)\b/.test(s)) continue;
    const best = new Map();
    for (const hit of hits(s, String(sent.heading || '').toLowerCase())) {
      const start = hit.index;
      const end = start + hit.match.length;
      const before = s.slice(Math.max(0, start - 90), start);
      if (OUGHT.test(before) || ASIDE.test(before) || (OTHERS.test(before) && !SELF.test(before))) continue;
      if (ACT_BEFORE.test(before)) continue;
      if (YOUTHY.test(hit.who) && (PROGRAM.test(s) || ACT_AFTER.test(s.slice(end)))) continue;
      if (/\bresidents?\b/.test(hit.match) && MEDICAL.test(s)) continue;
      if (hit.plain && /\b(?:students?|youth)\b/.test(hit.match) && PROGRAM.test(s)) continue;
      const sc = scope(s, start, end);
      if (sc.negated || sc.planned || sc.hypothetical || sc.asked) continue;
      const prev = best.get(hit.code);
      if (!prev || hit.strength > prev.strength) best.set(hit.code, { strength: hit.strength, match: hit.match });
    }
    if (!best.size) continue;
    if (subject(sent, ctx) === 'other') continue;
    for (const [code, hit] of best) {
      out.push({ dim: 'lead', code, polarity: 1, strength: hit.strength, i: sent.i, quote: sent.text, match: hit.match });
    }
  }
  return out;
}

module.exports = { name: 'led', detect };

},
'detect/governance.js':function(module,exports,require){'use strict';
// How the group picks leaders and makes decisions, in their own words.
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');

// People who belong to the group. "board members" or "council members" are not them.
const CORE = '(?:(?:member|worker|resident|tenant|borrower|producer|patron)[- ](?:owners|members|families|riders|drivers|farmers|households|leaders(?= (?:elect|vote|pick|choose)))|member organi[sz]ations|members|membership|owners)';
const WIDE = '(?:residents|tenants|renters|workers|parents|families|neighbou?rs|farmers|fishers|fishermen|growers|drivers|riders|artists|vendors|cleaners|students|youth|households)';
const NOTBOARD = '(?<!\\b(?:board|council|committee|staff|family|team|business|home|property|pet) )(?<!\\bof the )';
const M = `${NOTBOARD}(?<!-)\\b(?:${CORE}|${WIDE})\\b(?![- ](?:of (?:the )?(?:board|congress|parliament|public)|elected|owned))`;
const BODY = '(?:board members|board of directors|board seats|board|directors|trustees|steering (?:committee|team|circle)|coordinating (?:committee|circle|council)|leadership (?:team|committee|council|circle)|executive (?:committee|board)|organi[sz]ing committee|(?:tenant|member|worker|parent) council|committee|officers|stewards|leaders|leadership|president|vice[- ]president|treasurer|secretary|co-chairs|chairs?|chairperson|dispatcher(?:-manager)?|coordinators|delegates|representatives)\\b';
const PLAN = '(?:priorities|campaigns?|agenda|budget|direction|strategy|platform|polic(?:y|ies)|bylaws|work ?plan|decisions|goals|rates|routes|dues|contracts?|demands|issues|rules|spending|wages|prices|schedules?|projects|fights?|next steps)\\b';
const WHEN = '(?:(?:who|that|then|also|still|all|themselves|each|annually|directly|democratically|together|(?:each|every) (?:year|spring|fall|summer|winter|month|january|february|march|april|may|june|september|october|november|december|two years|other year)|once a year|(?:at|in) (?:(?:our|the|an|a) )?(?:annual|yearly|spring|fall|monthly|general) (?:meeting|assembly|convention|gathering)),? ){0,3}';
const DET = '(?:(?:our|the|its|their|a|an|new|all|every|which|what|local|nine|seven|five|three) ){0,3}';
const ADJ = '(?:(?!(?:from|to|on|of|for|with|by|in|at|and|or)\\b)[a-z0-9-]+ ){0,3}?';
const MOD = '(?:(?:our|the|its|their|all|local|dues-paying|voting|a (?:vote|majority|show of hands) of (?:the )?) ?){0,3}';
const PICK = '(?:elect(?:s|ed)?|vote(?:s|d)? (?:in|for|to elect)|pick(?:s|ed)?|choose(?:s)?|chose|select(?:s|ed)?|hire(?:s)? and fire(?:s)?)';
const BY = '(?:elected|chosen|picked|voted (?:in|on)|selected|named)';
const re = (s) => new RegExp(s, 'g');

// flags: 'help' = skip advice to clients; 'ctx' = needs member wording nearby; 'prev' = "them" needs a body before; 'head' = needs a heading
const RULES = [
  ['leaders-elected', 3, re(`${M},? ${WHEN}${PICK} ${WHEN}${DET}${ADJ}${BODY}`), 'help'],
  ['leaders-elected', 3, re(`${M},? (?:(?:(?!\\b(?:not|never|board|staff|director|while)\\b)[^.!?;]){0,45}? and )${PICK} ${DET}${ADJ}${BODY}`), 'help'],
  ['leaders-elected', 3, re(`\\b${BODY}[^.!?;]{0,45}?\\b${BY} (?:[a-z]+ ){0,4}?(?:by|from and by) ${MOD}${M}`)],
  ['leaders-elected', 3, re(`(?<!-)\\b(?:(?:member|tenant|worker|resident|parent)[- ]elected|elected by (?:our |the )?(?:members|membership)) ${ADJ}${BODY}`)],
  ['leaders-elected', 2, re(`\\bdemocratically[- ]elected (?:board|steering committee|leadership (?:team|committee)|officers)\\b`)],
  ['leaders-elected', 2, re(`\\b${BODY}[^.!?;]{0,40}?\\b(?:stand|stands|are up|is up|run|runs) for (?:(?:re-?)?election|a vote) (?:by|before|of) ${MOD}${M}`)],
  ['leaders-elected', 2, re(`${M},? ${WHEN}(?:elect|vote|pick|choose)s? (?:them|her|him|these people)\\b(?: in\\b)?`), 'prev'],
  ['leaders-elected', 2, re(`\\b(?:they|each one) (?:is|are) ${BY} (?:[a-z]+ ){0,3}?by ${MOD}${M}`), 'prev'],
  ['leaders-elected', 2, re(`^(?:all )?(?:elected|chosen|picked|voted in) (?:[a-z]+ ){0,3}?by ${MOD}${M}`), 'head'],
  ['leaders-elected', 2, re(`\\bwe ${WHEN}(?:elect|vote in)s? ${DET}${ADJ}${BODY}`), 'ctx'],
  ['members-vote', 3, re(`\\bone[- ](?:member|owner|worker|family|household|renter|tenant),? (?:and |gets )?one[- ]vote\\b`)],
  ['members-vote', 3, re(`\\b(?:every|each) (?:[a-z]+[- ])?(?:member|owner|household|renter|tenant|worker|family|rider|driver)(?:-owner)? (?:gets|has|holds|casts) (?:(?:one|a|an) )?(?:equal )?(?:vote|say)\\b`)],
  ['members-vote', 3, re(`${NOTBOARD}\\b${CORE},? ${WHEN}(?:own (?:a|one) voting share|(?:have|get|hold) the (?:final|last) (?:say|word|vote))\\b`)],
  ['members-vote', 3, re(`${M},? ${WHEN}(?:vote on|votes on|voted on|vote to (?:set|approve|decide|choose|ratify|strike|endorse)) ${WHEN}(?:(?:our|the|its|their|which|what|all|major|key|every|each|any|whether|who|how) )?(?:(?:[a-z-]+ ){0,3}?${PLAN}|(?<=(?:whether|who|how|which|what) ))`), 'help'],
  ['members-vote', 3, re(`\\b${CORE},? ${WHEN}(?:set|decide(?: on)?|determine|choose|pick|approve|ratify|control)s? ${WHEN}(?:(?:our|the|its|their|which|what|each|every) )?(?:(?:[a-z-]+ ){0,2}?${PLAN}|(?<=(?:which|what) )|(?:how|where) (?:the|our) (?:money|dues|funds)\\b|what (?:we|the (?:group|union|co-?op)) )`), 'help'],
  ['members-vote', 3, re(`${M},? ${WHEN}(?:set|decide|determine|choose|pick|approve)s? ${WHEN}(?:(?:on )?our (?:[a-z-]+ ){0,2}?${PLAN}|(?:which|what) (?:(?:[a-z-]+ ){0,2}?(?:${PLAN} )?)?we\\b|(?:which|what) ${PLAN})`), 'help'],
  ['members-vote', 3, re(`\\b${PLAN}[^.!?;]{0,30}?\\b(?:is|are|gets?) ${WHEN}(?:set|decided|chosen|picked|determined|voted on|approved|made) ${WHEN}(?:by|through) (?:(?:a )?(?:vote|consensus) of )?${MOD}(?:${M}|member (?:committee|assembly|council|vote)\\b)`)],
  ['members-vote', 2, re(`\\bconsensus of ${MOD}(?:member (?:committee|assembly|council)|membership|members)\\b`)],
  ['members-vote', 2, re(`${M} (?:[a-z]+ ){0,2}?(?:make|makes|reach|reaches) (?:all |our |the |major |key |big )?(?:[a-z]+ )?(?:decisions|calls) (?:together|by consensus|democratically|by vote)\\b`)],
  ['members-vote', 2, re(`\\b(?:goes?|put|brought|comes?) (?:first )?to (?:a )?(?:vote (?:of|by) (?:the |our )?(?:full )?(?:members|membership|owners)|(?:full )?(?:member|membership|owner) vote)\\b`)],
  ['members-vote', 2, re(`\\b(?:the )?(?:final|last) (?:say|word) (?:(?:is|rests|belongs|sits) )?(?:with|to) ${MOD}${M}`)],
  ['members-vote', 2, re(`\\b(?:nothing|no (?:campaign|budget|contract)) [^.!?;]{0,40}?without (?:a )?(?:member|membership|owner) vote\\b`)],
  ['appointed-board', 3, re(`(?<!\\bexecutive )(?<!\\bprogram )\\b(?:board members|board of directors|board|directors|trustees)\\b[^.!?;]{0,30}?\\b(?:(?:is|are) )?(?:all |each )?(?:nominated,? (?:and|then) )?(?:appointed|selected|named|chosen) (?:solely |directly )?by (?:the |our |its )?(?:[a-z-]+ ){0,2}?(?:board|bishop|archbishop|diocese|company|corporation|parent organi[sz]ation|mayor|governor|county|founders?|ceo|president|foundation|hospital|university)\\b`)],
  ['appointed-board', 2, re(`\\b(?:directors|trustees|board members)\\b[^.!?;]{0,20}?\\b(?:elected|chosen) by (?:the )?(?:current |sitting |existing )?board\\b`)],
  ['appointed-board', 3, re(`\\b(?:bishop|archbishop|diocese|company|corporation|parent organi[sz]ation|mayor|governor|founder|ceo)\\b (?:directly )?(?:appoints|names|picks|chooses|selects) (?:all |the members of |every member of )?(?:our|the|its) (?:board\\b(?! (?:chair|president|secretary|treasurer))|directors\\b|trustees\\b)`)],
  ['appointed-board', 3, re(`\\b(?:our|the) board (?:appoints|selects|picks|chooses|names) (?:its own (?:members|successors|replacements)|new (?:directors|trustees|board members))\\b|\\bself-perpetuating board\\b`)],
  ['appointed-board', 2, re(`\\b(?:board (?:members|seats)|seats on (?:our|the) board|directors|trustees)\\b[^.!?;]{0,20}?\\b(?:filled by|serve at the pleasure of) (?:the |our )?(?:[a-z-]+ ){0,2}?(?:bishop|diocese|company|corporation|parent organi[sz]ation|mayor|governor|founders?)\\b`)],
  ['appointed-board', 2, re(`^(?:all )?appointed by (?:the |our )(?:[a-z-]+ ){0,2}?(?:board|bishop|diocese|company|corporation|parent organi[sz]ation|mayor|governor|founder)\\b`), 'head'],
  ['appointed-board', 2, re(`\\b(?:they are (?:all )?appointed by (?:the )?(?:board|bishop|diocese|company|mayor|governor)|(?:bishop|diocese|company|mayor|governor) appoints them)\\b`), 'prev'],
];

// Government elections share the words, so look around the match too.
const PUBLIC = /\b(?:voters?|elected officials?|ballot (?:measure|question|initiative|box)|election day|mayoral|city|town (?:council|meeting)|village (?:council|board)|county (?:council|commission|board|supervisors)|school board|council ?(?:member|wo)|congress|senat|legislat|parliament|shareholders?)/;
const APPOINT_NOISE = /\b(?:vacanc|unexpired|interim)/;
// Advice to the people served is not a say in the group.
const HELP = /\b(?:help(?:s|ing)?|teach(?:es|ing)?|train(?:s|ing)?|coach(?:es|ing)?|assist(?:s|ing)?|encourag(?:e|es|ing)|prepar(?:e|es|ing))\b[^.!?;]{0,30}$/;
const MEMBERISH = /\b(?:members?|membership|owners?|co-?op|cooperative|union|collective)\b/;
const BODY_RE = new RegExp(`\\b${BODY}`);
const HEAD = /\b(?:board|committee|leaders(?:hip)?|officers|who (?:decides|runs|leads)|how we(?: are|'re)? (?:run|decide|govern)|governance|democracy)\b/i;

// The sentence just before, only when it belongs to the same passage.
function before(sentences, n) {
  const s = sentences[n], p = sentences[n - 1];
  return p && p.url === s.url && (p.block === s.block || (s.heading && p.heading === s.heading)) ? p.norm : '';
}

function detect(sentences, ctx) {
  const out = [];
  sentences.forEach((s, n) => {
    const found = new Set();
    let who = null;
    for (const [code, strength, rx, flag] of RULES) {
      if (found.has(code)) continue;
      const head = s.heading || '';
      if (flag === 'head' && !HEAD.test(head)) continue;
      rx.lastIndex = 0;
      let m;
      while ((m = rx.exec(s.norm))) {
        const start = m.index, end = start + m[0].length;
        const appointed = code === 'appointed-board';
        const lead = s.norm.slice(Math.max(0, start - 40), start);
        if (appointed ? APPOINT_NOISE.test(s.norm) : PUBLIC.test(s.norm.slice(Math.max(0, start - 30), end + 20))) continue;
        if (flag === 'help' && HELP.test(lead)) continue;
        if (flag === 'ctx' && !MEMBERISH.test(`${head.toLowerCase()} ${before(sentences, n)} ${s.norm}`)) continue;
        if (flag === 'prev' && !BODY_RE.test(`${before(sentences, n)} ${s.norm.slice(0, start)}`)) continue;
        // "vote on whether to..." is a real vote, so judge only the words up to it.
        const cut = m[0].indexOf(' whether');
        const f = scope(s.norm, start, cut < 0 ? end : start + cut);
        if (f.negated || f.planned || f.hypothetical || f.asked) continue;
        // "Our member organizations" are the members here, not an outside partner.
        if (!who) who = subject(s, ctx);
        if (who === 'other' && !/member[- ]|-members/.test(m[0])) break;
        // A few appointed seats say less than a whole appointed board.
        const partial = appointed && /\b(?:some|one|two|three|four|\d+) (?:of (?:our|the|its) )?(?:\d+ )?(?:board members|directors|trustees)/.test(s.norm);
        out.push({ dim: 'lead', code, polarity: appointed ? -1 : 1, strength: partial ? 1 : strength, i: s.i, quote: s.text, match: m[0] });
        found.add(code);
        break;
      }
    }
  });
  return out;
}

module.exports = { name: 'governance', detect };

},
'detect/lived.js':function(module,exports,require){'use strict';
// Only what a group says outright about its founders, staff or board as a group.
// Nothing is inferred from names, photos or biographies; one person's story is never read.
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');

// Plural nouns only, so a single person can never match.
const KIN = '(?:parents|caregivers|mothers|moms|fathers|dads|families|relatives|grandparents|people)';
const NOUN = '(?:renters|tenants|farmworkers|farm workers|working farmers|survivors|immigrants|refugees|day laborers|domestic workers|delivery workers|home ?care workers|house ?cleaners|low-wage workers|public housing residents|mobile home (?:owners|residents)|(?:former )?foster youth|(?:current |former )?(?:patients|clients))';
const PEOPLE = '(?:people|women|men|youth|young people|residents|workers|leaders|organizers|advocates|neighbors|adults)';
const HARD = '(?:incarceration|homelessness|the foster (?:care )?system|the system|foster care|eviction|addiction|deportation|poverty|domestic violence)';
const WHO = '(?:who|that) (?:(?:have |has )?(?:been (?:formerly )?(?:incarcerated|homeless|undocumented|evicted|in foster care|in prison)|(?:experienced|survived) ' + HARD + '|served time|done time|use drugs|rent)|(?:were|are) (?:formerly )?(?:incarcerated|homeless|undocumented|evicted|in foster care))';
const AFF = '(?:' +
  '(?:' + KIN + '|families) (?:of|with) (?:children|kids|people|loved ones|adults|someone|a child)\\b[^.!?,;]{0,40}?\\b(?:prison|jail|incarcerated|disabilities|autism|police violence|gun violence|overdose|affected by [a-z]+|suspended|special needs)|' +
  'families of (?:the )?incarcerated(?: people)?|' +
  '(?:formerly|previously|currently) (?:incarcerated|homeless|undocumented|unhoused)(?: ' + PEOPLE + ')?|' +
  PEOPLE + ' (?:' + WHO + '|with (?:disabilities|criminal records|records|lived experience(?: (?:of|with) ' + HARD + ')?)|(?:directly )?(?:impacted|affected) by [a-z]+)|' +
  'directly[- ](?:impacted|affected) ' + PEOPLE + '|(?:disabled|unhoused|homeless) ' + PEOPLE + '|' + NOUN + ')';
// Blocks attributive use such as "tenant lawyers" or "immigrants' rights".
const END = "(?=$|[.,;:!?)\"]| (?:in|of|who|from|themselves|and|or|with|to|here|too|on|at|by)\\b| -)";

// Things only someone who lived it would have done. Each names the hardship outright.
const DID = '(?:been (?:incarcerated|homeless|unhoused|undocumented|evicted|deported|in foster care|in prison|in jail|on probation)' +
  '|(?:experienced|survived|been through|lived through|gone through|went through|faced) ' + HARD +
  '|(?:served|done|did) (?:time(?=$|[.,;!?)]| (?:in (?:prison|jail|state|federal)|and|themselves)\\b)|(?:a )?(?:prison|jail) (?:time|sentences?))' +
  '|(?:slept|lived) (?:in (?:(?:a|their|the) )?(?:shelters?|cars?|foster care|public housing)|on the streets?)' +
  '|aged out of foster care|lived experience (?:of|with) ' + HARD +
  '|(?:lost|buried) (?:a child|children|a loved one|loved ones|someone) to (?:overdose|gun violence|police violence|addiction)' +
  '|rent(?:s|ed)? (?:(?:their )?(?:homes?|apartments?|units?)|here|in (?:the|this|these|our) (?:neighborhood|buildings?|community|park))' +
  '|(?:live|lived|lives) in (?:public housing|the buildings (?:we|they) organize|(?:a )?mobile home parks?)' +
  '|(?:receive|receives|get|gets) (?:their )?(?:care|services|food|treatment) (?:through|from|at) (?:the|our|this)' +
  '|(?:use|uses|used|rely on|relies on|relied on) (?:the |our )(?:services|pantry|food bank|clinic|shelter|programs?)' +
  '|(?:picked|harvested) (?:crops|fruit|in the fields)|worked in the fields' +
  '|(?:came (?:up )?through|graduated from) (?:our|the) (?:own )?(?:programs?|shelter|clinic))';
const LINK = '(?:(?:are|were|is) (?:(?:all|also|mostly|primarily|predominantly|themselves|current or former|current and former|former|once|made up of|comprised of|composed of|our|people|neighbors) ){0,3}' + AFF + END +
  '|(?:(?:have|has|had) )?(?:(?:all|also|each|once|personally|themselves) ){0,3}' + DID + '\\b' +
  '|(?:bring|brings|have|has) (?:direct )?lived experience' + END +
  '|(?:started|began|came to us) (?:out )?as (?:our )?(?:former )?' + AFF + END + ')';
const INCL = '(?:include|includes) (?:(?:current and former|current or former|former|several|many|both|some) )?' + AFF + END;

const NUM = '(?:\\d{1,3}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fifteen|twenty)';
const PART = '(?:all|most|many|some|half|several|each|every one|a majority|the majority|majority|the (?:vast|large) majority|more than half|over half|at least half|two[- ]thirds|three[- ]quarters|\\d{1,3} ?%|\\d{1,3} percent|(?:all )?' + NUM + ')';
const BOARD = '(?:board(?: of (?:directors|trustees))?|directors|trustees|steering committee|leadership council|governing (?:council|committee|board)|coordinating committee|board seats)';
const STAFF = '(?:staff|organizers|team|caseworkers|counselors|employees|coaches|mentors|navigators|advocates|outreach workers|crew)';
const FOUNDERS = '(?:founders|co-founders)';
const ANY = '(?:staff and board|board and staff|' + BOARD + '|' + STAFF + '|' + FOUNDERS + ')';
// The group phrase must open a clause, so "the clients of our staff" cannot match.
const START = '(?:^|[,;:] | - |\\band |\\bthat |\\btoday,? |\\bhere,? |\\bin fact,? )';
const FOUND = '(?:founded|co-founded|started|begun|launched|created|formed)';

const WISH = /\b(?:should|shall|will|would|may|might|could|aims?|seeks?|wants?|hopes?|strives?|goal|hir(?:e|ing)|recruit(?:ing)?|if|whether)\b/;
const HEAD_BOARD = /\b(?:board|who decides|who runs|how we(?: are|'re)? (?:run|governed)|governance|steering|trustees)\b/;
const HEAD_STAFF = /\b(?:our (?:staff|team|organizers)|staff|who we hire)\b/;
const HEAD_FOUND = /\b(?:our (?:story|history|founders|roots|beginnings)|how we (?:started|began))\b/;
// A nearby mention of other people makes "them" ambiguous.
const OTHERS = /\b(?:serv(?:e|es|ed|ing)|help(?:s|ed|ing)?|work(?:s|ed)? with|support(?:s|ed)?|clients|customers|people|families|residents|tenants|neighbors|students|partners?)\b/;

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const low = (t) => String(t || '').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim();
const codeFor = (word) => /founder/.test(word) ? 'lived-experience-founder'
  : new RegExp('^' + BOARD + '$').test(word) ? 'affected-on-board' : 'lived-experience-staff';

function patterns(name) {
  const n = low(name);
  const own = n ? '(?:our|' + esc(n) + "'s?)" : 'our';
  const self = '(?:we|us|' + (n ? esc(n) + '|' : '') + '(?:this|our) (?:organization|group|coalition|project|center|union|co-?op))';
  const kind = '(?: (?:a|an)(?: [a-z-]+){0,3} (?:organization|group|nonprofit|coalition|project|center|collective|union|network|effort))?';
  const some = '(?:(?:a (?:small )?(?:group|circle|handful) of|a few|' + NUM + ')(?: local)? |local )?';
  const rx = (src) => new RegExp(src, 'g');
  return {
    // "Seven of our nine directors ...", "our board members are ..."
    group: rx(START + '(?:(' + PART + ')(?: of)? )?(?:(?:every|each) (?:member of|one of|person on) |everyone on )?(?:' + own + '|the(?= board))(?: (' + NUM + '))?(?: (?:outreach|field|current|own|frontline|entire|whole))? (' + ANY + ')(?: members?(?: and staff)?)?[,:]? (' + LINK + '|' + INCL + ')'),
    // "Every organizer on our staff has ..."
    each: rx(START + '(?:every|each) (?:single )?(organizer|caseworker|counselor|coach|mentor|director|trustee|staff member|board member)(?: (?:on|at) (?:' + own + '|the) (?:staff|team|board))? (' + LINK + ')'),
    // Headline style: "Our board: all renters." / "Staff: 80% formerly incarcerated."
    label: rx('^(?:(?:our|the) )?(' + ANY + ')(?: members)?(?::| -) (?:(' + PART + ')(?: of (?:them|us))?(?: are)? )?(' + AFF + '|' + DID + ')' + END),
    // "All nine rent here": the group is named earlier or in the heading.
    pro: rx(START + '(' + PART + ')(?: of (?:them|whom|these))?(?: of (?:the )?(' + NUM + '))? (' + LINK + ')'),
    they: rx('^(?:they|all of them|each of them) ()()(' + LINK + ')'),
    // Seat rules describe who is on the board now.
    seats: rx('(?:(' + PART + ')(?: of)? (?:(?:the|our|its) )?(?:' + NUM + ' )?(?:board )?(?:seats|board|directors|trustees|steering committee)(?: seats| members)? (?:(?:are|is) (?:reserved|held|set aside|filled)(?: for| by)|must be|are required to be)(?: current or former| current| working)? ' + AFF + END + ')'),
    only: rx('\\bonly ' + AFF + ' (?:may|can) (?:serve|sit|vote)\\b'),
    // Anchored to the sentence start or to the group itself, so partner histories do not count.
    founded: rx('(?:^|^' + self + '(?: (?:was|were|is|are))?' + kind + ' |^' + self + ' (?:got|had) (?:its|our) start when |\\bwe (?:were|are)' + kind + ' )(?:first )?' +
      FOUND + '(?: and (?:led|run))?(?: in \\d{4})?(?: by and for| by) ' + some + '(?:' + AFF + END + '|(?:men|women|people|neighbors|friends) (?:' + WHO + '|who met (?:in|at) (?:a |the )?(?:reentry|prison|jail|shelter|recovery|detention)\\b))'),
    active: rx('^(?:in \\d{4},? )?' + some + AFF + '(?: themselves)? ' + FOUND + ' (?:' + self + '|this)\\b'),
  };
}

function strengthOf(q, total, verb) {
  if (/^(?:include|includes) /.test(verb)) return 1;
  if (!q) return 3;
  if (q === 'some' || q === 'several') return 1;
  if (q === 'many') return 2;
  const words = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen'];
  const val = (w) => (/^\d/.test(w) ? parseInt(w, 10) : words.includes(w) ? words.indexOf(w) + 2 : NaN);
  if (/%|percent/.test(q)) return parseInt(q, 10) >= 50 ? 3 : parseInt(q, 10) > 0 ? 2 : 0;
  const count = val(q.replace(/^all /, ''));
  if (Number.isNaN(count)) return 3;
  if (/^all /.test(q)) return 3;
  return total && count * 2 >= val(total) ? 3 : count > 0 ? 2 : 0;
}

// Who "them" or "all nine" means: this sentence, then the one before, then the heading.
function antecedent(s, prev, before) {
  const word = new RegExp('\\b(' + BOARD + '|' + STAFF + ')\\b', 'g');
  const last = (t) => { const all = t.match(word); return all && all[all.length - 1]; };
  if (before.trim()) return OTHERS.test(before) && !last(before) ? null : last(before);
  if (prev && (prev.block === s.block || prev.heading === s.heading)) {
    const w = !OTHERS.test(prev.norm) && /\b(?:our|we)\b/.test(prev.norm) && last(prev.norm);
    if (w) return w;
    if (OTHERS.test(prev.norm)) return null;
  }
  const h = low(s.heading);
  return HEAD_BOARD.test(h) ? 'board' : HEAD_STAFF.test(h) ? 'staff' : null;
}

function detect(sentences, ctx) {
  const re = patterns(ctx && ctx.name);
  const out = [];
  let prev = null;
  for (const s of sentences) {
    const norm = s.norm;
    const before = prev;
    prev = s;
    // A first-person quote is one person's story.
    if (/^["\u201c]/.test(s.text) && /\b(?:i|my|me)\b/.test(norm)) continue;
    const seen = new Set();
    const add = (code, strength, m, rule) => {
      const start = m.index, end = m.index + m[0].length;
      if (!strength || seen.has(code) || WISH.test(rule ? norm.slice(0, start) : norm.slice(0, end))) return;
      // "none of", "few of", "one of" are not statements about the group.
      if (/\b(?:none|few|one|not all|neither|not)(?: of)?[,;:]? ?$/.test(norm.slice(0, start + 1))) return;
      const sc = scope(norm, start, end);
      if (sc.negated || sc.planned || sc.hypothetical || sc.asked || subject(s, ctx) === 'other') return;
      seen.add(code);
      out.push({ dim: 'lead', code, polarity: 1, strength, i: s.i, quote: s.text, match: norm.slice(start, end), lang: 'en' });
    };
    const h = low(s.heading);
    for (const m of norm.matchAll(re.founded)) add('lived-experience-founder', 3, m);
    for (const m of norm.matchAll(re.active)) add('lived-experience-founder', 3, m);
    for (const m of norm.matchAll(re.group)) {
      const strength = strengthOf(m[1], m[2], m[4]);
      for (const g of m[3].split(' and ')) add(codeFor(g), strength, m);
    }
    for (const m of norm.matchAll(re.each)) add(/director|trustee|board/.test(m[1]) ? 'affected-on-board' : 'lived-experience-staff', 3, m);
    for (const m of norm.matchAll(re.label)) {
      for (const g of m[1].split(' and ')) add(codeFor(g), strengthOf(m[2], '', m[3]), m);
    }
    for (const m of norm.matchAll(re.seats)) add('affected-on-board', strengthOf(m[1], '', '') === 3 ? 3 : 2, m, true);
    if (HEAD_BOARD.test(h) || /\b(?:board|steering committee|leadership council)\b/.test(norm)) {
      for (const m of norm.matchAll(re.only)) add('affected-on-board', 3, m, true);
    }
    for (const p of [re.pro, re.they]) {
      for (const m of norm.matchAll(p)) {
        const who = antecedent(s, before, norm.slice(0, m.index));
        if (who) add(codeFor(who), strengthOf(m[1], m[2], m[3]), m);
      }
    }
  }
  return out;
}

module.exports = { name: 'lived', detect };

},
'detect/outside.js':function(module,exports,require){'use strict';
// Counterpoint only: the group itself says people other than those affected run it.
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');

// Any mention of affected people drops the sentence: a missed counterpoint costs less than a wrong one.
const AFFECTED = /\b(?:residents?|tenants?|workers?|members?|parents?|famil(?:y|ies)|youth|young people|students?|neighbou?rs|immigrants?|refugees?|survivors?|patients?|clients?|participants?|farmers?|renters?|seniors|veterans|disab(?:led|ility|ilities)|homeless(?:ness)?|incarcerat(?:ed|ion)|low[- ]income|lived (?:experience|expertise)|(?:directly|most) (?:affected|impacted)|(?:affected|impacted) (?:by|people|communit)|people (?:we serve|who (?:have )?(?:use|experienced?|live|lived)))\b/;

const ELITE = "(?:(?:business|corporate|civic|industry|philanthropic)(?:(?:,| and| &|, and) (?:business|corporate|civic|community|industry|philanthropic|government|academic)){0,3} leaders|(?:(?:business|corporate|bank|senior) )?executives|business professionals|ceos|philanthropists)\\b";
const LOCAL = "(?:(?:local|prominent|area|leading|retired|regional) ){0,2}";
const GOV = "(?:the )?(?:(?:city|state) of [a-z]+(?: [a-z]+)?|(?:[a-z]+ ){0,2}(?:county|city|state))(?: government)?(?=$|[.,;!?)]| and | that | which )";

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function rules(name) {
  const n = String(name || '').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim();
  const nm = n ? '|(?:the )?' + esc(n.replace(/^the /, '')) : '';
  const is = `\\b(?:we are|we're|(?:our organization${nm}) is) `;
  const was = `(?:\\b(?:we were|(?:our organization${nm}) was) |^)`;
  const board = `\\b(?:our (?:governing )?board(?: of (?:directors|trustees))?${n ? `|(?:the )?${esc(n.replace(/^the /, ''))}'s board(?: of (?:directors|trustees))?` : ''})`;
  return [
    { re: new RegExp(`${board} (?:is (?:made up|composed|comprised) (?:entirely |primarily |mostly )?of|consists (?:entirely |primarily |mostly )?of|comprises) ${LOCAL}${ELITE}`), strength: 2 },
    { re: new RegExp(`${was}(?:founded|established|started|created)(?: in \\d{4})? by (?:a (?:small )?(?:group|coalition|committee) of )?${LOCAL}${ELITE}`), strength: 1 },
    { re: new RegExp(`(?:${is}|^(?:our organization${nm}), )(?:a|the) corporate foundation (?:of|for) `), strength: 2 },
    { re: new RegExp(`(?:${is}|^(?:our organization${nm}), )(?:a|an) (?:program|department|agency|division) of ${GOV}`), strength: 2 },
    { re: new RegExp(`\\bour (?:(?:team|panel|committee) of )?(?:(?:outside|professional) )?experts (?:decides?|determines?|chooses?|sets?) (?:what|which|how|where|our (?:priorities|agenda|strategy|direction)|the (?:priorities|agenda|strategy|direction))\\b`), strength: 2 },
  ];
}

function detect(sentences, ctx) {
  const list = rules(ctx && ctx.name);
  const out = [];
  for (const s of sentences) {
    const t = s.norm;
    // "board members" and "staff members" name the outsiders, not an affected membership.
    if (AFFECTED.test(t.replace(/\b(?:board|staff|team|committee) members?\b/g, ''))) continue;
    for (const { re, strength } of list) {
      const m = re.exec(t);
      if (!m) continue;
      const f = scope(t, m.index, m.index + m[0].length);
      if (f.negated || f.planned || f.hypothetical || f.asked || subject(s, ctx) === 'other') continue;
      out.push({ dim: 'lead', code: 'outside-led', polarity: -1, strength, i: s.i, quote: s.text, match: m[0].trim() });
      break; // one counterpoint per sentence is enough
    }
  }
  return out;
}

module.exports = { name: 'outside', detect };

},
'detect/sources.js':function(module,exports,require){'use strict';
// Where the group's OWN money comes from. Money it demands or wins for others never counts.
const { amounts } = require('core/money.js');
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');

const ADV = '(?:(?:also|entirely|fully|primarily|mainly|mostly|largely|partly|partially|solely|almost|proudly|generously|financially|currently|in part|100 ?%),? ){0,3}';
const PAID = '(?:funded|supported|sustained|financed|underwritten|powered|paid for)';
const MONEY = '(?:funding|budget|revenue|income|money|support)';

// Each frame ends right before the list of sources. %S = we / our work / the group's name.
const FRAMES = [
  `(?:%S)(?: is| are|'re|'s| has been| have been)?(?: proud to be)? ${ADV}${PAID},? ${ADV}(?:by|through) `,
  `\\bour (?:annual |operating )?${MONEY} (?:comes?|is drawn|is provided) ${ADV}(?:from|by) `,
  `(?:\\d{1,3} ?(?:%|percent)|most|all|much|the majority|half|a third) of (?:our|the organization's) (?:annual |operating )?${MONEY} (?:comes? from|is from|is provided by) `,
  `\\bfunding for (?:our (?:work|programs?)|this program) (?:comes from|is provided by) `,
  `(?:\\bwe|%N) ${ADV}(?:receives?|received|gets?|relys? on|relies on|depends? on) (?:(?:a|an|the|our|generous|general|operating|\\$[\\d,.]+(?: million| thousand|k|m)?) ){0,3}(?:(?:funding|grants?|support|donations|contributions|gifts|sponsorships?) (?:\\w+ ){0,2}?(?:from|by) |(?=(?:small|individual|grassroots|foundation|government|federal|state|county|city|corporate|member|membership)\\b))`,
  `\\bour (?:annual |operating )?budget\\b[^;!?]{0,60}?(?:\\d{1,3} ?(?:%|percent)|most|half) of it (?:comes? from|is from) `,
  `^(?:proudly )?${PAID} ${ADV}by `
];
// Funder speaking about its gift: the source comes before the frame.
const AWARDED = /\b(?:awarded|granted|gave) (?:us|our (?:organization|group|center)) [^.;!?]{0,50}?\b(?:grant|funding|gift)\b/;

const KINDS = [
  ['member-dues', 1, /\b(?:member(?:s'|ship)? )?dues\b/],
  ['small-donors', 1, /\b(?:small|individual|grassroots|monthly) (?:donors|donations|contributions|contributors|gifts|supporters)\b|\bindividuals\b|\bpeople like you\b/],
  ['foundation-funded', -1, /\b(?:foundations?|family funds?)\b/],
  ['government-funded', -1, /\b(?:government|federal|state|county|city|municipal|public) (?:grants?|funds?|funding|contracts?|agencies)\b|\b(?:department of|city of|county of|state of)\b|\bthe (?:city|county|state)\b(?! (?:council|university))|\b(?:federal|state|local) government\b/],
  ['corporate-funded', -1, /\b(?:corporate|business) (?:sponsors?|sponsorships?|grants?|donors?|gifts?|donations?|partners?|funding|contributions?|support)\b|\b(?:corporations|businesses)\b|\b\w+,? (?:inc|llc|corp)\b|\b\w+ bank\b/]
];
const DUES = [
  /\b(?:we are|we're) (?:(?:a|an) )?(?:(?:proudly|entirely|fully) )?(?:member|dues)[- ](?:funded|supported)\b/,
  /\b(?:our )?members (?:each )?pay (?:(?:monthly|annual|yearly|regular|their|our) )?(?:membership )?dues\b/,
  /\b(?:member(?:s'|ship)? )?dues (?:from (?:our )?members )?(?:make up|cover|fund|pay for|sustain|support|provide|account for)s? [^.;!?]{0,40}?\b(?:our|us|we)\b/,
  /\bour (?:member(?:s'|ship)? )?dues\b(?! (?:campaign|increase))/,
  /\bwe (?:collect|charge) (?:(?:monthly|annual) )?(?:membership )?dues\b/
];
const AVERAGE = /\bour average (?:gift|donation|contribution) (?:is|was|of) (?:just |only |about )?\$\d[\d,.]{0,12}/;

// Demands, wins for others and donation asks put money words next to "we".
const GUARD = /\b(?:demand\w*|should|must|ought|won|win|winning|secured|fight\w* for|call\w* (?:on|for)|urg(?:e|ed|ing)|push\w* for|advoca\w+ for|campaign\w* for)\b/;
const NOTMONEY = /\bin[- ]kind\b/;
const NEG = /\b(?:not|no|never|without|nor|zero|refus\w+|declin\w+|reject\w*)\b[^,;]{0,30}$/;
const THANKS = /\b(?:thank you|thanks to our|we thank|grateful (?:to|for)|gratitude to|made possible by|sponsored by|generous support (?:of|from)|our (?:funders|sponsors) (?:include|are))\b/;
const GIVING = /\b(?:support\w*|sponsor\w*|fund\w*|grant\w*|donor\w*|generous\w*|made possible)\b/;
const LISTHEAD = /^(?:thank you to )?(?:our )?(?:\d{4} )?(?:generous )?(?:funders|sponsors|funding partners|supporters|donors)(?: and \w+)?$/i;
const STRONG = /\d{1,3} ?(?:%|percent)|\b(?:entirely|fully|solely|primarily|mainly|mostly|largely|most|all|majority)\b/;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compile(name) {
  const n = String(name || '').toLowerCase().replace(/\u2019/g, "'").trim();
  const named = n ? `\\b${esc(n)}` : '(?!)';
  const self = `\\bwe|\\bour (?:work|organization|organizing|group|center|programs?|union|coalition|association)|${named}`;
  return FRAMES.map((f) => new RegExp(f.replace('%S', () => self).replace('%N', () => named)));
}

function skip(s, ctx, start, end) {
  const sc = scope(s.norm, start, end);
  return sc.negated || sc.planned || sc.hypothetical || sc.asked || subject(s, ctx) === 'other';
}

function sources(s, ctx, frames, add) {
  const t = s.norm;
  if (NOTMONEY.test(t) || /\bdues (?:to|there)\b|\bher\b|\bhis\b/.test(t)) return;
  for (const re of frames) {
    const m = re.exec(t);
    if (!m || GUARD.test(t.slice(Math.max(0, m.index - 90), m.index + m[0].length))) continue;
    const from = m.index + m[0].length;
    // Stop where the list of sources turns into what the money is for.
    const list = t.slice(from, from + 160).split(/[.;!?](?:\s|$)| (?:to|so|which|who|that|for) /)[0];
    for (const [code, pol, kind] of KINDS) {
      const k = kind.exec(list);
      if (!k || NEG.test(list.slice(0, k.index))) continue;
      const end = from + k.index + k[0].length;
      if (skip(s, ctx, m.index, end)) continue;
      const lead = t.slice(Math.max(0, m.index - 20), from + k.index);
      add(code, pol, STRONG.test(lead) ? 3 : 2, t.slice(m.index, end));
    }
  }
  const a = AWARDED.exec(t);
  if (a) {
    const before = t.slice(0, a.index);
    for (const [code, pol, kind] of KINDS) {
      if (kind.test(before) && !skip(s, ctx, a.index, a.index + a[0].length)) add(code, pol, 2, a[0]);
    }
  }
  for (const re of DUES) {
    const m = re.exec(t);
    if (m && !GUARD.test(t.slice(0, m.index)) && !skip(s, ctx, m.index, m.index + m[0].length)) add('member-dues', 1, 2, m[0]);
  }
  const av = AVERAGE.exec(t);
  if (av && !skip(s, ctx, av.index, av.index + av[0].length)) add('small-donors', 1, 2, av[0]);
}

// Thank-you lines and sponsor lists show a source exists, not how much it matters.
function thanked(s, ctx, add) {
  const t = s.norm;
  const listed = LISTHEAD.test((s.heading || '').trim());
  const th = THANKS.exec(t);
  if (NOTMONEY.test(t) || !(listed || (th && GIVING.test(t)))) return;
  for (const [code, pol, kind] of KINDS) {
    if (pol > 0) continue;
    const k = kind.exec(t);
    if (!k || NEG.test(t.slice(0, k.index))) continue;
    // Not subject(): a sentence naming sponsors reads as being about someone else.
    const sc = scope(t, k.index, k.index + k[0].length);
    if (!(sc.negated || sc.planned || sc.hypothetical || sc.asked)) add(code, pol, 1, k[0]);
  }
}

function endowment(s, ctx, add) {
  const t = s.norm;
  const m = /\b(?:our (?:\$[\d,.]+ ?(?:million|billion|m|b)? )?endowment|(?:we have|we hold|with) an endowment)\b/.exec(t);
  if (!m || /\b(?:build|grow|start|create|launch|give to|donate to)\w* $/.test(t.slice(0, m.index))) return;
  const near = amounts(t).find((a) => a.start >= m.index - 5 && a.start <= m.index + m[0].length + 30);
  if (near && near.value < 5e6) return;
  if (!near && !/^ (?:funds|supports|provides|covers|pays)\b/.test(t.slice(m.index + m[0].length))) return;
  if (skip(s, ctx, m.index, m.index + m[0].length)) return;
  add('large-endowment', -1, !near ? 1 : near.value >= 1e7 ? 3 : 2, m[0]);
}

function budget(s, ctx, add) {
  const t = s.norm;
  if (!t.includes('budget')) return;
  const re = /(?:\b(?:our|the organization's)|(?:\bwe (?:have|had|operate on|operate with|run on|work with)|^with) (?:an?|our))(?: [$\w,.]{1,12}){0,3}? budget\b(?! (?:campaign|demand|proposal|priorit|request|cut|advoca|justice))/;
  const m = re.exec(t);
  if (!m) return;
  const stop = m.index + m[0].length;
  const a = amounts(t).find((x) => x.kind !== 'won' && x.start >= m.index && x.start <= stop + 40 &&
    !/\b(?:city|county|state|federal|won|cut|secured|demand\w*)\b/.test(t.slice(m.index, x.start)));
  if (!a) return;
  const end = Math.max(stop, a.end);
  if (skip(s, ctx, m.index, end)) return;
  const inText = /\b(?:in|for|fy|fiscal year) ?((?:19|20)\d\d)\b/.exec(t);
  const year = a.year || (inText && Number(inText[1]) <= ctx.year + 1 ? Number(inText[1]) : null);
  add('budget-mentioned', 1, 1, t.slice(m.index, end), year);
}

// ---- Plain wording: a source, a money verb and a tie back to the group, in any order. ----
const PEOPLE = '(?:members|member families|families|neighbors|residents|tenants|renters|workers|riders|drivers|parents|growers|farmers|fishers|vendors|owners|people who belong)';
const SRC = [
  ['member-dues', 1, `\\bdues\\b|\\bmember(?:ship)? (?:fees|contributions|payments)\\b|\\b(?:each|every) (?:member|family)(?:'s)? (?:(?:monthly )?\\$\\d+|(?:chips|puts|kicks) in\\b|contributes\\b)|\\b${PEOPLE}(?: themselves)?(?: each| all)? (?:pay|pays|chip in|chips in|put in|puts in|kick in|contribute)\\b(?![^.;!?]{0,50}\\b(?:rent|bills?|fares?|taxes|medical|tuition|fines)\\b)(?=[^.;!?]{0,40}(?:\\$\\d|\\b(?:month|monthly|week|weekly|year|yearly|dollars?|percent|what they can)\\b))`],
  ['small-donors', 1, `\\b(?:small|individual|grassroots|modest|recurring|monthly) (?:donors?|donations?|contributions?|contributors|gifts?|givers|checks|supporters)\\b|\\bpeople like you\\b|\\bindividual (?:people|neighbors)\\b|\\b(?:bake sales|fish fries|raffles|passing the hat|pass the hat|passed the hat|potluck collections|coffee cans?)\\b|\\b(?:gifts|donations|checks) of \\$(?:[1-9]|[1-9]\\d)\\b(?!,)|\\b(?:people|neighbors|folks|hundreds of \\w+) (?:who )?(?:give|giving|send|sending|chip in|chipping in) (?:us )?\\$?(?:\\d{1,2}\\b(?!,)|five|ten|twenty)`],
  ['foundation-funded', -1, `\\bfoundations?\\b(?! repair)|\\bfamily funds?\\b|\\bprivate philanthrop\\w+|\\bphilanthropic grants?\\b`],
  ['government-funded', -1, `\\b(?:government|federal|state|county|city|municipal|public)(?:'s)? (?:health |housing |human services |block )?(?:grants?|funds?|funding|money|dollars|contracts?|agencies|reimbursements?)\\b|\\b(?:contracts?|grants?|reimbursements?) (?:with|from) (?:the )?(?:[\\w'-]+ ){0,2}(?:city|county|state|department|federal)\\b|\\b(?:department of|city of|county of|state of)\\b|\\bthe (?:city|county|state)\\b(?! (?:council|university|museum|capitol))|\\b(?:federal|state|local) government\\b|\\bmedicaid\\b|\\btaxpayer\\w*`],
  ['corporate-funded', -1, `\\bcorporat(?:e|ions?)(?: (?:sponsors?|sponsorships?|grants?|donors?|gifts?|donations?|partners?|funding|contributions?|support|money|dollars|underwriting))?\\b|\\bbusiness(?:es)? (?:sponsors?|sponsorships?|donations?|partners?|support)\\b|\\b(?:local|area|our) businesses\\b|\\bcompany (?:sponsors?|sponsorships?|donations?)\\b|\\b\\w+,? (?:inc|llc|corp)\\b|\\b\\w+ (?:bank|energy|utilities)\\b(?! (?:account|bill|food))`]
].map(([code, pol, src]) => [code, pol, new RegExp(src, 'g')]);

const PAYV = /\b(?:pays?|paid|covers?|covered|keeps?|kept|funds?|funded|sustains?|supports?|underwrites?|bankrolls?|powers?|fuels?|buys?|makes? up|made up|provides?|provided|accounts? for|is how|are how|is what|are what|is most of|are most of|is where|foots?)\b/;
const OURS = /\b(?:us|our|we|everything|the lights|the doors|the rent|the work|this work|all of it|the whole thing|operations|(?:this|the) (?:organization|group|union|center|association|office|hall|newsletter|program))\b/;
const PASSIVE = /\b(?:paid for|funded|covered|financed|bankrolled|supported|sustained|underwritten|powered|fueled|made possible)\b[^.;!?]{0,30}?\b(?:by|through|with|out of|from)\b/;
const FROM = /\b(?:money|funding|budget|income|revenue|dollars?|cents|cash|percent|%|most of it|all of it|what we (?:spend|raise|have)|operating funds)[^;!?]{0,60}?\b(?:comes?|came|is|are) (?:entirely |mostly |largely |straight )?(?:from|out of)\b/;
const LIVE = /\b(?:we|the group|the union)\b[^.;!?]{0,30}?\b(?:run|runs|live|lives|operate|operates|survive|get by|rely|relies|depend|depends|get|gets|receive|receives|raise|raises|count) (?:[\w$,]+ ){0,4}?(?:on|off|from|through)\b|\b(?:our|the) (?:largest|main|biggest|primary|chief|only) (?:funder|funding source|source of (?:funding|income|money))s? (?:is|are)\b|\bwe(?: are|'re) (?:entirely |mostly )?(?:funded|paid for)\b/;
const RUNSON = /(?:\b(?:we|group|union|work|organization)|^[\w' ]{3,40}) (?:runs?|lives?) on (?:[\w$]+ ){0,3}$/;
const THROUGH = /\b(?:fund|support|sustain|pay for)s? (?:us|this (?:union|group|association|organization|work))\b[^.;!?]{0,30}\b(?:through|with|out of) (?:their |our )?$/;
const FUNDHEAD = /\b(?:how (?:we're|we are|we) (?:get )?(?:funded|paid)|who (?:funds|pays)|where (?:our|the) (?:money|funding) (?:comes|is) from|our funding|funding sources|how we pay)\b/i;
const HYPHEN = [['member-dues', 1, /\b(?:member|dues)[- ](?:funded|powered|supported|financed|sustained)\b/], ['small-donors', 1, /\b(?:donor|people|community|grassroots)[- ](?:funded|powered)\b/], ['government-funded', -1, /\b(?:government|publicly|county|state|city)[- ]funded\b/], ['foundation-funded', -1, /\bfoundation[- ]funded\b/]];
// Someone else's money: helping others get it, paying another body, asking the reader, plans to drop it.
const ELSEWHERE = /\b(?:apply\w* for|help\w* [^.;!?]{0,30}?(?:get|find|access|with)|praises?|groups (?:that|who)|organi[sz]ations (?:that|who)|nonprofits (?:that|who)|your (?:\$|gift|donation|dues|support)|her|his|we (?:give|make|award)s? (?:[\w-]+ )?grants)\b|^(?:please )?(?:donate|give|support|join|become|make)\b|\bdues (?:to|there)\b|\b(?:pay|paid|pays) (?:our |its )?dues to\b|\b(?:hope|plan|want|aim|need)s? to\b|\b(?:used to|no longer|stopped)\b/;
const OTHERS = /\b(?:they|their|other (?:groups|nonprofits|organizations)|partners?|grantees?|the (?:museum|library|school|hospital|company|agency))\b/;

function plain(s, ctx, prev, add) {
  const t = s.norm;
  const name = String(ctx.name || '').toLowerCase();
  const own = /\b(?:we|our|us|we're|we've|the work|this (?:union|group|association|organization))\b/.test(t) || (name && t.includes(name));
  if (t.length > 600 || NOTMONEY.test(t) || ELSEWHERE.test(t) || /\?\s*$/.test(t)) return;
  if (!own && subject(s, ctx) === 'other') return;
  const headed = FUNDHEAD.test(s.heading || '');
  const emit = (code, pol, start, end, sure) => {
    if (GUARD.test(t.slice(Math.max(0, start - 90), end)) || /^[^.;!?]{0,20}\b(?:should|must|ought)\b/.test(t.slice(end)) || /\b(?:if|whether|would|could|might|will)\b/.test(t.slice(Math.max(0, start - 40), end))) return;
    if (/\b(?:not|no|never|without|nor|zero|refus\w+|declin\w+|reject\w*|turn(?:s|ed)? down)\b[^.;!?]{0,40}$/.test(t.slice(Math.max(0, start - 60), start)) &&
        !/\b(?:not|no) (?:foundations?|government|corporat\w+)[^.;!?]*,/.test(t.slice(0, start))) return;
    add(code, pol, sure || STRONG.test(t) ? 3 : 2, t.slice(start, end));
  };
  for (const [code, pol, re] of HYPHEN) {
    const m = re.exec(t);
    if (m && (own || headed || m.index < 3) && !OTHERS.test(t.slice(0, m.index))) emit(code, pol, m.index, m.index + m[0].length, true);
  }
  for (const [code, pol, re] of SRC) {
    re.lastIndex = 0;
    for (let k, n = 0; n < 5 && (k = re.exec(t)); n++) {
      const a = Math.max(0, k.index - 100);
      const before = t.slice(a, k.index);
      const after = t.slice(k.index + k[0].length, k.index + k[0].length + 80).split(/[;!?]|\. /)[0];
      if (OTHERS.test(before) && !/\b(?:we|our|us)\b/.test(before)) continue;
      const pay = PAYV.exec(after);
      const tied =
        (pay && OURS.test(after.slice(pay.index))) ||
        (PASSIVE.test(before) && (own || /^(?:[\w'-]+ )?(?:paid|funded|supported|made)/.test(t))) ||
        FROM.test(before) || LIVE.test(before) || headed || RUNSON.test(before) || THROUGH.test(before) ||
        // "we pay dues", "members pay $5 a month": the payers are the group
        (code === 'member-dues' && (/\b(?:pays?|chips? in|puts? in|kicks? in|contributes?)\b/.test(k[0]) || /\b(?:members|we)\b[^.;!?]{0,30}\bpay\w*\b[^.;!?]{0,30}$/.test(before)));
      if (!tied) continue;
      emit(code, pol, k.index, k.index + k[0].length, false);
    }
  }
  // "Neighbors give $10 a month. That is what keeps our doors open."
  const back = /^(?:that|this|it|those|these)(?: money| alone)?(?: is|'s)? /.exec(t);
  const pay = back && PAYV.exec(t);
  if (prev && pay && OURS.test(t.slice(pay.index)) && !NOTMONEY.test(prev.norm) && !ELSEWHERE.test(prev.norm) && !GUARD.test(prev.norm) && !/\b(?:not|no|never)\b|\?/.test(prev.norm)) {
    for (const [code, pol, re] of SRC) {
      re.lastIndex = 0;
      const k = re.exec(prev.norm);
      if (k) add(code, pol, 2, k[0], null, prev);
    }
  }
}

// Short budget and endowment lines: "Annual budget: $1.2M", "We run on $90,000 a year".
function figures(s, ctx, add) {
  const t = s.norm;
  if (t.length > 600 || !/\$|dollar/.test(t) || GUARD.test(t)) return;
  const b = /(?:^(?:annual |operating )?budget ?(?::|-|of)|\bwe (?:run|operate|live|get by|survive) on (?:about |roughly |just |under |less than )?(?=\$)|\bwe (?:spent|spend) (?:about |roughly |just )?(?=\$[\d,.]+[^.;!?]{0,20}(?:a year|last year|in (?:19|20)\d\d))|\b(?:our (?:total )?(?:expenses|spending) (?:were|was|are|is)|the whole (?:operation|thing|organization) (?:costs?|runs on)) )/.exec(t);
  if (b) {
    const a = amounts(t).find((x) => x.start >= b.index && x.start <= b.index + b[0].length + 25);
    if (a && a.value >= 1000 && !/^ (?:a|per) (?:month|week|family|person)/.test(t.slice(a.end))) add('budget-mentioned', 1, 1, t.slice(b.index, a.end), a.year);
  }
  const e = /\bendowment(?: fund)?(?: (?:of|is|now stands at|stands at|totals|holds|is worth|worth)|:)(?: about| roughly| nearly| more than| over)? \$?([\d,.]+) ?(million|billion|m\b)/.exec(t);
  if (e && !/\b(?:build|grow|goal|campaign|their)\b/.test(t)) {
    const v = Number(e[1].replace(/,/g, '')) * (e[2] === 'billion' ? 1e9 : 1e6);
    if (v >= 5e6) add('large-endowment', -1, v >= 1e7 ? 3 : 2, e[0]);
  }
}

function detect(sentences, ctx) {
  const frames = compile(ctx.name);
  const out = [];
  let last = null;
  for (const s of sentences) {
    const prev = last && last.heading === s.heading && last.url === s.url ? last : null;
    last = s;
    if (!FUNDHEAD.test(s.heading || '') && !/dues|pay|paid|chip|kick in|put in|\$|dollar|cover|keep|run|live|bake|raffle|hat|contribut|medicaid|contract|philanthrop|corporat|business|fund|support|sustain|financ|underwrit|power|paid|dues|donat|donor|contribut|gift|grant|sponsor|budget|endowment|income|revenue|money|thank|grateful|gratitude|possible|receive|get|rel[iy]|depend/.test(s.norm) &&
        !LISTHEAD.test((s.heading || '').trim())) continue;
    const found = new Map(); // one signal per code per sentence, strongest wins
    const add = (code, polarity, strength, match, year, at = s) => {
      if (found.has(code) && found.get(code).strength >= strength) return;
      const sig = { dim: 'fund', code, polarity, strength, i: at.i, quote: at.text, match, lang: 'en' };
      if (year) sig.year = year;
      found.set(code, sig);
    };
    sources(s, ctx, frames, add);
    thanked(s, ctx, add);
    endowment(s, ctx, add);
    budget(s, ctx, add);
    plain(s, ctx, prev, add);
    figures(s, ctx, add);
    out.push(...found.values());
  }
  return out;
}

module.exports = { name: 'sources', detect };

},
'core/money.js':function(module,exports,require){'use strict';
// Finds dollar amounts and guesses what each one is, from the words right beside it.

const NUM = '(?:\\d{1,3}(?:,\\d{3}){1,5}|\\d{1,15})(?:\\.\\d{1,4})?';
const MAG = '(?: ?(?:thousand|million|billion)\\b|(?:k|m|mm|bn|b)\\b)';
// "$" or the word "dollars" is required, so phone numbers and percentages never match
const ONE = `\\$ ?${NUM}${MAG}?`;
const RANGE = `(?:between )?${ONE}(?:(?: ?- ?| to | and )\\$ ?${NUM}${MAG}?|(?: ?- ?${NUM}(?!\\d| years?\\b)|(?: to | and )${NUM}(?= ?(?:thousand|million|billion)\\b))${MAG}?)?`;
const WORDY = `\\b(?:half a|a half|a quarter(?: of a)?|a|one) (?:million|billion) dollars\\b`;
const PLAIN = `(?<![\\d.,$-])${NUM}(?: ?(?:thousand|million|billion))? dollars\\b`;
const FIND = new RegExp(`${RANGE}|${WORDY}|${PLAIN}`, 'g');
const PART = new RegExp(`(${NUM})(${MAG})?`, 'g');
const SCALE = { thousand: 1e3, k: 1e3, million: 1e6, m: 1e6, mm: 1e6, billion: 1e9, bn: 1e9, b: 1e9 };

function valueOf(text) {
  if (/^(?:half a|a half) /.test(text)) return /billion/.test(text) ? 5e8 : 5e5;
  if (/^a quarter/.test(text)) return /billion/.test(text) ? 25e7 : 25e4;
  if (/^(?:a|one) /.test(text)) return /billion/.test(text) ? 1e9 : 1e6;
  const parts = [...text.matchAll(PART)].map((m) => ({
    n: Number(m[1].replace(/,/g, '')), s: m[2] ? SCALE[m[2].trim()] : 0,
  }));
  // "$10-20 million": the unit on the top end covers the bottom end too
  const top = parts[parts.length - 1].s || 1;
  return Math.round(Math.max(...parts.map((p) => p.n * (p.s || (p.n < 1000 ? top : 1)))));
}

const LINK = '(?: (?:of|is|was|at|to|about|around|nearly|almost|over|under|just|only|roughly|approximately|now|currently|less than|more than|up to|grew|grown|has|had|from|a|an|the|for (?:fy ?)?(?:19|20)\\d\\d)){0,5}:? ?';
const ADJ = '(?:(?:annual|operating|total|organizational|yearly) ){0,2}';

// Asks and goals come first: they must never pass as a budget
const ASK_BEFORE = /(?:\b(?:donate|donating|chip in|pledge|give|giving|for just|for only|for as little as|your|goal(?: is| of)?|to raise|help(?: us)? raise|need to|we need|trying to raise|hope to raise)\b)[^$]{0,30}$/;
const ASK_AFTER = /^\+?,? ?(?:(?:a|per|each|every) (?:month|week|day) )?(?:can |will |could |would |may )?(?:buys?|provides?|feeds?|covers?|pays? for|helps?|sponsors?|supports?|sends?|gives?|keeps?|funds?|=|goal\b)/;
const PRICE_BEFORE = /(?:\b(?:rents?|wages?|price[ds]?|fees?|costs?|tickets?|dues|salary|pay|earn(?:s|ing)?|fines?|debt)\b)[^$]{0,30}$/;
const PRICE_AFTER = /^ ?(?:an hour|per hour|\/ ?(?:hr|hour|mo|month)|a ticket|per (?:person|ticket|family)|in (?:rent|dues|fees|debt)|minimum wage)\b/;
// Someone else's budget is not theirs
const PUBLIC_BUDGET = /\b(?:city|county|state|federal|school|police|district|military)(?:'s)? (?:[a-z]+ )?budget\b|\bbudget cuts?\b|\bcuts? (?:to|from) the\b/;

const WON_BEFORE = /(?:\b(?:won|recovered|recouped|clawed back|back (?:wages|pay)(?: of)?|settlement (?:of|worth)))\b[^$]{0,30}$/;
const WON_AFTER = /^\+? (?:in (?:back (?:wages|pay|rent)|stolen wages|unpaid wages|restitution|settlements?|relief|public (?:funds|funding|investment))|settlement|(?:in [a-z]+ )?for (?:our|the) (?:community|neighborhood|residents|workers|tenants))\b/;
const SECURED = /\b(?:secured|delivered|brought)\b[^$]{0,30}$/;
const GRANT_BEFORE = /\b(?:grants?(?: of| totaling| worth)?|awarded|regranted)\b[^$]{0,25}$/;
const GRANT_AFTER = /^\+? (?:(?:in )?(?:[a-z-]+ ){0,2}(?:grants?|regrants?)\b|to (?:[a-z]+ ){0,2}grantees\b)/;
const BUDGET_BEFORE = new RegExp(`\\b(?:budget(?:ed)?|(?:annual|operating) expenses)${LINK}$`);
const BUDGET_AFTER = new RegExp(`^\\+?(?: |-)?(?:in )?${ADJ}(?:budget\\b|expenses\\b)`);
const REV_BEFORE = new RegExp(`\\b(?:revenues?|income)${LINK}$`);
const REV_AFTER = new RegExp(`^\\+? (?:in )?${ADJ}(?:revenues?|income)\\b`);
const RAISED_BEFORE = /\b(?:raised|raising|fundraised)\b(?! (?:the|our|their) )[^$]{0,30}$/;
const RAISED_AFTER = /^\+? (?:was |has been )?(?:raised|in donations)\b/;

function kindOf(before, after) {
  const budgetish = BUDGET_BEFORE.test(before);
  if (ASK_BEFORE.test(before) || (!budgetish && ASK_AFTER.test(after))) return 'other';
  if (PRICE_AFTER.test(after)) return 'other';
  if (GRANT_AFTER.test(after) || GRANT_BEFORE.test(before)) return 'grant';
  if (WON_AFTER.test(after) || WON_BEFORE.test(before)) return 'won';
  if (SECURED.test(before)) return 'other';
  if (budgetish || BUDGET_AFTER.test(after)) {
    return PUBLIC_BUDGET.test(before + '$' + after) ? 'other' : 'budget';
  }
  if (REV_BEFORE.test(before) || REV_AFTER.test(after)) return 'revenue';
  if (PRICE_BEFORE.test(before)) return 'other';
  if (RAISED_BEFORE.test(before) || RAISED_AFTER.test(after)) return 'raised';
  return 'other';
}

const YEAR_AFTER = /^[^$\d]{0,40}?(?:\b(?:in|for|during|fy|fiscal year) ?|\()((?:19|20)\d\d)\b/;
// "since 2010" marks a running total, not the year of the amount
const YEAR_BEFORE = /(?<!\b(?:since|founded in|from) )\b(?:fy ?)?((?:19|20)\d\d)\b[^$\d]{0,30}$/;

function amounts(norm) {
  const found = [...norm.matchAll(FIND)];
  return found.map((m, n) => {
    const start = m.index;
    const end = start + m[0].length;
    const prevEnd = n ? found[n - 1].index + found[n - 1][0].length : 0;
    const nextStart = n + 1 < found.length ? found[n + 1].index : norm.length;
    // Stay inside this clause and away from neighboring amounts
    const before = norm.slice(Math.max(prevEnd, start - 70), start).split(/[.!?;] | but /).pop();
    const after = norm.slice(end, Math.min(nextStart, end + 70)).split(/[.!?;](?: |$)| but /)[0];
    const y = after.match(YEAR_AFTER) || before.match(YEAR_BEFORE);
    return { value: valueOf(m[0]), start, end, kind: kindOf(before, after), year: y ? Number(y[1]) : null };
  });
}

module.exports = { amounts };

},
'detect/barriers.js':function(module,exports,require){'use strict';
// Signs a group is hard to fund other ways. Precision first: most rules need "we/us/our" or the group's name.
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');

const SRC = "(?:corporate|corporations?|compan(?:y|ies)|government|federal|state|city|county|police|foundations?|developers?|landlords?|bosses|employers?|polluters?|big business(?:es)?|oil (?:companies|money))";
const MONEY = '(?:money|funding|funds|grants?|donations?|dollars|contributions?|sponsorships?|checks?|gifts?|cash)\\b';
const LIST = `${SRC}(?:(?:,? (?:or|and|nor)|,) (?:from )?(?:any )?${SRC}){0,3}`;
// "government money", "money from developers and landlords", "a dime from the city"
const SOURCES = `(?:(?:any|a|one|their) )?(?:(?:single )?(?:dime|cent|penny|dollar|nickel) (?:of |from )(?:the |any )?${LIST}(?: ${MONEY})?|${LIST} ${MONEY}(?: (?:or|and|nor) (?:${SRC} )?${MONEY})?|(?:${MONEY}|anything|nothing) from (?:the |any )?${LIST})`;
// trailing words that turn a flat refusal into a partial or different claim
const NOT_FLAT = '(?! (?:lightly|for granted|unless|without|that|which|with |if|when|of|for |alone|to (?:pay|fund)))';
const FUNDERS = '(?:funders?|foundations?|donors|grantmakers|philanthropy|grant ?makers)';
const WORK = "(?:(?:this|our) (?:(?:kind|type|sort) of )?(?:work|organizing|campaigns?|fight)|work like (?:ours|this)|what we do|us\\b|groups like (?:ours|us))";
const BANK = '(?<!\\b(?:food|land|blood|diaper|seed|tool|time) )\\b(?:banks?|lenders?|credit unions?)';
const FUNDING = '(?:grants?|funding|funder|donor|contract|sponsorship|support)';
const CUT = '(?:pulled|cut|withdrawn|canceled|cancelled|rescinded|revoked|yanked|ended|taken away|frozen|dropped|not renewed)';
const N = '(?:(?:a|an|one|two|three|four|five|several|half|most|all|some|the|our|their|its|of|biggest|largest|major|main|only|city|state|federal|county|foundation|annual) ){0,4}';

const RULES = [
  { code: 'refuses-funding', strength: 3, needs: 'name', res: [
    `(?:do not|don't|does not|doesn't|will not|won't|never|refuses? to|declines? to) (?:(?:ever|and will not) )?(?:take|accept|seek|solicit|apply for|chase|touch)s? ${SOURCES}${NOT_FLAT}`,
    `(?:have|has) never (?:taken|accepted|sought|applied for|touched) ${SOURCES}${NOT_FLAT}`,
    `(?:take|takes|accept|accepts|want|wants) (?:no ${SOURCES}|nothing from (?:the |any )?${LIST})${NOT_FLAT}`,
    `\\b(?:refuse|refuses|refused|reject|rejects|rejected|turns? down|turned down|says? no to|said no to|declines?|declined|sent back|returned) (?:all )?${SOURCES}${NOT_FLAT}`,
    `\\bour (?:bylaws|rules|policy|members) (?:forbid|forbids|ban|bans|bar|bars|rule out|rules out) (?:all |us from taking )?${SOURCES}${NOT_FLAT}`,
    `\\b${SOURCES} (?:is|are) (?:not accepted|never accepted|refused|turned down)(?: (?:by us|here))?\\b`,
  ] },
  { code: 'refuses-funding', strength: 2, res: [
    // headline form: the whole sentence is the refusal
    `^no ${LIST} ${MONEY}(?=[.!]?$|[,.] no |, ever\\b)`,
  ] },
  { code: 'lost-funding', strength: 2, needs: 'we', res: [
    `\\b(?:funder|foundation|donor|grantmaker|city|county|state)\\b(?: [a-z-]+)? (?:pulled|cut|withdrew|canceled|cancelled|rescinded|revoked|yanked|ended|froze|dropped) (?:(?:its|their|the) (?:grant|funding|support|contract)|our ${FUNDING})\\b(?! (?:from|to|for) (?!us\\b|our\\b))`,
    `\\b(?:pulled|cut|withdrew|canceled|cancelled|rescinded|revoked|yanked|froze) our (?:grant|grants|funding|contract)\\b`,
    `\\bwe (?:have |then |also )?lost ${N}${FUNDING}\\b(?! (?:for|to) (?!us\\b|our\\b))`,
    `\\b(?:our ${N}${FUNDING}|(?:of|half) our ${N}${FUNDING}) (?:was|were|got|has been|have been) ${CUT}\\b`,
    `\\bcost us ${N}(?:grants?|funding|funder|donor|contract)\\b`,
    `\\bour ${N}(?:funder|donor) (?:walked away|dropped us|quit on us|stopped funding us|cut us off)\\b`,
    `\\b(?:funders?|foundations?|donors?) (?:dropped us|cut us off|stopped funding us|walked away from us)\\b`,
    `\\b(?:lost|losing) ${N}(?:grants?|funding|funder|donor|contract) (?:after|when|because) (?:we|our)\\b`,
  ] },
  { code: 'controversial-to-funders', strength: 2, res: [
    `\\b${FUNDERS} (?:(?:often|usually|still|mostly) )?(?:won't|will not|don't|do not|refuse to|are unwilling to|are afraid to|are scared to|are reluctant to|rarely|seldom|never|shy away from|steer clear of|want nothing to do with) (?:(?:want to |like to )?(?:fund(?:ing)?|support(?:ing)?|touch(?:ing)?|back(?:ing)?|pay(?:ing)? for) )?${WORK}`,
    `\\b(?:few|no|not many) ${FUNDERS} (?:will|want to|are willing to|dare to|would) (?:fund|support|touch|back|pay for) ${WORK}`,
    `\\b(?:our (?:work|organizing|campaigns?)|this work|we)\\b[^.!?]{0,30}\\btoo (?:controversial|political|radical|risky|bold|hot) (?:for|to get) (?:(?:many|most|traditional|big) )?(?:${FUNDERS}|grants)`,
    `\\b${FUNDERS} (?:call|consider|see|say) (?:us|our work|this work|our organizing) (?:is )?too (?:controversial|political|radical|risky|bold|hot)`,
  ] },
  { code: 'no-paid-staff', strength: 3, needs: 'we', res: [
    `\\ball[- ]volunteer\\b(?! (?:board|committee|fire|crew|event|day|shift))`,
    `\\b(?:entirely|completely|100%|fully|purely) volunteer(?:[- ](?:run|led|powered))?\\b(?! (?:board|committee|program|event))`,
    `\\b(?:we are|we're) (?:a )?volunteer[- ](?:run|powered)\\b`,
    `\\b(?:run|staffed|powered|led) (?:entirely|only|solely|completely|100%) by (?:unpaid )?volunteers\\b`,
    `\\b(?:we have|we've got|with|there (?:is|are)) (?:no|zero) (?:paid )?(?:staff|employees)\\b(?! (?:on|at|in|for|available|time)\\b)`,
    `\\b(?:no|zero) paid (?:staff|employees|positions)\\b`,
    `\\b(?:we have|we've) never (?:had|hired) (?:any )?(?:paid )?(?:staff|employees)\\b`,
    `\\b(?:none of us|nobody(?: here)?|no one(?: here)?|not one of us|no member) (?:(?:is|are|gets?|has ever been) paid\\b(?! to)|(?:draws?|takes?|earns?|gets?) (?:a |any )?(?:salary|paycheck|wage|pay\\b))`,
    `\\bnot (?:a single|one) (?:paycheck|salary|paid (?:staffer|employee|person|position))\\b`,
    `\\b(?:all of us|everyone here|every one of us|we all|each of us) (?:are volunteers|is a volunteer|volunteers?\\b(?! to)|works? (?:for free|unpaid|without pay))`,
    `\\bwe are all (?:unpaid )?volunteers\\b`,
  ] },
  { code: 'fiscally-sponsored', strength: 3, res: [
    `\\b(?:is|are|we're|as) a fiscally[- ]sponsored (?:project|program|initiative) of\\b`,
    `\\b(?:we are|we're|is|are) fiscally sponsored (?:by|through)\\b`,
    `^(?:a )?fiscally[- ]sponsored (?:(?:project|program|initiative) of|by)\\b`,
    `\\bour fiscal (?:sponsor|agent)\\b`,
    `\\b(?:is|serves as|acts as) (?:our|the) fiscal (?:sponsor|agent) (?:for|of) (?:us|our)\\b`,
    `^fiscal sponsor(?:ship)?(?: is)?(?: provided)?(?::| by| through)`,
    `\\b(?:we|our) [^.!?]{0,60}\\bthrough (?:the )?fiscal sponsorship (?:of|from|by)\\b`,
  ] },
  { code: 'bank-refused', strength: 3, needs: 'we', res: [
    `${BANK} (?:all )?(?:turned (?:us|our (?:co-op|coop|group|application|loan(?: request)?)) down|turned down our (?:loan|application|request)|rejected (?:us\\b|our (?:loan|application))|refused (?:us\\b|our (?:loan|application)|to (?:lend to us|give us a loan|finance (?:us|our)|open (?:us )?an account))|said no to (?:us\\b|our)|(?:would not|wouldn't|will not|won't) (?:lend to us|finance (?:us|our)|give us a loan|touch us|loan us)|closed our accounts?|denied (?:us|our (?:loan|application)))`,
    `\\bno ${BANK} (?:would|will) (?:lend to us|finance (?:us|our)|give us a loan|touch us|loan us|lend us)`,
    `\\b(?:we were|we got|our (?:loan|application) was) (?:turned down|rejected|denied|refused)(?: (?:a )?(?:loan|credit))? by (?:(?:the|a|several|every|multiple|local|traditional|three|two|four|five) ){0,2}${BANK}\\b`,
    `\\b(?:after|when) (?:(?:the|every|two|three|four|five|several|local) ){0,2}${BANK} (?:said no|turned us down)\\b`,
    `\\bwe (?:could not|couldn't) get (?:a )?(?:bank loan|loan from (?:a|any) bank)\\b`,
  ] },
].map(r => ({ ...r, res: r.res.map(s => new RegExp(s)) }));

// someone else's situation, even when "we" also appears
const OTHERS = /\b(?:our partners?|partner (?:group|organization)|grantees?|school district|clients?)\b|\bschools?'? $/;
const PAST = /\b(?:used to|began as|started as|started out|was|were|until)\b[^.!?,;]{0,30}$/;
const NEGATED = /(?:\b(?:not|never|no longer|cannot)|n't)(?: (?!only\b)[a-z-]+){0,2} $/;
const FUND_HEAD = /\b(?:how we(?:'re| are)? (?:funded|paid for)|how we pay|our funding|our money|who funds us|where (?:our|the) money)\b/;

function isSelf(t, name, head) {
  return /\b(?:we|we're|we've|us|our|paycheck here|paid here)\b/.test(t) || (name.length > 2 && t.includes(name)) || FUND_HEAD.test(head);
}

function allowed(rule, t, m, name, head, prev) {
  const start = m.index, end = start + m[0].length;
  const before = t.slice(Math.max(0, start - 60), start);
  const clause = before.split(/[;:]|\bbut\b/).pop();
  if (OTHERS.test(clause)) return false;
  if (rule.needs === 'we' && !isSelf(t, name, head)) return false;
  if (rule.needs === 'name') {
    // the refuser must be this group
    const lead = t.slice(Math.max(0, start - 90), end);
    const who = isSelf(lead, name, head) || (/^(?:and )?(?:we|it)\b/.test(prev) && /^(?:and )?(?:never|won't|refuse)/.test(t));
    if (!who || /\b(?:they|he|she|who)\b[^,]*$/.test(before)) return false;
  }
  if (/\b(?:not true|myth|does this mean|used to|wish|afford to)\b/.test(clause)) return false;
  if (NEGATED.test(before)) return false;
  if (rule.code === 'no-paid-staff') {
    if (PAST.test(before) || /^[^.!?]{0,30}\b(?:until|back then|at first)\b/.test(t.slice(end))) return false;
    // someone on payroll elsewhere in the sentence
    if (/\b(?:and|plus|with|besides) (?:a |one |two |three |our )?(?:paid |part[- ]time |full[- ]time )?(?:director|coordinator|organizers?|staff (?:of|member))\b/.test(t)) return false;
  }
  if (rule.code === 'fiscally-sponsored' && /\b(?:not|no longer|formerly|was)\b[^.!?]{0,20}$/.test(before)) return false;
  const s = scope(t, start, end);
  if (s.asked) return false;
  // "no bank would lend to us" is a report, not a what-if
  if (/\b(?:would|wouldn't)\b/.test(m[0])) return !/\b(?:if|might|imagine)\b/.test(before);
  return !s.hypothetical;
}

// "Then they pulled the grant." only counts when the sentence before is about this group
const FOLLOW = /^(?:then |so |and |soon )?(?:they|the (?:funder|foundation|donor|city|county)|it) (?:then )?(?:pulled|cut|withdrew|canceled|cancelled|rescinded|yanked) (?:the|our|its|their) (?:grant|funding|contract)\b/;

function detect(sentences, ctx) {
  const name = String((ctx && ctx.name) || '').toLowerCase();
  const out = [];
  let last = null;
  for (const s of sentences) {
    const t = s.norm;
    const head = String(s.heading || '').toLowerCase().replace(/\u2019/g, "'");
    const near = last && last.url === s.url && (last.block === s.block || last.heading === s.heading);
    const prev = near ? last.norm : '';
    last = s;
    if (/\?\s*$/.test(t) || /^(?:if|imagine|suppose)\b/.test(t)) continue;
    const add = (rule, match) => {
      if (!out.some(o => o.i === s.i && o.code === rule.code)) {
        out.push({ dim: 'fund', code: rule.code, polarity: 1, strength: rule.strength, i: s.i, quote: s.text, match });
      }
    };
    const f = FOLLOW.exec(t);
    if (f && /\b(?:we|our)\b/.test(prev) && !/\bschools?\b|\bpartner/.test(prev)) add({ code: 'lost-funding', strength: 2 }, f[0]);
    let who;
    for (const rule of RULES) {
      for (const re of rule.res) {
        const m = re.exec(t);
        if (!m || !allowed(rule, t, m, name, head, prev)) continue;
        // subject() reads "a funder" as another actor, but here the loss or refusal is still ours
        if (who === undefined) who = subject({ ...s, text: String(s.text).replace(/\b(?:funder|sponsor)(s?)\b/gi, 'one$1').replace(/\bgroups like (ours|us)\b/gi, '$1') }, ctx);
        const opener = rule.code === 'fiscally-sponsored' && m.index === 0;
        if (who === 'other' && !opener) continue;
        add(rule, m[0]);
        break;
      }
    }
  }
  return out;
}

module.exports = { name: 'barriers', detect };

},
'detect/spanish.js':function(module,exports,require){'use strict';
// Spanish-only rules. scope.js and subject.js read English, so both checks are done here.

const PEOPLE = '(?:trabajador(?:es|as|a)?|jornaler[oa]s|inquilin[oa]s|inmigrantes|migrantes|campesin[oa]s|famili[ae]s|vecin[oa]s|residentes|mujeres|jovenes|padres|madres|emplead[oa]s del hogar|trabajadoras del hogar|comunidad(?:es)?|personas afectadas|domesticas|lavaplatos|repartidores|vendedor[ae]s)';
// Narrower: people who can be said to live the problem.
const AFFECTED = '(?:trabajador(?:es|as)|jornaler[oa]s|inquilin[oa]s|inmigrantes|migrantes|campesin[oa]s|mujeres inmigrantes|domesticas|vendedor[ae]s|repartidores|personas (?:directamente )?afectadas|quienes (?:viven|sufren|vivimos|sufrimos))';
const ART = '(?:(?:a|de) )?(?:(?:los|las|la|nuestros|nuestras|nuestra|sus|mas) )?';
const MEMBERS = '(?:miembros|soci[oa]s|integrantes|afiliad[oa]s)';
const WHO = '(?:(?:los|las|nuestros|nuestras) ' + MEMBERS + '|la membresia|la asamblea(?: de ' + MEMBERS + ')?)';
const WON = '(?:logramos|logro|logramos que|ganamos|gano|conseguimos|consiguio|(?:hemos|ha|han) (?:logrado|ganado|conseguido))';
const A = '(?:la|una|el|un|las|los|nuestra|nuestro)';
const NEW = '(?:(?:nueva|nuevo|primera|primer|historica|historico) )?';
const LAW = '(?:ley|ordenanza|legislacion|proyecto de ley|moratoria)';
const PACT = '(?:contrato|convenio|acuerdo) (?:colectivo|sindical|de trabajo|laboral)';
const GOV = '(?:(?:el|la) )?(?:concejo(?: municipal)?|cabildo|ayuntamiento|legislatura|ciudad|condado|estado|gobernador[a]?|alcalde(?:sa)?|junta escolar)';
const OURS = '(?:impulsamos|escribimos|redactamos|exigimos|propusimos|defendimos|peleamos)';
const BOSS = '(?:junta(?: directiva)?|mesa directiva|directiva|consejo(?: directivo)?|lideres|liderazgo|presidentes?|presidenta|comite(?: directivo| ejecutivo)?|coordinador(?:es|a)?)';
const LED = '(?:dirigid|liderad|encabezad|gobernad|administrad|manejad)[oa]s? (?:y (?:dirigid|liderad)[oa]s? )?por (?:y para )?';
const FUNDERS = '(?:gobierno|corporaciones|empresas|fundaciones|policia|bancos|desarrolladores|partidos|patrones|caseros)';
const MONEY = '(?:dinero|fondos|donaciones|financiamiento|subvenciones|un (?:solo )?(?:centavo|peso|dolar))';

const re = (s) => new RegExp('\\b(?:' + s + ')(?![a-z0-9])');
// "self" rules use third person verbs, so the clause must name this group or its people.
const rule = (dim, code, strength, patterns, opt = {}) =>
  ({ dim, code, strength, polarity: 1, ...opt, res: patterns.map(re) });

const RULES = [
  rule('root', 'organizing', 3, [
    '(?:organizamos|organizando|se dedica a organizar|nos dedicamos a organizar|trabajamos (?:para )?organizar|(?:mision|trabajo) es organizar|que organiza) ' + ART + PEOPLE,
    '(?:nos organizamos|(?:(?:los|las) )?' + PEOPLE + ' (?:nos organizamos|se organizan)) (?:para|como|por|y) (?:luchar|exigir|defender|cambiar|ganar|frenar|parar|' + PEOPLE + ')',
    '(?:formamos|creamos|levantamos) comites (?:de ' + PEOPLE + '|en (?:cada )?(?:edificio|barrio|taller)s?)',
    'tocamos puertas (?:para|y) (?:organizar|sumar)']),
  rule('root', 'organizing', 3, ['organiza ' + ART + PEOPLE], { self: true }),
  rule('root', 'organizing', 2, ['(?:somos )?(?:una )?organizacion (?:comunitaria )?de base', 'organizacion de ' + AFFECTED + ' de base']),
  rule('root', 'win-law', 3, [
    '(?:logramos|ganamos|conseguimos|hemos (?:logrado|ganado|conseguido))(?: aprobar| que se aprobara| que se aprobase| la aprobacion de)? ' + A + ' ' + NEW + LAW,
    'aprob(?:o|aron) ' + A + ' ' + NEW + LAW + '[^.!?]{0,60} que ' + OURS,
    '(?:hicimos|obligamos a [^.!?,]{0,30} a) aprobar ' + A + ' ' + NEW + LAW,
    LAW + ' [^.!?,]{0,40}que ' + OURS + ' (?:ya )?(?:es ley|fue aprobada|se aprobo)',
    'con nuestra (?:presion|campana|lucha),? ' + GOV + ' aprobo ' + A + ' ' + NEW + LAW]),
  rule('root', 'win-law', 3, [WON + '(?: aprobar| la aprobacion de)? ' + A + ' ' + NEW + LAW], { self: true }),
  rule('root', 'win-law', 2, ['(?:' + LAW + '[^.!?]{0,60} (?:aprobad[oa]|promulgad[oa])|(?:aprobamos|se aprobo) ' + A + ' ' + NEW + LAW + ')'], { heading: 'wins' }),
  rule('root', 'win-contract', 3, [
    '(?:logramos|ganamos|conseguimos|firmamos|hemos (?:logrado|ganado|conseguido|firmado)) ' + A + ' ' + NEW + PACT,
    '(?:ganamos|logramos|hemos ganado) (?:un|nuestro) ' + NEW + 'contrato(?! (?:de|para|con)\\b)']),
  rule('root', 'win-contract', 3, ['(?:gano|logro|consiguio|firmo|firmaron|ganaron) ' + A + ' ' + NEW + PACT], { self: true }),
  rule('root', 'win-contract', 2, ['(?:primer |nuevo )?' + PACT + ' (?:firmado|ganado|ratificado)'], { heading: 'wins' }),
  rule('root', 'win-campaign', 2, [
    '(?:detuvimos|frenamos|paramos|bloqueamos|tumbamos|derrotamos|logramos (?:detener|frenar|parar)) (?:el|la|los|las|un|una) (?:[a-z]+ )?(?:desalojos?|desahucios?|deportacion(?:es)?|redada|proyecto|planta|cierre|alza|aumento de (?:la )?renta|demolicion)',
    '(?:obligamos|forzamos) (?:a )?(?:la ciudad|el condado|el estado|la empresa|el dueno|el casero|el patron) a [a-z]+',
    '(?:recuperamos|ganamos) [^.!?]{0,30}(?:salarios robados|sueldos robados)']),
  rule('root', 'win-campaign', 2, ['(?:alto a|se detuvo|se freno) (?:el|la|los|las) (?:desalojos?|deportacion|cierre|alza)'], { heading: 'wins' }),
  rule('root', 'active-campaign', 2, [
    '(?:estamos|seguimos) (?:luchando (?:por|para|contra)|peleando (?:por|para|contra)|exigiendo|organizando una campana|en (?:campana|la lucha) (?:por|para|contra))',
    '(?:hoy|ahora|actualmente) (?:luchamos|peleamos|exigimos)',
    '(?:nuestra|la) campana (?:actual )?(?:por|para|contra|exige)(?! (?:recaudar|fondos|donaciones))',
    'nuestra campana actual']),
  rule('root', 'direct-service', 2, [
    '(?:ofrecemos|brindamos|proporcionamos|proveemos|damos|distribuimos|repartimos|entregamos|servimos|(?:ofrece|brinda|reparte|distribuye|entrega)) (?:[a-z]+ ){0,3}?(?:comidas?|alimentos|despensas|ropa|utiles escolares|clases|albergue|refugio|panales|consultas(?: medicas)?|servicios(?: (?:legales|de salud|directos|sociales))?|asistencia|ayuda (?:legal|de emergencia))',
    '(?:banco de (?:comida|alimentos)|comedor comunitario|clinica gratuita) (?:abre|abierto|cada|los)'], { polarity: -1 }),
  rule('lead', 'led-by-affected', 3, [
    LED + '(?:(?:los|las) )?(?:propi[oa]s )?' + AFFECTED,
    '(?:aqui |en [a-z]+ )?(?:(?:los|las) )?(?:propi[oa]s )?' + AFFECTED + ' (?:dirigen|lideran|mandan|deciden|dirigimos|lideramos|mandamos) (?:la organizacion|el centro|el grupo|todo|nuestro trabajo|el rumbo|cada campana)',
    '(?:somos )?(?:una organizacion |un grupo |una red )?de (?:y para )?' + AFFECTED + ', (?:dirigid[oa]|liderad[oa]) por (?:ell[oa]s|nosotr[oa]s)']),
  rule('lead', 'member-led', 3, [
    LED + '(?:(?:sus|nuestros|nuestras|los|las) )?(?:propi[oa]s )?' + MEMBERS,
    WHO + ' (?:dirigen?|lideran?|mandan?|toman? (?:las|todas las) decisiones|deciden? (?:todo|el rumbo|las prioridades|que campanas))',
    '(?:aqui )?(?:mandan|deciden|dirigen) (?:los|las) ' + MEMBERS]),
  rule('lead', 'leaders-elected', 3, [
    BOSS + ' (?:(?:es|son|esta|fue|se) )?(?:democraticamente )?(?:elegid[oa]s?|elect[oa]s?|elige|eligen) (?:democraticamente |cada [a-z]+ )?(?:por|en) ' + ART + '(?:' + MEMBERS + '|membresia|asamblea)',
    WHO + ' (?:eligen?|escogen?|eligimos|escogemos) (?:democraticamente |cada [a-z]+ )?(?:a )?(?:(?:la|su|nuestra|sus|los|las) )?' + BOSS,
    'elegimos (?:a )?(?:nuestra|nuestro|nuestros|nuestras) ' + BOSS]),
  rule('lead', 'leaders-elected', 2, ['(?:elegid[oa]s?|elect[oa]s?) (?:cada [a-z]+ )?(?:por|en) (?:(?:la|los|las) )?(?:' + MEMBERS + '|asamblea)'], { heading: 'board' }),
  rule('lead', 'members-vote', 3, [
    WHO + ' (?:votan?|votamos) (?:sobre|para decidir|en las decisiones|las|los|por las|por cada|que|cada campana)',
    WHO + ' (?:deciden?|aprueban?|escogen?) (?:[a-z]+ ){0,3}?(?:por voto|con su voto|mediante (?:el )?voto|votando)',
    '(?:cada|las) (?:campanas?|prioridad(?:es)?|decision(?:es)?) se (?:votan?|decide[n]? por voto) (?:en|por) (?:la asamblea|(?:los )?' + MEMBERS + ')']),
  rule('lead', 'affected-on-board', 2, [
    '(?:(?:la mayoria|la mitad|todos|todas) (?:de )?)?(?:(?:nuestra|la) )?(?:junta(?: directiva)?|mesa directiva|directiva|consejo)[^.!?]{0,40} (?:son|somos|esta (?:compuesta|formada|integrada) (?:por|de)) ' + ART + AFFECTED,
    '(?:la mayoria|la mitad|todos|todas) (?:de )?(?:quienes integran |los integrantes de |los miembros de )?(?:la|nuestra) (?:junta|directiva|mesa directiva) (?:son|somos|han sido|fueron) ' + ART + AFFECTED]),
  rule('lead', 'affected-on-board', 2, ['(?:la mayoria|todos|todas) (?:son|somos) ' + AFFECTED], { heading: 'board' }),
  rule('lead', 'lived-experience-staff', 2, [
    '(?:nuestro (?:personal|equipo)|nuestr[oa]s (?:emplead[oa]s|organizador[ae]s))[^.!?]{0,30} (?:han|hemos) (?:vivido|sufrido|pasado por) (?:[a-z]+ ){0,2}?(?:desalojo|deportacion|detencion|falta de vivienda|mismos problemas|lo mismo|en carne propia)',
    '(?:nuestro (?:personal|equipo)|nuestr[oa]s organizador[ae]s)[^.!?]{0,30} (?:(?:son|somos|fueron) (?:tambien )?(?:ex )?' + AFFECTED + '|(?:vienen|venimos) de la comunidad)']),
  rule('lead', 'lived-experience-founder', 2, [
    '(?:fundad[oa]|cread[oa]|iniciad[oa]|formad[oa]) (?:en [0-9]{4} )?por (?:(?:un|una) (?:grupo de )?)?(?:(?:los|las) )?' + AFFECTED,
    '(?:un grupo de )?' + AFFECTED + ' (?:fundaron|fundamos|crearon|creamos) (?:la organizacion|el centro|el grupo|este grupo|esta organizacion)']),
  rule('fund', 'member-dues', 3, [
    WHO + ' (?:pagan?|pagamos|aportan?|aportamos|contribuyen?(?: con)?) (?:(?:una|sus|su|las) )?(?:cuotas?|[0-9]+ dolares (?:al|cada) mes)',
    '(?:cada (?:miembro|soci[oa]|familia)) (?:paga|aporta) (?:una |su )?cuota',
    '(?:nos )?(?:financiamos|sostenemos|mantenemos) (?:con|mediante|gracias a|de) (?:las )?cuotas (?:de (?:nuestros |nuestras |los )?(?:' + MEMBERS + '|familias)|de membresia|mensuales)',
    '(?:las )?cuotas de (?:(?:los|las|nuestros) )?(?:' + MEMBERS + '|membresia) (?:pagan|cubren|sostienen|financian|mantienen)']),
  rule('fund', 'member-dues', 2, ['(?:las )?cuotas (?:de (?:los |nuestros )?' + MEMBERS + '|de membresia|mensuales)'], { heading: 'fund' }),
  rule('fund', 'no-paid-staff', 3, [
    '(?:no (?:tenemos|contamos con|hay)|sin) (?:ningun )?(?:personal|emplead[oa]s?|staff|nadie) (?:(?:con )?(?:pagad|remunerad|asalariad)[oa]s?|a sueldo)',
    '(?:nadie (?:aqui |de nosotros )?(?:cobra|recibe)|ningun[oa] de nosotr[oa]s (?:cobra|recibe)) (?:un )?(?:sueldo|salario|pago)',
    'todo (?:nuestro |el )?(?:trabajo|equipo) (?:es (?:100% )?voluntario|lo hacen voluntari[oa]s)',
    'somos (?:una organizacion )?(?:(?:totalmente|completamente|100%) (?:de )?voluntari[oa]s|(?:de )?puros voluntarios)',
    '(?:funcionamos|trabajamos) (?:solo|unicamente|enteramente) (?:con|gracias a) voluntari[oa]s',
    '100% voluntari[oa]s?']),
  rule('fund', 'refuses-funding', 3, [
    '(?:no (?:aceptamos|tomamos|pedimos)|nunca (?:aceptamos|hemos aceptado|tomamos)|rechazamos|decidimos no aceptar) (?:ni )?(?:el )?' + MONEY + ' (?:al|del?|de parte del?) ' + ART + FUNDERS,
    '(?:no|nunca) (?:aceptamos|hemos aceptado) (?:dinero )?(?:corporativo|del gobierno)']),
  rule('fund', 'refuses-funding', 2, ['(?:cero|ni un (?:centavo|peso|dolar)) (?:de dinero )?(?:del?) ' + ART + FUNDERS], { heading: 'fund' }),
];

const HEADS = {
  wins: /\b(?:lo que (?:hemos )?(?:ganado|logrado|ganamos|logramos)|victorias|(?:nuestros )?logros|triunfos)\b/,
  board: /\b(?:junta|directiva|quien(?:es)? (?:decide|dirige|manda)n?|liderazgo)\b/,
  fund: /\b(?:como nos (?:financiamos|sostenemos)|financiamiento|nuestros fondos|quien (?:nos )?paga)\b/,
};
const SELF = '(?:nosotr[oa]s|nuestr[oa]s? [a-z]+|(?:la|esta) (?:organizacion|alianza|asociacion|union|coalicion|red|cooperativa)|(?:el|este) (?:centro|comite|sindicato|colectivo|grupo))';

// Fold accents but remember where each folded char came from, so match stays a slice of norm.
function fold(s) {
  let text = '';
  const at = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const ch of c) { text += ch; at.push(i); }
  }
  at.push(s.length);
  return { text, at };
}

const ES = /\b(?:de|del|al|la|las|los|el|que|por|para|con|en|un|una|somos|nuestr[oa]s?|estamos|seguimos|sus|su|y|no|nos|se|cada|aqui|nadie|todo|todos|todas|solo|quienes|voluntari[oa]s|organizamos|logramos|ganamos|ofrecemos|brindamos|miembros|aprobad[oa])\b/g;
const EN = /\b(?:the|and|of|to|we|our|is|are|for|with)\b/g;
const spanish = (t) => {
  const es = new Set(t.match(ES)).size;
  return es >= 2 && es > (t.match(EN) || []).length;
};

// Calls to action ask the reader; they do not report what the group does.
const CTA = /^\W*(?:unete|unase|unanse|dona|done|apoya|apoye|ayuda|ayudanos|ayudenos|firma|firme|participa|participe|llama|llame|ven|venga|inscribete|registrate|exige|exijamos|luchemos|organicemos)\b/;
const NEG = /\b(?:no(?! solo| solamente)|nunca|jamas|sin|ni|tampoco|ningun[oa]?)\b/;
const PLAN = /\b(?:queremos|quisieramos|esperamos|vamos a|vamos para|planeamos|pensamos|buscamos|aspiramos|sonamos|proximamente|pronto|en el futuro|algun dia|nos gustaria|meta es|objetivo es|sueno es|para que)\b/;
const HYPO = /\b(?:cuando|ojala|quizas?|tal vez|podriamos|podemos|deberiamos|debemos|necesitamos|hay que|hasta que|imagina|como seria)\b/;
const OTHER = /\b(?:otr[oa]s (?:organizaciones|grupos|sindicatos)|ellos|ellas|(?:apoyamos|trabajamos con|aliados|colaboramos con|felicitamos|aprendimos de|inspirados? (?:en|por))\b)/;
// Someone else named as the actor right before a third person verb.
const ACTOR = /\b(?:gobierno|ciudad|concejo|empresa|compania|patron(?:es)?|alcalde|otr[oa] [a-z]+)\b/;

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function skip(norm, text, start) {
  if (/[?\u00bf]/.test(text) || CTA.test(text)) return true;
  const before = text.slice(0, start);
  const clause = before.split(/[,;:()]|\b(?:pero|sino|aunque)\b/).pop();
  // "si" is "if"; "sí" is "yes", so look at the accented original.
  if (/(?:^|\s)si\s/.test(norm) && /\bsi\b/.test(before)) return true;
  return /\b(?:dijo|dice|dicen|afirma|afirmo) que\b/.test(text.slice(0, start + 4)) || NEG.test(clause) || PLAN.test(clause) || HYPO.test(clause) || OTHER.test(before);
}

// Third person is ours only if the words just before the verb name this group or its people.
function ours(text, start, self) {
  const before = text.slice(Math.max(0, start - 80), start).split(/[.;:]|\bque\b/).pop();
  const m = self.exec(before);
  return !!m && !ACTOR.test(before.slice(m.index + m[0].length));
}

// "La ganamos" points back one sentence to the law or contract it names.
const BACK = /(?:^|[,;] ?|\b(?:y|hoy|en [0-9]{4}) )(?:la|lo) (?:ganamos|logramos|conseguimos|firmamos)\b/;

function detect(sentences, ctx = {}) {
  const out = [];
  const name = fold(String(ctx.name || '').toLowerCase()).text.trim();
  const self = new RegExp('\\b(?:' + (name.length > 2 ? esc(name) + '|' : '') + SELF + '|(?:los|las) ' + PEOPLE + ')(?![a-z0-9])');
  let prev = null;
  for (const s of sentences) {
    const { text, at } = fold(s.norm);
    const head = fold(String(s.heading || '').toLowerCase()).text;
    const last = prev;
    prev = { text, head, block: s.block, url: s.url };
    if (!spanish(text) && !(head && spanish(head + ' ' + text))) continue;
    // A heading about plans cancels its own context.
    const under = (k) => HEADS[k].test(head) && !PLAN.test(head) && !/[?\u00bf]/.test(head);
    const seen = new Set();
    const add = (r, m) => {
      seen.add(r.code);
      out.push({ dim: r.dim, code: r.code, polarity: r.polarity, strength: r.strength,
        i: s.i, quote: s.text, match: s.norm.slice(at[m.index], at[m.index + m[0].length]), lang: 'es' });
    };
    for (const r of RULES) {
      if (seen.has(r.code) || (r.heading && !under(r.heading))) continue;
      for (const p of r.res) {
        const m = p.exec(text);
        if (!m || skip(s.norm, text, m.index) || (r.self && !ours(text, m.index, self))) continue;
        add(r, m);
        break;
      }
    }
    const b = BACK.exec(text);
    if (b && last && last.url === s.url && (last.block === s.block || last.head === head) && !skip(s.norm, text, b.index + b[0].search(/\b(?:la|lo) /))) {
      const code = new RegExp('\\b' + PACT).test(last.text) ? 'win-contract' : new RegExp('\\b' + LAW + '\\b').test(last.text) ? 'win-law' : null;
      if (code && !seen.has(code) && !OTHER.test(last.text)) add({ dim: 'root', code, strength: 2, polarity: 1 }, b);
    }
  }
  return out;
}

module.exports = { name: 'spanish', detect };

},
'detect/durability.js':function(module,exports,require){'use strict';
// Wins can be undone. A missed case is better than calling a victory a loss.
const { scope } = require('core/scope.js');
const { subject } = require('core/subject.js');

const NOUN = '(?:laws?|ordinance|protections?|rent (?:control|cap|freeze|stabilization|limit)|just[- ]cause|right[- ]to[- ]counsel|(?:minimum|living) wage|(?:wage|price) (?:floor|cap)|paid (?:sick )?(?:leave|time|days)|moratorium|polic(?:y|ies)|rules?|measure|bill|act|contract|agreement|settlement|reforms?|amendment|initiative|resolution|cap|freeze|ban|limits?|standards?|requirement|program|right to [a-z]+|victory|win)';
const RULE = new RegExp('\\b' + NOUN + '\\b');
const WHO = '(?:we|tenants|renters|workers|members|residents|neighbors|parents|families|drivers|riders|students|seniors|our (?:members|neighbors|coalition|union|group))';
// "we ... won X": proof the group wanted the rule
const WON = '(?:won|passed|wrote|secured|fought (?:hard )?for|campaigned for|organized for|pushed (?:through|for)|helped (?:pass|win|write)|got passed)';
const OURS = new RegExp(
  '\\bour (?:(?!(?:lawsuit|meeting|lease|funding)\\b)[a-z0-9\'-]+ ){0,4}?' + NOUN + '\\b' +
  '|\\b' + WHO + ' (?:here )?(?:had |have |first |all |once )?' + WON + '\\b' +
  '|\\b(?:won|passed) by (?:our |the )?(?:members|tenants|workers|neighbors|residents)\\b|\\bhard[- ](?:won|fought) ');
const WIN_HEADING = /\b(?:what we(?:'ve| have)? won|our (?:wins|victories)|victories|wins|we won)\b/;
// Things a group would be glad to see undone
const BAD = /\b(?:anti-[a-z]+|harmful|unjust|racist|discriminatory|restrictive|punitive|predatory|preemption (?:law|bill)|right[- ]to[- ]work|voter id|gag (?:law|rule)|(?:their|the company's|the landlord's) )/;
// The group caused the undoing, or opposed the rule, so this is their victory
const OUR_DOING = /\b(?:(?:we|our (?:lawsuit|case|suit|campaign|members|organizing|challenge|coalition))\b(?:(?!\b(?:had won|we won|but|until)\b)[^.!?;]){0,60}?\b(?:got (?:the|a|that|this|it)|sued|challenged|opposed|fought (?:against|to (?:end|repeal|stop|overturn))|won (?:a |an |the )?(?:ruling|lawsuit|case|appeal|repeal|end)|forced|persuaded|convinced|successfully|struck down|overturned|repealed|blocked|ended)|fought (?:for (?:the )?(?:repeal|end|removal)|against)|thanks to (?:our|us)|we (?:celebrate|applaud|cheer)|proud|at last|finally|good news)\b/;

const ACTOR = '(?:court|courts|judge|judges|governor|legislature|legislators|lawmakers|state house|state senate|the senate|general assembly|assembly|city council|town council|council|county board|county commission|board of supervisors|mayor|the state|voters|industry (?:lawsuit|group)|landlord (?:lawsuit|lobby|group)s?)';
const HAS_ACTOR = new RegExp('\\b' + ACTOR + '\\b');
const UNDONE = '(?:repealed|overturned|vetoed|struck down|thrown out|tossed(?: out)?|preempted|pre-empted|gutted|nullified|invalidated|voided|revoked|rescinded|scrapped|axed|killed|rolled back|reversed|undone|watered down|weakened|taken away|wiped out)';
const UNDO = '(?:repeal(?:s|ed)|overturn(?:s|ed)|veto(?:es|ed)|str(?:uck|ikes?) (?:(?:it|them) )?down|thr(?:ew|ows?) (?:(?:it|them) )?out|toss(?:es|ed)|preempt(?:s|ed)|pre-empted|block(?:s|ed)|gut(?:s|ted)|nullifie[sd]|invalidate[sd]|void(?:s|ed)|revoke[sd]|rescind(?:s|ed)|scrap(?:s|ped)|axe[sd]|kill(?:s|ed)|r(?:oll|olls|olled) (?:(?:it|them) )?back|reverse[sd]|undid|undoes|suspend(?:s|ed)|took (?:it|them) away|weaken(?:s|ed)|water(?:s|ed) (?:it )?down)';
const BE = '(?:was|were|is|are|has been|have been|had been|got|gets)';
const ADV = '(?: (?:later|since|then|now|soon|quickly|largely|partly|effectively|also))?';
const REVERSED = [
  new RegExp('\\b' + BE + ADV + ' ' + UNDONE + '\\b'),
  new RegExp('\\b' + BE + ADV + ' (?:blocked|suspended|frozen|halted|put on hold)(?: in court\\b| by (?:a |an |the )?(?:[a-z]+ ){0,2}?' + ACTOR + '\\b)'),
  new RegExp('\\b' + ACTOR + '\\b[^.!?;,]{0,40}?\\b' + UNDO + '\\b'),
  new RegExp('\\b' + BE + ADV + ' (?:ruled|made|rendered|declared) (?:unenforceable|unconstitutional|invalid)\\b|\\b(?:is|are) (?:now )?unenforceable\\b'),
  /\b(?:is|are) no longer (?:in (?:force|effect|place)|on the books|the law|enforced|enforceable)\b/,
  new RegExp('\\b(?:our|the) (?:[a-z0-9\'-]+ ){0,3}?' + NOUN + ' (?:has |have )?(?:since |quietly )?(?:expired|lapsed|ran out|sunset(?:ted)?)\\b'),
  new RegExp('\\bwe (?:have |later |then )?lost (?:our|the|that) (?:[a-z0-9\'-]+ ){0,3}?' + NOUN + '\\b'),
  // headline style: "rent cap: struck down"
  new RegExp('\\b' + NOUN + '(?: (?:we|tenants|members|workers) (?:had )?[a-z ]{0,20}?)? ?(?::|,| -) ?(?:now )?' + UNDONE + '\\b'),
];
const BACK = '(?:defended|protected|restored|saved|preserved|upheld|reinstated|won back|kept|held on to)';
const THREAT = '(?:repeal|overturn|weaken|gut|roll back|preempt|undo|strike down|kill|scrap|water down|end)';
const DEFENDED = [
  new RegExp('\\b' + WHO + ' (?:here )?(?:have |has |also |then |later )?(?:successfully )?' + BACK + '\\b[^.!?;]{0,60}?\\b' + NOUN + '\\b'),
  new RegExp('\\b' + WHO + ' (?:here )?(?:have |then )?(?:successfully )?(?:defeated|beat back|beat|stopped|blocked|fought off|turned back)\\b[^.!?;]{0,40}?(?:\\b(?:repeal|rollback)\\b|\\b(?:attempts?|efforts?|bills?|moves?|push|lawsuit|campaign)\\b[^.!?;]{0,25}?\\b' + THREAT + '\\b)'),
  new RegExp('\\b(?:our|we got (?:the|our)) (?:[a-z0-9\'-]+ ){0,4}?' + NOUN + ' (?:was |were |is |got )?(?:successfully )?(?:upheld|restored|reinstated|survived|still stands)\\b'),
  new RegExp('\\b(?:attempt|effort|push|bill|lawsuit) to ' + THREAT + ' (?:our|the) (?:[a-z0-9\'-]+ ){0,4}?' + NOUN + ' (?:failed|was defeated|died|was dismissed|was rejected)\\b'),
  new RegExp('\\bwe (?:successfully )?' + BACK + ' (?:it|them)\\b|\\bwe (?:got|won) (?:it|them) (?:back|restored|reinstated)\\b'),
];
// Only threatened, not done
const ATTEMPT = /\b(?:tried|trying|attempts?|efforts?|threat(?:s|ens|ened)?|seek(?:s|ing)?|moves?|push(?:ing)?|fight(?:ing)?|risk|bill|vote|asked|wants?|plans?) (?:to |of being )|\b(?:could|would|may|might|will) (?:be|have)\b|\b(?:refused|declined|failed) to\b|\basked [^.!?;]{0,30}?\bto\b/;
const PRONOUN = /\b(?:it|them|that (?:law|win|rule|cap|ban|ordinance)|the (?:law|ordinance|cap|ban|rule|measure))\b/;

function hit(patterns, t) {
  for (const re of patterns) {
    const m = re.exec(t);
    if (!m) continue;
    const s = scope(t, m.index, m.index + m[0].length);
    if (!(s.negated || s.planned || s.hypothetical || s.asked)) return m;
  }
  return null;
}

function signal(s, code, strength, match) {
  return { dim: 'root', code, polarity: code === 'win-reversed' ? -1 : 1, strength, i: s.i, quote: s.text, match };
}

// The sentence before, only if it sits in the same block or under the same heading
function before(sentences, n) {
  const s = sentences[n], p = sentences[n - 1];
  if (!p || p.url !== s.url || p.norm.length > 600) return '';
  return p.block === s.block || (s.heading && p.heading === s.heading) ? p.norm : '';
}

function detect(sentences, ctx) {
  const out = [];
  const name = String((ctx && ctx.name) || '').toLowerCase();
  sentences.forEach((s, n) => {
    const t = s.norm;
    // cheap gate keeps long pages fast
    if (t.length > 600) return;
    const prev = PRONOUN.test(t) ? before(sentences, n) : '';
    if (!RULE.test(t) && !/\b(?:repeal|rollback)\b/.test(t) && !(prev && RULE.test(prev))) return;

    const named = name && t.includes(name + ' won ');
    const headed = WIN_HEADING.test(String(s.heading || '').toLowerCase());
    // "it" points back to a win named just before
    const carried = !!prev && RULE.test(prev) && (OURS.test(prev) || headed) && !BAD.test(prev) && !OUR_DOING.test(prev) && !ATTEMPT.test(prev);
    const ours = named || OURS.test(t) || (headed && RULE.test(t)) || carried;

    const d = hit(DEFENDED, t);
    // a bare "we kept it" needs a known win to point at
    if (d && (RULE.test(t) || /\b(?:repeal|rollback)/.test(t) || carried) && !BAD.test(d[0]) && subject(s, ctx) !== 'other') {
      out.push(signal(s, 'win-defended', 2, d[0]));
      return;
    }
    const r = hit(REVERSED, t);
    if (!r || !ours || BAD.test(t) || OUR_DOING.test(t) || ATTEMPT.test(t)) return;
    // another subject is fine only when someone with power did the undoing
    if (subject(s, ctx) === 'other' && !HAS_ACTOR.test(t)) return;
    out.push(signal(s, 'win-reversed', 2, r[0]));
  });
  return out;
}

module.exports = { name: 'durability', detect };

},
'node/crawl.js':function(module,exports,require){'use strict';
const { htmlToPage, links } = require('core/html.js');

const AGENT = 'check-group';
const MAX_CRAWL_DELAY = 5; // seconds; a huge Crawl-delay would stall the user

// ---- robots.txt (RFC 9309) ----
// Compare paths in one spelling, so %7e, ~ and raw accents cannot dodge a rule.
function encodePath(s) {
  return s.replace(/[^\x21-\x7e]+/g, (c) => { try { return encodeURIComponent(c); } catch { return c; } })
    .replace(/%([0-9a-fA-F]{2})/g, (m, h) => {
      const c = String.fromCharCode(parseInt(h, 16));
      return /[A-Za-z0-9._~-]/.test(c) ? c : m.toUpperCase();
    });
}

function parseRobots(text) {
  const groups = [], sitemaps = [];
  let group = null;
  let naming = false; // consecutive user-agent lines share one group
  for (const raw of String(text || '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const line = raw.split('#')[0];
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'sitemap') { if (value) sitemaps.push(value); continue; }
    if (key === 'user-agent') {
      if (!naming) groups.push(group = { agents: [], rules: [], delay: null });
      group.agents.push(value.toLowerCase().split('/')[0].trim());
      naming = true;
    } else if (group && (key === 'allow' || key === 'disallow' || key === 'crawl-delay')) {
      naming = false;
      if (key === 'crawl-delay') {
        const n = Number(value);
        if (value && n >= 0) group.delay = n;
      } else if (value) group.rules.push({ allow: key === 'allow', path: encodePath(value) });
    }
  }
  let mine = groups.filter((g) => g.agents.includes(AGENT));
  if (!mine.length) mine = groups.filter((g) => g.agents.includes('*'));
  const delays = mine.map((g) => g.delay).filter((d) => d !== null);
  return { rules: mine.flatMap((g) => g.rules), delay: Math.min(Math.max(0, ...delays), MAX_CRAWL_DELAY), sitemaps };
}

// Wildcards matched with indexOf, not RegExp: a hostile robots.txt cannot cause backtracking.
function matches(pattern, path) {
  const anchored = pattern.endsWith('$');
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split('*');
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  if (parts.length === 1) return !anchored || at === path.length;
  const last = anchored ? parts.pop() : null;
  for (const part of parts.slice(1)) {
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return last === null || (path.endsWith(last) && path.length - last.length >= at);
}

function allowed(robots, url) {
  const u = new URL(url);
  const path = encodePath(u.pathname + u.search);
  let best = null;
  for (const r of robots.rules) {
    if (!matches(r.path, path)) continue;
    // Longest rule wins; on a tie, Allow wins.
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

// ---- URLs ----
const FILE = /\.(?:pdf|docx?|xlsx?|pptx?|csv|txt|rtf|zip|gz|tar|rar|jpe?g|png|gif|webp|svg|ico|bmp|tiff?|mp[34]|m4a|mov|avi|wmv|webm|wav|ics|vcf|xml|json|rss|atom|css|js|woff2?|ttf|eot|exe|dmg|apk|epub)$/i;
const TRACKING = /^(?:utm_[a-z_]+|fbclid|gclid|mc_cid|mc_eid|ref|source)$/i;

function clean(href, base) {
  let u;
  try { u = new URL(href, base); } catch { return null; }
  if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password) return null;
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  // Only plain page ids survive: filters, searches and calendars make endless query URLs.
  if ((u.search && !/^\?(?:p|page_id|id)=\d{1,9}$/.test(u.search)) || FILE.test(u.pathname)) return null;
  const segs = u.pathname.split('/').filter(Boolean);
  // A segment seen three times is a relative-link loop.
  if (segs.length > 6 || segs.some((s, n) => segs.indexOf(s) !== n && segs.lastIndexOf(s) !== n)) return null;
  if (/^(?:wp-admin|wp-json|wp-login\.php|cdn-cgi|feed)$/i.test(segs[0] || '')) return null;
  return u.href;
}

const host = (url) => new URL(url).host.replace(/^www\./, '');

const key = (url) => {
  const u = new URL(url);
  const path = encodePath(u.pathname).replace(/\/(?:index|default)\.(?:html?|php|aspx)$/i, '/').replace(/\/+$/, '');
  return host(url) + path + u.search;
};

// ---- ranking ----
const WANTED = [
  [10, /\b(?:about(?: us)?|who we are|mission|quienes somos|nosotros|sobre nosotros)\b/],
  [9, /\b(?:team|staff|board|leadership|leaders|equipo|junta|directiva)\b/],
  [8, /\b(?:history|our story|wins|victories|victory|campaigns?|our work|what we do|members?|membership|historia|victorias|logros|campanas?|nuestro trabajo|miembros)\b/],
  [7, /\b(?:annual reports?|financials?|values|informe anual|finanzas)\b/],
  [3, /\b(?:join|donate|support|programs?|impact|unete|programas)\b/],
];
const UNWANTED = [
  [14, /\b(?:privacy|terms|cookies?|log ?in|sign ?in|account|cart|checkout|privacidad)\b/],
  [8, /\b(?:blog|news|press|media|events?|shop|store|calendar|tags?|category|author|archives?|search|noticias|eventos|tienda|calendario)\b/],
  [3, /\b(?:19|20)\d\d\b/],
];

const words = (s) => {
  let t = String(s || '');
  try { t = decodeURIComponent(t); } catch { /* keep as written */ }
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
};

function score(url, text = '') {
  const u = new URL(url);
  const path = words(u.pathname);
  const label = words(text).slice(0, 80);
  const best = WANTED.find(([, re]) => re.test(path) || re.test(label));
  let total = best ? best[0] : 0;
  for (const [cost, re] of UNWANTED) if (re.test(path) || re.test(label)) total -= cost;
  // Shallow pages are more often the main ones.
  return total - Math.min(u.pathname.split('/').filter(Boolean).length, 6) * 0.5;
}
// ---- crawl ----
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const locs = (xml) => [...String(xml).matchAll(/<loc>\s{0,200}(?:<!\[CDATA\[)?([^<\]\s]{1,2000})/gi)]
  .slice(0, 5000).map((m) => m[1].replace(/&amp;/g, '&'));
async function crawl(startUrl, opts = {}) {
  const fetchPage = opts.fetchPage || require('node/fetch.js').fetchPage;
  const { max = 12, delay = 500, log = () => {}, sleep = wait } = opts;
  const out = [];
  if (max < 1) return out;
  const first = /^[a-z][a-z0-9+.-]*:\/\//i.test(startUrl) ? startUrl : `https://${startUrl}`;
  const start = new URL(first.split('#')[0]).href;
  let pause = delay, requests = 0;
  // Every request, robots and sitemaps included, goes through here: one at a time, spaced out.
  async function get(url) {
    if (requests++ && pause > 0) await sleep(pause);
    try {
      return await fetchPage(url);
    } catch (err) {
      log(`skip ${url}: ${err && err.message}`);
      return { url, status: (err && err.status) || 0, type: '', html: '' };
    }
  }
  const robotsByOrigin = new Map();
  async function robotsFor(url) {
    const { origin } = new URL(url);
    if (!robotsByOrigin.has(origin)) {
      const res = await get(`${origin}/robots.txt`);
      const status = res ? res.status : 0;
      // Missing file means no rules. Server error or no answer: we cannot know them, so do not crawl.
      let robots = { rules: [{ allow: false, path: '/' }], delay: 0, sitemaps: [], unreadable: true };
      if (status >= 200 && status < 300) robots = parseRobots(res.html);
      else if (status >= 400 && status < 500 && status !== 429) robots = parseRobots('');
      pause = Math.max(pause, robots.delay * 1000);
      robotsByOrigin.set(origin, robots);
    }
    return robotsByOrigin.get(origin);
  }
  const refusal = (robots) => (robots.unreadable
    ? 'Stopped: could not read robots.txt, so the site was not read.'
    : 'Stopped: the site asks automated readers not to read this page (robots.txt).');
  let robots = await robotsFor(start);
  if (!allowed(robots, start)) { log(refusal(robots)); return out; }
  const queue = new Map(); // key -> { url, score, order }
  const seen = new Set([key(start)]);
  const contents = new Set(); // same text at two addresses is one page
  let order = 0, site = host(start);
  function add(href, base, text) {
    const url = clean(href, base);
    if (!url || host(url) !== site) return;
    const k = key(url);
    if (seen.has(k)) return;
    const s = score(url, text);
    const old = queue.get(k);
    if (!old) queue.set(k, { url, score: s, order: order++ });
    else if (s > old.score) old.score = s; // a later link may carry clearer text
  }
  async function read(url, isStart) {
    const res = await get(url);
    if (!res) return;
    if (res.status === 429) { queue.clear(); log('Stopped: the site says we are asking too fast.'); return; }
    if (!(res.status >= 200 && res.status < 300) || !res.html || (res.type && !/html/i.test(res.type))) {
      return void log(`skip ${url}: status ${res.status} ${res.type || ''}`.trim());
    }
    const final = res.url || url;
    if (isStart) site = host(final);
    else if (host(final) !== site) return; // redirected off the site
    const rules = await robotsFor(final);
    if (!allowed(rules, final)) return void log(isStart ? refusal(rules) : `skip ${final}: robots.txt`);
    if (isStart) robots = rules;
    else if (seen.has(key(final)) && key(final) !== key(url)) return;
    seen.add(key(final));
    queue.delete(key(final));
    try {
      const page = htmlToPage(res.html, final);
      const text = page.blocks.map((b) => b.text).join('\n');
      if (!text || !contents.has(text)) {
        if (text) contents.add(text);
        out.push(page);
        log(`read ${final}`);
      }
      for (const link of links(res.html, final)) add(link.href, final, link.text);
    } catch (err) {
      log(`skip ${final}: ${err && err.message}`);
    }
  }
  await read(start, true);
  if (!out.length) return out; // without a start page we do not know the site
  // Sitemaps only help when the homepage gives little to go on (often a script-built menu).
  if (out.length < max && (queue.size < 5 || ![...queue.values()].some((c) => c.score >= 5))) {
    const maps = robots.sitemaps.slice(0, 3);
    for (let n = 0; n < maps.length && n < 4; n++) {
      const url = maps[n];
      let ok = false;
      try { ok = host(url) === site && allowed(await robotsFor(url), url); } catch { /* bad URL */ }
      if (!ok) continue;
      const res = await get(url);
      if (!res || !(res.status >= 200 && res.status < 300)) continue;
      const found = locs(res.html);
      if (/<sitemapindex/i.test(res.html)) {
        // Page sitemaps first: post sitemaps are mostly news.
        maps.push(...found.sort((a, b) => Number(/page/i.test(b)) - Number(/page/i.test(a))).slice(0, 2));
      } else {
        for (const u of found.map((loc) => clean(loc, url))) if (u && score(u) > 0) add(u, url, '');
      }
    }
  }
  // Failures must not turn into an endless run of requests.
  let attempts = 0;
  while (out.length < max && queue.size && attempts < max * 3) {
    const [bestKey, best] = [...queue].sort(([, a], [, b]) => b.score - a.score || a.order - b.order)[0];
    queue.delete(bestKey);
    seen.add(bestKey);
    if (!allowed(robots, best.url)) continue;
    attempts++;
    await read(best.url, false);
  }
  return out;
}
module.exports = { crawl, parseRobots, allowed, clean, score };

},
'core/html.js':function(module,exports,require){'use strict';
// String-scanning HTML reader (Node and browser). Every step moves forward so bad markup stays linear.

const set = (s) => new Set(s.split(' '));
const VOID = set('area base br col embed hr img input link meta param source track wbr');
const RAW = set('script style noscript textarea title iframe xmp');
const DROP = set('template svg nav footer form');
const BLOCK = set('address article aside blockquote body caption center dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr html li main menu nav ol p pre section summary table tbody td tfoot th thead tr ul');
const HEAD = /^h[1-6]$/;
// tag being opened -> [tags it ends, containers that stop that]
const IMPLIED = {
  li: [['li'], ['ul', 'ol', 'menu']],
  dt: [['dt', 'dd'], ['dl']], dd: [['dt', 'dd'], ['dl']],
  tr: [['tr'], ['table']], td: [['td', 'th'], ['tr', 'table']], th: [['td', 'th'], ['tr', 'table']],
  tbody: [['thead', 'tbody'], ['table']], tfoot: [['thead', 'tbody'], ['table']],
  option: [['option'], ['select']],
};

const ENT = Object.assign(Object.create(null), {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '\u2013', mdash: '\u2014', lsquo: '\u2018', rsquo: '\u2019',
  sbquo: '\u201a', ldquo: '\u201c', rdquo: '\u201d', bdquo: '\u201e', hellip: '\u2026', bull: '\u2022', trade: '\u2122',
  euro: '\u20ac', dagger: '\u2020', prime: '\u2032', lsaquo: '\u2039', rsaquo: '\u203a', rarr: '\u2192', larr: '\u2190',
  ensp: ' ', emsp: ' ', thinsp: ' ', zwj: '', zwnj: '', hyphen: '-', dash: '-', oelig: '\u0153', OElig: '\u0152',
});
// Latin-1 names in code order from 160, so Spanish text decodes
('nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot ' +
 'cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml ' +
 'Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig ' +
 'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ' +
 'ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml').split(' ').forEach((n, k) => { ENT[n] = String.fromCharCode(160 + k); });
// Numbers 128-159 are Windows-1252 punctuation on real sites
const CP1252 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';
const LOOSE = set('amp lt gt quot nbsp copy');

function decode(s) {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#[xX][0-9a-fA-F]{1,8}|#[0-9]{1,8}|[a-zA-Z][a-zA-Z0-9]{1,30})(;?)/g, (all, body, semi) => {
    if (body[0] === '#') {
      const n = /x/i.test(body[1]) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (n >= 128 && n <= 159) return CP1252[n - 128];
      return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '\ufffd';
    }
    return ENT[body] !== undefined && (semi || LOOSE.has(body)) ? ENT[body] : all;
  });
}
const clean = (s) => s.replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();

function at(re, s, i) { re.lastIndex = i; const m = re.exec(s); return m ? m[0] : ''; }

function scan(html, on) {
  const s = String(html == null ? '' : html);
  const n = s.length;
  const none = {}; // quotes and closers known to be absent from here on, so we never rescan
  let i = 0, from = 0;
  const text = (end) => { if (end > from) on.text(decode(s.slice(from, end))); };
  while (i < n) {
    const lt = s.indexOf('<', i);
    if (lt < 0) break;
    const c = s[lt + 1] || '';
    const closing = c === '/';
    if (c === '!' || c === '?') {
      text(lt);
      const comment = s.startsWith('<!--', lt);
      const end = s.indexOf(comment ? '-->' : '>', lt + 2);
      i = from = end < 0 ? n : end + (comment ? 3 : 1);
      continue;
    }
    const name = at(/[a-zA-Z][^\s\/<>]*/y, s, lt + (closing ? 2 : 1)).toLowerCase();
    if (!name) { i = lt + 1; continue; } // a lone "<" is just text
    text(lt);
    let p = lt + (closing ? 2 : 1) + name.length, self = false;
    const attrs = Object.create(null);
    while (p < n) {
      const gap = at(/[\s\/]*/y, s, p);
      p += gap.length;
      if (s[p] === '>') { self = gap.endsWith('/'); p++; break; }
      if (s[p] === '<' || p >= n) break; // tag never closed
      const key = at(/[^\s\/<>=]+/y, s, p);
      if (!key) { p++; continue; }
      p += key.length;
      const eq = at(/\s*=\s*/y, s, p);
      let val = '';
      if (eq) {
        p += eq.length;
        const q = s[p];
        let end = -1;
        if ((q === '"' || q === "'") && !none[q]) { end = s.indexOf(q, p + 1); none[q] = end < 0; }
        if (end >= 0) { val = s.slice(p + 1, end); p = end + 1; }
        else { val = at(/[^\s>]*/y, s, p); p += val.length; }
      }
      const k = key.toLowerCase();
      if (!(k in attrs)) attrs[k] = decode(val);
    }
    i = from = p;
    if (closing) on.close(name);
    else if (RAW.has(name)) {
      const re = new RegExp('</' + name + '(?=[\\s/>])', 'gi');
      re.lastIndex = p;
      const m = none[name] ? null : re.exec(s);
      none[name] = !m;
      let end = m ? m.index : n;
      if (!m && name === 'title') { const next = s.indexOf('<', p); if (next >= 0) end = next; }
      if (name === 'title') on.title(decode(s.slice(p, end)));
      const gt = m ? s.indexOf('>', end) : -1;
      i = from = !m ? end : gt < 0 ? n : gt + 1;
    } else on.open(name, attrs, self);
  }
  text(n);
}

function dropped(name, a) {
  if (name === 'html' || name === 'body' || name === 'main') return false; // state classes live here
  // some site builders wrap the whole page in one form
  if (name === 'form' && /^(aspnetform|form1)$/i.test(a.id || '')) return false;
  if (DROP.has(name) || 'hidden' in a) return true;
  if ((a['aria-hidden'] || '').toLowerCase() === 'true') return true;
  if (/(^|;)display:none(;|!|$)/.test((a.style || '').replace(/\s/g, '').toLowerCase())) return true;
  return ((a.class || '') + ' ' + (a.id || '')).toLowerCase().split(/\s+/).some((t) =>
    !/^(has|with|no)[-_]/.test(t) &&
    /cookie[-_]{0,2}(banner|notice|consent|bar|popup|law|modal|message|notification|policy-banner)|^(onetrust|cybotcookiebot|cky-consent|cc-window)/.test(t));
}

function htmlToPage(html, url) {
  const blocks = [], stack = [], open = new Map(); // open: name -> stack positions, for O(1) lookup
  let buf = [], heading = '', title = '', og = '', brs = 0;
  const top = () => stack[stack.length - 1];
  const last = (name) => { const a = open.get(name); return a && a.length ? a[a.length - 1] : -1; };
  const flush = () => {
    const text = clean(buf.join(''));
    buf = [];
    if (!text) return;
    const tag = top() ? top().block : 'body';
    blocks.push({ text, heading, tag });
    if (HEAD.test(tag)) heading = text;
  };
  const popTo = (pos) => {
    while (stack.length > pos) {
      if (BLOCK.has(top().name)) flush();
      open.get(stack.pop().name).pop();
    }
  };
  scan(html, {
    title(t) { if (!title && !(top() && top().skip)) title = clean(t); },
    text(t) {
      if (top() && top().skip) return;
      if (t.trim()) brs = 0;
      buf.push(t);
    },
    open(name, attrs, self) {
      if (name === 'meta') {
        if (!og && (attrs.property || attrs.name || '').toLowerCase() === 'og:title') og = clean(attrs.content || '');
        return;
      }
      if (name === 'br') {
        if (top() && top().skip) return;
        if (++brs > 1) flush(); else buf.push(' '); // a blank line ends the block
        return;
      }
      const rule = IMPLIED[name];
      if (rule) {
        const floor = Math.max(-1, ...rule[1].map(last));
        const hits = rule[0].map(last).filter((p) => p > floor);
        if (hits.length) popTo(Math.min(...hits));
      }
      if (BLOCK.has(name)) {
        if (last('p') >= 0) popTo(last('p'));
        if (HEAD.test(name) && top() && HEAD.test(top().block)) popTo(last(top().block));
        flush();
        brs = 0;
      }
      if (VOID.has(name) || self) return;
      const up = top();
      if (!open.has(name)) open.set(name, []);
      open.get(name).push(stack.length);
      stack.push({
        name,
        block: BLOCK.has(name) ? name : up ? up.block : 'body',
        skip: Boolean(up && up.skip) || dropped(name, attrs),
      });
    },
    close(name) {
      if (name === 'br') return this.open('br', {}, false);
      if (name === 'body' || name === 'html') return flush();
      const pos = last(name);
      if (pos >= 0) popTo(pos);
      else if (BLOCK.has(name)) flush();
    },
  });
  popTo(0);
  flush();
  return { url: url || '', title: title || og, blocks };
}

function links(html, url) {
  const found = [];
  let base = url, cur = null, svg = 0;
  const end = () => {
    if (cur) found.push({ href: cur.href, text: clean(cur.parts.join('')) || clean(cur.alt) });
    cur = null;
  };
  const resolve = (href) => {
    if (href.length > 2048) return null; // keeps resolving cheap on junk input
    try {
      const u = new URL(href.trim(), base || undefined);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
    } catch (e) { return null; }
  };
  // nav, footer and hidden menus are kept: that is where the About links are
  scan(html, {
    title() {},
    text(t) { if (cur && !svg && cur.size < 300) { cur.parts.push(t.slice(0, 300)); cur.size += t.length; } },
    open(name, a, self) {
      if ((name === 'svg' || name === 'template') && !self) svg++;
      else if (name === 'base' && a.href) base = resolve(a.href) || base;
      else if (name === 'a' && !svg) {
        end();
        const href = a.href === undefined ? null : resolve(a.href);
        if (href) cur = { href, parts: [], size: 0, alt: a['aria-label'] || a.title || '' };
      } else if (cur && name === 'img' && !cur.alt) cur.alt = a.alt || '';
      else if (cur && (name === 'br' || BLOCK.has(name))) cur.parts.push(' ');
    },
    close(name) {
      if (name === 'svg' || name === 'template') svg = Math.max(0, svg - 1);
      else if (name === 'a') end();
      else if (cur && BLOCK.has(name)) cur.parts.push(' ');
    },
  });
  end();
  return found;
}

module.exports = { htmlToPage, links };

},
'node/fetch.js':function(module,exports,require){'use strict';
// Strangers type the addresses, so every hop is checked and the socket is pinned to the checked IP.
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const dns = require('node:dns');
const zlib = require('node:zlib');

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_MS = 15000;
const MAX_REDIRECTS = 5;
const AGENT = 'check-group/2.0';

const bad4 = new net.BlockList();
for (const [ip, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
  ['168.63.129.16', 32], // cloud host service on a public-looking address
]) bad4.addSubnet(ip, bits, 'ipv4');

// IPv6 is an allow list: only global unicast. That drops ::1, mapped, NAT64, ULA, link-local, multicast.
const global6 = new net.BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
const bad6 = new net.BlockList();
for (const [ip, bits] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3ffe::', 16], ['3fff::', 20], // tunnels, docs
]) bad6.addSubnet(ip, bits, 'ipv6');

function isPublic(ip) {
  const family = net.isIP(ip);
  if (family === 4) return !bad4.check(ip, 'ipv4');
  if (family === 6) return !ip.includes('%') && global6.check(ip, 'ipv6') && !bad6.check(ip, 'ipv6');
  return false;
}

const fail = (message) => Object.assign(new Error(message), { safe: true });

function parse(input, base, allowPrivate) {
  let u;
  try { u = new URL(input, base); } catch { throw fail('Not a valid web address'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw fail('Only http and https addresses work');
  if (u.username || u.password) throw fail('Addresses with a user name or password are not allowed');
  // u.port is '' for the scheme's own default port
  if (!allowPrivate && u.port !== '' && u.port !== '80' && u.port !== '443') {
    throw fail('Only ports 80 and 443 are allowed');
  }
  u.hash = '';
  return u;
}

async function resolve(u, allowPrivate) {
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const family = net.isIP(host);
  const list = family ? [{ address: host, family }] : await dns.promises.lookup(host, { all: true });
  if (!list.length) throw fail('Could not find that site');
  // One private answer refuses the whole name, so a mixed record cannot slip through.
  if (!allowPrivate && !list.every((a) => isPublic(a.address))) throw fail('That address is not allowed');
  return { host, list };
}

// Node may ask for one address or all of them; both only ever see the checked list.
const pinned = (list) => (hostname, options, cb) => {
  if (options && options.all) cb(null, list.map((a) => ({ address: a.address, family: a.family })));
  else cb(null, list[0].address, list[0].family);
};

function send(u, list, signal) {
  return new Promise((done, reject) => {
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, {
      agent: false, // a pooled socket would skip the pinned lookup
      lookup: pinned(list),
      signal,
      headers: {
        'user-agent': AGENT,
        accept: 'text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.1',
        'accept-encoding': 'gzip, deflate, br',
      },
    }, done);
    req.on('error', reject);
    req.end();
  });
}

// Keeps at most MAX_BYTES, then hangs up.
function collect(stream) {
  return new Promise((done, reject) => {
    const parts = [];
    let size = 0;
    let finished = false;
    const finish = (err) => {
      if (finished) return;
      finished = true;
      if (err) reject(err);
      else done(Buffer.concat(parts).subarray(0, MAX_BYTES));
    };
    stream.on('data', (chunk) => {
      if (finished) return;
      parts.push(chunk);
      size += chunk.length;
      if (size >= MAX_BYTES) { finish(); stream.destroy(); }
    });
    stream.on('end', () => finish());
    stream.on('error', finish);
    stream.on('close', () => finish(fail('Connection lost while reading the page')));
  });
}

async function decompress(raw, encoding) {
  const enc = String(encoding || '').trim().toLowerCase();
  if (!enc || enc === 'identity' || !raw.length) return raw;
  // Lenient finish: input cut at the cap should still give the text read so far.
  const opts = { finishFlush: zlib.constants.Z_SYNC_FLUSH };
  let z;
  if (enc === 'gzip' || enc === 'x-gzip') z = zlib.createGunzip(opts);
  else if (enc === 'br') z = zlib.createBrotliDecompress({ finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH });
  else if (enc === 'deflate') {
    // servers send both zlib-wrapped and raw deflate under this name
    const wrapped = raw.length > 1 && (raw[0] & 0x0f) === 8 && raw.readUInt16BE(0) % 31 === 0;
    z = wrapped ? zlib.createInflate(opts) : zlib.createInflateRaw(opts);
  } else throw fail('The page uses a compression we cannot read');
  const out = collect(z);
  z.end(raw);
  try { return await out; } catch { throw fail('Could not unpack the page'); }
}

// windows-1252 bytes 0x80-0x9F, done by hand so every runtime gives the same text
const HIGH = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f' +
  '\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';

function decodeText(buf, contentType) {
  const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  if (bom) return buf.toString('utf8', 3);
  const header = /charset\s*=\s*["']?([\w-]{2,20})/i.exec(contentType || '');
  const meta = header || /<meta\b[^<>]{0,200}?charset\s*=\s*["']?\s*([\w-]{2,20})/i.exec(buf.toString('latin1', 0, 4096));
  const name = meta ? meta[1].toLowerCase() : 'utf-8';
  if (/^(windows-1252|cp1252|iso-8859-1|iso8859-1|latin1|us-ascii)$/.test(name)) {
    return buf.toString('latin1').replace(/[\x80-\x9f]/g, (c) => HIGH[c.charCodeAt(0) - 0x80]);
  }
  return buf.toString('utf8');
}

async function follow(start, allowPrivate, signal) {
  let u = parse(start, undefined, allowPrivate);
  for (let hops = 0; ; hops++) {
    const { list } = await resolve(u, allowPrivate);
    signal.throwIfAborted();
    const res = await send(u, list, signal);
    res.on('error', () => {}); // collect() reports it; this stops a crash on discarded bodies
    const status = res.statusCode;
    if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
      res.destroy();
      if (hops >= MAX_REDIRECTS) throw fail('Too many redirects');
      u = parse(res.headers.location, u, allowPrivate);
      continue;
    }
    const contentType = res.headers['content-type'] || '';
    const type = contentType.split(';')[0].trim().toLowerCase();
    if (type && !/^text\/|^application\/(xhtml\+xml|xml)$/.test(type)) {
      res.destroy();
      if (status >= 200 && status < 300) throw fail('That address is not a web page');
      return { url: u.href, status, type, html: '' };
    }
    const raw = await collect(res);
    const body = await decompress(raw, res.headers['content-encoding']);
    return { url: u.href, status, type, html: decodeText(body, contentType) };
  }
}

function explain(err) {
  if (err.safe) return err;
  const code = String(err.code || '');
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return fail('Could not find that site');
  if (/CERT|SSL|TLS|SIGNATURE/.test(code)) return fail('The site has a security certificate problem');
  return fail('Could not connect to that site');
}

// opts.allowPrivate is for local tests only. opts.timeoutMs can only shorten the limit.
async function fetchPage(url, opts = {}) {
  const allowPrivate = opts.allowPrivate === true;
  const ms = opts.timeoutMs > 0 ? Math.min(opts.timeoutMs, MAX_MS) : MAX_MS;
  const stop = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(fail('The site took too long to answer'));
      stop.abort();
    }, ms);
  });
  try {
    // the race also covers DNS, which has no abort of its own
    return await Promise.race([follow(String(url).trim(), allowPrivate, stop.signal), deadline]);
  } catch (err) {
    throw explain(err);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { fetchPage, isPublic };

},
'node/report.js':function(module,exports,require){'use strict';
// Turns a Result into text, HTML or JSON. All three use clean(), so odd input is handled once.

const TITLES = {
  root: 'Does it work on root causes (organizing people, changing laws, rules, contracts), not only direct help?',
  lead: 'Is it led by the people closest to the problem?',
  fund: 'Is it hard to fund any other way?',
};
const UNKNOWN = "Don't know yet";
const ALSO = 'Also worth knowing';
const LIMIT = 'This only matches words and can\'t tell if a claim is true.';
const WIDTH = 78;

// A bad getter or proxy must not stop the whole report.
function get(obj, key) {
  try { return obj === null || typeof obj !== 'object' ? undefined : obj[key]; } catch { return undefined; }
}
function list(value) {
  try { return Array.isArray(value) ? Array.from(value) : []; } catch { return []; }
}
// Drops control and direction-flipping characters that could disguise text or drive a terminal.
function str(value) {
  if (typeof value !== 'string' && !Number.isFinite(value)) return '';
  return String(value)
    .replace(/[\s\u0085]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim();
}
// Only full web addresses; anything else is shown as no link at all.
function safeUrl(value) {
  const s = str(value);
  if (!/^https?:\/\//i.test(s)) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch { return ''; }
}

function cleanEvidence(e) {
  const out = { quote: str(get(e, 'quote')), url: safeUrl(get(e, 'url')),
    heading: str(get(e, 'heading')), code: str(get(e, 'code')) };
  if (Number.isFinite(get(e, 'year'))) out.year = get(e, 'year');
  if (get(e, 'against') === true) out.against = true;
  return out;
}

function cleanFinding(dim, found) {
  const raw = str(get(found, 'status'));
  // 'Probably not' is only a fair answer for funding.
  const ok = raw === 'Clear' || raw === 'Partly' || (raw === 'Probably not' && dim === 'fund');
  return { dim, status: ok ? raw : UNKNOWN, why: str(get(found, 'why')),
    evidence: list(get(found, 'evidence')).map(cleanEvidence).filter((e) => e.quote),
    caveat: str(get(found, 'caveat')) };
}

// Copies only known fields, so a score can never slip into any output.
function clean(result) {
  const findings = list(get(result, 'findings'));
  return {
    name: str(get(result, 'name')) || 'Unnamed group',
    about: str(get(result, 'about')),
    findings: Object.keys(TITLES).map((dim) =>
      cleanFinding(dim, findings.find((f) => get(f, 'dim') === dim))),
    questions: list(get(result, 'questions')).map(str).filter(Boolean),
    read: list(get(result, 'read'))
      .map((p) => ({ url: safeUrl(get(p, 'url')), title: str(get(p, 'title')) }))
      .filter((p) => p.url || p.title),
  };
}

const pagesLine = (n) => `Pages read: ${n}`;

// Web addresses stay whole even when too long, so they can still be copied.
function wrap(text, first = '', rest = first) {
  const lines = [];
  let line = first;
  let empty = true;
  const push = () => { lines.push(line); line = rest; empty = true; };
  for (const word of text.split(' ')) {
    const chars = Array.from(word);
    const isUrl = /^https?:\/\//i.test(word);
    if (!empty && Array.from(line).length + 1 + chars.length > WIDTH) push();
    if (!isUrl && empty && line.length + chars.length > WIDTH) {
      let at = 0;
      while (chars.length - at > WIDTH - line.length) {
        const room = WIDTH - line.length;
        line += chars.slice(at, at + room).join('');
        at += room;
        push();
      }
      line += chars.slice(at).join('');
    } else {
      line += (empty ? '' : ' ') + word;
    }
    empty = false;
  }
  if (!empty) lines.push(line);
  return lines.join('\n');
}

function toText(result) {
  const r = clean(result);
  const out = [wrap(r.name)];
  if (r.about) out.push('', wrap(r.about));
  out.push('', pagesLine(r.read.length));
  for (const f of r.findings) {
    out.push('', wrap(TITLES[f.dim]), f.status);
    if (f.why) out.push(wrap(f.why));
    for (const e of f.evidence) {
      out.push('');
      if (e.against) out.push(`  ${ALSO}:`);
      out.push(wrap(`"${e.quote}"`, '  '));
      if (e.url) out.push(wrap(e.url, '  '));
    }
    if (f.caveat) out.push('', wrap(f.caveat));
  }
  if (r.questions.length) {
    out.push('', 'Questions to ask');
    for (const q of r.questions) out.push(wrap(q, '- ', '  '));
  }
  out.push('', wrap(LIMIT));
  return out.join('\n') + '\n';
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => s.replace(/[&<>"']/g, (c) => ENTITIES[c]);

const CSS = [
  ':root{color-scheme:light dark;--bg:#fff;--fg:#222;--dim:#666;--line:#ccc}',
  '@media (prefers-color-scheme:dark){:root{--bg:#181818;--fg:#ddd;--dim:#999;--line:#444}}',
  'body{margin:0 auto;max-width:40rem;padding:1rem;background:var(--bg);color:var(--fg);',
  'font:1rem/1.5 system-ui,sans-serif;overflow-wrap:anywhere}',
  'h1{font-size:1.5rem}h2{font-size:1.1rem;border-top:1px solid var(--line);padding-top:1rem}',
  'blockquote{margin:1rem 0;padding-left:.75rem;border-left:3px solid var(--line)}',
  'a{color:inherit}.dim{color:var(--dim);font-size:.9rem}',
  '@media print{body{font-size:10pt}}',
].join('');

function htmlEvidence(e) {
  const label = e.against ? `<p><strong>${ALSO}</strong></p>` : '';
  const link = e.url
    ? `<p class="dim"><a href="${esc(e.url)}" rel="noopener noreferrer">${esc(e.url)}</a></p>` : '';
  return `<blockquote>${label}<p>&ldquo;${esc(e.quote)}&rdquo;</p>${link}</blockquote>`;
}

function toHtml(result) {
  const r = clean(result);
  const p = (s, cls) => (s ? `<p${cls ? ` class="${cls}"` : ''}>${esc(s)}</p>` : '');
  const sections = r.findings.map((f) => [
    `<h2>${esc(TITLES[f.dim])}</h2>`,
    `<p><strong>${esc(f.status)}</strong></p>`,
    p(f.why),
    ...f.evidence.map(htmlEvidence),
    p(f.caveat, 'dim'),
  ].filter(Boolean).join('\n'));
  const questions = r.questions.length
    ? `<h2>Questions to ask</h2>\n<ul>${r.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : '';
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(r.name)}</title>`,
    `<style>${CSS}</style>`,
    '</head>',
    '<body>',
    `<h1>${esc(r.name)}</h1>`,
    p(r.about),
    p(pagesLine(r.read.length), 'dim'),
    ...sections,
    questions,
    p(LIMIT, 'dim'),
    '</body>',
    '</html>',
  ].filter(Boolean).join('\n') + '\n';
}

function toJson(result) {
  return JSON.stringify({ ...clean(result), limit: LIMIT }, null, 2);
}

module.exports = { toText, toHtml, toJson };

},
'node/filings.js':function(module,exports,require){'use strict';

// Revenue from ProPublica's Nonprofit Explorer API v2.
// WARNING: the response shape (organization, filings_with_data[] with tax_prd_yr,
// totrevenue, totfuncexpns, totassetsend, formtype; filings_without_data[]), the
// formtype numbers and the search page URL were written from memory.
// They must be checked against a live call before anyone relies on them.

const API = 'https://projects.propublica.org/nonprofits/api/v2/organizations/';
const SEARCH = 'https://projects.propublica.org/nonprofits/search?q=';
const FORMS = { 0: '990', 1: '990-EZ', 2: '990-PF' };
const OLD_AFTER = 5;

// A broken logger must not break the "never throws" promise.
function say(opts, reason) {
  try {
    if (opts && typeof opts.log === 'function') opts.log('filings: ' + reason);
  } catch (_) { /* nothing to do */ }
  return null;
}

// Blank or missing is unknown, so it must not turn into 0 the way Number() would.
function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && /^-?\d{1,15}(\.\d{1,4})?$/.test(v)) return Number(v);
  return null;
}

// One row per year, newest first. An amended filing can repeat a year:
// keep the first positive one.
function yearRows(list) {
  const byYear = new Map();
  for (const f of list) {
    if (!f || typeof f !== 'object') continue;
    const year = num(f.tax_prd_yr);
    const amount = num(f.totrevenue);
    if (!Number.isInteger(year) || year < 1900 || year > 2100 || amount === null) continue;
    const have = byYear.get(year);
    if (!have || (have.amount <= 0 && amount > 0)) byYear.set(year, { year, amount, form: f.formtype });
  }
  return [...byYear.values()].sort((a, b) => b.year - a.year);
}

function parseFilings(json, opts) {
  try {
    if (!json || typeof json !== 'object') return say(opts, 'no response data');
    if (!Array.isArray(json.filings_with_data)) return say(opts, 'response has no filings_with_data list');
    const rows = yearRows(json.filings_with_data);
    if (!rows.length) {
      const bare = Array.isArray(json.filings_without_data) && json.filings_without_data.length;
      return say(opts, bare ? 'filings exist but none have figures' : 'no filings with revenue');
    }
    let row = rows[0];
    let skipped = null;
    // Step back one filing only. Two bad years in a row is a pattern we should not paper over.
    if (row.amount <= 0) {
      if (!rows[1] || rows[1].amount <= 0) return say(opts, 'latest revenue is zero or negative and there is no normal year before it');
      skipped = row.year;
      row = rows[1];
    }
    const form = Object.prototype.hasOwnProperty.call(FORMS, row.form) ? ' ' + FORMS[row.form] : '';
    let source = `IRS Form${form || ' 990 series'} for ${row.year}, via ProPublica`;
    if (skipped !== null) source += ` (skipped ${skipped}: zero or less)`;
    const now = opts ? num(opts.year) : null;
    if (now !== null && now - row.year >= OLD_AFTER) source = 'old filing: ' + source;
    return { amount: row.amount, year: row.year, source };
  } catch (e) {
    return say(opts, 'could not read response: ' + (e && e.message));
  }
}

// Returns the nine digits, or null.
function cleanEin(ein) {
  if (typeof ein !== 'string') return null;
  const m = /^(\d{2})-?(\d{7})$/.exec(ein.trim());
  return m ? m[1] + m[2] : null;
}

async function revenue(ein, opts) {
  try {
    const id = cleanEin(ein);
    if (!id) return say(opts, 'EIN must be nine digits, with or without a dash');
    if (!opts || typeof opts.getJson !== 'function') return say(opts, 'no getJson function given');
    const json = await opts.getJson(API + id + '.json');
    // Wrong group's money is worse than none.
    const got = json && json.organization && json.organization.ein;
    if (got !== undefined && got !== null && Number(String(got).replace('-', '')) !== Number(id)) {
      return say(opts, 'response is for a different EIN');
    }
    return parseFilings(json, opts);
  } catch (e) {
    return say(opts, 'request failed: ' + (e && e.message ? e.message : String(e)));
  }
}

// Link for a person to find the EIN by hand.
function searchUrl(name, opts) {
  try {
    const q = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
    if (!q) return say(opts, 'no name to search for');
    return SEARCH + encodeURIComponent(q);
  } catch (e) {
    return say(opts, 'could not build search link: ' + (e && e.message));
  }
}

module.exports = { parseFilings, revenue, searchUrl };

}
},C={};function req(p){if(!M[p])return nodeRequire(p);if(!C[p]){C[p]={exports:{}};M[p](C[p],C[p].exports,req)}return C[p].exports}return req})();
const HTML64='PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImVuIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9InV0Zi04Ij4KPHRpdGxlPkJlY2F1c2U8L3RpdGxlPgo8bWV0YSBuYW1lPSJjbGF1ZGU6c2VhcmNoIiBjb250ZW50PSJBIHBsYWluIGdyYXkgY2xpY2thYmxlIHdpcmVmcmFtZSBvZiBhIGdpdmluZyB0b29sa2l0IHdpdGggdGhyZWUgc2VwYXJhdGUgdG9vbHMuIE9uZSBjaGVja3Mgd2hldGhlciBhIGdyb3VwIGZpdHMgaG93IHlvdSB3YW50IHRvIGdpdmUsIG9uZSBoZWxwcyB5b3UgcGxhbiBhIHRhbGsgd2l0aCBhIGZhbWlseSBtZW1iZXIsIGFuZCBvbmUgbWFrZXMgYSBwYWdlIHRvIHNoYXJlIHdpdGggdGhlbSBhZnRlcndhcmQuIEV2ZXJ5dGhpbmcgcnVucyBvbiBmaXhlZCBydWxlcywgd2l0aCBubyBBSS4gRWFjaCBlbmRzIGluIGEgb25lLXBhZ2UgY2FyZCwgc2F2ZWQgcHJpdmF0ZWx5IGJldHdlZW4gdmlzaXRzLiBBbHNvOiBsb3ctZmlkZWxpdHkgcHJvdG90eXBlLCBjaGFyaXR5IGNoZWNrZXIsIGNvbnZlcnNhdGlvbiBwbGFubmVyLiI+CjxtZXRhIG5hbWU9InZpZXdwb3J0IiBjb250ZW50PSJ3aWR0aD1kZXZpY2Utd2lkdGgsaW5pdGlhbC1zY2FsZT0xIj4KPHN0eWxlPgo6cm9vdHtjb2xvci1zY2hlbWU6bGlnaHQgZGFyazstLWJnOmxpZ2h0LWRhcmsoI2ZmZiwjMTYxNjE2KTstLWluazpsaWdodC1kYXJrKCMxYTFhMWEsI2YwZjBmMCk7LS1zb2Z0OmxpZ2h0LWRhcmsoIzU5NTk1OSwjYjhiOGI4KTstLWxpbmU6bGlnaHQtZGFyaygjOGE4YThhLCM4YThhOGEpOy0tZmlsbDpsaWdodC1kYXJrKCNlZmVmZWYsIzJjMmMyYyl9Cjpyb290W2RhdGEtdGhlbWU9bGlnaHRde2NvbG9yLXNjaGVtZTpsaWdodH06cm9vdFtkYXRhLXRoZW1lPWRhcmtde2NvbG9yLXNjaGVtZTpkYXJrfQoqe2JveC1zaXppbmc6Ym9yZGVyLWJveDttaW4td2lkdGg6MH1baGlkZGVuXXtkaXNwbGF5Om5vbmUhaW1wb3J0YW50fQpib2R5e21hcmdpbjowO2JhY2tncm91bmQ6dmFyKC0tYmcpO2NvbG9yOnZhcigtLWluayk7Zm9udDoxN3B4LzEuNSBzeXN0ZW0tdWksc2Fucy1zZXJpZjtvdmVyZmxvdy14OmNsaXB9CiNhcHB7bWF4LXdpZHRoOjYwMHB4O21hcmdpbjphdXRvO3BhZGRpbmc6MCAyMHB4IDQ4cHh9CiN0b3B7ZGlzcGxheTpmbGV4O2p1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuO2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6MTZweDttaW4taGVpZ2h0OjYwcHg7Ym9yZGVyLWJvdHRvbToxcHggc29saWQgdmFyKC0tbGluZSk7Y29sb3I6dmFyKC0tc29mdCl9I3RvcCBidXR0b257bWluLWhlaWdodDo0NHB4O3BhZGRpbmc6MDtib3JkZXI6MDtiYWNrZ3JvdW5kOm5vbmU7Y29sb3I6dmFyKC0taW5rKTtmb250LXdlaWdodDo2MDA7dGV4dC1kZWNvcmF0aW9uOnVuZGVybGluZTt0ZXh0LXVuZGVybGluZS1vZmZzZXQ6NHB4fQpoMXtmb250LXNpemU6MzBweDtsaW5lLWhlaWdodDoxLjE1O21hcmdpbjozMnB4IDAgMDtvdXRsaW5lOjA7dGV4dC13cmFwOmJhbGFuY2V9aDJ7Zm9udC1zaXplOjIwcHg7bGluZS1oZWlnaHQ6MS4yNTttYXJnaW46MH1we21hcmdpbjowfWgxK3B7bWFyZ2luLXRvcDoxMHB4O2NvbG9yOnZhcigtLXNvZnQpfQpidXR0b257Zm9udDppbmhlcml0O2NvbG9yOmluaGVyaXQ7Y3Vyc29yOnBvaW50ZXJ9YXtjb2xvcjppbmhlcml0fTpmb2N1cy12aXNpYmxle291dGxpbmU6MnB4IHNvbGlkIHZhcigtLWluayk7b3V0bGluZS1vZmZzZXQ6MnB4fQouYnRue21pbi1oZWlnaHQ6NDhweDtwYWRkaW5nOjEwcHggMThweDtib3JkZXI6MXB4IHNvbGlkIHZhcigtLWxpbmUpO2JvcmRlci1yYWRpdXM6NHB4O2JhY2tncm91bmQ6dmFyKC0tYmcpfS5idG4uZ297YmFja2dyb3VuZDp2YXIoLS1pbmspO2NvbG9yOnZhcigtLWJnKTtib3JkZXItY29sb3I6dmFyKC0taW5rKTtmb250LXdlaWdodDo2MDB9LmJ0blthcmlhLXByZXNzZWQ9dHJ1ZV17YmFja2dyb3VuZDp2YXIoLS1maWxsKTtib3JkZXI6MnB4IHNvbGlkIHZhcigtLWluayl9LmJ0bjpkaXNhYmxlZHtvcGFjaXR5Oi41fQouZm9vdHtkaXNwbGF5OmZsZXg7ZmxleC13cmFwOndyYXA7anVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47Z2FwOjEycHg7bWFyZ2luLXRvcDoyOHB4fS5mb290IC5nb3ttYXJnaW4tbGVmdDphdXRvfQoubGlzdHtkaXNwbGF5OmdyaWQ7Z2FwOjEycHg7bWFyZ2luLXRvcDoyNHB4fS5saXN0IC5idG57dGV4dC1hbGlnbjpzdGFydDtwYWRkaW5nOjE2cHh9Lmxpc3QgYntkaXNwbGF5OmJsb2NrO2ZvbnQtc2l6ZToyMHB4fS5saXN0IHNwYW57Y29sb3I6dmFyKC0tc29mdCl9Ci5yb3d7ZGlzcGxheTpmbGV4O2ZsZXgtd3JhcDp3cmFwO2dhcDoxMHB4O21hcmdpbi10b3A6MTRweH0KaW5wdXQsdGV4dGFyZWF7ZGlzcGxheTpibG9jazt3aWR0aDoxMDAlO21hcmdpbi10b3A6MjJweDtwYWRkaW5nOjE0cHg7Ym9yZGVyOjFweCBzb2xpZCB2YXIoLS1saW5lKTtib3JkZXItcmFkaXVzOjRweDtiYWNrZ3JvdW5kOnZhcigtLWZpbGwpO2NvbG9yOnZhcigtLWluayk7Zm9udDppbmhlcml0O2ZvbnQtc2l6ZToxOHB4fXRleHRhcmVhe21pbi1oZWlnaHQ6MTIwcHg7cmVzaXplOm5vbmU7ZmllbGQtc2l6aW5nOmNvbnRlbnR9Ci5ib3h7Ym9yZGVyOjFweCBzb2xpZCB2YXIoLS1saW5lKTtib3JkZXItcmFkaXVzOjRweDtwYWRkaW5nOjE4cHg7bWFyZ2luLXRvcDoxNnB4fS5ib3g+Kisqe21hcmdpbi10b3A6MTBweH0uZmlsbHtiYWNrZ3JvdW5kOnZhcigtLWZpbGwpfS50YWd7ZGlzcGxheTppbmxpbmUtYmxvY2s7cGFkZGluZzoxcHggMTBweDtib3JkZXI6MXB4IHNvbGlkIHZhcigtLWluayk7Zm9udC13ZWlnaHQ6NjAwfS5oZWFke2Rpc3BsYXk6ZmxleDtmbGV4LXdyYXA6d3JhcDtqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbjtnYXA6OHB4fQouc21hbGx7Zm9udC1zaXplOjE1cHg7Y29sb3I6dmFyKC0tc29mdCl9LmVycnttYXJnaW4tdG9wOjEwcHg7Zm9udC13ZWlnaHQ6NjAwfS5iaWd7Zm9udC1zaXplOjIwcHg7bGluZS1oZWlnaHQ6MS40fXVse21hcmdpbjowO3BhZGRpbmctaW5saW5lLXN0YXJ0OjIycHh9LnNlY3ttYXJnaW4tdG9wOjM2cHh9Ci5wYWdle2JvcmRlcjoycHggc29saWQgdmFyKC0taW5rKX0ucGFnZT4qKyp7bWFyZ2luLXRvcDoxNnB4fS5wYWdlIGgye2ZvbnQtc2l6ZToyNnB4fS5wYWdlIGgze2ZvbnQtc2l6ZToxN3B4O21hcmdpbjowIDAgMnB4fQo8L3N0eWxlPgo8L2hlYWQ+Cjxib2R5Pgo8ZGl2IGlkPSJhcHAiPjxkaXYgaWQ9InRvcCI+PC9kaXY+PG1haW4gaWQ9Im1haW4iPjwvbWFpbj48L2Rpdj4KPHNjcmlwdD53aW5kb3cuQkVDQVVTRV9BUEk9MTwvc2NyaXB0PjxzY3JpcHQ+CnsKY29uc3QgJD1zPT5kb2N1bWVudC5xdWVyeVNlbGVjdG9yKHMpLGVzYz1zPT5TdHJpbmcocz8/JycpLnJlcGxhY2UoL1smPD4iJ10vZyxjPT4nJiMnK2MuY2hhckNvZGVBdCgwKSsnOycpOwpjb25zdCBFTkdJTkU9KGZ1bmN0aW9uKCl7Y29uc3QgTT17CidpbmRleC5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwovKiBKb2lucyB0aGUgcGFydHM6IHBhZ2VzIC0+IHNlbnRlbmNlcyAtPiBkZXRlY3RvcnMgLT4gZmluZGluZ3MuIEZpeGVkIHJ1bGVzIG9ubHksIG5vIEFJLiAqLwpjb25zdCB7IHNwbGl0U2VudGVuY2VzLCB0ZXh0VG9QYWdlIH0gPSByZXF1aXJlKCdjb3JlL3NlbnRlbmNlcy5qcycpOwpjb25zdCB7IHByb2ZpbGUgfSA9IHJlcXVpcmUoJ2NvcmUvcHJvZmlsZS5qcycpOwpjb25zdCB7IHNjb3JlIH0gPSByZXF1aXJlKCdjb3JlL3Njb3JlLmpzJyk7CmNvbnN0IHsgcXVlc3Rpb25zIH0gPSByZXF1aXJlKCdjb3JlL3F1ZXN0aW9ucy5qcycpOwpjb25zdCBERVRFQ1RPUlMgPSBbcmVxdWlyZSgnZGV0ZWN0L29yZ2FuaXppbmcuanMnKSwgcmVxdWlyZSgnZGV0ZWN0L3dpbnMuanMnKSwgcmVxdWlyZSgnZGV0ZWN0L2NhdXNlcy5qcycpLCByZXF1aXJlKCdkZXRlY3Qvc2VydmljZS5qcycpLCByZXF1aXJlKCdkZXRlY3QvbGVkLmpzJyksIHJlcXVpcmUoJ2RldGVjdC9nb3Zlcm5hbmNlLmpzJyksIHJlcXVpcmUoJ2RldGVjdC9saXZlZC5qcycpLCByZXF1aXJlKCdkZXRlY3Qvb3V0c2lkZS5qcycpLCByZXF1aXJlKCdkZXRlY3Qvc291cmNlcy5qcycpLCByZXF1aXJlKCdkZXRlY3QvYmFycmllcnMuanMnKSwgcmVxdWlyZSgnZGV0ZWN0L3NwYW5pc2guanMnKSwgcmVxdWlyZSgnZGV0ZWN0L2R1cmFiaWxpdHkuanMnKV07CmNvbnN0IE1JTl9XT1JEUyA9IDYwOwpmdW5jdGlvbiBzZXR1cChpbnB1dCwgbyA9IHt9KSB7CiAgY29uc3QgcGFnZXMgPSB0eXBlb2YgaW5wdXQgPT09ICdzdHJpbmcnID8gW3RleHRUb1BhZ2UoaW5wdXQsIG8udXJsIHx8ICcnKV0gOiBpbnB1dCB8fCBbXTsKICBsZXQgcmV2ZW51ZSA9IG8ucmV2ZW51ZSA9PSBudWxsIHx8IG8ucmV2ZW51ZSA9PT0gJycgPyBudWxsIDogby5yZXZlbnVlOwogIGlmICh0eXBlb2YgcmV2ZW51ZSA9PT0gJ251bWJlcicpIHJldmVudWUgPSB7IGFtb3VudDogcmV2ZW51ZSwgeWVhcjogbnVsbCwgc291cmNlOiAnJyB9OwogIGNvbnN0IGN0eCA9IHsgbmFtZTogU3RyaW5nKG8ubmFtZSB8fCAnJykudHJpbSgpLCB5ZWFyOiBvLnllYXIsIHJldmVudWUgfTsKICByZXR1cm4geyBwYWdlcywgY3R4LCBzZW50ZW5jZXM6IHNwbGl0U2VudGVuY2VzKHBhZ2VzKSB9Owp9CmZ1bmN0aW9uIHJ1bihzZW50ZW5jZXMsIGN0eCwgbm90ZXMpIHsKICBjb25zdCBvdXQgPSBbXSwgc2VlbiA9IG5ldyBTZXQoKTsKICBmb3IgKGNvbnN0IGQgb2YgREVURUNUT1JTKSB7CiAgICBsZXQgZ290ID0gW107CiAgICB0cnkgeyBnb3QgPSBkLmRldGVjdChzZW50ZW5jZXMsIGN0eCk7IH0gY2F0Y2ggKGUpIHsgaWYgKG5vdGVzKSBub3Rlcy5wdXNoKGBPbmUgcnVsZSBzZXQgKCR7ZC5uYW1lfSkgY291bGQgbm90IHJ1bi5gKTsgZWxzZSB0aHJvdyBlOyB9CiAgICBmb3IgKGNvbnN0IHMgb2YgZ290KSB7IGNvbnN0IGsgPSBzLmNvZGUgKyAnOicgKyBzLmk7IGlmICghc2Vlbi5oYXMoaykpIHsgc2Vlbi5hZGQoayk7IG91dC5wdXNoKHMpOyB9IH0KICB9CiAgcmV0dXJuIG91dC5zb3J0KChhLCBiKSA9PiBhLmkgLSBiLmkgfHwgKGEuY29kZSA8IGIuY29kZSA/IC0xIDogMSkpOwp9CmZ1bmN0aW9uIHNpZ25hbHNGb3IodGV4dCwgbykgeyBjb25zdCB7IGN0eCwgc2VudGVuY2VzIH0gPSBzZXR1cCh0ZXh0LCBvKTsgcmV0dXJuIHJ1bihzZW50ZW5jZXMsIGN0eCk7IH0KZnVuY3Rpb24gY2hlY2soaW5wdXQsIG8pIHsKICBjb25zdCBub3RlcyA9IFtdLCB7IHBhZ2VzLCBjdHgsIHNlbnRlbmNlcyB9ID0gc2V0dXAoaW5wdXQsIG8pLCBzaWduYWxzID0gcnVuKHNlbnRlbmNlcywgY3R4LCBub3Rlcyk7CiAgY29uc3QgZmluZGluZ3MgPSBzY29yZShzaWduYWxzLCBzZW50ZW5jZXMsIGN0eCksIHByb2YgPSBwcm9maWxlKHNlbnRlbmNlcywgY3R4KTsKICBjb25zdCBjb3VudCA9IHNlbnRlbmNlcy5yZWR1Y2UoKG4sIHMpID0+IG4gKyBzLm5vcm0uc3BsaXQoJyAnKS5sZW5ndGgsIDApOwogIHJldHVybiB7IG5hbWU6IGN0eC5uYW1lLCBhYm91dDogcHJvZi5hYm91dCwgcHJvZmlsZTogcHJvZiwgZmluZGluZ3MsIHF1ZXN0aW9uczogcXVlc3Rpb25zKGZpbmRpbmdzLCBzaWduYWxzLCBwcm9mLCBjdHgueWVhciksIHJlYWQ6IHBhZ2VzLm1hcChwID0+ICh7IHVybDogcC51cmwsIHRpdGxlOiBwLnRpdGxlIH0pKSwgZW5vdWdoOiBjb3VudCA+PSBNSU5fV09SRFMsIG5vdGVzIH07Cn0KbW9kdWxlLmV4cG9ydHMgPSB7IGNoZWNrLCBzaWduYWxzRm9yLCB0ZXh0VG9QYWdlIH07Cgp9LAonY29yZS9zZW50ZW5jZXMuanMnOmZ1bmN0aW9uKG1vZHVsZSxleHBvcnRzLHJlcXVpcmUpeyd1c2Ugc3RyaWN0JzsKY29uc3QgeyBub3JtIH0gPSByZXF1aXJlKCdjb3JlL25vcm1hbGl6ZS5qcycpOwoKY29uc3QgTUFYID0gNzAwOwpjb25zdCBzZXQgPSAocykgPT4gbmV3IFNldChzLnNwbGl0KCcgJykpOwovLyBUaXRsZXMgYW5kIHRoZSBsaWtlOiBhIG5hbWUgYWxtb3N0IGFsd2F5cyBmb2xsb3dzLCBzbyBuZXZlciBlbmQgYSBzZW50ZW5jZSBoZXJlLgpjb25zdCBORVZFUiA9IHNldCgnZHIgbXIgbXJzIG1zIG14IHByb2YgcmV2IGZyIGhvbiBnb3Ygc2VuIHJlcCBzZ3QgbHQgY29sIGdlbiBjYXB0IHByZXMgc3VwdCBhdHR5IG10IGZ0IHZzIHYgZS5nIGkuZSBjZiBzcmEgc3J0YSBkcmEgbGljIGluZyBhdicpOwpjb25zdCBNT05USFMgPSBzZXQoJ2phbiBmZWIgbWFyIGFwciBqdW4ganVsIGF1ZyBzZXAgc2VwdCBvY3Qgbm92IGRlYycpOwovLyBUaGVzZSBjYW4gZW5kIGEgc2VudGVuY2UsIGJ1dCBvbmx5IGJlbGlldmUgaXQgd2hlbiBhIHR5cGljYWwgb3BlbmVyIGZvbGxvd3MuCmNvbnN0IE1BWUJFID0gc2V0KCdzdCBpbmMgY28gY29ycCBsdGQgbGxjIGpyIHNyIGF2ZSBibHZkIHJkIGV0YyBkZXB0IGFzc24gYnJvcyBhcHByb3ggZXN0Jyk7CmNvbnN0IFNUQVJURVJTID0gc2V0KCdXZSBXZVwncmUgV2VcJ3ZlIFRoZXkgVGhlIE91ciBJdCBJdHMgSW4gT24gQXQgVGhpcyBUaGF0IFRoZXNlIFRob3NlIEhlIFNoZSBJIEEgQW4gWW91IFlvdXIgSm9pbiBUb2RheSBOb3cgU2luY2UgQnV0IEFuZCBTbyBJZiBXaGVuIFRoZW4gVGhlcmUgSGVyZSBUaGVpciBIaXMgSGVyIEZvciBXaXRoIEZyb20gQXMgQWZ0ZXIgQmVmb3JlIERvbmF0ZSBMZWFybiBSZWFkIEFsbCBFYWNoIEV2ZXJ5IE5vc290cm9zIFNvbW9zIE51ZXN0cm8gTnVlc3RyYSBFbCBMYSBMb3MgTGFzIEVuIEVzdGUgRXN0YScpOwpjb25zdCBDTE9TRVJTID0gJyJcJyldfVx1MjAxZFx1MjAxOVx1MDBiYic7CmNvbnN0IE9QRU5FUlMgPSAnIlwnKFt7XHUyMDFjXHUyMDE4XHUwMGFiXHUwMGJmXHUwMGExJzsKY29uc3QgQlVMTEVUUyA9IC9bXHUyMDIyXHUyNWNmXHUyNWFhXHUyNWU2XHUyMDIzXHUyMjE5XHUyNWEwXHUyNWJhXXwgXHUwMGI3IC87Cgpjb25zdCBpc0xvd2VyID0gKGMpID0+IGMgIT09IGMudG9VcHBlckNhc2UoKTsKCi8vIFdvcmQganVzdCBiZWZvcmUgdGhlIHBlcmlvZCBhdCBgYXRgLCB3aXRob3V0IGxlYWRpbmcgYnJhY2tldHMgb3IgcXVvdGVzLgpmdW5jdGlvbiB0b2tlbkJlZm9yZShzLCBhdCkgewogIGxldCBhID0gYXQ7CiAgd2hpbGUgKGEgPiAwICYmIGF0IC0gYSA8IDI0ICYmIHNbYSAtIDFdICE9PSAnICcpIGEtLTsKICB3aGlsZSAoYSA8IGF0ICYmIE9QRU5FUlMuaW5kZXhPZihzW2FdKSA+PSAwKSBhKys7CiAgcmV0dXJuIHsgd29yZDogcy5zbGljZShhLCBhdCksIHN0YXJ0OiBhIH07Cn0KCi8vIElzIHRoZSBzaW5nbGUgcGVyaW9kIGF0IGBhdGAgcGFydCBvZiBhbiBhYmJyZXZpYXRpb24sIGluaXRpYWwgb3IgbGlzdCBudW1iZXI/CmZ1bmN0aW9uIGhvbGRzKHMsIGF0LCBuZXh0LCBzZW50ZW5jZVN0YXJ0KSB7CiAgY29uc3QgdCA9IHRva2VuQmVmb3JlKHMsIGF0KTsKICBjb25zdCB3ID0gdC53b3JkLnRvTG93ZXJDYXNlKCk7CiAgaWYgKCF3KSByZXR1cm4gZmFsc2U7CiAgaWYgKE5FVkVSLmhhcyh3KSkgcmV0dXJuIHRydWU7CiAgY29uc3QgZGlnaXQgPSAvWzAtOV0vLnRlc3Qoc1tuZXh0XSk7CiAgaWYgKHcgPT09ICdubycgfHwgdyA9PT0gJ27Dum0nIHx8IE1PTlRIUy5oYXModykpIHJldHVybiBkaWdpdDsKICBpZiAoL15bMC05XXsxLDN9JC8udGVzdCh3KSkgcmV0dXJuIHQuc3RhcnQgPT09IHNlbnRlbmNlU3RhcnQ7CiAgY29uc3QgbSA9IC9eW0EtWmEtelx1MDBjMC1cdTAyNGYnXHUyMDE5XXsxLDIwfS8uZXhlYyhzLnNsaWNlKG5leHQsIG5leHQgKyAyNCkpOwogIC8vICJKLiBBLiBTbWl0aCI6IGFuICJBIiBmb2xsb3dlZCBieSBhIHBlcmlvZCBpcyBhbm90aGVyIGluaXRpYWwsIG5vdCBhbiBvcGVuZXIuCiAgY29uc3Qgb3BlbmVyID0gISFtICYmIFNUQVJURVJTLmhhcyhtWzBdLnJlcGxhY2UoJ1x1MjAxOScsICInIikpICYmIHNbbmV4dCArIG1bMF0ubGVuZ3RoXSAhPT0gJy4nOwogIGNvbnN0IGluaXRpYWwgPSB3Lmxlbmd0aCA9PT0gMSAmJiB3ICE9PSB0LndvcmQ7CiAgY29uc3QgZG90dGVkID0gdy5sZW5ndGggPD0gMTIgJiYgL14oPzpbYS16XVwuKXsxLDV9W2Etel0kLy50ZXN0KHcpOwogIGlmIChpbml0aWFsIHx8IGRvdHRlZCB8fCBNQVlCRS5oYXModykpIHJldHVybiAhb3BlbmVyOwogIHJldHVybiBmYWxzZTsKfQoKLy8gQ3V0IG9uZSBidWxsZXQtZnJlZSBydW4gb2YgdGV4dCBpbnRvIHNlbnRlbmNlcy4KZnVuY3Rpb24gY3V0KHMpIHsKICBjb25zdCBvdXQgPSBbXTsKICBjb25zdCBlbmQgPSAvWy4hP1x1MjAyNl0rL2c7CiAgbGV0IGZyb20gPSAwOwogIGxldCBtOwogIHdoaWxlICgobSA9IGVuZC5leGVjKHMpKSkgewogICAgbGV0IGogPSBtLmluZGV4ICsgbVswXS5sZW5ndGg7CiAgICB3aGlsZSAoaiA8IHMubGVuZ3RoICYmIENMT1NFUlMuaW5kZXhPZihzW2pdKSA+PSAwKSBqKys7CiAgICBpZiAoaiA+PSBzLmxlbmd0aCkgYnJlYWs7CiAgICBpZiAoc1tqXSAhPT0gJyAnKSBjb250aW51ZTsKICAgIGxldCBrID0gaiArIDE7CiAgICBjb25zdCBmaXJzdCA9IGs7CiAgICB3aGlsZSAoayA8IHMubGVuZ3RoICYmIGsgLSBmaXJzdCA8IDQgJiYgT1BFTkVSUy5pbmRleE9mKHNba10pID49IDApIGsrKzsKICAgIGlmIChrID49IHMubGVuZ3RoIHx8IGlzTG93ZXIoc1trXSkpIGNvbnRpbnVlOwogICAgaWYgKG1bMF0gPT09ICcuJyAmJiBqID09PSBtLmluZGV4ICsgMSAmJiBob2xkcyhzLCBtLmluZGV4LCBrLCBmcm9tKSkgY29udGludWU7CiAgICBvdXQucHVzaChzLnNsaWNlKGZyb20sIGopKTsKICAgIGZyb20gPSBqICsgMTsKICB9CiAgaWYgKGZyb20gPCBzLmxlbmd0aCkgb3V0LnB1c2gocy5zbGljZShmcm9tKSk7CiAgcmV0dXJuIG91dDsKfQoKLy8gTGFzdCBgbWFya2AgZm9sbG93ZWQgYnkgYSBzcGFjZSBpbnNpZGUgdGhlIHdpbmRvdywgb3IgLTEuCmZ1bmN0aW9uIGxhc3RCcmVhayh3aW4sIG1hcmspIHsKICBjb25zdCBhdCA9IHdpbi5sYXN0SW5kZXhPZihtYXJrICsgJyAnKTsKICByZXR1cm4gYXQgPiAxMDAgPyBhdCArIDEgOiAtMTsKfQoKZnVuY3Rpb24gY2FwKHMpIHsKICBjb25zdCBvdXQgPSBbXTsKICBsZXQgZnJvbSA9IDA7CiAgd2hpbGUgKHMubGVuZ3RoIC0gZnJvbSA+IE1BWCkgewogICAgY29uc3Qgd2luID0gcy5zbGljZShmcm9tLCBmcm9tICsgTUFYICsgMSk7CiAgICBsZXQgbiA9IGxhc3RCcmVhayh3aW4sICc7Jyk7CiAgICBpZiAobiA8IDApIG4gPSBsYXN0QnJlYWsod2luLCAnLCcpOwogICAgaWYgKG4gPCAwKSBuID0gd2luLmxhc3RJbmRleE9mKCcgJyk7CiAgICBpZiAobiA8PSAwKSBuID0gTUFYOwogICAgb3V0LnB1c2god2luLnNsaWNlKDAsIG4pLnRyaW0oKSk7CiAgICBmcm9tICs9IG47CiAgICB3aGlsZSAoc1tmcm9tXSA9PT0gJyAnKSBmcm9tKys7CiAgfQogIGlmIChmcm9tIDwgcy5sZW5ndGgpIG91dC5wdXNoKHMuc2xpY2UoZnJvbSkpOwogIHJldHVybiBvdXQ7Cn0KCmZ1bmN0aW9uIHdvcnRoS2VlcGluZyhzKSB7CiAgaWYgKC9bMC05XS8udGVzdChzKSkgcmV0dXJuIHRydWU7CiAgbGV0IG4gPSAwOwogIGZvciAoY29uc3QgdyBvZiBzLnNwbGl0KCcgJykpIHsKICAgIGlmICh3LnRvTG93ZXJDYXNlKCkgIT09IHcudG9VcHBlckNhc2UoKSAmJiArK24gPj0gMykgcmV0dXJuIHRydWU7CiAgfQogIHJldHVybiBmYWxzZTsKfQoKZnVuY3Rpb24gc3BsaXRTZW50ZW5jZXMocGFnZXMpIHsKICBjb25zdCBvdXQgPSBbXTsKICBjb25zdCBzZWVuID0gbmV3IFNldCgpOwogIGxldCBibG9jayA9IC0xOwogIGZvciAoY29uc3QgcGFnZSBvZiBwYWdlcyB8fCBbXSkgewogICAgZm9yIChjb25zdCBiIG9mIChwYWdlICYmIHBhZ2UuYmxvY2tzKSB8fCBbXSkgewogICAgICBibG9jaysrOwogICAgICBmb3IgKGNvbnN0IHBhcnQgb2YgU3RyaW5nKGIudGV4dCB8fCAnJykuc3BsaXQoQlVMTEVUUykpIHsKICAgICAgICBjb25zdCBmbGF0ID0gcGFydC5yZXBsYWNlKC9ccysvZywgJyAnKS50cmltKCkucmVwbGFjZSgvXlstKlx1MjAxM1x1MDBiN10gLywgJycpOwogICAgICAgIGZvciAoY29uc3Qgd2hvbGUgb2YgY3V0KGZsYXQpKSB7CiAgICAgICAgICAvLyBDb21wYXJlIHdob2xlIHNlbnRlbmNlcywgc28gcmVwZWF0ZWQgY2xhdXNlcyBpbnNpZGUgb25lIGxvbmcgc2VudGVuY2Ugc3Vydml2ZS4KICAgICAgICAgIGNvbnN0IGtleSA9IHdob2xlLnRyaW0oKTsKICAgICAgICAgIGlmIChzZWVuLmhhcyhrZXkpKSBjb250aW51ZTsKICAgICAgICAgIHNlZW4uYWRkKGtleSk7CiAgICAgICAgICBmb3IgKGNvbnN0IHBpZWNlIG9mIGNhcChrZXkpKSB7CiAgICAgICAgICAgIGNvbnN0IHRleHQgPSBwaWVjZS50cmltKCk7CiAgICAgICAgICAgIGlmICghdGV4dCB8fCAhd29ydGhLZWVwaW5nKHRleHQpKSBjb250aW51ZTsKICAgICAgICAgICAgb3V0LnB1c2goeyBpOiBvdXQubGVuZ3RoLCB0ZXh0LCBub3JtOiBub3JtKHRleHQpLCB1cmw6IHBhZ2UudXJsIHx8ICcnLCBoZWFkaW5nOiBiLmhlYWRpbmcgfHwgJycsIGJsb2NrIH0pOwogICAgICAgICAgfQogICAgICAgIH0KICAgICAgfQogICAgfQogIH0KICByZXR1cm4gb3V0Owp9Cgpjb25zdCBCVUxMRVRfTElORSA9IC9eKD86Wy0qXHUyMDEzXHUyMDIyXHUyNWNmXHUyNWFhXHUyNWU2XHUyMDIzXHUwMGI3XXxbMC05XXsxLDN9Wy4pXSlccy87CgpmdW5jdGlvbiBsb29rc0xpa2VIZWFkaW5nKGxpbmUpIHsKICByZXR1cm4gbGluZS5sZW5ndGggPD0gNzAgJiYgIUJVTExFVF9MSU5FLnRlc3QobGluZSkgJiYgIS9bLiE/XHUyMDI2OyxdWyInKVxdXHUyMDFkXHUyMDE5XXswLDN9JC8udGVzdChsaW5lKSAmJgogICAgbGluZS5zcGxpdCgvXHMrLykubGVuZ3RoIDw9IDkgJiYgIWlzTG93ZXIobGluZVswXSk7Cn0KCmZ1bmN0aW9uIHRleHRUb1BhZ2UodGV4dCwgdXJsID0gJycpIHsKICBjb25zdCBsaW5lcyA9IFN0cmluZyh0ZXh0IHx8ICcnKS5zcGxpdCgvXHJcbnxccnxcbnxcdTIwMjh8XHUyMDI5LykubWFwKChsKSA9PiBsLnRyaW0oKSkuZmlsdGVyKEJvb2xlYW4pOwogIGNvbnN0IGJsb2NrcyA9IFtdOwogIGxldCBoZWFkaW5nID0gJyc7CiAgbGV0IHRpdGxlID0gJyc7CiAgbGluZXMuZm9yRWFjaCgobGluZSwgbikgPT4gewogICAgY29uc3QgbmV4dCA9IGxpbmVzW24gKyAxXTsKICAgIC8vIEEgcnVuIG9mIHNob3J0IGxpbmVzIGlzIGEgbGlzdCwgc28gYSBoZWFkaW5nIG5lZWRzIHJlYWwgdGV4dCByaWdodCBhZnRlciBpdC4KICAgIGlmIChuZXh0ICYmIGxvb2tzTGlrZUhlYWRpbmcobGluZSkgJiYgIWxvb2tzTGlrZUhlYWRpbmcobmV4dCkpIHsKICAgICAgaGVhZGluZyA9IGxpbmUucmVwbGFjZSgvOiQvLCAnJyk7CiAgICAgIGlmICghdGl0bGUpIHRpdGxlID0gaGVhZGluZzsKICAgICAgcmV0dXJuOwogICAgfQogICAgYmxvY2tzLnB1c2goeyB0ZXh0OiBsaW5lLCBoZWFkaW5nLCB0YWc6IEJVTExFVF9MSU5FLnRlc3QobGluZSkgPyAnbGknIDogJ3AnIH0pOwogIH0pOwogIHJldHVybiB7IHVybCwgdGl0bGUsIGJsb2NrcyB9Owp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgc3BsaXRTZW50ZW5jZXMsIHRleHRUb1BhZ2UgfTsKCn0sCidjb3JlL25vcm1hbGl6ZS5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwoKLy8gQWNjZW50cyBhcmUga2VwdDogU3BhbmlzaCB3b3JkcyBjaGFuZ2UgbWVhbmluZyB3aXRob3V0IHRoZW0uCmZ1bmN0aW9uIG5vcm0odGV4dCkgewogIHJldHVybiBTdHJpbmcodGV4dCA9PSBudWxsID8gJycgOiB0ZXh0KQogICAgLnJlcGxhY2UoL1tcdTAwQURcdTIwMEItXHUyMDBEXHUyMDYwXHVGRUZGXS9nLCAnJykgLy8gaW52aXNpYmxlIG1hcmtzIHNpdCBpbnNpZGUgd29yZHMKICAgIC50b0xvd2VyQ2FzZSgpCiAgICAubm9ybWFsaXplKCdORkMnKQogICAgLnJlcGxhY2UoL1tcdTIwMThcdTIwMTlcdTIwMUFcdTIwMUJcdTIwMzJcdTAyQkNcdUZGMDddL2csICInIikKICAgIC5yZXBsYWNlKC9bXHUyMDFDXHUyMDFEXHUyMDFFXHUyMDFGXHUyMDMzXHUwMEFCXHUwMEJCXHVGRjAyXS9nLCAnIicpCiAgICAucmVwbGFjZSgvW1x1MjAxMC1cdTIwMTVcdTIyMTJcdTJFM0FcdTJFM0JcdUZFNThcdUZFNjNcdUZGMERdL2csICctJykKICAgIC5yZXBsYWNlKC9ccysvZywgJyAnKSAvLyBccyBjb3ZlcnMgbm9uLWJyZWFraW5nIHNwYWNlcwogICAgLnRyaW0oKTsKfQoKLy8gSHlwaGVuYXRlZCBhbmQgYXBvc3Ryb3BoZSB3b3JkcyBzdGF5IHdob2xlICgibWVtYmVyLWxlZCIpLgpmdW5jdGlvbiB3b3Jkcyh0ZXh0KSB7CiAgcmV0dXJuIG5vcm0odGV4dCkubWF0Y2goL1tccHtMfVxwe059XSsoPzpbJy1dW1xwe0x9XHB7Tn1dKykqL2d1KSB8fCBbXTsKfQoKY29uc3QgbGlzdCA9IChzKSA9PiBuZXcgU2V0KHMuc3BsaXQoJyAnKSk7CgovLyBMb29rIGxpa2UgcGx1cmFscyBvciB2ZXJiIGZvcm1zIGJ1dCBhcmUgbm90LCBvciB3b3VsZCBjb2xsaWRlIHdpdGggYW5vdGhlciB3b3JkLgpjb25zdCBLRUVQID0gbGlzdCgnbmV3cyBzZXJpZXMgc3BlY2llcyBhbHdheXMgcGVyaGFwcyBpdHMgdGhpcyBpcyBhcyB3YXMgaGFzIGhpcyBnYXMgYnVzIHllcyAnICsKICAndGV4YXMgZG9lcyB0aGluZyBkdXJpbmcgbW9ybmluZyBldmVuaW5nIG5vdGhpbmcgc29tZXRoaW5nIGFueXRoaW5nIGV2ZXJ5dGhpbmcgY2VpbGluZyAnICsKICAnc2libGluZyBwdWRkaW5nIHNoaWxsaW5nIGh1bmRyZWQgc2FjcmVkIG5ha2VkIHdpY2tlZCBlbWJlZCcpOwoKY29uc3QgSVJSRUdVTEFSID0gbmV3IE1hcChPYmplY3QuZW50cmllcyh7CiAgLy8gInVuaXQiIG11c3Qgc3RheSBhcGFydCBmcm9tICJ1bml0ZSIKICB1bml0ZWQ6ICd1bml0ZScsIHVuaXRpbmc6ICd1bml0ZScsCiAgYWdyZWVkOiAnYWdyZWUnLCBhZ3JlZWluZzogJ2FncmVlJywgZnJlZWQ6ICdmcmVlJywgZ29lczogJ2dvJywKICBjb250cm9sbGVkOiAnY29udHJvbCcsIGNvbnRyb2xsaW5nOiAnY29udHJvbCcsCiAgYnVzZXM6ICdidXMnLCBzdGF0dXNlczogJ3N0YXR1cycsIGNhbXB1c2VzOiAnY2FtcHVzJywgbW92aWVzOiAnbW92aWUnLAogIGFjaGVzOiAnYWNoZScsIGhlYWRhY2hlczogJ2hlYWRhY2hlJywgY2FjaGVzOiAnY2FjaGUnLCBuaWNoZXM6ICduaWNoZScsCiAgY2hhbmdlZDogJ2NoYW5nZScsIGNoYW5naW5nOiAnY2hhbmdlJywgYXJyYW5nZWQ6ICdhcnJhbmdlJywgYXJyYW5naW5nOiAnYXJyYW5nZScsCiAgZXhjaGFuZ2VkOiAnZXhjaGFuZ2UnLCBjaGFsbGVuZ2VkOiAnY2hhbGxlbmdlJywgY2hhbGxlbmdpbmc6ICdjaGFsbGVuZ2UnLAogIGNyZWF0ZWQ6ICdjcmVhdGUnLCBjcmVhdGluZzogJ2NyZWF0ZScsIGNvbXBsZXRlZDogJ2NvbXBsZXRlJywgY29tcGxldGluZzogJ2NvbXBsZXRlJywKICBjb21wZXRlZDogJ2NvbXBldGUnLCBjb21wZXRpbmc6ICdjb21wZXRlJywgcmVzdG9yZWQ6ICdyZXN0b3JlJywgcmVzdG9yaW5nOiAncmVzdG9yZScsCiAgZXhwbG9yZWQ6ICdleHBsb3JlJywgZXhwbG9yaW5nOiAnZXhwbG9yZScsIGlnbm9yZWQ6ICdpZ25vcmUnLCBpZ25vcmluZzogJ2lnbm9yZScsCiAgY29tcGFyZWQ6ICdjb21wYXJlJywgY29tcGFyaW5nOiAnY29tcGFyZScsIGRlY2xhcmVkOiAnZGVjbGFyZScsIGRlY2xhcmluZzogJ2RlY2xhcmUnLAogIHByZXBhcmVkOiAncHJlcGFyZScsIHByZXBhcmluZzogJ3ByZXBhcmUnLCBjb21iYXRlZDogJ2NvbWJhdCcsIGNvbWJhdGluZzogJ2NvbWJhdCcKfSkpOwoKLy8gIi1lciIgaXMgb25seSBhIHN1ZmZpeCBvbiBrbm93biB2ZXJiczsgIm1lbWJlciIsICJjb3JuZXIiIGFuZCAibWF0dGVyIiBhcmUgbm90Lgpjb25zdCBBR0VOVFMgPSBsaXN0KCd3b3JrIGxlYWQgZm91bmQgb3duIGZhcm0gcmVudCBidWlsZCBmdW5kIHN1cHBvcnQgaGVscCB0ZWFjaCBjbGVhbiAnICsKICAnZW1wbG95IGxlbmQgYm9ycm93IG9yZ2FuaXplIHZvdGUgZHJpdmUgcHJvdmlkZSBhZHZvY2F0ZSBtYW5hZ2Ugc2VydmUgcHJvZHVjZScpOwoKLy8gRGVjaWRlcyB3aGV0aGVyIGEgc3RyaXBwZWQgdmVyYiBsb3N0IGEgZmluYWwgImUiLgpjb25zdCBORUVEU19FID0gbmV3IFJlZ0V4cChbCiAgJ15bXmFlaW91XSpbYWVpb3VdW15hZWlvdXd4eV0kJywgLy8gdm90LCBtYWssIHVzCiAgJyg/Oml6fHZ8Y3xhZ3xyZ3xkZ3xibHx0bHxhaXN8YXVzfG91c3xlYXN8b3MpJCcsCiAgJ1teYWVpb3VdKD86YXR8dXR8aWR8dXJ8aXIpJCcsCiAgJyg/OlteYWVpb3VddXxsdSkoPzphdHxkKSQnLCAvLyBldmFsdWF0LCBpbmNsdWQKICAnW15hZWlvdV11JCcsIC8vIGlzc3UsIGNvbnRpbnUKICAnXi57Myx9W15hZWlvdV1pbiQnLAogICdeLns0LH1pcyQnIC8vIG9yZ2FuaXMoaW5nKQpdLmpvaW4oJ3wnKSk7CgpmdW5jdGlvbiByZXBhaXIoYmFzZSkgewogIC8vIFNob3J0IHdvcmRzIHN1Y2ggYXMgImFkZCIgYW5kICJlZ2ciIGtlZXAgYm90aCBsZXR0ZXJzLgogIGlmIChiYXNlLmxlbmd0aCA+PSA0ICYmIC8oW2JkZ21ucHJ0XSlcMSQvLnRlc3QoYmFzZSkpIHJldHVybiBiYXNlLnNsaWNlKDAsIC0xKTsKICByZXR1cm4gTkVFRFNfRS50ZXN0KGJhc2UpID8gYmFzZSArICdlJyA6IGJhc2U7Cn0KCmZ1bmN0aW9uIHNpbmd1bGFyKHcpIHsKICBpZiAody5sZW5ndGggPCA0KSByZXR1cm4gdzsKICBpZiAody5sZW5ndGggPiA0ICYmIHcuZW5kc1dpdGgoJ2llcycpKSByZXR1cm4gdy5zbGljZSgwLCAtMykgKyAneSc7CiAgaWYgKC8oPzpzc2VzfGNoZXN8c2hlc3x4ZXN8enplcykkLy50ZXN0KHcpKSByZXR1cm4gdy5zbGljZSgwLCAtMik7CiAgcmV0dXJuIC9bXnNpdV1zJC8udGVzdCh3KSA/IHcuc2xpY2UoMCwgLTEpIDogdzsKfQoKLy8gQnJpdGlzaCAiLWlzZSIgam9pbnMgIi1pemUiOyB0aGUgbGVuZ3RoIGZsb29yIGxlYXZlcyAicmFpc2UiIGFuZCAicmlzZSIgYWxvbmUuCmNvbnN0IGFtZXJpY2FuID0gKHcpID0+IHcucmVwbGFjZSgvXiguezQsfSlpc2UkLywgJyQxaXplJyk7CgpmdW5jdGlvbiBzdGVtKHdvcmQpIHsKICBsZXQgdyA9IG5vcm0od29yZCkucmVwbGFjZSgvJ3M/JC8sICcnKTsKICBpZiAoIS9eW2Etel0rJC8udGVzdCh3KSB8fCBLRUVQLmhhcyh3KSkgcmV0dXJuIHc7CiAgaWYgKElSUkVHVUxBUi5oYXModykpIHJldHVybiBJUlJFR1VMQVIuZ2V0KHcpOwogIHcgPSBzaW5ndWxhcih3KTsKICBpZiAoS0VFUC5oYXModykpIHJldHVybiB3OwogIGlmIChJUlJFR1VMQVIuaGFzKHcpKSByZXR1cm4gSVJSRUdVTEFSLmdldCh3KTsKCiAgY29uc3QgdmVyYiA9IC9eKC4qW2FlaW91eV0uKj8pKGluZ3xlZCkkLy5leGVjKHcpOwogIGlmICh2ZXJiICYmIHZlcmJbMV0ubGVuZ3RoID49IDIgJiYgIXcuZW5kc1dpdGgoJ2VlZCcpKSByZXR1cm4gYW1lcmljYW4ocmVwYWlyKHZlcmJbMV0pKTsKCiAgaWYgKHcuZW5kc1dpdGgoJ2VyJykpIHsKICAgIGNvbnN0IGJhc2UgPSBhbWVyaWNhbihyZXBhaXIody5zbGljZSgwLCAtMikpKTsKICAgIGlmIChBR0VOVFMuaGFzKGJhc2UpIHx8IC8uezQsfWl6ZSQvLnRlc3QoYmFzZSkpIHJldHVybiBiYXNlOwogIH0KICByZXR1cm4gYW1lcmljYW4odyk7Cn0KCm1vZHVsZS5leHBvcnRzID0geyBub3JtLCB3b3Jkcywgc3RlbSB9OwoKfSwKJ2NvcmUvcHJvZmlsZS5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwovLyBXaG8gdGhlIGdyb3VwIHNheXMgaXQgaXMuIEZpeGVkIHJ1bGVzIG9ubHk7IGJsYW5rIGlzIGJldHRlciB0aGFuIGEgd3JvbmcgZ3Vlc3MuCgpjb25zdCBNQVhfQUJPVVQgPSAyNTk7Cgpjb25zdCBsb3cgPSAocykgPT4gU3RyaW5nKHMgfHwgJycpLnRvTG93ZXJDYXNlKCkKICAucmVwbGFjZSgvW1x1MjAxOFx1MjAxOV0vZywgIiciKS5yZXBsYWNlKC9bXHUyMDFjXHUyMDFkXS9nLCAnIicpCiAgLnJlcGxhY2UoL1tcdTIwMTAtXHUyMDE1XS9nLCAnLScpLnJlcGxhY2UoL1xzKy9nLCAnICcpLnRyaW0oKTsKY29uc3QgZXNjID0gKHMpID0+IHMucmVwbGFjZSgvWy4qKz9eJHt9KCl8W1xdXFxdL2csICdcXCQmJyk7Cgpjb25zdCBBU0sgPSAvXGIoZG9uYXRlfGRvbmF0aW5nfGRvbmF0aW9uIHRvZGF5fGdpdmUgdG9kYXl8bWFrZSBhIGdpZnR8Y2hpcCBpbnxzdXBwb3J0IHVzfHNpZ24gdXB8c3Vic2NyaWJlfGNsaWNrfHJlYWQgbW9yZXxsZWFybiBtb3JlfGpvaW4gdXN8cnN2cHxyZWdpc3RlciAobm93fHRvZGF5fGhlcmUpfHRpY2tldHM/fHRheFstIF1kZWR1Y3RpYmxlfHlvdXIgKGdpZnR8c3VwcG9ydHxjb250cmlidXRpb258ZG9uYXRpb24pKVxiLzsKY29uc3QgRVZFTlQgPSAvXGIoam9pbiB1c3xyc3ZwfGRvb3JzIG9wZW58c2F2ZSB0aGUgZGF0ZXx3aWxsIGJlIGhlbGR8dGhpcyAobW9ufHR1ZXN8d2VkbmVzfHRodXJzfGZyaXxzYXR1cnxzdW4pZGF5fFxkezEsMn0oOlxkXGQpPyA/W2FwXVwuP21cYikvOwpjb25zdCBRVU9URSA9IC9eWyInXXwiW14iXXsyNSx9InxcYihzYWlkfHNheXMpXGJbXi4hP117MCw0MH0kfF4oaXxteSlcYi87CmNvbnN0IFZPSUNFUyA9IC9cYih0ZXN0aW1vbmlhbHM/fHN0b3JpZXN8c3Rvcnl8d2hhdCAocGVvcGxlfG1lbWJlcnN8dGhleSkgKHNheXxhcmUgc2F5aW5nKXxxdW90ZXM/fGV2ZW50cz98Y2FsZW5kYXJ8bmV3c3xwcmVzcylcYi87Cgpjb25zdCBxdW90ZWQgPSAocywgbikgPT4gUVVPVEUudGVzdChuKSB8fCAhIShzLmJsb2NrICYmIHMuYmxvY2sudGFnID09PSAnYmxvY2txdW90ZScpIHx8CiAgVk9JQ0VTLnRlc3QobG93KHMuaGVhZGluZykpOwoKZnVuY3Rpb24gbmFtZVBhdHRlcm4obmFtZSkgewogIGNvbnN0IGJhc2UgPSBsb3cobmFtZSkucmVwbGFjZSgvXnRoZSAvLCAnJykucmVwbGFjZSgvLD8gKGluY3xsbGN8aW5jb3Jwb3JhdGVkKVwuPyQvLCAnJykudHJpbSgpOwogIHJldHVybiBiYXNlID8gJyg/OnRoZSApPycgKyBlc2MoYmFzZSkgKyAnKD86LD8gaW5jXFwuPyk/KD86IFxcKFthLXomXXsyLDEwfVxcKSk/JyA6ICcoPyEpJzsKfQoKZnVuY3Rpb24gYWJvdXQobGlzdCwgbmFtZSkgewogIGNvbnN0IHdobyA9IG5hbWVQYXR0ZXJuKG5hbWUpOwogIGNvbnN0IHRpZXJzID0gWwogICAgbmV3IFJlZ0V4cCgnXig/Oig/OmZvdW5kZWR8ZXN0YWJsaXNoZWQpIGluIFxcZHs0fSwgKT8nICsgd2hvICsgJyg/OiwgW14sLl17MCw2MH0sKT8gaXMgYW4/ICcpLAogICAgL14od2UgYXJlfHdlJ3JlKSBhbj8gLywKICAgIC9eb3VyIG1pc3Npb24gaXMgdG8gLywKICBdOwogIC8vICJpcyBhIHNwb25zb3Igb2YiIG9yICJ3ZSBhcmUgYSBsaXR0bGUgYmVoaW5kIiBkbyBub3QgZGVzY3JpYmUgdGhlIGdyb3VwCiAgY29uc3Qgd2VhayA9IC9cYihpc3xhcmV8d2UncmUpIGFuPyAocHJvdWQgKT8obGl0dGxlfGxvdHxiaXR8ZmV3fGNvdXBsZXxzcG9uc29yfHBhcnRuZXJ8bWVtYmVyIG9mfHJlY2lwaWVudHxmaW5hbGlzdHxncmVhdCAodGltZXx3YXl8ZGF5fHBsYWNlKSlcYi87CiAgbGV0IGJlc3QgPSBudWxsOwogIGxpc3QuZm9yRWFjaCgocywgcG9zKSA9PiB7CiAgICBjb25zdCB0ZXh0ID0gU3RyaW5nKHMudGV4dCB8fCAnJykudHJpbSgpOwogICAgY29uc3QgbiA9IGxvdyh0ZXh0KTsKICAgIGlmICh0ZXh0Lmxlbmd0aCA+IE1BWF9BQk9VVCB8fCBuLnNwbGl0KCcgJykubGVuZ3RoIDwgNikgcmV0dXJuOwogICAgaWYgKC9bIT9dJC8udGVzdCh0ZXh0KSB8fCBBU0sudGVzdChuKSB8fCBFVkVOVC50ZXN0KG4pIHx8IHF1b3RlZChzLCBuKSB8fCB3ZWFrLnRlc3QobikpIHJldHVybjsKICAgIGNvbnN0IHRpZXIgPSB0aWVycy5maW5kSW5kZXgoKHJlKSA9PiByZS50ZXN0KG4pKTsKICAgIGlmICh0aWVyIDwgMCkgcmV0dXJuOwogICAgLy8gdGF4IHN0YXR1cyBhbG9uZSBzYXlzIG5vdGhpbmcgYWJvdXQgd2hhdCB0aGV5IGRvCiAgICBpZiAoLzUwMSA/XCg/Y1wpPyA/XCg/XGRcKT8vLnRlc3QobikgJiYgbi5zcGxpdCgnICcpLmxlbmd0aCA8IDEyKSByZXR1cm47CiAgICBjb25zdCBvbkFib3V0ID0gL2Fib3V0fG1pc3Npb258d2hvIHdlIGFyZS8udGVzdChsb3cocy51cmwpICsgJyAnICsgbG93KHMuaGVhZGluZykpID8gMCA6IDE7CiAgICBjb25zdCBrZXkgPSBbdGllciwgb25BYm91dCwgcG9zXTsKICAgIGlmICghYmVzdCB8fCBrZXlbMF0gPCBiZXN0LmtleVswXSB8fCAoa2V5WzBdID09PSBiZXN0LmtleVswXSAmJiBrZXlbMV0gPCBiZXN0LmtleVsxXSkpIGJlc3QgPSB7IGtleSwgdGV4dCB9OwogIH0pOwogIHJldHVybiBiZXN0ID8gYmVzdC50ZXh0IDogJyc7Cn0KCmZ1bmN0aW9uIGZvdW5kZWQobGlzdCwgbmFtZSwgbm93KSB7CiAgY29uc3Qgc2VsZiA9ICcoPzp3ZXxvdXIgKD86b3JnYW5pemF0aW9ufGdyb3VwfHVuaW9ufGNvYWxpdGlvbnxjZW50ZXJ8Y29vcGVyYXRpdmV8Y28tb3ApfCcgKyBuYW1lUGF0dGVybihuYW1lKSArICcpJzsKICBjb25zdCB2ZXJiID0gJyg/OmZvdW5kZWR8ZXN0YWJsaXNoZWR8Zm9ybWVkfGluY29ycG9yYXRlZHxzdGFydGVkKSc7CiAgY29uc3QgcmVzID0gWwogICAgbmV3IFJlZ0V4cCgnXicgKyBzZWxmICsgJyg/OiwgW14sLl17MCw2MH0sKT8gKD86d2FzIHx3ZXJlIHxpcyB8aGFzIGJlZW4gKT8oPzpmaXJzdCB8b3JpZ2luYWxseSB8b2ZmaWNpYWxseSApPycgKyB2ZXJiICsgJyAoPzppbiB8YmFjayBpbiApKFxcZHs0fSlcXGInKSwKICAgIG5ldyBSZWdFeHAoJ14nICsgc2VsZiArICcgKD86d2FzfHdlcmUpICcgKyB2ZXJiICsgJyBieSBbXi5dezAsODB9PyBpbiAoXFxkezR9KVxcYicpLAogICAgbmV3IFJlZ0V4cCgnXicgKyB2ZXJiICsgJyBpbiAoXFxkezR9KSg/OiBieSBbXiwuXXswLDgwfSk/LCAnICsgc2VsZiArICdcXGInKSwKICAgIC9cYig/OnNpbmNlICg/Om91cnxpdHMpIGZvdW5kaW5nIGlufHNpbmNlIHdlIHdlcmUgZm91bmRlZCBpbnx3ZSAoPzpiZWdhbnxzdGFydGVkKSAoPzpvcmdhbml6aW5nICk/aW4pIChcZHs0fSlcYi8sCiAgICBuZXcgUmVnRXhwKCdeJyArIHNlbGYgKyAnICg/OmJlZ2FufHN0YXJ0ZWQpICg/Om9yZ2FuaXppbmcgKT9pbiAoXFxkezR9KVxcYicpLAogIF07CiAgY29uc3Qgc2VlbiA9IG5ldyBNYXAoKTsKICBmb3IgKGNvbnN0IHMgb2YgbGlzdCkgewogICAgY29uc3QgbiA9IGxvdyhzLnRleHQpOwogICAgaWYgKHF1b3RlZChzLCBuKSkgY29udGludWU7CiAgICBmb3IgKGNvbnN0IHJlIG9mIHJlcykgewogICAgICBjb25zdCBtID0gbi5tYXRjaChyZSk7CiAgICAgIGlmICghbSkgY29udGludWU7CiAgICAgIGNvbnN0IHkgPSBOdW1iZXIobVsxXSk7CiAgICAgIGlmICh5ID49IDE3MDAgJiYgeSA8PSBub3cpIHNlZW4uc2V0KHksIChzZWVuLmdldCh5KSB8fCAwKSArIDEpOwogICAgICBicmVhazsKICAgIH0KICB9CiAgY29uc3QgdG9wID0gWy4uLnNlZW5dLnNvcnQoKGEsIGIpID0+IGJbMV0gLSBhWzFdKTsKICBpZiAoIXRvcC5sZW5ndGggfHwgKHRvcFsxXSAmJiB0b3BbMV1bMV0gPT09IHRvcFswXVsxXSkpIHJldHVybiBudWxsOwogIHJldHVybiB0b3BbMF1bMF07Cn0KCmNvbnN0IFNUQVRFUyA9ICgnQWxhYmFtYXxBbGFza2F8QXJpem9uYXxBcmthbnNhc3xDYWxpZm9ybmlhfENvbG9yYWRvfENvbm5lY3RpY3V0fERlbGF3YXJlfEZsb3JpZGF8R2VvcmdpYXxIYXdhaWl8SWRhaG98SWxsaW5vaXN8SW5kaWFuYXxJb3dhfEthbnNhc3xLZW50dWNreXxMb3Vpc2lhbmF8TWFpbmV8TWFyeWxhbmR8TWFzc2FjaHVzZXR0c3xNaWNoaWdhbnxNaW5uZXNvdGF8TWlzc2lzc2lwcGl8TWlzc291cml8TW9udGFuYXxOZWJyYXNrYXxOZXZhZGF8TmV3IEhhbXBzaGlyZXxOZXcgSmVyc2V5fE5ldyBNZXhpY298TmV3IFlvcmt8Tm9ydGggQ2Fyb2xpbmF8Tm9ydGggRGFrb3RhfE9oaW98T2tsYWhvbWF8T3JlZ29ufFBlbm5zeWx2YW5pYXxSaG9kZSBJc2xhbmR8U291dGggQ2Fyb2xpbmF8U291dGggRGFrb3RhfFRlbm5lc3NlZXxUZXhhc3xVdGFofFZlcm1vbnR8VmlyZ2luaWF8V2FzaGluZ3RvbnxXZXN0IFZpcmdpbmlhfFdpc2NvbnNpbnxXeW9taW5nfFB1ZXJ0byBSaWNvJyk7CmNvbnN0IFNUQVRFID0gbmV3IFJlZ0V4cCgnXFxiKD86JyArIFNUQVRFUyArICcpXFxiJyk7CmNvbnN0IEFCQlIgPSAvLCAoPzpBW0tMUlpdfENbQU9UXXxEW0NFXXxGTHxHQXxISXxJW0FETE5dfEtbU1ldfExBfE1bQURFSU5PU1RdfE5bQ0RFSEpNVlldfE9bSEtSXXxQQXxQUnxSSXxTW0NEXXxUW05YXXxVVHxWW0FUXXxXW0FJVlldKVxiLzsKY29uc3QgQVJFQSA9IC9cYihDb3VudHl8Q291bnRpZXN8VmFsbGV5fERlbHRhfFBhcmlzaHxCb3JvdWdofENvYXN0fFJlZ2lvbnxTaWRlfEFwcGFsYWNoaWEpXGIvOwpjb25zdCBDQVAgPSAiKD8hKD86SmFudWFyeXxGZWJydWFyeXxNYXJjaHxBcHJpbHxNYXl8SnVuZXxKdWx5fEF1Z3VzdHxTZXB0ZW1iZXJ8T2N0b2JlcnxOb3ZlbWJlcnxEZWNlbWJlcnxTcGFuaXNofEVuZ2xpc2h8UGFydG5lcnNoaXB8Q29hbGl0aW9ufFNvbGlkYXJpdHkpXFxiKVtBLVpdW0EtWmEteicuLV17MCwzMH0iOwpjb25zdCBXT1JEUyA9IENBUCArICcoPzogKD86b2YgfHRoZSApPycgKyBDQVAgKyAnKXswLDR9JzsKY29uc3QgUExBQ0UgPSBuZXcgUmVnRXhwKCdcXGIoW0JiXWFzZWQgaW58W0xsXW9jYXRlZCBpbnxbSWldbnxbQWFdY3Jvc3N8W1R0XWhyb3VnaG91dHxbU3NdZXJ2KD86ZXxlc3xpbmcpKVxccysoPzp0aGUgKT8oKD86KD86Z3JlYXRlcnxydXJhbHx3ZXN0ZXJufGVhc3Rlcm58bm9ydGhlcm58c291dGhlcm58Y2VudHJhbCkgKT8nICsKICBXT1JEUyArICcoPzogKD86b2Z8aW4pICg/OnRoZSApPycgKyBXT1JEUyArICcpPyg/OiwgKD86JyArIFNUQVRFUyArICd8W0EtWl17Mn1cXGIpKT8pJywgJ2cnKTsKCmZ1bmN0aW9uIHBsYWNlKGxpc3QsIG5hbWUpIHsKICBjb25zdCB3aG8gPSBuYW1lUGF0dGVybihuYW1lKTsKICAvLyB0aGUgc2VudGVuY2UgaGFzIHRvIGJlIHRoZSBncm91cCB0YWxraW5nIGFib3V0IHdoZXJlIGl0IHdvcmtzCiAgY29uc3Qgc2VsZiA9IG5ldyBSZWdFeHAoIl4oPzp3ZVxcYnx3ZSdyZVxcYnxvdXIgKD86bWlzc2lvbnx3b3JrfG1lbWJlcnN8b3JnYW5pemF0aW9ufGdyb3VwKVxcYnxiYXNlZCBpblxcYnxzZXJ2aW5nXFxifCIgKyB3aG8gKyAnXFxiKXxcXGJ3ZSAoPzp3b3JrfG9yZ2FuaXplfHNlcnZlfGFyZSlcXGInKTsKICBjb25zdCB2ZXJiID0gL1xiKHdvcmt8d29ya3N8d29ya2luZ3xvcmdhbml6XHcqfHNlcnYoPzplfGVzfGluZyl8YmFzZWR8bG9jYXRlZHxidWlsZFx3KnxmaWdodFx3KnxpcyBhbj98YXJlIGFuP3x3ZSdyZSBhbj8pXGIvOwogIGNvbnN0IGZvdW5kID0gbmV3IE1hcCgpOwogIGZvciAoY29uc3QgcyBvZiBsaXN0KSB7CiAgICBjb25zdCBuID0gbG93KHMudGV4dCk7CiAgICBpZiAoIXNlbGYudGVzdChuKSB8fCAhdmVyYi50ZXN0KG4pIHx8IHF1b3RlZChzLCBuKSB8fCBBU0sudGVzdChuKSB8fCBFVkVOVC50ZXN0KG4pKSBjb250aW51ZTsKICAgIGlmICgvXGIobm90fG5vIGxvbmdlcnxob3BlIHRvfHBsYW4gdG98d2lsbClcYi8udGVzdChuKSkgY29udGludWU7CiAgICBmb3IgKGNvbnN0IG0gb2YgU3RyaW5nKHMudGV4dCkubWF0Y2hBbGwoUExBQ0UpKSB7CiAgICAgIGNvbnN0IHAgPSBtWzJdLnJlcGxhY2UoL1suJy1dKyQvLCAnJyk7CiAgICAgIGlmICgvVW5pdGVkIFN0YXRlc3xeQW1lcmljYVxiLy50ZXN0KHApKSBjb250aW51ZTsKICAgICAgY29uc3Qgc3VyZSA9IFNUQVRFLnRlc3QocCkgfHwgQUJCUi50ZXN0KHApIHx8IEFSRUEudGVzdChwKSB8fCAvXihiYXNlZHxsb2NhdGVkKSBpbiQvaS50ZXN0KG1bMV0pOwogICAgICBpZiAoc3VyZSkgZm91bmQuc2V0KHAsIChmb3VuZC5nZXQocCkgfHwgMCkgKyAxKTsKICAgIH0KICB9CiAgY29uc3Qgc3RhdGVPZiA9IChwKSA9PiAocC5tYXRjaChTVEFURSkgfHwgWycnXSlbMF07CiAgY29uc3QgdG9wID0gWy4uLmZvdW5kXS5zb3J0KChhLCBiKSA9PiBiWzFdIC0gYVsxXSB8fCAhIXN0YXRlT2YoYlswXSkgLSAhIXN0YXRlT2YoYVswXSkgfHwgYlswXS5sZW5ndGggLSBhWzBdLmxlbmd0aCk7CiAgaWYgKCF0b3AubGVuZ3RoKSByZXR1cm4gJyc7CiAgY29uc3QgW2EsIGJdID0gdG9wOwogIGlmIChiICYmIGFbMV0gPT09IGJbMV0gJiYgc3RhdGVPZihhWzBdKSAmJiBzdGF0ZU9mKGJbMF0pICYmIHN0YXRlT2YoYVswXSkgIT09IHN0YXRlT2YoYlswXSkpIHJldHVybiAnJzsKICByZXR1cm4gYVswXTsKfQoKY29uc3QgSVNTVUVTID0gWwogIFsnaG91c2luZycsIC9cYihob3VzaW5nfHRlbmFudHM/fHJlbnRlcnM/fHJlbnRzP3xldmljdGlvbnM/fGV2aWN0ZWR8bGFuZGxvcmRzP3xob21lbGVzcyhuZXNzKT8pXGIvXSwKICBbJ3dvcmsnLCAvXGIod29ya2Vycz98d2FnZXM/fGxhYm9yfHdvcmtwbGFjZXM/fGpvYnN8dW5lbXBsb3ltZW50fHdhZ2UgdGhlZnQpXGIvXSwKICBbJ2ltbWlncmF0aW9uJywgL1xiKGltbWlncmFudHM/fGltbWlncmF0aW9ufG1pZ3JhbnRzP3xkZXBvcnRhdGlvbnM/fGRlcG9ydGVkfHJlZnVnZWVzP3x1bmRvY3VtZW50ZWR8YXN5bHVtKVxiL10sCiAgWydmb29kJywgL1xiKGZvb2R8aHVuZ2VyfGh1bmdyeXxncm9jZXJpZXN8bWVhbHMpXGIvXSwKICBbJ3NjaG9vbHMnLCAvXGIoc2Nob29scz98c3R1ZGVudHM/fGNsYXNzcm9vbXM/fHB1YmxpYyBlZHVjYXRpb24pXGIvXSwKICBbJ3ByaXNvbnMnLCAvXGIocHJpc29ucz98amFpbHM/fGluY2FyY2VyYXRcd3swLDZ9fHBhcm9sZXxiYWlsfHJlLT9lbnRyeXxkZWNhcmNlcmF0aW9uKVxiL10sCiAgWydoZWFsdGgnLCAvXGIoaGVhbHRoID9jYXJlfGhlYWx0aCAoaW5zdXJhbmNlfGNsaW5pY3M/fGNlbnRlcnM/fHNlcnZpY2VzfGVxdWl0eSl8KG1lbnRhbHxwdWJsaWN8Y29tbXVuaXR5fG1hdGVybmFsKSBoZWFsdGh8bWVkaWNhaWR8bWVkaWNhcmV8Y2xpbmljcz98aG9zcGl0YWxzPylcYi9dLAogIFsnY2xpbWF0ZScsIC9cYihjbGltYXRlfHBvbGx1dGlvbnxwb2xsdXRlcnM/fGVtaXNzaW9uc3xlbnZpcm9ubWVudGFsfGNsZWFuIChlbmVyZ3l8YWlyfHdhdGVyKXxhaXIgcXVhbGl0eSlcYi9dLAogIFsnbGFuZCcsIC9cYihmYXJtbGFuZHxsYW5kIHRydXN0cz98bGFuZCAocmlnaHRzfGJhY2t8dXNlfGFjY2Vzc3xvd25lcnNoaXB8bG9zcyl8c3RvbGVuIGxhbmQpXGIvXSwKICBbJ3NhZmV0eScsIC9cYihwdWJsaWMgc2FmZXR5fGNvbW11bml0eSBzYWZldHl8Z3VuIHZpb2xlbmNlfHZpb2xlbmNlIHByZXZlbnRpb258cG9saWNlfHBvbGljaW5nKVxiL10sCiAgWyd2b3RpbmcnLCAvXGIodm90ZXJzP3x2b3RpbmcgcmlnaHRzfHJlZ2lzdGVyKGVkKT8gdG8gdm90ZXxnZXQgb3V0IHRoZSB2b3RlfGJhbGxvdCAobWVhc3VyZXM/fGluaXRpYXRpdmVzP3xib3gpfChsb2NhbHxzdGF0ZXxmYWlyKSBlbGVjdGlvbnMpXGIvXSwKICBbJ2Rpc2FiaWxpdHknLCAvXGIoZGlzYWJpbGl0eXxkaXNhYmlsaXRpZXN8ZGlzYWJsZWQgKHBlb3BsZXxwZXJzb258cmVzaWRlbnRzP3x3b3JrZXJzP3xtZW1iZXJzP3xhZHVsdHN8Y2hpbGRyZW4pKVxiL10sCl07CgpmdW5jdGlvbiBpc3N1ZXMobGlzdCkgewogIGNvbnN0IHNlZW4gPSBuZXcgU2V0KCk7CiAgY29uc3QgY291bnQgPSBuZXcgTWFwKCk7CiAgZm9yIChjb25zdCBzIG9mIGxpc3QpIHsKICAgIGNvbnN0IG4gPSBsb3cocy50ZXh0KTsKICAgIC8vIHJlcGVhdGVkIGZvb3RlcnMgY291bnQgb25jZTsgYXNrcyBhbmQgZXZlbnQgbm90aWNlcyBkbyBub3QgZGVzY3JpYmUgdGhlIHdvcmsKICAgIGlmIChzZWVuLmhhcyhuKSB8fCBBU0sudGVzdChuKSB8fCBFVkVOVC50ZXN0KG4pIHx8IHF1b3RlZChzLCBuKSkgY29udGludWU7CiAgICBzZWVuLmFkZChuKTsKICAgIGlmICgvXGIod2UgKGRvIG5vdHxkb24ndCl8bm90IGEgfGZvb2QgKGFuZCBkcmlua3M/ICk/KGlzIHx3aWxsIGJlICk/KHByb3ZpZGVkfHNlcnZlZCkpXGIvLnRlc3QobikpIGNvbnRpbnVlOwogICAgZm9yIChjb25zdCBbY29kZSwgcmVdIG9mIElTU1VFUykgaWYgKHJlLnRlc3QobikpIGNvdW50LnNldChjb2RlLCAoY291bnQuZ2V0KGNvZGUpIHx8IDApICsgMSk7CiAgfQogIHJldHVybiBJU1NVRVMubWFwKChbY10pID0+IGMpLmZpbHRlcigoYykgPT4gY291bnQuZ2V0KGMpID49IDIpCiAgICAuc29ydCgoYSwgYikgPT4gY291bnQuZ2V0KGIpIC0gY291bnQuZ2V0KGEpKS5zbGljZSgwLCAzKTsKfQoKZnVuY3Rpb24gcHJvZmlsZShzZW50ZW5jZXMsIGN0eCkgewogIGNvbnN0IGxpc3QgPSBzZW50ZW5jZXMgfHwgW107CiAgY29uc3QgbmFtZSA9IChjdHggJiYgY3R4Lm5hbWUpIHx8ICcnOwogIHJldHVybiB7CiAgICBhYm91dDogYWJvdXQobGlzdCwgbmFtZSksCiAgICBmb3VuZGVkOiBmb3VuZGVkKGxpc3QsIG5hbWUsIChjdHggJiYgY3R4LnllYXIpIHx8IDApLAogICAgcGxhY2U6IHBsYWNlKGxpc3QsIG5hbWUpLAogICAgaXNzdWVzOiBpc3N1ZXMobGlzdCksCiAgfTsKfQoKbW9kdWxlLmV4cG9ydHMgPSB7IHByb2ZpbGUgfTsKCn0sCidjb3JlL3Njb3JlLmpzJzpmdW5jdGlvbihtb2R1bGUsZXhwb3J0cyxyZXF1aXJlKXsndXNlIHN0cmljdCc7Cgpjb25zdCB7IHBpY2tFdmlkZW5jZSB9ID0gcmVxdWlyZSgnY29yZS9yYW5rLmpzJyk7CmNvbnN0IHsgd2h5LCBjYXZlYXQgfSA9IHJlcXVpcmUoJ2NvcmUvZXhwbGFpbi5qcycpOwoKLy8gUlVMRVMgKGEgc2lnbmFsIGlzICJzdHJvbmciIGF0IHN0cmVuZ3RoIDIgb3IgbW9yZSkKLy8gZGltICB8IENsZWFyICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIHwgUGFydGx5ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgfCBvdGhlcndpc2UKLy8gcm9vdCB8IHN0cm9uZyBvcmdhbml6aW5nIEFORCBzdHJvbmcgd2luLCAgICAgIHwgb25lIHN0cm9uZyBzaWRlLCBvciBwb3NpdGl2ZSByb290ICAgfCBEb24ndCBrbm93IHlldAovLyAgICAgIHwgZnJvbSBkaWZmZXJlbnQgc2VudGVuY2VzICAgICAgICAgICAgICAgfCBzdHJlbmd0aHMgYWRkaW5nIHVwIHRvIDIrICAgICAgICAgICB8Ci8vIGxlYWQgfCBzdHJvbmcgbGVhZGVyc2hpcCBBTkQgc3Ryb25nIHZvdGUsICAgICB8IG9uZSBzdHJvbmcgc2lkZSAgICAgICAgICAgICAgICAgICAgIHwgRG9uJ3Qga25vdyB5ZXQKLy8gICAgICB8IG9yIHR3byBkaWZmZXJlbnQgc3RyZW5ndGggMyBraW5kcyAgICAgIHwgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgfAovLyBmdW5kIHwgcmV2ZW51ZSB1bmRlciA1MDBrICAgICAgICAgICAgICAgICAgICAgfCByZXZlbnVlIHVuZGVyIDJNICAgICAgICAgICAgICAgICAgICB8IFByb2JhYmx5IG5vdAovLyBmdW5kIHwgKG5vIHJldmVudWU6IG5ldmVyIENsZWFyKSAgICAgICAgICAgICAgfCBzdHJvbmcgYmFycmllciBvciBtZW1iZXIgZHVlcyAgICAgICB8IERvbid0IGtub3cgeWV0Ci8vIEEgc3Ryb25nIGJhcnJpZXIgbW92ZXMgUHJvYmFibHkgbm90IHVwIHRvIFBhcnRseSwgbmV2ZXIgZnVydGhlci4KLy8gTmVnYXRpdmUgc2lnbmFscyBuZXZlciBsb3dlciBhIHN0YXR1czsgdGhleSBvbmx5IHJlYWNoIHRoZSB3b3JkaW5nIGFuZCBjYXZlYXQuCgpjb25zdCBUSFJFU0hPTERTID0gT2JqZWN0LmZyZWV6ZSh7CiAgU1RST05HOiAyLAogIFRPUDogMywKICBXRUFLX1RPVEFMOiAyLAogIFRPUF9LSU5EUzogMiwKICBSRVZFTlVFX0NMRUFSX1VOREVSOiA1MDAwMDAsCiAgUkVWRU5VRV9QQVJUTFlfVU5ERVI6IDIwMDAwMDAsCiAgTUFYX0VWSURFTkNFOiAzLAp9KTsKCmNvbnN0IENPREVTID0gT2JqZWN0LmZyZWV6ZSh7CiAgb3JnYW5pemluZzogWydvcmdhbml6aW5nJywgJ2Jhc2UtYnVpbGRpbmcnLCAnbWVtYmVyLWFjdGlvbiddLAogIHdpbjogWyd3aW4tbGF3JywgJ3dpbi1jb250cmFjdCcsICd3aW4tY2FtcGFpZ24nXSwKICBsZWFkZXJzaGlwOiBbJ2xlZC1ieS1hZmZlY3RlZCcsICdtZW1iZXItbGVkJywgJ2FmZmVjdGVkLW93bmVkJywgJ2xpdmVkLWV4cGVyaWVuY2Utc3RhZmYnLAogICAgJ2xpdmVkLWV4cGVyaWVuY2UtZm91bmRlcicsICdhZmZlY3RlZC1vbi1ib2FyZCddLAogIGdvdmVybmFuY2U6IFsnbGVhZGVycy1lbGVjdGVkJywgJ21lbWJlcnMtdm90ZSddLAogIGJhcnJpZXI6IFsncmVmdXNlcy1mdW5kaW5nJywgJ2xvc3QtZnVuZGluZycsICdjb250cm92ZXJzaWFsLXRvLWZ1bmRlcnMnXSwKICBkdWVzOiBbJ21lbWJlci1kdWVzJ10sCn0pOwoKY29uc3QgQ0xFQVIgPSAnQ2xlYXInOwpjb25zdCBQQVJUTFkgPSAnUGFydGx5JzsKY29uc3QgVU5LTk9XTiA9ICJEb24ndCBrbm93IHlldCI7CmNvbnN0IFVOTElLRUxZID0gJ1Byb2JhYmx5IG5vdCc7Cgpjb25zdCBwb3NpdGl2ZSA9IChsaXN0KSA9PiBsaXN0LmZpbHRlcigocykgPT4gcy5wb2xhcml0eSAhPT0gLTEpOwpjb25zdCBzdHJvbmcgPSAobGlzdCwgY29kZXMpID0+CiAgbGlzdC5maWx0ZXIoKHMpID0+IHMuc3RyZW5ndGggPj0gVEhSRVNIT0xEUy5TVFJPTkcgJiYgY29kZXMuaW5jbHVkZXMocy5jb2RlKSk7CgpmdW5jdGlvbiByb290U3RhdHVzKHNpZ25hbHMpIHsKICBjb25zdCBwb3MgPSBwb3NpdGl2ZShzaWduYWxzKTsKICBjb25zdCBvcmcgPSBzdHJvbmcocG9zLCBDT0RFUy5vcmdhbml6aW5nKTsKICBjb25zdCB3aW4gPSBzdHJvbmcocG9zLCBDT0RFUy53aW4pOwogIC8vIE9uZSBzZW50ZW5jZSBzYXlpbmcgYm90aCBpcyBvbmUgY2xhaW0sIG5vdCB0d28gcGllY2VzIG9mIHN1cHBvcnQuCiAgaWYgKG9yZy5zb21lKChhKSA9PiB3aW4uc29tZSgoYikgPT4gYS5pICE9PSBiLmkpKSkgcmV0dXJuIENMRUFSOwogIGlmIChvcmcubGVuZ3RoIHx8IHdpbi5sZW5ndGgpIHJldHVybiBQQVJUTFk7CiAgLy8gQSByZXBlYXRlZCBkZXRlY3RvciBoaXQgb24gb25lIHNlbnRlbmNlIG11c3Qgbm90IGFkZCB1cC4KICBjb25zdCBiZXN0ID0gbmV3IE1hcCgpOwogIGZvciAoY29uc3QgcyBvZiBwb3MpIHsKICAgIGNvbnN0IGtleSA9IHMuaSArICc6JyArIHMuY29kZTsKICAgIGJlc3Quc2V0KGtleSwgTWF0aC5tYXgoYmVzdC5nZXQoa2V5KSB8fCAwLCBzLnN0cmVuZ3RoKSk7CiAgfQogIGxldCB0b3RhbCA9IDA7CiAgZm9yIChjb25zdCBuIG9mIGJlc3QudmFsdWVzKCkpIHRvdGFsICs9IG47CiAgcmV0dXJuIHRvdGFsID49IFRIUkVTSE9MRFMuV0VBS19UT1RBTCA/IFBBUlRMWSA6IFVOS05PV047Cn0KCmZ1bmN0aW9uIGxlYWRTdGF0dXMoc2lnbmFscykgewogIGNvbnN0IHBvcyA9IHBvc2l0aXZlKHNpZ25hbHMpOwogIGNvbnN0IGxlYWRzID0gc3Ryb25nKHBvcywgQ09ERVMubGVhZGVyc2hpcCkubGVuZ3RoID4gMDsKICBjb25zdCB2b3RlcyA9IHN0cm9uZyhwb3MsIENPREVTLmdvdmVybmFuY2UpLmxlbmd0aCA+IDA7CiAgY29uc3Qga2luZHMgPSBDT0RFUy5sZWFkZXJzaGlwLmNvbmNhdChDT0RFUy5nb3Zlcm5hbmNlKTsKICBjb25zdCB0b3AgPSBuZXcgU2V0KHBvcwogICAgLmZpbHRlcigocykgPT4gcy5zdHJlbmd0aCA+PSBUSFJFU0hPTERTLlRPUCAmJiBraW5kcy5pbmNsdWRlcyhzLmNvZGUpKQogICAgLm1hcCgocykgPT4gcy5jb2RlKSk7CiAgaWYgKChsZWFkcyAmJiB2b3RlcykgfHwgdG9wLnNpemUgPj0gVEhSRVNIT0xEUy5UT1BfS0lORFMpIHJldHVybiBDTEVBUjsKICByZXR1cm4gbGVhZHMgfHwgdm90ZXMgPyBQQVJUTFkgOiBVTktOT1dOOwp9CgpmdW5jdGlvbiBmdW5kU3RhdHVzKHNpZ25hbHMsIHJldmVudWUpIHsKICBjb25zdCBwb3MgPSBwb3NpdGl2ZShzaWduYWxzKTsKICBjb25zdCBiYXJyaWVyID0gc3Ryb25nKHBvcywgQ09ERVMuYmFycmllcikubGVuZ3RoID4gMDsKICBpZiAoIXJldmVudWUpIHJldHVybiBiYXJyaWVyIHx8IHN0cm9uZyhwb3MsIENPREVTLmR1ZXMpLmxlbmd0aCA/IFBBUlRMWSA6IFVOS05PV047CiAgaWYgKHJldmVudWUuYW1vdW50IDwgVEhSRVNIT0xEUy5SRVZFTlVFX0NMRUFSX1VOREVSKSByZXR1cm4gQ0xFQVI7CiAgaWYgKHJldmVudWUuYW1vdW50IDwgVEhSRVNIT0xEUy5SRVZFTlVFX1BBUlRMWV9VTkRFUikgcmV0dXJuIFBBUlRMWTsKICByZXR1cm4gYmFycmllciA/IFBBUlRMWSA6IFVOTElLRUxZOwp9CgovLyBBIGJyb2tlbiBhbW91bnQgaXMgbWlzc2luZyBpbmZvcm1hdGlvbiwgbm90IGEgc21hbGwgb3IgbGFyZ2UgYnVkZ2V0LgpmdW5jdGlvbiB1c2FibGVSZXZlbnVlKHIpIHsKICByZXR1cm4gciAmJiBOdW1iZXIuaXNGaW5pdGUoci5hbW91bnQpICYmIHIuYW1vdW50ID49IDAgPyByIDogbnVsbDsKfQoKZnVuY3Rpb24gZmFjdHNGb3Ioc2lnbmFscywgcmV2ZW51ZSkgewogIGNvbnN0IHllYXJzID0gc2lnbmFscy5tYXAoKHMpID0+IHMueWVhcikuZmlsdGVyKE51bWJlci5pc0Zpbml0ZSk7CiAgcmV0dXJuIHsKICAgIGNvZGVzOiBuZXcgU2V0KHNpZ25hbHMubWFwKChzKSA9PiBzLmNvZGUpKSwKICAgIHJldmVudWUsCiAgICBjb3VudDogc2lnbmFscy5sZW5ndGgsCiAgICBhZ2FpbnN0OiBuZXcgU2V0KHNpZ25hbHMuZmlsdGVyKChzKSA9PiBzLnBvbGFyaXR5ID09PSAtMSkubWFwKChzKSA9PiBzLmNvZGUpKSwKICAgIG5ld2VzdFllYXI6IHllYXJzLmxlbmd0aCA/IE1hdGgubWF4KC4uLnllYXJzKSA6IG51bGwsCiAgfTsKfQoKZnVuY3Rpb24gc2NvcmUoc2lnbmFscywgc2VudGVuY2VzLCBjdHgpIHsKICBjb25zdCByZXZlbnVlID0gdXNhYmxlUmV2ZW51ZShjdHggJiYgY3R4LnJldmVudWUpOwogIHJldHVybiBbJ3Jvb3QnLCAnbGVhZCcsICdmdW5kJ10ubWFwKChkaW0pID0+IHsKICAgIGNvbnN0IG93biA9IChzaWduYWxzIHx8IFtdKS5maWx0ZXIoKHMpID0+IHMuZGltID09PSBkaW0pOwogICAgY29uc3Qgc3RhdHVzID0gZGltID09PSAncm9vdCcgPyByb290U3RhdHVzKG93bikKICAgICAgOiBkaW0gPT09ICdsZWFkJyA/IGxlYWRTdGF0dXMob3duKQogICAgICAgIDogZnVuZFN0YXR1cyhvd24sIHJldmVudWUpOwogICAgY29uc3QgZmFjdHMgPSBmYWN0c0Zvcihvd24sIHJldmVudWUpOwogICAgcmV0dXJuIHsKICAgICAgZGltLAogICAgICBzdGF0dXMsCiAgICAgIHdoeTogd2h5KGRpbSwgc3RhdHVzLCBmYWN0cyksCiAgICAgIGV2aWRlbmNlOiBwaWNrRXZpZGVuY2Uob3duLCBzZW50ZW5jZXMgfHwgW10sIFRIUkVTSE9MRFMuTUFYX0VWSURFTkNFKSwKICAgICAgY2F2ZWF0OiBjYXZlYXQoZGltLCBzdGF0dXMsIGZhY3RzKSwKICAgIH07CiAgfSk7Cn0KCm1vZHVsZS5leHBvcnRzID0geyBzY29yZSwgVEhSRVNIT0xEUywgQ09ERVMgfTsKCn0sCidjb3JlL3JhbmsuanMnOmZ1bmN0aW9uKG1vZHVsZSxleHBvcnRzLHJlcXVpcmUpeyd1c2Ugc3RyaWN0JzsKCmNvbnN0IExJTUlUID0gMjIwOwpjb25zdCBTSE9SVCA9IDQwOwoKLy8gV29yZHMgdGhhdCBtYXJrIGEgY29uY3JldGUgcmVzdWx0IHJhdGhlciB0aGFuIGEgZ2VuZXJhbCBhaW0uCmNvbnN0IFJFU1VMVCA9IC9cYig/OndvbnxwYXNzZWR8c2lnbmVkfHNlY3VyZWR8cmF0aWZpZWR8ZW5hY3RlZHxvdmVydHVybmVkfGJsb2NrZWR8b3JkaW5hbmNlfGNvbnRyYWN0fGxhd3xiaWxsfGFjdHxtZWFzdXJlfGdhbmFtb3N8YXByb2LDs3xsZXl8Y29udHJhdG8pXGIvZ2k7CgpmdW5jdGlvbiBjbGVhbihzKSB7IHJldHVybiBTdHJpbmcocyB8fCAnJykucmVwbGFjZSgvXHMrL2csICcgJykudHJpbSgpOyB9CgpmdW5jdGlvbiBzcGVjaWZpY2l0eShxdW90ZSkgewogIGNvbnN0IHllYXJzID0gcXVvdGUubWF0Y2goL1xiKD86MTl8MjApXGRcZFxiL2cpIHx8IFtdOwogIGNvbnN0IG51bWJlcnMgPSAocXVvdGUubWF0Y2goL1xkW1xkLC5dezAsMTV9L2cpIHx8IFtdKS5sZW5ndGggLSB5ZWFycy5sZW5ndGg7CiAgY29uc3QgcmVzdWx0cyA9IChxdW90ZS5tYXRjaChSRVNVTFQpIHx8IFtdKS5sZW5ndGg7CiAgLy8gQSBjYXBpdGFsaXplZCBydW4gYWZ0ZXIgYSBsb3dlci1jYXNlIHdvcmQgaXMgdXN1YWxseSBhIG5hbWVkIGxhdywgZW1wbG95ZXIgb3IgcGxhY2UuCiAgY29uc3QgbmFtZWQgPSAvW2EteixdICg/OnRoZSApP1tBLVpdW2Etel17MSwzMH0gW0EtWl1bYS16XXsxLDMwfS8udGVzdChxdW90ZSkgPyAxIDogMDsKICByZXR1cm4gNDAgKiBNYXRoLm1pbihudW1iZXJzLCAyKSArICh5ZWFycy5sZW5ndGggPyA0MCA6IDApICsgNDAgKiBNYXRoLm1pbihyZXN1bHRzLCAyKSArIDMwICogbmFtZWQ7Cn0KCi8vIFN0cmVuZ3RoIG91dHdlaWdocyB0aGUgb3RoZXIgdHJhaXRzOyBkaXZlcnNpdHkgaXMgaGFuZGxlZCBkdXJpbmcgc2VsZWN0aW9uLgpmdW5jdGlvbiBzY29yZShzaWduYWwsIHF1b3RlKSB7CiAgY29uc3QgeWVhciA9IHR5cGVvZiBzaWduYWwueWVhciA9PT0gJ251bWJlcicgPyBzaWduYWwueWVhciA6IDA7CiAgY29uc3QgcmVjZW5jeSA9IE1hdGgubWF4KDAsIE1hdGgubWluKDYwLCB5ZWFyIC0gMTk5MCkpOwogIGNvbnN0IHJlYWRhYmxlID0gcXVvdGUubGVuZ3RoID49IFNIT1JUICYmIHF1b3RlLmxlbmd0aCA8PSBMSU1JVCA/IDUwIDogMDsKICByZXR1cm4gMTAwMCAqIChzaWduYWwuc3RyZW5ndGggfHwgMSkgKyBzcGVjaWZpY2l0eShxdW90ZSkgKyAyICogcmVjZW5jeSArIHJlYWRhYmxlOwp9CgpmdW5jdGlvbiBjb21wYXJlKGEsIGIpIHsgcmV0dXJuIGEgPCBiID8gLTEgOiBhID4gYiA/IDEgOiAwOyB9CgpmdW5jdGlvbiBjYW5kaWRhdGUoc2lnbmFsLCBieUkpIHsKICBjb25zdCBzZW50ZW5jZSA9IGJ5SS5nZXQoc2lnbmFsLmkpIHx8IHt9OwogIGNvbnN0IHF1b3RlID0gY2xlYW4oc2lnbmFsLnF1b3RlIHx8IHNlbnRlbmNlLnRleHQpOwogIGNvbnN0IHdvcmRzID0gbmV3IFNldChxdW90ZS50b0xvd2VyQ2FzZSgpLm1hdGNoKC9bXHB7TH1ccHtOfV0rL2d1KSB8fCBbXSk7CiAgcmV0dXJuIHsKICAgIHNpZ25hbCwgcXVvdGUsIHdvcmRzLAogICAgdXJsOiBzZW50ZW5jZS51cmwgfHwgJycsCiAgICBwYWdlOiAoc2VudGVuY2UudXJsIHx8ICcnKS5zcGxpdCgnIycpWzBdLAogICAgaGVhZGluZzogc2VudGVuY2UuaGVhZGluZyB8fCAnJywKICAgIHNjb3JlOiBzY29yZShzaWduYWwsIHF1b3RlKQogIH07Cn0KCmZ1bmN0aW9uIG5lYXJEdXBsaWNhdGUoYSwgYikgewogIGlmIChhLnF1b3RlLnRvTG93ZXJDYXNlKCkgPT09IGIucXVvdGUudG9Mb3dlckNhc2UoKSkgcmV0dXJuIHRydWU7CiAgbGV0IHNoYXJlZCA9IDA7CiAgZm9yIChjb25zdCB3IG9mIGEud29yZHMpIGlmIChiLndvcmRzLmhhcyh3KSkgc2hhcmVkKys7CiAgY29uc3Qgc21hbGwgPSBNYXRoLm1pbihhLndvcmRzLnNpemUsIGIud29yZHMuc2l6ZSk7CiAgaWYgKCFzbWFsbCkgcmV0dXJuIGZhbHNlOwogIGlmIChzaGFyZWQgLyAoYS53b3Jkcy5zaXplICsgYi53b3Jkcy5zaXplIC0gc2hhcmVkKSA+PSAwLjc1KSByZXR1cm4gdHJ1ZTsKICAvLyBPbmUgcXVvdGUgcmVwZWF0ZWQgaW5zaWRlIGEgbG9uZ2VyIG9uZTsgdmVyeSBzaG9ydCBxdW90ZXMgYXJlIHRvbyBnZW5lcmljIHRvIGp1ZGdlIHRoaXMgd2F5LgogIHJldHVybiBzbWFsbCA+PSA2ICYmIHNoYXJlZCAvIHNtYWxsID49IDAuOTsKfQoKLy8gR3JlZWR5OiB1bnVzZWQgY29kZSBmaXJzdCwgdGhlbiB1bnVzZWQgcGFnZSwgdGhlbiBiZXN0IHNjb3JlLCB0aGVuIGZpeGVkIHRpZS1icmVha3MuCmZ1bmN0aW9uIHNlbGVjdChwb29sLCBjb3VudCkgewogIGNvbnN0IGNob3NlbiA9IFtdOwogIGNvbnN0IGNvZGVzID0gbmV3IE1hcCgpOwogIGNvbnN0IHBhZ2VzID0gbmV3IE1hcCgpOwogIGxldCBsZWZ0ID0gcG9vbDsKICB3aGlsZSAoY2hvc2VuLmxlbmd0aCA8IGNvdW50ICYmIGxlZnQubGVuZ3RoKSB7CiAgICBsZXQgYmVzdCA9IG51bGw7CiAgICBsZXQgYmVzdEtleSA9IG51bGw7CiAgICBmb3IgKGNvbnN0IGMgb2YgbGVmdCkgewogICAgICBjb25zdCBrZXkgPSBbY29kZXMuZ2V0KGMuc2lnbmFsLmNvZGUpIHx8IDAsIHBhZ2VzLmdldChjLnBhZ2UpIHx8IDAsIC1jLnNjb3JlLAogICAgICAgIGMuc2lnbmFsLmksIFN0cmluZyhjLnNpZ25hbC5jb2RlKSwgYy5xdW90ZSwgU3RyaW5nKGMuc2lnbmFsLm1hdGNoKSwgYy51cmxdOwogICAgICBsZXQgb3JkZXIgPSAwOwogICAgICBmb3IgKGxldCBrID0gMDsgYmVzdCAmJiAhb3JkZXIgJiYgayA8IGtleS5sZW5ndGg7IGsrKykgb3JkZXIgPSBjb21wYXJlKGtleVtrXSwgYmVzdEtleVtrXSk7CiAgICAgIGlmICghYmVzdCB8fCBvcmRlciA8IDApIHsgYmVzdCA9IGM7IGJlc3RLZXkgPSBrZXk7IH0KICAgIH0KICAgIGNob3Nlbi5wdXNoKGJlc3QpOwogICAgY29kZXMuc2V0KGJlc3Quc2lnbmFsLmNvZGUsIChjb2Rlcy5nZXQoYmVzdC5zaWduYWwuY29kZSkgfHwgMCkgKyAxKTsKICAgIHBhZ2VzLnNldChiZXN0LnBhZ2UsIChwYWdlcy5nZXQoYmVzdC5wYWdlKSB8fCAwKSArIDEpOwogICAgbGVmdCA9IGxlZnQuZmlsdGVyKGMgPT4gYyAhPT0gYmVzdCAmJiAhbmVhckR1cGxpY2F0ZShjLCBiZXN0KSk7CiAgfQogIHJldHVybiBjaG9zZW47Cn0KCi8vIHNpZ25hbC5tYXRjaCBjb21lcyBmcm9tIG5vcm0gdGV4dCwgc28gZm9sZCB0aGUgcXVvdGUgdGhlIHNhbWUgd2F5IGFuZCBrZWVwIGFuIGluZGV4IG1hcCBiYWNrLgpmdW5jdGlvbiBsb2NhdGUocXVvdGUsIG1hdGNoKSB7CiAgY29uc3QgZm9sZCA9IGNoID0+IGNoLnJlcGxhY2UoL1tcdTIwMThcdTIwMTldL2csICInIikucmVwbGFjZSgvW1x1MjAxQ1x1MjAxRF0vZywgJyInKQogICAgLnJlcGxhY2UoL1tcdTIwMTAtXHUyMDE1XS9nLCAnLScpLnRvTG93ZXJDYXNlKCk7CiAgbGV0IGZvbGRlZCA9ICcnOwogIGNvbnN0IG1hcCA9IFtdOwogIGZvciAobGV0IGkgPSAwOyBpIDwgcXVvdGUubGVuZ3RoOyBpKyspIHsKICAgIGZvciAoY29uc3QgY2ggb2YgZm9sZChxdW90ZVtpXSkpIHsgZm9sZGVkICs9IGNoOyBtYXAucHVzaChpKTsgfQogIH0KICBjb25zdCBuZWVkbGUgPSBmb2xkKGNsZWFuKG1hdGNoKSk7CiAgY29uc3QgYXQgPSBuZWVkbGUgPyBmb2xkZWQuaW5kZXhPZihuZWVkbGUpIDogLTE7CiAgcmV0dXJuIGF0IDwgMCA/IFswLCAwXSA6IFttYXBbYXRdLCBtYXBbYXQgKyBuZWVkbGUubGVuZ3RoIC0gMV0gKyAxXTsKfQoKLy8gQ3V0IHRvIExJTUlUIGNoYXJhY3RlcnMgKGVsbGlwc2VzIGluY2x1ZGVkKSBhdCB3b3JkIGVkZ2VzLCBuZXZlciB0aHJvdWdoIHRoZSBtYXRjaCBpZiBpdCBmaXRzLgpmdW5jdGlvbiB0cmltKHF1b3RlLCBtYXRjaCkgewogIGlmIChxdW90ZS5sZW5ndGggPD0gTElNSVQpIHJldHVybiBxdW90ZTsKICBjb25zdCBbZnJvbSwgdG9dID0gbG9jYXRlKHF1b3RlLCBtYXRjaCk7CiAgbGV0IHN0YXJ0ID0gMDsKICBpZiAodG8gPiBMSU1JVCAtIDEpIHsKICAgIGNvbnN0IHJvb20gPSBMSU1JVCAtIDI7CiAgICBzdGFydCA9IE1hdGgubWF4KDAsIGZyb20gLSBNYXRoLm1heCgwLCBNYXRoLmZsb29yKChyb29tIC0gKHRvIC0gZnJvbSkpIC8gMikpKTsKICAgIHN0YXJ0ID0gTWF0aC5taW4oc3RhcnQsIHF1b3RlLmxlbmd0aCAtIChMSU1JVCAtIDEpKTsKICAgIGlmIChzdGFydCA+IDAgJiYgcXVvdGVbc3RhcnQgLSAxXSAhPT0gJyAnKSB7CiAgICAgIGNvbnN0IHNwYWNlID0gcXVvdGUuaW5kZXhPZignICcsIHN0YXJ0KTsKICAgICAgc3RhcnQgPSBzcGFjZSA+PSAwICYmIHNwYWNlIDwgZnJvbSA/IHNwYWNlICsgMSA6IGZyb207CiAgICB9CiAgfQogIGxldCBlbmQgPSBzdGFydCArIExJTUlUIC0gKHN0YXJ0ID4gMCA/IDEgOiAwKTsKICBpZiAoZW5kIDwgcXVvdGUubGVuZ3RoKSB7CiAgICBlbmQgLT0gMTsgLy8gcm9vbSBmb3IgdGhlIGNsb3NpbmcgZWxsaXBzaXMKICAgIGNvbnN0IHNwYWNlID0gcXVvdGUubGFzdEluZGV4T2YoJyAnLCBlbmQpOwogICAgaWYgKHNwYWNlID4gc3RhcnQgJiYgKHNwYWNlID49IHRvIHx8IHRvID4gZW5kKSkgZW5kID0gc3BhY2U7CiAgICBlbHNlIGlmICgvW1x1RDgwMC1cdURCRkZdLy50ZXN0KHF1b3RlW2VuZCAtIDFdKSkgZW5kIC09IDE7CiAgfSBlbHNlIGVuZCA9IHF1b3RlLmxlbmd0aDsKICBjb25zdCBib2R5ID0gcXVvdGUuc2xpY2Uoc3RhcnQsIGVuZCkudHJpbSgpOwogIHJldHVybiAoc3RhcnQgPiAwID8gJ+KApicgOiAnJykgKyBib2R5ICsgKGVuZCA8IHF1b3RlLmxlbmd0aCA/ICfigKYnIDogJycpOwp9CgpmdW5jdGlvbiBldmlkZW5jZShjLCBhZ2FpbnN0KSB7CiAgY29uc3Qgb3V0ID0geyBxdW90ZTogdHJpbShjLnF1b3RlLCBjLnNpZ25hbC5tYXRjaCksIHVybDogYy51cmwsIGhlYWRpbmc6IGMuaGVhZGluZywgY29kZTogYy5zaWduYWwuY29kZSB9OwogIGlmICh0eXBlb2YgYy5zaWduYWwueWVhciA9PT0gJ251bWJlcicpIG91dC55ZWFyID0gYy5zaWduYWwueWVhcjsKICBpZiAoYWdhaW5zdCkgb3V0LmFnYWluc3QgPSB0cnVlOwogIHJldHVybiBvdXQ7Cn0KCmZ1bmN0aW9uIHBpY2tFdmlkZW5jZShzaWduYWxzLCBzZW50ZW5jZXMsIG1heCA9IDMpIHsKICBpZiAoIShtYXggPj0gMSkpIHJldHVybiBbXTsKICBjb25zdCBsaW1pdCA9IE1hdGguZmxvb3IobWF4KTsKICBjb25zdCBieUkgPSBuZXcgTWFwKChzZW50ZW5jZXMgfHwgW10pLm1hcChzID0+IFtzLmksIHNdKSk7CiAgY29uc3QgYWxsID0gKHNpZ25hbHMgfHwgW10pLm1hcChzID0+IGNhbmRpZGF0ZShzLCBieUkpKS5maWx0ZXIoYyA9PiBjLnF1b3RlKTsKICBjb25zdCBwcm8gPSBhbGwuZmlsdGVyKGMgPT4gYy5zaWduYWwucG9sYXJpdHkgIT09IC0xKTsKICBjb25zdCBjb24gPSBhbGwuZmlsdGVyKGMgPT4gYy5zaWduYWwucG9sYXJpdHkgPT09IC0xKTsKCiAgbGV0IGNob3NlbiA9IHNlbGVjdChwcm8sIGNvbi5sZW5ndGggPyBsaW1pdCAtIDEgOiBsaW1pdCk7CiAgLy8gVGhlIHNhbWUgd29yZHMgbXVzdCBub3QgYXBwZWFyIGJvdGggZm9yIGFuZCBhZ2FpbnN0LgogIGNvbnN0IGNvdW50ZXIgPSBzZWxlY3QoY29uLmZpbHRlcihjID0+ICFjaG9zZW4uc29tZShwID0+IG5lYXJEdXBsaWNhdGUoYywgcCkpKSwgMSlbMF07CiAgaWYgKCFjb3VudGVyICYmIGNvbi5sZW5ndGgpIGNob3NlbiA9IHNlbGVjdChwcm8sIGxpbWl0KTsKICBjb25zdCBvdXQgPSBjaG9zZW4ubWFwKGMgPT4gZXZpZGVuY2UoYywgZmFsc2UpKTsKICBpZiAoY291bnRlcikgb3V0LnB1c2goZXZpZGVuY2UoY291bnRlciwgdHJ1ZSkpOwogIHJldHVybiBvdXQ7Cn0KCm1vZHVsZS5leHBvcnRzID0geyBwaWNrRXZpZGVuY2UgfTsKCn0sCidjb3JlL2V4cGxhaW4uanMnOmZ1bmN0aW9uKG1vZHVsZSxleHBvcnRzLHJlcXVpcmUpeyd1c2Ugc3RyaWN0JzsKLy8gRml4ZWQgdGVtcGxhdGVzIGZvciB0aGUgd29yZHMgYSB1c2VyIG1heSByZWFkIGFsb3VkLiBFdmVyeXRoaW5nIGlzICJ3aGF0IHRoZXkgc2F5IiwgbmV2ZXIgZmFjdC4KCi8vIE9yZGVyIGlzIHByaW9yaXR5OiB0aGUgZmlyc3QgdHdvIG1hdGNoZXMgYXJlIHRoZSBvbmVzIHdlIHNheS4KY29uc3QgR09PRCA9IHsKICByb290OiBbCiAgICBbJ29yZ2FuaXppbmcnLCAndGhleSBvcmdhbml6ZSBwZW9wbGUnXSwKICAgIFsnd2luLWxhdycsICd0aGV5IHdvbiBhIG5ldyBsYXcgb3IgcnVsZSddLAogICAgWyd3aW4tY29udHJhY3QnLCAndGhleSB3b24gYSBiZXR0ZXIgY29udHJhY3QnXSwKICAgIFsnd2luLWNhbXBhaWduJywgJ3RoZXkgd29uIGEgY2FtcGFpZ24nXSwKICAgIFsnd2luLWRlZmVuZGVkJywgJ3RoZXkgc3RvcHBlZCBhIHdpbiBmcm9tIGJlaW5nIHVuZG9uZSddLAogICAgWydiYXNlLWJ1aWxkaW5nJywgJ3RoZXkgYXJlIGJyaW5naW5nIG1vcmUgcGVvcGxlIGluJ10sCiAgICBbJ21lbWJlci1hY3Rpb24nLCAndGhlaXIgbWVtYmVycyB0YWtlIGFjdGlvbiddLAogICAgWydhY3RpdmUtY2FtcGFpZ24nLCAndGhleSBhcmUgcHVzaGluZyBmb3IgYSBjaGFuZ2UnXSwKICAgIFsncm9vdC1hbmFseXNpcycsICd0aGV5IGxvb2sgYXQgd2h5IHRoZSBwcm9ibGVtIGhhcHBlbnMnXSwKICBdLAogIGxlYWQ6IFsKICAgIFsnbGVkLWJ5LWFmZmVjdGVkJywgJ3RoZSBwZW9wbGUgYWZmZWN0ZWQgbGVhZCddLAogICAgWydhZmZlY3RlZC1vd25lZCcsICd0aGUgcGVvcGxlIGFmZmVjdGVkIG93biBpdCddLAogICAgWydtZW1iZXItbGVkJywgJ3RoZWlyIG1lbWJlcnMgbGVhZCddLAogICAgWydsZWFkZXJzLWVsZWN0ZWQnLCAnbWVtYmVycyBlbGVjdCB0aGUgbGVhZGVycyddLAogICAgWydtZW1iZXJzLXZvdGUnLCAnbWVtYmVycyB2b3RlIG9uIGNob2ljZXMnXSwKICAgIFsnYWZmZWN0ZWQtb24tYm9hcmQnLCAncGVvcGxlIGFmZmVjdGVkIGFyZSBvbiB0aGUgYm9hcmQnXSwKICAgIFsnbGl2ZWQtZXhwZXJpZW5jZS1mb3VuZGVyJywgJ3RoZSBmb3VuZGVyIGhhcyBsaXZlZCB3aXRoIHRoZSBwcm9ibGVtJ10sCiAgICBbJ2xpdmVkLWV4cGVyaWVuY2Utc3RhZmYnLCAnc29tZSBzdGFmZiBoYXZlIGxpdmVkIHdpdGggdGhlIHByb2JsZW0nXSwKICBdLAogIGZ1bmQ6IFsKICAgIFsncmVmdXNlcy1mdW5kaW5nJywgJ3RoZXkgdHVybiBkb3duIHNvbWUga2luZHMgb2YgbW9uZXknXSwKICAgIFsnbWVtYmVyLWR1ZXMnLCAndGhlaXIgbWVtYmVycyBwYXkgZHVlcyddLAogICAgWydzbWFsbC1kb25vcnMnLCAndGhleSBjb3VudCBvbiBzbWFsbCBnaWZ0cyddLAogICAgWyduby1wYWlkLXN0YWZmJywgJ3RoZXkgaGF2ZSBubyBwYWlkIHN0YWZmJ10sCiAgICBbJ2xvc3QtZnVuZGluZycsICd0aGV5IGxvc3Qgc29tZSBmdW5kaW5nJ10sCiAgICBbJ2JhbmstcmVmdXNlZCcsICdhIGJhbmsgdHVybmVkIHRoZW0gYXdheSddLAogICAgWydjb250cm92ZXJzaWFsLXRvLWZ1bmRlcnMnLCAnc29tZSBmdW5kZXJzIGF2b2lkIHRoZWlyIGtpbmQgb2Ygd29yayddLAogICAgWydmaXNjYWxseS1zcG9uc29yZWQnLCAnYW5vdGhlciBncm91cCBoYW5kbGVzIHRoZWlyIG1vbmV5J10sCiAgXSwKfTsKCmNvbnN0IEJBRCA9IHsKICByb290OiBbCiAgICBbJ3dpbi1yZXZlcnNlZCcsICdhdCBsZWFzdCBvbmUgd2luIHdhcyBsYXRlciB1bmRvbmUnXSwKICAgIFsnc2VydmljZS1vbmx5JywgJ3RoZWlyIHdvcmsgaXMgZGlyZWN0IGhlbHAnXSwKICAgIFsnZGlyZWN0LXNlcnZpY2UnLCAndGhleSBnaXZlIGRpcmVjdCBoZWxwJ10sCiAgXSwKICBsZWFkOiBbCiAgICBbJ291dHNpZGUtbGVkJywgJ3NvbWUgbGVhZGVycyBjb21lIGZyb20gb3V0c2lkZSB0aGUgY29tbXVuaXR5J10sCiAgICBbJ2FwcG9pbnRlZC1ib2FyZCcsICd0aGVpciBib2FyZCBpcyBhcHBvaW50ZWQnXSwKICBdLAogIGZ1bmQ6IFsKICAgIFsnbGFyZ2UtZW5kb3dtZW50JywgJ3RoZXkgaGF2ZSBhIGxhcmdlIGZ1bmQgc2F2ZWQgdXAnXSwKICAgIFsnZ292ZXJubWVudC1mdW5kZWQnLCAndGhleSBnZXQgZ292ZXJubWVudCBtb25leSddLAogICAgWydmb3VuZGF0aW9uLWZ1bmRlZCcsICdmb3VuZGF0aW9ucyBnaXZlIHRoZW0gbW9uZXknXSwKICAgIFsnY29ycG9yYXRlLWZ1bmRlZCcsICdjb21wYW5pZXMgZ2l2ZSB0aGVtIG1vbmV5J10sCiAgXSwKfTsKCmNvbnN0IFVOS05PV04gPSB7CiAgcm9vdDogJ1doYXQgd2UgcmVhZCBkb2VzIG5vdCBzYXkgZW5vdWdoIGFib3V0IGhvdyB0aGV5IHdvcmsgZm9yIGxhc3RpbmcgY2hhbmdlLicsCiAgbGVhZDogJ1doYXQgd2UgcmVhZCBkb2VzIG5vdCBzYXkgZW5vdWdoIGFib3V0IHdobyBsZWFkcyB0aGVtLicsCiAgZnVuZDogJ1doYXQgd2UgcmVhZCBkb2VzIG5vdCBzYXkgZW5vdWdoIGFib3V0IGhvdyB0aGV5IGdldCBtb25leS4nLAp9Owpjb25zdCBTRVJWSUNFX09OTFkgPSAnV2hhdCB3ZSByZWFkIGlzIGFib3V0IGRpcmVjdCBoZWxwLiBUaGF0IG1hdHRlcnMgdG9vLCBidXQgaXQgaXMgYSBkaWZmZXJlbnQga2luZCBvZiB3b3JrLic7CmNvbnN0IE9XTl9XT1JEUyA9ICdUaGlzIGNvbWVzIGZyb20gdGhlaXIgb3duIHdvcmRzLiBXZSBkaWQgbm90IGNoZWNrIGl0Lic7CmNvbnN0IFNNQUxMID0gNTAwMDAwOyAvLyBiZWxvdyB0aGlzIHllYXJseSByZXZlbnVlIHdlIGNhbGwgYSBncm91cCBzbWFsbApjb25zdCBXSU5TID0gWyd3aW4tbGF3JywgJ3dpbi1jb250cmFjdCcsICd3aW4tY2FtcGFpZ24nLCAnd2luLWRlZmVuZGVkJ107Cgpjb25zdCBoYXMgPSAoZmFjdHMsIGNvZGUpID0+IEJvb2xlYW4oCiAgKGZhY3RzLmNvZGVzICYmIGZhY3RzLmNvZGVzLmhhcyhjb2RlKSkgfHwgKGZhY3RzLmFnYWluc3QgJiYgZmFjdHMuYWdhaW5zdC5oYXMoY29kZSkpKTsKCmNvbnN0IHBpY2sgPSAodGFibGUsIGRpbSwgZmFjdHMpID0+CiAgKHRhYmxlW2RpbV0gfHwgW10pLmZpbHRlcigoW2NvZGVdKSA9PiBoYXMoZmFjdHMsIGNvZGUpKS5tYXAoKFssIHdvcmRzXSkgPT4gd29yZHMpOwoKY29uc3Qgc2F5ID0gKHBhcnRzKSA9PiBgVGhleSBzYXkgJHtwYXJ0cy5zbGljZSgwLCAyKS5qb2luKCcsIGFuZCB0aGF0ICcpfS5gOwoKZnVuY3Rpb24gbW9uZXkocmV2ZW51ZSkgewogIGlmICghcmV2ZW51ZSB8fCAhTnVtYmVyLmlzRmluaXRlKHJldmVudWUuYW1vdW50KSB8fCByZXZlbnVlLmFtb3VudCA8IDApIHJldHVybiBudWxsOwogIC8vIE1hbnVhbCBjb21tYXM6IG91dHB1dCBtdXN0IG5vdCBkZXBlbmQgb24gdGhlIG1hY2hpbmUncyBsb2NhbGUuCiAgY29uc3QgbiA9IFN0cmluZyhNYXRoLnJvdW5kKHJldmVudWUuYW1vdW50KSkucmVwbGFjZSgvXEIoPz0oXGR7M30pKyg/IVxkKSkvZywgJywnKTsKICBjb25zdCB5ZWFyID0gcmV2ZW51ZS55ZWFyID8gYCBpbiAke3JldmVudWUueWVhcn1gIDogJyc7CiAgcmV0dXJuIHsgc21hbGw6IHJldmVudWUuYW1vdW50IDwgU01BTEwsIHRleHQ6IGBUaGVpciB5ZWFybHkgcmV2ZW51ZSB3YXMgJCR7bn0ke3llYXJ9LmAgfTsKfQoKY29uc3QgcmV2ZW51ZUxpbmUgPSAobSkgPT4gKG0uc21hbGwgPyBgVGhleSBhcmUgc21hbGwuICR7bS50ZXh0fWAgOiBtLnRleHQpOwoKZnVuY3Rpb24gd2h5KGRpbSwgc3RhdHVzLCBmYWN0cykgewogIGNvbnN0IGYgPSBmYWN0cyB8fCB7fTsKICBjb25zdCBnb29kID0gcGljayhHT09ELCBkaW0sIGYpOwogIGNvbnN0IGJhZCA9IHBpY2soQkFELCBkaW0sIGYpOwogIGNvbnN0IHJldiA9IGRpbSA9PT0gJ2Z1bmQnID8gbW9uZXkoZi5yZXZlbnVlKSA6IG51bGw7CgogIGlmIChzdGF0dXMgPT09ICdQcm9iYWJseSBub3QnICYmIGRpbSA9PT0gJ2Z1bmQnKSB7CiAgICBpZiAoYmFkLmxlbmd0aCkgcmV0dXJuIGAke3NheShiYWQpfSBPdGhlcnMgbWF5IGFscmVhZHkgZnVuZCB0aGVtLmA7CiAgICBpZiAocmV2KSByZXR1cm4gYCR7cmV2LnRleHR9IE90aGVycyBtYXkgYWxyZWFkeSBmdW5kIHRoZW0uYDsKICAgIHJldHVybiAnV2hhdCB3ZSByZWFkIHN1Z2dlc3RzIG90aGVyIGZ1bmRlcnMgbWF5IGFscmVhZHkgc3VwcG9ydCB0aGVtLic7CiAgfQogIGlmIChzdGF0dXMgPT09ICdDbGVhcicgfHwgc3RhdHVzID09PSAnUGFydGx5JykgewogICAgaWYgKGdvb2QubGVuZ3RoKSByZXR1cm4gc2F5KGdvb2QpOwogICAgaWYgKHJldikgcmV0dXJuIHJldmVudWVMaW5lKHJldik7CiAgICBpZiAoZGltID09PSAncm9vdCcgJiYgaGFzKGYsICdzZXJ2aWNlLW9ubHknKSkgcmV0dXJuIFNFUlZJQ0VfT05MWTsKICAgIGlmIChkaW0gPT09ICdmdW5kJyAmJiBoYXMoZiwgJ2J1ZGdldC1tZW50aW9uZWQnKSkgcmV0dXJuICdUaGV5IHNoYXJlIHNvbWUgZmFjdHMgYWJvdXQgdGhlaXIgYnVkZ2V0Lic7CiAgICByZXR1cm4gc3RhdHVzID09PSAnQ2xlYXInCiAgICAgID8gJ1doYXQgdGhleSBzYXkgcG9pbnRzIHRvIGEgeWVzIG9uIHRoaXMgcXVlc3Rpb24uJwogICAgICA6ICdXaGF0IHRoZXkgc2F5IGFuc3dlcnMgb25seSBwYXJ0IG9mIHRoaXMgcXVlc3Rpb24uJzsKICB9CiAgLy8gRG9uJ3Qga25vdyB5ZXQgKGFuZCBhbnkgc3RhdHVzIHdlIGRvIG5vdCBleHBlY3QpLgogIGlmIChkaW0gPT09ICdyb290JyAmJiAhZ29vZC5sZW5ndGggJiYgKGhhcyhmLCAnc2VydmljZS1vbmx5JykgfHwgaGFzKGYsICdkaXJlY3Qtc2VydmljZScpKSkgewogICAgcmV0dXJuIFNFUlZJQ0VfT05MWTsKICB9CiAgaWYgKGdvb2QubGVuZ3RoKSByZXR1cm4gYCR7c2F5KGdvb2Quc2xpY2UoMCwgMSkpfSBXZSBuZWVkIG1vcmUgdG8gdGVsbC5gOwogIGlmIChiYWQubGVuZ3RoKSByZXR1cm4gYCR7c2F5KGJhZC5zbGljZSgwLCAxKSl9IFdlIG5lZWQgbW9yZSB0byB0ZWxsLmA7CiAgaWYgKHJldikgcmV0dXJuIHJldmVudWVMaW5lKHJldik7CiAgcmV0dXJuIFVOS05PV05bZGltXSB8fCAnV2hhdCB3ZSByZWFkIGRvZXMgbm90IHNheSBlbm91Z2ggdG8gdGVsbC4nOwp9CgpmdW5jdGlvbiBjYXZlYXQoZGltLCBzdGF0dXMsIGZhY3RzKSB7CiAgY29uc3QgZiA9IGZhY3RzIHx8IHt9OwogIGNvbnN0IGdvb2QgPSBwaWNrKEdPT0QsIGRpbSwgZik7CiAgY29uc3QgYmFkID0gcGljayhCQUQsIGRpbSwgZik7CiAgY29uc3Qgbm9BbnN3ZXIgPSBzdGF0dXMgIT09ICdDbGVhcicgJiYgc3RhdHVzICE9PSAnUGFydGx5JyAmJiAhKHN0YXR1cyA9PT0gJ1Byb2JhYmx5IG5vdCcgJiYgZGltID09PSAnZnVuZCcpOwoKICBpZiAoZGltID09PSAncm9vdCcpIHsKICAgIGlmIChoYXMoZiwgJ3dpbi1yZXZlcnNlZCcpKSByZXR1cm4gJ1RoZXkgc2F5IGF0IGxlYXN0IG9uZSB3aW4gd2FzIGxhdGVyIHVuZG9uZS4nOwogICAgaWYgKFdJTlMuc29tZSgoYykgPT4gaGFzKGYsIGMpKSkgcmV0dXJuICJXZSBjYW4ndCB0ZWxsIGlmIHRoZXNlIHdpbnMgYXJlIHN0aWxsIGluIGVmZmVjdC4iOwogICAgaWYgKGhhcyhmLCAnYWN0aXZlLWNhbXBhaWduJykpIHJldHVybiAiV2UgY2FuJ3QgdGVsbCBpZiB0aGlzIGNhbXBhaWduIGlzIHN0aWxsIGdvaW5nLiI7CiAgICBpZiAoZ29vZC5sZW5ndGggJiYgKGhhcyhmLCAnZGlyZWN0LXNlcnZpY2UnKSB8fCBoYXMoZiwgJ3NlcnZpY2Utb25seScpKSkgcmV0dXJuICdUaGV5IGFsc28gc2F5IHRoZXkgZ2l2ZSBkaXJlY3QgaGVscC4nOwogIH0gZWxzZSBpZiAoZGltID09PSAnbGVhZCcpIHsKICAgIGlmIChnb29kLmxlbmd0aCAmJiBiYWQubGVuZ3RoKSByZXR1cm4gYFRoZXkgYWxzbyBzYXkgJHtiYWRbMF19LmA7CiAgICBpZiAoZ29vZC5sZW5ndGgpIHJldHVybiAiV2UgY2FuJ3QgdGVsbCBob3cgbXVjaCBzYXkgdGhlc2UgcGVvcGxlIGhhdmUgZGF5IHRvIGRheS4iOwogIH0gZWxzZSBpZiAoZGltID09PSAnZnVuZCcpIHsKICAgIC8vIHdoeSgpIGFscmVhZHkgc3Bva2UgdGhlIHJldmVudWUgd2hlbiBpdCBoYWQgbm90aGluZyBlbHNlIHRvIHNheQogICAgY29uc3QgcmV2ID0gbW9uZXkoZi5yZXZlbnVlKTsKICAgIGNvbnN0IHNwb2tlbiA9IHN0YXR1cyA9PT0gJ1Byb2JhYmx5IG5vdCcgPyAhYmFkLmxlbmd0aCA6ICFnb29kLmxlbmd0aCAmJiAoIW5vQW5zd2VyIHx8ICFiYWQubGVuZ3RoKTsKICAgIGlmIChzdGF0dXMgPT09ICdQcm9iYWJseSBub3QnICYmIGdvb2QubGVuZ3RoKSByZXR1cm4gYFRoZXkgYWxzbyBzYXkgJHtnb29kWzBdfS5gOwogICAgaWYgKHN0YXR1cyAhPT0gJ1Byb2JhYmx5IG5vdCcgJiYgZ29vZC5sZW5ndGggJiYgYmFkLmxlbmd0aCkgcmV0dXJuIGBUaGV5IGFsc28gc2F5ICR7YmFkWzBdfS5gOwogICAgaWYgKHJldiAmJiAhc3Bva2VuKSByZXR1cm4gcmV2LnRleHQ7CiAgICBpZiAoaGFzKGYsICdidWRnZXQtbWVudGlvbmVkJykpIHJldHVybiAnQSBidWRnZXQgYWxvbmUgZG9lcyBub3Qgc2hvdyBob3cgaGFyZCBpdCBpcyB0byByYWlzZSBtb25leS4nOwogICAgaWYgKCFub0Fuc3dlcikgcmV0dXJuICdGdW5kaW5nIGNhbiBjaGFuZ2UgZnJvbSB5ZWFyIHRvIHllYXIuJzsKICB9CiAgaWYgKG5vQW5zd2VyKSByZXR1cm4gJ1RoYXQgZG9lcyBub3QgbWVhbiB0aGUgYW5zd2VyIGlzIG5vLiBZb3UgY291bGQgYXNrIHRoZW0uJzsKICByZXR1cm4gT1dOX1dPUkRTOwp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgd2h5LCBjYXZlYXQgfTsKCn0sCidjb3JlL3F1ZXN0aW9ucy5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwovLyBRdWVzdGlvbnMgYSBnaXZlciBjYW4gc2VuZCB0byB0aGUgZ3JvdXAuIEZpeGVkIHJ1bGVzOyBhdCBtb3N0IG9uZSBwZXIgdG9waWMuCgpjb25zdCBXSU5TID0gWyd3aW4tbGF3JywgJ3dpbi1jb250cmFjdCcsICd3aW4tY2FtcGFpZ24nXTsKY29uc3QgQ0xBSU1TID0gWydsZWQtYnktYWZmZWN0ZWQnLCAnbWVtYmVyLWxlZCcsICdhZmZlY3RlZC1vd25lZCddOwpjb25zdCBHT1ZFUk5BTkNFID0gWydsZWFkZXJzLWVsZWN0ZWQnLCAnbWVtYmVycy12b3RlJ107CmNvbnN0IE9VVFNJREUgPSBbJ2FwcG9pbnRlZC1ib2FyZCcsICdvdXRzaWRlLWxlZCddOwpjb25zdCBPTERfQUZURVIgPSAzOyAvLyB5ZWFycwpjb25zdCBMQVNUID0gJ1doYXQgd291bGQgbW9yZSBtb25leSBsZXQgeW91IGRvPyc7CgovLyBLZWVwcyB0aGUgbGlzdCBhdCB0aHJlZSB3aGVuIGxpdHRsZSBpcyBtaXNzaW5nOyBlYXN5IGZvciBhIHZvbHVudGVlciB0byBhbnN3ZXIuCmNvbnN0IEZJTExFUlMgPSBbCiAgJ0hvdyBjYW4gcGVvcGxlIGdldCBpbnZvbHZlZCwgYmVzaWRlcyBnaXZpbmcgbW9uZXk/JywKICAnV2hhdCBpcyB0aGUgaGFyZGVzdCBwYXJ0IG9mIHlvdXIgd29yayByaWdodCBub3c/JywKXTsKCi8vIExvd2VyIHJhbmsgaXMgYXNrZWQgZmlyc3Q6IHRoaW5ncyB0aGF0IGNoYW5nZWQsIHRoZW4gZ2FwcywgdGhlbiBmb2xsb3ctdXBzLgpjb25zdCBxID0gKHJhbmssIHRleHQpID0+ICh7IHJhbmssIHRleHQgfSk7CgovLyBRdWVzdGlvbnMgdGhhdCBhc3N1bWUgc29tZXRoaW5nIGhhcHBlbmVkIG5lZWQgbW9yZSB0aGFuIGEgaGludC4KY29uc3QgZmlybSA9IChzaWduYWxzLCBjb2RlKSA9PiBzaWduYWxzLnNvbWUocyA9PiBzLmNvZGUgPT09IGNvZGUgJiYgIShzLnN0cmVuZ3RoIDwgMikpOwoKZnVuY3Rpb24gcm9vdFF1ZXN0aW9uKHN0YXR1cywgc2lnbmFscywgY29kZXMsIHllYXIpIHsKICBpZiAoZmlybShzaWduYWxzLCAnd2luLXJldmVyc2VkJykpIHJldHVybiBxKDAsICdXaGF0IGFyZSB5b3UgZG9pbmcgbm93IHRoYXQgdGhlIHdpbiB3YXMgdW5kb25lPycpOwoKICBsZXQgd2luID0gbnVsbDsKICBmb3IgKGNvbnN0IHMgb2Ygc2lnbmFscykgewogICAgaWYgKFdJTlMuaW5jbHVkZXMocy5jb2RlKSAmJiBzLnllYXIgJiYgIShzLnN0cmVuZ3RoIDwgMikgJiYgKCF3aW4gfHwgcy55ZWFyID4gd2luLnllYXIpKSB3aW4gPSBzOwogIH0KICAvLyBXaXRob3V0IHRvZGF5J3MgeWVhciB3ZSBjYW5ub3QgY2FsbCBhIHdpbiByZWNlbnQsIHNvIHdlIGp1c3QgYXNrLgogIGNvbnN0IGRlZmVuZGVkID0gd2luICYmIHNpZ25hbHMuc29tZShzID0+IHMuY29kZSA9PT0gJ3dpbi1kZWZlbmRlZCcgJiYgcy55ZWFyID49IHdpbi55ZWFyKTsKICBpZiAod2luICYmICFkZWZlbmRlZCAmJiAoIXllYXIgfHwgeWVhciAtIHdpbi55ZWFyID49IE9MRF9BRlRFUikpIHsKICAgIHJldHVybiBxKDIsIGBJcyB0aGUgJHt3aW4ueWVhcn0gd2luIHN0aWxsIGluIGVmZmVjdD9gKTsKICB9CgogIGlmIChjb2Rlcy5oYXMoJ2RpcmVjdC1zZXJ2aWNlJykgfHwgY29kZXMuaGFzKCdzZXJ2aWNlLW9ubHknKSkgewogICAgcmV0dXJuIHEoMSwgJ1doYXQgZG8geW91IHRoaW5rIGNhdXNlcyB0aGUgbmVlZCB5b3Ugc2VlLCBhbmQgd2hhdCBjb3VsZCBjaGFuZ2UgaXQ/Jyk7CiAgfQogIGlmIChzdGF0dXMgPT09ICJEb24ndCBrbm93IHlldCIpIHsKICAgIHJldHVybiBxKDEsICdBcmUgeW91IHdvcmtpbmcgdG8gY2hhbmdlIHdoYXQgY2F1c2VzIHRoZSBwcm9ibGVtPyBJZiBzbywgaG93PycpOwogIH0KICBpZiAoc3RhdHVzID09PSAnUGFydGx5JyAmJiAhY29kZXMuaGFzKCdhY3RpdmUtY2FtcGFpZ24nKSkgewogICAgcmV0dXJuIHEoMywgJ1doYXQgY2hhbmdlIGFyZSB5b3Ugd29ya2luZyB0b3dhcmQgcmlnaHQgbm93PycpOwogIH0KICByZXR1cm4gbnVsbDsKfQoKZnVuY3Rpb24gbGVhZFF1ZXN0aW9uKHN0YXR1cywgY29kZXMpIHsKICBjb25zdCBoYXMgPSBsaXN0ID0+IGxpc3Quc29tZShjID0+IGNvZGVzLmhhcyhjKSk7CiAgaWYgKGhhcyhPVVRTSURFKSkgcmV0dXJuIHEoMCwgJ0hvdyBkbyB0aGUgcGVvcGxlIG1vc3QgYWZmZWN0ZWQgaGF2ZSBhIHNheSBpbiBiaWcgZGVjaXNpb25zPycpOwogIGlmIChoYXMoR09WRVJOQU5DRSkpIHJldHVybiBudWxsOwogIGlmIChoYXMoQ0xBSU1TKSkgcmV0dXJuIHEoMiwgJ0hvdyBhcmUgeW91ciBsZWFkZXJzIGNob3Nlbj8nKTsKICAvLyBTdGFmZiBvciBmb3VuZGVyIGV4cGVyaWVuY2UgZG9lcyBub3Qgc2F5IHdobyBkZWNpZGVzLgogIGlmIChzdGF0dXMgIT09ICdDbGVhcicpIHJldHVybiBxKDEsICdXaG8gbWFrZXMgdGhlIGJpZyBkZWNpc2lvbnM/Jyk7CiAgcmV0dXJuIG51bGw7Cn0KCmZ1bmN0aW9uIGZ1bmRRdWVzdGlvbihzdGF0dXMsIHNpZ25hbHMsIGNvZGVzKSB7CiAgaWYgKGZpcm0oc2lnbmFscywgJ2xvc3QtZnVuZGluZycpKSByZXR1cm4gcSgwLCAnSG93IGhhcyBsb3NpbmcgZnVuZGluZyBhZmZlY3RlZCB5b3VyIHdvcms/Jyk7CiAgLy8gQSBidWRnZXQgZmlndXJlIGFsb25lIHNheXMgbm90aGluZyBhYm91dCB3aGVyZSBtb25leSBjb21lcyBmcm9tLgogIGNvbnN0IHNvdXJjZWQgPSBbLi4uY29kZXNdLnNvbWUoYyA9PiBjICE9PSAnYnVkZ2V0LW1lbnRpb25lZCcpOwogIGlmICghc291cmNlZCB8fCBzdGF0dXMgPT09ICJEb24ndCBrbm93IHlldCIpIHJldHVybiBxKDEsICdXaGVyZSBkb2VzIG1vc3Qgb2YgeW91ciBtb25leSBjb21lIGZyb20/Jyk7CiAgaWYgKHN0YXR1cyA9PT0gJ1Byb2JhYmx5IG5vdCcpIHJldHVybiBxKDMsICdXaGF0IGlzIGhhcmRlc3QgdG8gZmluZCBmdW5kaW5nIGZvcj8nKTsKICByZXR1cm4gbnVsbDsKfQoKLy8geWVhciBpcyBvcHRpb25hbDogdG9kYXkncyB5ZWFyLCB1c2VkIHRvIHRlbGwgb2xkIHdpbnMgZnJvbSByZWNlbnQgb25lcy4KZnVuY3Rpb24gcXVlc3Rpb25zKGZpbmRpbmdzLCBzaWduYWxzLCBwcm9maWxlLCB5ZWFyKSB7CiAgY29uc3QgYWxsID0gKHNpZ25hbHMgfHwgW10pLmZpbHRlcihCb29sZWFuKTsKICBjb25zdCBpbmZvID0gZGltID0+IHsKICAgIGNvbnN0IG1pbmUgPSBhbGwuZmlsdGVyKHMgPT4gcy5kaW0gPT09IGRpbSk7CiAgICBjb25zdCBmb3VuZCA9IChmaW5kaW5ncyB8fCBbXSkuZmluZChmID0+IGYgJiYgZi5kaW0gPT09IGRpbSk7CiAgICByZXR1cm4gewogICAgICBzdGF0dXM6IGZvdW5kID8gZm91bmQuc3RhdHVzIDogKG1pbmUubGVuZ3RoID8gJycgOiAiRG9uJ3Qga25vdyB5ZXQiKSwKICAgICAgc2lnbmFsczogbWluZSwKICAgICAgY29kZXM6IG5ldyBTZXQobWluZS5tYXAocyA9PiBzLmNvZGUpKSwKICAgIH07CiAgfTsKICBjb25zdCByb290ID0gaW5mbygncm9vdCcpLCBsZWFkID0gaW5mbygnbGVhZCcpLCBmdW5kID0gaW5mbygnZnVuZCcpOwogIGNvbnN0IG5vdyA9IHllYXIgfHwgKHByb2ZpbGUgJiYgcHJvZmlsZS55ZWFyKTsKCiAgY29uc3QgcGlja2VkID0gWwogICAgcm9vdFF1ZXN0aW9uKHJvb3Quc3RhdHVzLCByb290LnNpZ25hbHMsIHJvb3QuY29kZXMsIG5vdyksCiAgICBsZWFkUXVlc3Rpb24obGVhZC5zdGF0dXMsIGxlYWQuY29kZXMpLAogICAgZnVuZFF1ZXN0aW9uKGZ1bmQuc3RhdHVzLCBmdW5kLnNpZ25hbHMsIGZ1bmQuY29kZXMpLAogIF0uZmlsdGVyKEJvb2xlYW4pLnNvcnQoKGEsIGIpID0+IGEucmFuayAtIGIucmFuaykubWFwKHggPT4geC50ZXh0KTsKCiAgZm9yIChjb25zdCBmIG9mIEZJTExFUlMpIGlmIChwaWNrZWQubGVuZ3RoIDwgMikgcGlja2VkLnB1c2goZik7CiAgcmV0dXJuIFsuLi5waWNrZWQsIExBU1RdOwp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgcXVlc3Rpb25zIH07Cgp9LAonZGV0ZWN0L29yZ2FuaXppbmcuanMnOmZ1bmN0aW9uKG1vZHVsZSxleHBvcnRzLHJlcXVpcmUpeyd1c2Ugc3RyaWN0JzsKLy8gRml4ZWQgcnVsZXMgZm9yIG9yZ2FuaXppbmcgLyBiYXNlLWJ1aWxkaW5nIC8gbWVtYmVyIGFjdGlvbi4gUHJlY2lzaW9uIGZpcnN0OgovLyBldmVyeSBwYXR0ZXJuIG5lZWRzIHdvcmRzIHRoYXQgZml4IHRoZSBwZW9wbGUtcG93ZXIgc2Vuc2Ugb2YgIm9yZ2FuaXplIi4KCmNvbnN0IHsgc2NvcGUgfSA9IHJlcXVpcmUoJ2NvcmUvc2NvcGUuanMnKTsKY29uc3QgeyBzdWJqZWN0IH0gPSByZXF1aXJlKCdjb3JlL3N1YmplY3QuanMnKTsKCi8vIFBlb3BsZSB3aG8gY2FuIGJlIG9yZ2FuaXplZC4gRGVsaWJlcmF0ZWx5IG5vICJ2b2x1bnRlZXJzIiwgImV2ZW50cyIsICJkb25vcnMiLgpjb25zdCBXSE8gPSAnKD86dGVuYW50cz98cmVudGVycz98d29ya2Vycz98cmlkZXJzP3xjbGVhbmVyc3xqYW5pdG9yc3xuYW5uaWVzfGZhcm1lcnN8ZmlzaGVyc3x2ZW5kb3JzfHN1cnZpdm9yc3xncmFuZHBhcmVudHN8cmVzaWRlbnRzP3xuZWlnaGJvcnM/fG5laWdoYm91cnM/fHBhcmVudHM/fGltbWlncmFudHM/fGZhcm13b3JrZXJzP3xkcml2ZXJzP3xzdHVkZW50c3x5b3V0aHx5b3VuZyBwZW9wbGV8c2VuaW9yc3xmYW1pbGllc3xjb21tdW5pdGllc3xjb21tdW5pdHkgbWVtYmVyc3xwZW9wbGV8aG9tZW93bmVyc3xkb21lc3RpYyB3b3JrZXJzfGRheSBsYWJvcmVyc3x2b3RlcnN8cGF0aWVudHN8cmlkZXJzfG1lbWJlcnMpJzsKY29uc3QgQURKID0gJyg/Oig/Omxvd1stIF1pbmNvbWV8bG93Wy0gXXdhZ2V8d29ya2luZ1stIF1jbGFzc3xwdWJsaWNbLSBdaG91c2luZ3xsb2NhbHxibGFja3xsYXRpbm98bGF0aW5hfGxhdGlueHxhc2lhbnxpbW1pZ3JhbnR8ZGlzYWJsZWR8eW91bmd8ZGlyZWN0bHkgYWZmZWN0ZWR8b3VyIG93bikgKXswLDN9JzsKLy8gIm9yZ2FuaXplIHBlb3BsZSB0byBjbGVhbiB1cCIgaXMgdm9sdW50ZWVyIHdvcmssIG5vdCBvcmdhbml6aW5nCmNvbnN0IE5PVF9DSE9SRSA9ICcoPyFbXi4hP117MCw2MH1cXGIoPzpjbGVhblstIF0/dXBzP3xnYWxhfGZ1bmRyYWlzZXJ8YmFrZSBzYWxlfGZvb2QgZHJpdmV8cG90bHVja3xmZXN0aXZhbHxmdW4gcnVufGNhcnBvb2xzP3xmaWVsZCB0cmlwcz98c2NoZWR1bGVzP3xwYXBlcndvcmt8Y2xvc2V0cz8pXFxiKSc7Cgpjb25zdCBNRU1CRVIgPSAnKD86bWVtYmVyc3x0ZW5hbnRzfHJlc2lkZW50c3x3b3JrZXJzfHBhcmVudHN8bGVhZGVyc3xyZW50ZXJzfG5laWdoYm9ycyknOwoKY29uc3QgQ09MTCA9ICcoPzpjb21taXR0ZWVzP3x1bmlvbnM/fGFzc29jaWF0aW9ucz98Y291bmNpbHM/fGNoYXB0ZXJzPyknOwpjb25zdCBOID0gJyg/Oig/Om92ZXIgfG1vcmUgdGhhbiB8bmVhcmx5IHxhYm91dCApPyg/OltcXGQsXSt8YSBkb3plbnxkb3plbnMgb2Z8aHVuZHJlZHMgb2YpICk/JzsKY29uc3QgUFJFID0gJyg/Oig/OnRoZXx0aGVpcnxvdXJ8ZmVsbG93fG90aGVyKSApPyg/OltcXHctXSsgKXswLDN9Pyc7Ci8vIFdobyBhY3RzLiAidGhleSIgaXMgY2hlY2tlZCBhZ2FpbnN0IHRoaXMgc2VudGVuY2UgYW5kIHRoZSBvbmUgYmVmb3JlLgpjb25zdCBBQ1QgPSBgKD86d2V8b3VyIG1lbWJlcnN8bWVtYmVyc3x0aGV5fCR7TUVNQkVSfXwoPzpvdXIgKT8oPzpyaWRlcnN8ZHJpdmVyc3xjbGVhbmVyc3xqYW5pdG9yc3xmYXJtZXJzfGZpc2hlcnN8dmVuZG9yc3xmYW1pbGllc3x5b3V0aHxzdHVkZW50c3xzZW5pb3JzfG5laWdoYm91cnMpKWA7CmNvbnN0IEhBVkUgPSAnKD86KD86aGF2ZXxoYXN8aGFkfHRoZW58YWxsfGFsc298YWdhaW58XFx3K2x5KSApPyc7CmNvbnN0IFBVQkxJQyA9ICcoPzpjaXR5IGhhbGx8dG93biBoYWxsfHRoZSBjYXBpdG9sfHRoZSBzdGF0ZWhvdXNlfCg/OnRoZSApPyg/OlxcdysgKT8oPzpjb3VuY2lsfGhlYXJpbmd8Ym9hcmQgbWVldGluZ3xjb21taXNzaW9ufGxlZ2lzbGF0dXJlKSknOwovLyBwYXJhZGVzLCBjaGFyaXR5IHdhbGtzIGFuZCBmcmllbmRseSByYWxsaWVzIGFyZSBub3QgcHJlc3N1cmUgb24gYW55b25lCmNvbnN0IEZVTiA9ICcoPyFbXi4hP117MCw1MH1cXGIoPzpwYXJhZGV8NWt8d2Fsa1stIF0/YVstIF0/dGhvbnxmdW4gcnVufGJhbmR8ZmVzdGl2YWx8Y29uY2VydClcXGIpJzsKCmNvbnN0IFJVTEVTID0gWwogIFsnb3JnYW5pemluZycsIDMsIGBcXGIoPzp3ZXx3aG98dG98YW5kKSAoPzpcXHcrbHkgKT9vcmdhbml6KD86ZXxlcykgKD86d2l0aCApPyR7QURKfSR7V0hPfVxcYiR7Tk9UX0NIT1JFfWBdLAogIC8vICJUaGUgUHJvamVjdCBvcmdhbml6ZXMgdGhlIGFwcCBkZWxpdmVyeSByaWRlcnMiCiAgWydvcmdhbml6aW5nJywgMywgYFxcYig/Om9yZ2FuaXplc3x3ZSBvcmdhbml6ZXxvcmdhbml6aW5nKSAke1BSRX0ke1dIT31cXGIoPyEnKSR7Tk9UX0NIT1JFfWBdLAogIFsnb3JnYW5pemluZycsIDMsIGBcXGIke1dIT30gKD86YXJlIHxoYXZlIGJlZW4gKT9vcmdhbml6KD86ZXxpbmcpICg/OmZvciAoPzpwb3dlcnxqdXN0aWNlfGNoYW5nZXx0aGVpciByaWdodHN8b3VyIHJpZ2h0c3xiZXR0ZXIpfHRvICg/OndpbnxkZW1hbmR8ZmlnaHR8c3RvcHxjaGFuZ2V8cGFzcykpXFxiYF0sCiAgWydvcmdhbml6aW5nJywgMywgYFxcYig/OmhlbHB8aGVscHN8aGVscGluZ3x0cmFpbnx0cmFpbnN8c3VwcG9ydHxzdXBwb3J0cykgJHtQUkV9JHtXSE99ICg/OnRvICk/KD86Zm9ybXxzdGFydHxidWlsZHxydW58bGF1bmNoKSg/OmluZyk/ICg/Oig/OnRoZWlyfGF8YW4pICk/KD86b3duICk/KD86W1xcdyctXSsgKT8ke0NPTEx9XFxiYF0sCiAgWydvcmdhbml6aW5nJywgMywgYFxcYig/OiR7V0hPfXx3ZSkgKD86KD86YXJlfGhhdmUgYmVlbnxoYXZlKSApPyg/OmZvcm18Zm9ybXN8Zm9ybWVkfGZvcm1pbmcpICg/Oig/OnRoZWlyfG91cnxhfGFuKSApPyg/Om93biApPyg/OnRlbmFudHM/Jz98cmVudGVycz8nP3x3b3JrZXJzPyc/fGJ1aWxkaW5nfHNob3B8YmxvY2spICR7Q09MTH1cXGJgXSwKICBbJ29yZ2FuaXppbmcnLCAzLCBgXFxiKD86c2lnbnxzaWduc3xzaWduaW5nfHNpZ25lZCkgdXAgKD86dGhlaXIgfG91ciApPyg/Om5laWdoYm9yc3xjb3dvcmtlcnN8Y28td29ya2VycylcXGJ8XFxiKD86dGFsa3x0YWxrc3x0YWxraW5nKSAoPzp0b3x3aXRoKSAoPzp0aGVpciApPyg/Om5laWdoYm9yc3xjb3dvcmtlcnN8Y28td29ya2VycykgYWJvdXQgKD86XFx3KyApPyg/OnVuaW9ufG9yZ2FuaXppbmd8YWN0aW5nIHRvZ2V0aGVyKVxcYmBdLAogIFsnb3JnYW5pemluZycsIDIsICdcXGIoPzpjb21tdW5pdHl8dGVuYW50fHdvcmtlcnxsYWJvcnxncmFzc3Jvb3RzfHlvdXRofHBhcmVudCkgb3JnYW5pemluZ1xcYig/ISAoPzpjb21taXR0ZWUgZm9yIHRoZSAoPzpnYWxhfGV2ZW50KSkpJ10sCiAgWydvcmdhbml6aW5nJywgMiwgJ1xcYig/OndlIGFyZXxpc3xhcykgYW4/ICg/OlxcdytbLSBdKXswLDJ9b3JnYW5pemluZyAoPzpncm91cHxwcm9qZWN0fGNlbnRlcnxuZXR3b3JrfGNvbGxlY3RpdmV8aW5zdGl0dXRlKVxcYiddLAogIFsnb3JnYW5pemluZycsIDIsICJcXGJvdXIgKD86KD8hZXZlbnR8cHJvZmVzc2lvbmFsfHBhcnR5fHdlZGRpbmd8Y2xvc2V0fGNvbmZlcmVuY2V8Z2FsYXxmZXN0aXZhbClbXFx3LV0rICk/b3JnYW5pemVycyAoPzooPzphbHNvfHRoZW4pICk/KD86aGVscHxoZWxwc3x3ZW50fGdvfGtub2NrfG1lZXR8d29yayB3aXRofHRyYWlufHNpZ258dmlzaXQpXFxiKD8hW14uIT9dezAsNjB9XFxiKD86ZXZlbnRzP3xjbG9zZXRzP3x3ZWRkaW5ncz98Y29uZmVyZW5jZSlcXGIpIl0sCiAgWydvcmdhbml6aW5nJywgMiwgYFxcYig/OmJ1aWxkfGJ1aWxkc3xidWlsZGluZykgKD86dGVuYW50fHdvcmtlcnxyZW50ZXJ8Y29tbXVuaXR5fHBlb3BsZXxwYXJlbnR8eW91dGh8bmVpZ2hib3Job29kKSBwb3dlclxcYnxcXGJicmluZyg/OnN8aW5nKT8gJHtQUkV9JHtXSE99IHRvZ2V0aGVyIHRvICg/OmRlbWFuZHxmaWdodHx3aW58cHJlc3N1cmV8cHVzaHxzdG9wfGNoYW5nZSlcXGJgXSwKICBbJ29yZ2FuaXppbmcnLCAyLCAnXFxiKD86d2UgKD86YXJlICk/fHdlXFx4MjdyZSApKD86cmVnaXN0ZXJ8cmVnaXN0ZXJpbmcpICg/Om5ldyApPyg/OnZvdGVyc3xwZW9wbGUsIG9uZSBbXi4hP117MCw0MH1hdCBhIHRpbWUpXFxiJ10sCiAgWydiYXNlLWJ1aWxkaW5nJywgMywgJ1xcYmJhc2VbLSBdYnVpbGRpbmdcXGJ8XFxiKD86YnVpbGR8YnVpbGRzfGJ1aWxkaW5nKSAoPzphfG91cnx0aGV8dGhlaXIpICg/Oig/Om1hc3N8Z3Jhc3Nyb290c3xtZW1iZXIpICk/YmFzZSBvZiAoPzptZW1iZXJzfGxlYWRlcnMpXFxiJ10sCiAgWydiYXNlLWJ1aWxkaW5nJywgMywgYFxcYig/OndlIGFyZXx3ZSdyZXx3ZSBoYXZlfHdlJ3ZlIGJ1aWx0fHdlIGJ1aWx0fGJ1aWxkaW5nfGJ1aWxkc3xncm93biAoPzppbik/dG8pICg/Om5vdyApPyg/OmF8b3VyKSBiYXNlIG9mICR7Tn0oPzooPyFjdXN0b21lcnxkb25vcnxjbGllbnR8dGF4KVtcXHctXSsgKXswLDN9PyR7V0hPfVxcYmBdLAogIFsnYmFzZS1idWlsZGluZycsIDMsICdcXGIoPzptZW1iZXJbLSBdYmFzZWR8bWVtYmVyc2hpcFstIF1iYXNlZHxiYXNlWy0gXWJ1aWxkaW5nKSAoPzpjb21tdW5pdHkgKT8oPzpvcmdhbml6YXRpb258Z3JvdXB8dW5pb24pXFxiJ10sCiAgWydiYXNlLWJ1aWxkaW5nJywgMywgIlxcYig/OnRlbmFudHM/Jz98d29ya2Vycyc/fHJlbnRlcnMnPykgdW5pb25zP1xcYig/ISAoPzpzdGF0aW9ufGJ1aWxkaW5nfGhhbGwgcmVudGFsKSkiLCAnc2VsZiddLAogIFsnYmFzZS1idWlsZGluZycsIDIsICdcXGJkb29yWy0gXT9rbm9jayg/OmluZ3xlZHxzKT9cXGIoPyFbXi4hP117MCw2MH1cXGIoPzpzYWxlc3xkb25hdGlvbnM/fGZ1bmRyYWlzXFx3KnxjYW5uZWR8Zm9vZCBkcml2ZSlcXGIpfFxcYmtub2NrKD86aW5nfGVkfHMpPyAoPzpvbiApPyg/OlxcZFtcXGQsXSogKT9kb29yc1xcYig/IVteLiE/XXswLDYwfVxcYig/OnNhbGVzfGRvbmF0aW9ucz98ZnVuZHJhaXNcXHcqfGRlbGl2ZXJcXHcqfGNhcm9sXFx3KilcXGIpJ10sCiAgWydiYXNlLWJ1aWxkaW5nJywgMiwgYFxcYmRvb3IgYnkgZG9vclxcYlteLiE/XXswLDgwfVxcYig/Omtub2NraW5nfHNpZ25pbmcgdXB8bGlzdGVuaW5nKVxcYnxcXGIoPzpvdXIgb3JnYW5pemVyc3xvdXIgbWVtYmVyc3xtZW1iZXJzfHdlKSAoPzpnb3xnb2VzfHdlbnQpIGRvb3JbLSBddG9bLSBdZG9vclxcYig/IVteLiE/XXswLDYwfVxcYig/OnNlbGxcXHcqfHNhbGVzfGNvbGxlY3RcXHcqfGRlbGl2ZXJcXHcqfGNhcm9sXFx3Knxkb25hdFxcdyopXFxiKWBdLAogIFsnYmFzZS1idWlsZGluZycsIDIsIGBcXGJsZWFkZXJzaGlwICg/OmRldmVsb3BtZW50fHRyYWluaW5ncz8pICg/Om9mfGZvcnxhbW9uZykgKD86b3VyICk/KD86bWVtYmVyc3x0ZW5hbnRzfHJlc2lkZW50c3x3b3JrZXJzfHBhcmVudHN8cmVudGVyc3xuZWlnaGJvcnMpXFxiKD8hW14uIT9dezAsNDB9XFxiKD86aG9zcGl0YWx8bWVkaWNhbHxwaHlzaWNpYW5zPylcXGIpfFxcYig/OmRldmVsb3B8ZGV2ZWxvcHN8ZGV2ZWxvcGluZ3x0cmFpbnx0cmFpbnN8dHJhaW5pbmcpICg/Om91ciApPyg/Om1lbWJlcnN8dGVuYW50c3xyZXNpZGVudHN8d29ya2Vyc3xwYXJlbnRzKSAoPzphc3x0byBiZWNvbWV8aW50bykgKD86XFx3KyApPyg/OmxlYWRlcnN8b3JnYW5pemVycylcXGJgXSwKICBbJ2Jhc2UtYnVpbGRpbmcnLCAyLCAnXFxiY29tbWl0dGVlcyBpbiAoPzpcXHcrICk/KD86YnVpbGRpbmdzfHNob3BzfHdvcmtwbGFjZXN8d29ya3NpdGVzfHdhcmVob3VzZXN8bmVpZ2hib3Job29kc3x0cmFpbGVyIHBhcmtzKVxcYnxcXGIoPzp3b3JrZXJ8dGVuYW50fHJlbnRlcnxyaWRlcnxidWlsZGluZ3xzaG9wKSBjb21taXR0ZWVzICg/Om1lZXR8aW58cnVufGRlY2lkZXxhZHZpc2UpXFxiJ10sCiAgWydiYXNlLWJ1aWxkaW5nJywgMiwgJ1xcYltcXGQsXSsgZHVlc1stIF1wYXlpbmcgKD86dGVuYW50fHdvcmtlcnxyZW50ZXJ8cmVzaWRlbnR8cGFyZW50fGZhbWlseSkgKD86bWVtYmVyc3xob3VzZWhvbGRzKVxcYiddLAogIFsnbWVtYmVyLWFjdGlvbicsIDMsIGBcXGIke0FDVH0gJHtIQVZFfSg/OnRlc3RpZmllZHxwaWNrZXRlZHx3ZW50IG9uIHN0cmlrZXx3YWxrZWQgb2ZmIHRoZSBqb2J8bG9iYmllZHxwcm90ZXN0ZWR8b2NjdXBpZWQpXFxiJHtGVU59YF0sCiAgWydtZW1iZXItYWN0aW9uJywgMywgYFxcYiR7QUNUfSAke0hBVkV9KD86cmFsbGllZCg/ISAoPzphcm91bmR8cm91bmR8YmVoaW5kfHRvICg/OnJhaXNlfGhlbHB8Y29sbGVjdHxzdXBwb3J0fHNhdmUgdGhlICg/OmRhdGV8Z2FyZGVuKSkpKXxtYXJjaGVkKVxcYiR7RlVOfWBdLAogIFsnbWVtYmVyLWFjdGlvbicsIDMsIGBcXGIke0FDVH0gJHtIQVZFfSg/OnBhY2tlZHxmaWxsZWR8Y3Jvd2RlZCkgKD86KD86dGhlfGF8ZXZlcnkpICk/KD86YnVzZXN8JHtQVUJMSUN9fGhlYXJpbmcgcm9vbXxjaGFtYmVycz8pXFxiYF0sCiAgWydtZW1iZXItYWN0aW9uJywgMywgYFxcYiR7QUNUfSAke0hBVkV9KD86c3Bva2V8c3Bva2Ugb3V0fHNob3dlZCB1cHx0dXJuZWQgb3V0fGxpbmVkIHVwIHRvIHNwZWFrKSAoPzphdHxiZWZvcmUpICR7UFVCTElDfVxcYmBdLAogIFsnbWVtYmVyLWFjdGlvbicsIDMsIGBcXGIke0FDVH0gJHtIQVZFfSg/OmRlbGl2ZXJlZHxicm91Z2h0fHByZXNlbnRlZHxoYW5kWy0gXWRlbGl2ZXJlZCkgKD86dGhlaXJ8b3VyKSAoPzpkZW1hbmRzfHBldGl0aW9ucz8pXFxifFxcYiR7QUNUfSAke0hBVkV9KD86d3JvdGV8Z2F2ZXxkZWxpdmVyZWQpIHRlc3RpbW9ueVxcYnxcXGIke0FDVH0gJHtIQVZFfSg/OmNvbmZyb250ZWR8bWV0IGZhY2UgdG8gZmFjZSB3aXRoKSAoPzp0aGUgfHRoZWlyIHxvdXIgKT8oPzptYXlvcnxsYW5kbG9yZHxsYXdtYWtlcnN8bGVnaXNsYXRvcnN8Y291bmNpbClcXGJgXSwKICBbJ21lbWJlci1hY3Rpb24nLCAzLCBgXFxiKD86cmVudCBzdHJpa2VzP3xyZW50Wy0gXXN0cmlraW5nKVxcYnxcXGIke0FDVH0gJHtIQVZFfSg/OnN0b3BwZWQgcGF5aW5nfHdpdGhoZWxkfGFyZSB3aXRoaG9sZGluZykgKD86KD86dGhlaXJ8b3VyfHRoZSkgKT9yZW50XFxiYF0sCiAgWydtZW1iZXItYWN0aW9uJywgMiwgJ1xcYig/OnBpY2tldCBsaW5lcz98cGlja2V0ZWR8cGlja2V0aW5nfCg/OmhlbGR8aG9sZHN8aG9sZCkgKD86YSApP3BpY2tldHM/fCg/OndlfG1lbWJlcnN8d29ya2Vyc3x0ZW5hbnRzfHJlc2lkZW50cykgKD86XFx3KyApP3BpY2tldClcXGInXSwKXS5tYXAoKFtjb2RlLCBzdHJlbmd0aCwgc3JjLCBuZWVkXSkgPT4gKHsgY29kZSwgc3RyZW5ndGgsIG5lZWQsIHJlOiBuZXcgUmVnRXhwKHNyYywgJ2cnKSB9KSk7CgovLyBTZW50ZW5jZXMgYWJvdXQgd2hvIGEgZnVuZGVyIGdpdmVzIHRvLCBub3Qgd2hhdCB0aGUgZ3JvdXAgZG9lcwpjb25zdCBGVU5ERUQgPSAvXGIoPzpncmFudGVlcz98d2UgKD86ZnVuZHxtYWtlIGdyYW50cyB0b3xnaXZlIGdyYW50cyB0byl8b3VyIHBhcnRuZXJzPylcYi87CmNvbnN0IFBFT1BMRSA9IG5ldyBSZWdFeHAoYFxcYiR7V0hPfVxcYmApOwoKLy8gSGlzdG9yeSBsZXNzb25zLCBqb2IgYWRzIGFuZCBob2JieSBzZW5zZXMgdGhhdCBzaGFyZSB0aGUgd29yZHMKY29uc3QgU0VOVEVOQ0VfU0tJUCA9IC9cYig/Om9yZ2FuaXplZCBjcmltZXwoPzpoaXN0b3J5fGJvb2t8ZmlsbXxleGhpYml0fGxlY3R1cmV8Y291cnNlfGNsYXNzfG11c2V1bSkgKD86b2Z8b258YWJvdXQpW14uIT9dezAsNjB9KD86cmVudCBzdHJpa2V8b3JnYW5pemluZ3xwaWNrZXR8dGVuYW50IHVuaW9uKXxwaWNrZXQgZmVuY2VzPylcYi87CgpmdW5jdGlvbiBkZXRlY3Qoc2VudGVuY2VzLCBjdHgpIHsKICBjb25zdCBvdXQgPSBbXTsKICBsZXQgcHJldiA9IG51bGw7CiAgZm9yIChjb25zdCBzIG9mIHNlbnRlbmNlcykgewogICAgY29uc3QgdCA9IHMubm9ybTsKICAgIGNvbnN0IGJlZm9yZSA9IHByZXYgJiYgKHByZXYuYmxvY2sgPT09IHMuYmxvY2sgfHwgcHJldi5oZWFkaW5nID09PSBzLmhlYWRpbmcpID8gcHJldi5ub3JtIDogJyc7CiAgICBwcmV2ID0gczsKICAgIGlmIChTRU5URU5DRV9TS0lQLnRlc3QodCkpIGNvbnRpbnVlOwogICAgLy8gaHlwaGVuYXRlZCB3b3JkcyByZWFkIGFzIGEgcXVvdGUgc2lnbmF0dXJlIGluIHN1YmplY3QuanMKICAgIGNvbnN0IHdobyA9IHN1YmplY3QoeyB0ZXh0OiBzLnRleHQucmVwbGFjZSgvKFx3KS0oPz1cdykvZywgJyQxICcpIH0sIGN0eCk7CiAgICBpZiAod2hvID09PSAnb3RoZXInKSBjb250aW51ZTsKICAgIGNvbnN0IHNlZW4gPSBuZXcgU2V0KCk7CiAgICBmb3IgKGNvbnN0IHsgY29kZSwgc3RyZW5ndGgsIG5lZWQsIHJlIH0gb2YgUlVMRVMpIHsKICAgICAgaWYgKHNlZW4uaGFzKGNvZGUpIHx8IChuZWVkID09PSAnc2VsZicgJiYgd2hvICE9PSAnc2VsZicpKSBjb250aW51ZTsKICAgICAgaWYgKGNvZGUgIT09ICdvcmdhbml6aW5nJyAmJiBGVU5ERUQudGVzdCh0KSkgY29udGludWU7CiAgICAgIHJlLmxhc3RJbmRleCA9IDA7CiAgICAgIGxldCBtOwogICAgICB3aGlsZSAoKG0gPSByZS5leGVjKHQpKSkgewogICAgICAgIC8vICJ0aGV5IiBjb3VudHMgb25seSB3aGVuIHBlb3BsZSB3ZXJlIGp1c3QgbmFtZWQKICAgICAgICBpZiAobVswXS5zdGFydHNXaXRoKCd0aGV5ICcpICYmICFQRU9QTEUudGVzdChgJHtiZWZvcmV9ICR7dC5zbGljZSgwLCBtLmluZGV4KX1gKSkgY29udGludWU7CiAgICAgICAgY29uc3QgYyA9IHNjb3BlKHQsIG0uaW5kZXgsIG0uaW5kZXggKyBtWzBdLmxlbmd0aCk7CiAgICAgICAgaWYgKGMubmVnYXRlZCB8fCBjLnBsYW5uZWQgfHwgYy5oeXBvdGhldGljYWwgfHwgYy5hc2tlZCkgY29udGludWU7CiAgICAgICAgc2Vlbi5hZGQoY29kZSk7CiAgICAgICAgb3V0LnB1c2goeyBkaW06ICdyb290JywgY29kZSwgcG9sYXJpdHk6IDEsIHN0cmVuZ3RoLCBpOiBzLmksIHF1b3RlOiBzLnRleHQsIG1hdGNoOiBtWzBdLCBsYW5nOiAnZW4nIH0pOwogICAgICAgIGJyZWFrOwogICAgICB9CiAgICB9CiAgfQogIHJldHVybiBvdXQ7Cn0KCm1vZHVsZS5leHBvcnRzID0geyBuYW1lOiAnb3JnYW5pemluZycsIGRldGVjdCB9OwoKfSwKJ2NvcmUvc2NvcGUuanMnOmZ1bmN0aW9uKG1vZHVsZSxleHBvcnRzLHJlcXVpcmUpeyd1c2Ugc3RyaWN0JzsKLy8gSXMgdGhlIG1hdGNoIHJlYWxseSBhIGNsYWltIGFib3V0IG5vdz8gTG9va3Mgb25seSBhdCBuZWFyYnkgd29yZHMsIHNvIGNvc3QgcGVyIGNhbGwgaXMgZml4ZWQuCgpjb25zdCBCQUNLID0gMzAwOwoKLy8gUGhyYXNlcyB0aGF0IGhvbGQgYSBuZWdhdG9yIGJ1dCBkbyBub3QgbmVnYXRlLiBCbGFua2VkIGF0IGVxdWFsIGxlbmd0aCBzbyBvZmZzZXRzIGhvbGQuCmNvbnN0IEhBUk1MRVNTID0gL1xibm90ICg/Om9ubHl8anVzdHxtZXJlbHl8c2ltcGx5fHRvIG1lbnRpb24pXGJ8XGJubyAoPzpkb3VidHxtYXR0ZXJ8d29uZGVyKVxifFxid2l0aG91dCAoPzphIGRvdWJ0fHF1ZXN0aW9ufGV4Y2VwdGlvbnxmYWlsKVxifFxibm90aGluZyBhYm91dCB1cyw/ICg/Oi0gKT93aXRob3V0IHVzXGJ8XGIoPzpuZXZlcnxub3R8d29uJ3R8d2lsbCBub3R8aGF2ZW4ndHxoYXZlIG5vdCkgKD86c3RvcHxzdG9wc3xzdG9wcGVkfGdpdmUgdXB8Z2l2ZW4gdXB8Z2F2ZSB1cHxiYWNrKD86ZWQpPyBkb3duKVxiL2c7CgovLyBXaGVyZSBvbmUgY2xhdXNlIHN0b3BzIGFuZCB0aGUgbmV4dCBiZWdpbnMuCmNvbnN0IEVER0UgPSAvWzshP118Wy46XSg/PSApfCAtIHxcYig/OmJ1dHxob3dldmVyfGFsdGhvdWdofHRob3VnaHx3aGVyZWFzfGV4Y2VwdHx1bnRpbClcYnwsICg/OnlldHx3aGlsZXx3aGljaHxzb3xiZWNhdXNlKVxifCw/IGFuZCAoPz0oPzp3ZXxvdXJ8dGhleSlcYil8LCAoPz0oPzp3ZXxvdXJ8dGhleXxtZW1iZXJzfHRlbmFudHN8d29ya2Vyc3xyZXNpZGVudHN8dG9kYXl8bm93fGluc3RlYWQpXGIpL2c7Ci8vICJpZiB3ZSAuLi4sIHdlIC4uLiIgc3RheXMgY29uZGl0aW9uYWwgYWNyb3NzIHRoZSBjb21tYS4KY29uc3QgSEFSRF9FREdFID0gL1s7IT9dfFwuKD89ICl8XGIoPzpidXR8aG93ZXZlcilcYi9nOwoKY29uc3QgTk9UX1ZFUkIgPSAvXGIoPzpub3R8bmV2ZXJ8Y2Fubm90fG5vYm9keXxub25lfG5vcnxuZWl0aGVyfCg/OmZhaWx8ZmFpbHN8ZmFpbGVkfGZhaWxpbmd8dW5hYmxlfHJlZnVzZXxyZWZ1c2VzfHJlZnVzZWR8eWV0KSB0b3xzdG9wcGVkfGNlYXNlZClcYnxuJ3RcYi87Ci8vIFRoZXNlIG5lZ2F0ZSBvbmx5IHRoZSBwaHJhc2UgdGhhdCBmb2xsb3dzLCBzbyBhbnkgY29tbWEgZW5kcyB0aGVtLgpjb25zdCBOT1RfUEhSQVNFID0gL1xiKD86bm98d2l0aG91dHxsYWNrfGxhY2tzfGxhY2tpbmd8cmF0aGVyIHRoYW58aW5zdGVhZCBvZnxpbiBwbGFjZSBvZilcYlteLF0qJC87CmNvbnN0IE5PVF9BRlRFUiA9IC9eLD8gKD86aXN8YXJlfHdhc3x3ZXJlfGhhc3xoYXZlKSg/OiBub3R8bid0fCBuZXZlcikgKD86YmVlbiApPyg/Om91cnxzb21ldGhpbmd8cGFydHx3aGF0fGhvd3xhIGdvYWx8YSBwcmlvcml0eXxwb3NzaWJsZXx5ZXQpXGIvOwoKY29uc3QgUExBTiA9IC9cYig/Oig/OmhvcGV8aG9wZXN8aG9waW5nfHBsYW58cGxhbnN8cGxhbm5pbmd8YWltfGFpbXN8YWltaW5nfGludGVuZHxpbnRlbmRzfGludGVuZGluZ3xzdHJpdmV8c3RyaXZlc3xzdHJpdmluZ3xhc3BpcmV8YXNwaXJlc3xhc3BpcmluZ3xzZWVrfHNlZWtzfHNlZWtpbmd8d2FudHx3YW50c3xsb29raW5nfGdvaW5nfHByZXBhcmluZ3xhYm91dCkgdG98KD86Z29hbHxhaW18aG9wZXxkcmVhbXxwbGFufHZpc2lvbikgKD86aXN8d2FzKXwoPzp3b3JrfHdvcmtzfHdvcmtpbmd8YnVpbGR8YnVpbGRzfGJ1aWxkaW5nKSB0b3dhcmRzP3xkcmVhbSBvZnxkcmVhbXMgb2Z8ZW52aXNpb258ZW52aXNpb25zfGluIHRoZSBmdXR1cmV8c29tZWRheXxvbmUgZGF5KVxifFxid2lsbFxiKD8hICg/OmNvbnRpbnVlfGtlZXB8b2Z8cG93ZXIpXGIpfCdsbFxiKD8hICg/OmNvbnRpbnVlfGtlZXApXGIpLzsKY29uc3QgUExBTl9BRlRFUiA9IC9eLD8gKD86d2lsbFxiKD8hICg/OmNvbnRpbnVlfGtlZXApXGIpfGlzICg/Om91cnx0aGUpICg/OmdvYWx8YWltfGhvcGV8ZHJlYW18cGxhbnxuZXh0IHN0ZXApXGIpLzsKLy8gIndpbGwiIGFzIGEgbm91biBpcyBub3QgYSBwbGFuLgpjb25zdCBXSUxMX05PVU4gPSAvXGIoPzpwb2xpdGljYWx8ZnJlZXxnb29kfGxpdmluZ3xwb3B1bGFyfGNvbGxlY3RpdmV8dGhlfHRoZWlyfG91cnxhdCkgd2lsbFxiL2c7Cgpjb25zdCBNQVlCRSA9IC9cYig/OmNvdWxkfHdvdWxkfHNob3VsZHxtaWdodHxpbWFnaW5lfGltYWdpbmVzfHN1cHBvc2V8bWF5IGJlIGFibGUpXGIvOwpjb25zdCBNQVlCRV9BRlRFUiA9IC9eLD8gKD86Y291bGR8d291bGR8c2hvdWxkfG1pZ2h0KVxiLzsKY29uc3QgSUYgPSAvXGJpZiAoPzp3ZXxvdXJ8dGhlfGVub3VnaHxldmVyeXxhbGx8bW9yZSlcYnxcYndoYXQgaWZcYnxcYndoZXRoZXJcYi87Cgpjb25zdCBWRVJCID0gJyg/OmpvaW58ZG9uYXRlfGdpdmV8c2lnbnxzdXBwb3J0fGhlbHB8dm9sdW50ZWVyfGJlY29tZXxnZXQgaW52b2x2ZWR8dGFrZSBhY3Rpb258cnN2cHxyZWdpc3RlcnxjYWxsfGNvbnRhY3R8dGVsbHxlbWFpbHxzdGFuZCB3aXRofGNoaXAgaW58cGxlZGdlfGF0dGVuZHxjb21lfHN1YnNjcmliZXxvcmdhbml6ZSB3aXRofGZpZ2h0IHdpdGgpJzsKY29uc3QgQ09NTUFORCA9IG5ldyBSZWdFeHAoJ15bIlwnKCogXXswLDR9KD86KD86cGxlYXNlfHNvfG5vd3x0b2RheXxhbmQpWywgXXsxLDJ9KT8nICsgVkVSQiArICdcXGInKTsKY29uc3QgSU5WSVRFID0gL1xiKD86am9pbiB1c3xwbGVhc2UgKD86am9pbnxkb25hdGV8Z2l2ZXxzaWdufHN1cHBvcnR8aGVscCl8d2UgaW52aXRlIHlvdXx3ZSBuZWVkIHlvdXx3ZSBuZWVkIHlvdXJ8eW91IGNhbnx5b3VyICg/OmdpZnR8ZG9uYXRpb258c3VwcG9ydCkgKD86d2lsbHxjYW58aGVscHMpfCg/OndpbGx8Y2FufHdvdWxkKSB5b3UpXGIvOwoKZnVuY3Rpb24gY2xhdXNlU3RhcnQobm9ybSwgc3RhcnQsIGVkZ2UpIHsKICBjb25zdCBsbyA9IE1hdGgubWF4KDAsIHN0YXJ0IC0gQkFDSyk7CiAgLy8gUmVhZCBhIGxpdHRsZSBwYXN0IHN0YXJ0OiBzb21lIGVkZ2VzIGFyZSBvbmx5IGtub3duIGJ5IHRoZSB3b3JkIHRoYXQgZm9sbG93cy4KICBjb25zdCB3aW4gPSBub3JtLnNsaWNlKGxvLCBzdGFydCArIDIwKTsKICBsZXQgZnJvbSA9IGxvOwogIGVkZ2UubGFzdEluZGV4ID0gMDsKICBmb3IgKGxldCBtOyAobSA9IGVkZ2UuZXhlYyh3aW4pKSAmJiBsbyArIG0uaW5kZXggPCBzdGFydDspIGZyb20gPSBNYXRoLm1pbihzdGFydCwgbG8gKyBtLmluZGV4ICsgbVswXS5sZW5ndGgpOwogIHJldHVybiBmcm9tOwp9CgpmdW5jdGlvbiBpc1F1ZXN0aW9uKG5vcm0sIHN0YXJ0KSB7CiAgY29uc3QgaGl0ID0gL1s/IS5dKD89WyInKV17MCwzfSg/OiB8JCkpLy5leGVjKG5vcm0uc2xpY2Uoc3RhcnQsIHN0YXJ0ICsgNjAwKSk7CiAgcmV0dXJuICEhaGl0ICYmIGhpdFswXSA9PT0gJz8nOwp9CgpmdW5jdGlvbiBzY29wZShub3JtLCBzdGFydCwgZW5kKSB7CiAgY29uc3QgZnJvbSA9IGNsYXVzZVN0YXJ0KG5vcm0sIHN0YXJ0LCBFREdFKTsKICBjb25zdCBjbGVhbiA9IChzKSA9PiBzLnJlcGxhY2UoSEFSTUxFU1MsIChtKSA9PiAnXycucmVwZWF0KG0ubGVuZ3RoKSk7CiAgLy8gTmVnYXRvcnMgaW5zaWRlIHRoZSBtYXRjaCBhcmUgbGVmdCBhbG9uZTogIm5vIHBhaWQgc3RhZmYiIGlzIHRoZSBjbGFpbSBpdHNlbGYuCiAgY29uc3QgYmVmb3JlID0gY2xlYW4obm9ybS5zbGljZShmcm9tLCBzdGFydCkpOwogIGNvbnN0IHNwYW4gPSBub3JtLnNsaWNlKGZyb20sIGVuZCkucmVwbGFjZShXSUxMX05PVU4sICcgJyk7CiAgY29uc3QgYWZ0ZXIgPSBub3JtLnNsaWNlKGVuZCwgZW5kICsgNjApOwogIGNvbnN0IHdpZGUgPSBub3JtLnNsaWNlKGNsYXVzZVN0YXJ0KG5vcm0sIHN0YXJ0LCBIQVJEX0VER0UpLCBlbmQpOwogIHJldHVybiB7CiAgICBuZWdhdGVkOiBOT1RfVkVSQi50ZXN0KGJlZm9yZSkgfHwgTk9UX1BIUkFTRS50ZXN0KGJlZm9yZSkgfHwgTk9UX0FGVEVSLnRlc3QoYWZ0ZXIpLAogICAgcGxhbm5lZDogUExBTi50ZXN0KHNwYW4pIHx8IFBMQU5fQUZURVIudGVzdChhZnRlciksCiAgICBoeXBvdGhldGljYWw6IE1BWUJFLnRlc3Qoc3BhbikgfHwgTUFZQkVfQUZURVIudGVzdChhZnRlcikgfHwgSUYudGVzdCh3aWRlKSwKICAgIGFza2VkOiBpc1F1ZXN0aW9uKG5vcm0sIHN0YXJ0KSB8fCBDT01NQU5ELnRlc3Qobm9ybS5zbGljZShmcm9tLCBmcm9tICsgNjApKSB8fCBJTlZJVEUudGVzdChub3JtLnNsaWNlKGZyb20sIGVuZCkpLAogIH07Cn0KCm1vZHVsZS5leHBvcnRzID0geyBzY29wZSB9OwoKfSwKJ2NvcmUvc3ViamVjdC5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwovLyBXaG8gYSBzZW50ZW5jZSBjcmVkaXRzLiBQcmVjaXNpb24gbWF0dGVyczogcHJhaXNpbmcgYSBncm91cCBmb3IgYW5vdGhlcidzIHdpbiBpcyB0aGUgd29yc3QgZXJyb3IuCgovLyBXb3JkcyB0aGF0IGVuZCBhbiBvcmdhbml6YXRpb24tc3R5bGUgcHJvcGVyIG5hbWUuCmNvbnN0IEtJTkQgPSAnKD86Q29hbGl0aW9ufEFsbGlhbmNlfFVuaW9ufEFzc29jaWF0aW9ufEZlZGVyYXRpb258TmV0d29ya3xGb3VuZGF0aW9ufEZ1bmR8Q2VudGVyfENlbnRyZXxQcm9qZWN0fENvdW5jaWx8SW5zdGl0dXRlfFNvY2lldHl8Q29tbWl0dGVlfExlYWd1ZXxDb2xsZWN0aXZlfENvb3BlcmF0aXZlfENvLW9wfFBhcnRuZXJzaGlwfFRydXN0fEluaXRpYXRpdmV8T3JnYW5pemF0aW9ufE9yZ2FuaXNhdGlvbnxTZXJ2aWNlc3xNaW5pc3RyaWVzfENhdWN1c3xDYW1wYWlnbnxXb3JrZXJzfFRlbmFudHN8Q2h1cmNofENsaW5pYyknOwpjb25zdCBOQU1FRCA9IG5ldyBSZWdFeHAoJ1xcYigoPzpbQS1aXVtcXHdcJyYtXXswLDMwfSApezAsNH0nICsgS0lORCArICdcXGIoPzogKD86b2Z8Zm9yKSAoPzp0aGUgKT9bQS1aXVtcXHctXXswLDMwfSg/OiBbQS1aXVtcXHctXXswLDMwfSl7MCwyfSk/KScsICdnJyk7Ci8vICJPdXIgcGFydG5lciBYIiwgImdyYW50ZWVzIHN1Y2ggYXMiOiB0aGUgYWN0b3IgaXMgc29tZW9uZSB3ZSBrbm93LCBub3QgdXMuCmNvbnN0IE9USEVSX1JPTEUgPSAvXGIoPzpvdXJ8YSkgKD86cGFydG5lcnM/fGdyYW50ZWVzP3xhbGxpZXN8bWVtYmVyIG9yZ2FuaVtzel1hdGlvbnM/fGFmZmlsaWF0ZXM/fGZ1bmRlcnM/fHNwb25zb3JzP3xmcmllbmRzIGF0KVxiKD8hICg/OmFuZHwmKSAoPzp3ZXxpKVxiKXxcYig/OmdyYW50ZWVzP3xwYXJ0bmVycz98Z3JvdXBzfG9yZ2FuaVtzel1hdGlvbnMpICg/OnN1Y2ggYXN8bGlrZXxpbmNsdWRpbmcpXGJ8XGJ3ZSAoPzpmdW5kfGZ1bmRlZHxzdXBwb3J0fHN1cHBvcnRlZHxhd2FyZHxhd2FyZGVkfGdyYW50fGdyYW50ZWQpKD86IFx3Kyl7MCwzfSAoPzpncm91cHN8b3JnYW5pW3N6XWF0aW9uc3xub25wcm9maXRzKSAoPzp0aGF0fHdob3x3aGljaClcYi87CmNvbnN0IEdPVl9BQ1RPUiA9IC9cYig/OmxlZHxwYXNzZWR8bGF1bmNoZWR8aW50cm9kdWNlZHxvcmdhbmlbc3pdZWR8Y3JlYXRlZHxjaGFtcGlvbmVkfHdvbnxmaWxlZCkgYnkgKD86dGhlIHxhICk/KD86W1x3LV0rICl7MCwzfSg/OmNpdHkgY291bmNpbHxjb3VuY2lsfGxlZ2lzbGF0dXJlfG1heW9yfGdvdmVybm9yfGNvdW50eXxzdGF0ZXxzZW5hdG9yfHJlcHJlc2VudGF0aXZlfGRlcGFydG1lbnR8YWdlbmN5fGNvbW1pc3Npb258Ym9hcmQgb2Ygc3VwZXJ2aXNvcnN8Y29tcGFueXx1bml2ZXJzaXR5KVxifF4oPzp0aGUgKT8oPzpbXHctXSsgKXswLDJ9KD86Y2l0eSBjb3VuY2lsfGxlZ2lzbGF0dXJlfG1heW9yfGdvdmVybm9yfGNvdW50eSBjb21taXNzaW9ufGJvYXJkIG9mIHN1cGVydmlzb3JzfHN0YXRlIHNlbmF0ZXxzZW5hdG9yIFx3KykgKD86aGFzIHxoYXZlICk/KD86cGFzc2VkfGFwcHJvdmVkfHZvdGVkfHNpZ25lZHxhZG9wdGVkfGludHJvZHVjZWR8bGF1bmNoZWR8YW5ub3VuY2VkfGNyZWF0ZWQpXGIvOwovLyBTdGFmZiBiaW9ncmFwaHkgb2Ygam9icyBoZWxkIGVsc2V3aGVyZS4KY29uc3QgUEFTVF9KT0IgPSAvXGIoPzpiZWZvcmUgKD86am9pbmluZ3xjb21pbmcgdG98d29ya2luZyAoPzphdHx3aXRofGZvcikpfHByaW9yIHRvICg/OmpvaW5pbmd8Y29taW5nfHdvcmtpbmd8aGVyfGhpc3x0aGVpcil8cHJldmlvdXNseSw/ICg/OnM/aGV8dGhleSkgfCg/OnM/aGV8dGhleSkgKD86cHJldmlvdXNseXxmb3JtZXJseSlcYnxpbiAoPzpoZXJ8aGlzfHRoZWlyKSAoPzpwcmV2aW91c3xwcmlvcnxmb3JtZXJ8bGFzdCkgKD86cm9sZXxqb2J8cG9zaXRpb24pfCg/OnM/aGV8dGhleSkgKD86YWxzbyApPyg/OnNwZW50ICg/Olx3KyApezAsM30oPzp5ZWFyc3xkZWNhZGUpfHdvcmtlZCAoPzphc3xhdHxmb3IpfHNlcnZlZCBhc3xnb3QgKD86aGVyfGhpc3x0aGVpcikgc3RhcnQpKS9pOwovLyBBIG5ld3MgcXVvdGUgb3IgcmVwb3J0IGFib3V0IHNvbWVvbmUuCmNvbnN0IFNBSUQgPSAvWyJcdTIwMWRdLD8gKD86c2FpZHxzYXlzKSB8XGIoPzpzYWlkfHNheXN8YWNjb3JkaW5nIHRvfHJlcG9ydGVkKSAoPzp0aGUgKT8oPzptYXlvcnxzZW5hdG9yfGNvdW5jaWxtZW1iZXJ8Y291bmNpbCBtZW1iZXJ8Z292ZXJub3J8cmVwcmVzZW50YXRpdmV8c3Bva2VzcGVyc29ufFtBLVpdXHcrICg/OltBLVpdXHcrICk/b2YgdGhlXGIpLzsKY29uc3QgUEVSU09OQUwgPSAvXlsiXHUyMDFjJ10oPz0uKlxiKD86aXxteXxtZSlcYikvaTsKLy8gU2lnbmF0dXJlIGFmdGVyIGEgcXVvdGU6IHRoZSBkYXNoIG11c3Qgc3RhbmQgYXBhcnQsIHNvICJkdWVzLXBheWluZyB0ZW5hbnQiIGlzIG5vdCBvbmUuCmNvbnN0IFRIRVlfSEVMUEVEID0gLyg/OlsiXHUyMDFkLiE/XSA/Wy1cdTIwMTNcdTIwMTRdezEsMn18ICg/Oi0tP3xcdTIwMTN8XHUyMDE0KXxcdTIwMTQpID9bQS1aXVthLXpdKyg/OiBbQS1aXVwuP1thLXpdKik/LCAoPzphIHxhbiApPyg/OlthLXpdKyApPyg/OltDY11saWVudHxbUnJdZXNpZGVudHxbUHBdYXJ0aWNpcGFudHxbUHBdYXJlbnR8W1R0XWVuYW50fFtWdl1vbHVudGVlcnxbRGRdb25vcnxbTm5dZWlnaGJvcnxbTW1dZW1iZXIpXGJbXi4hP117MCw0MH1bLiE/XT8kLzsKLy8gVGhlIGdyb3VwIHRhbGtpbmcgYWJvdXQgaXRzZWxmIHdpdGhvdXQgIndlIi4KY29uc3QgT1dOID0gL14oPzp0aGlzICg/Omdyb3VwfG9yZ2FuaVtzel1hdGlvbnx1bmlvbnxjb2FsaXRpb258Y28tP29wfGNvb3BlcmF0aXZlKVxifCg/OnRoZXxvdXIpICg/Om1lbWJlcnNoaXB8bWVtYmVycylcYnxuZWlnaGJvdT9ycyBoZXJlXGJ8bWVtYmVyc1xiKXxcYm91ciAoPzpyZXNpZGVudHN8bWVtYmVyc3xuZWlnaGJvdT9ycylcYi9pOwovLyAiSm9pbiB0aGUgTGFudGVybiBTb2NpZXR5IiwgImdpdmUgdGhyb3VnaCBYIjogYW4gaW52aXRhdGlvbiwgbm90IGNyZWRpdCB0byBzb21lb25lLgpjb25zdCBJTlZJVEUgPSAvXig/OmpvaW58Z2l2ZXxkb25hdGV8YmVjb21lfHZpc2l0fGNvbWUpXGJ8XnlvdSBjYW5cYi9pOwoKY29uc3QgU0VMRl9XT1JEID0gL1xiKD86d2V8b3VyfG91cnN8dXN8d2UndmV8d2UncmV8d2UnbGx8d2UnZClcYi9pOwovLyAiVVMiIHRoZSBjb3VudHJ5IG11c3Qgbm90IHJlYWQgYXMgInVzIi4KY29uc3QgQ09VTlRSWSA9IC9cYig/OlVcLlNcLig/OkFcLik/fFVTKD86QSk/KSg/IVtcdyddKS9nOwpjb25zdCBBTExJRUQgPSAvXGIoPzp3aXRofGFsb25nc2lkZXx0b2dldGhlciB3aXRofGpvaW5lZCBieXxqb2luaW5nKVxiW14uIT9dezAsOTB9XGIoPzp3ZXxvdXIpXGJ8XGIoPzp3ZXxvdXIgbWVtYmVycylcYlteLiE/XXswLDkwfVxiKD86d2l0aHxhbG9uZ3NpZGV8dG9nZXRoZXIgd2l0aClcYnxcYig/OmFuZHwmKSAoPzp3ZXxvdXIpXGJ8XGJ3ZSAoPzphbmR8Jnxqb2luZWR8aGVscGVkfGNvLSkvaTsKCmNvbnN0IFNLSVAgPSBuZXcgU2V0KFsndGhlJywgJ29mJywgJ2ZvcicsICdhbmQnLCAnYScsICdhbicsICcmJywgJ2luJywgJ29uJywgJ2luYycsICdpbmMuJywgJ2xsYyddKTsKY29uc3QgR0VORVJJQyA9IG5ldyBTZXQoWydjb21tdW5pdHknLCAnY2VudGVyJywgJ2NvYWxpdGlvbicsICdhbGxpYW5jZScsICd1bmlvbicsICdwcm9qZWN0JywgJ25ldHdvcmsnLCAnZm91bmRhdGlvbicsICdmdW5kJywgJ2Fzc29jaWF0aW9uJywgJ2NvdW5jaWwnLCAnY2l0eScsICdjb3VudHknLCAndW5pdGVkJywgJ25vcnRoJywgJ3NvdXRoJywgJ2Vhc3QnLCAnd2VzdCcsICdlYXN0c2lkZScsICd3ZXN0c2lkZScsICdub3J0aHNpZGUnLCAnc291dGhzaWRlJywgJ25laWdoYm9yaG9vZCcsICdwZW9wbGUnLCAnZmFtaWx5JywgJ25hdGlvbmFsJywgJ2FtZXJpY2FuJywgJ25ldycsICdhY3Rpb24nLCAnanVzdGljZScsICd3b3JrZXJzJywgJ3RlbmFudHMnXSk7Cgpjb25zdCBmbGF0ID0gcyA9PiBzLnRvTG93ZXJDYXNlKCkucmVwbGFjZSgvW1x1MjAxOFx1MjAxOV0vZywgIiciKS5yZXBsYWNlKC9bXmEtejAtOScmXSsvZywgJyAnKS50cmltKCk7CgovLyBGdWxsIG5hbWUsIG5hbWUgd2l0aG91dCBsZWFkaW5nICJUaGUiL3RyYWlsaW5nICJJbmMiLCBhY3JvbnltLCBhbmQgZGlzdGluY3RpdmUgdHdvLXdvcmQgb3IgbG9uZyBvbmUtd29yZCBzdGFydHMuCmZ1bmN0aW9uIGFsaWFzZXMobmFtZSkgewogIGNvbnN0IGNsZWFuID0gU3RyaW5nKG5hbWUgfHwgJycpLnJlcGxhY2UoL1ssLl0/ICsoPzppbmN8bGxjfGx0ZClcLj8kL2ksICcnKS50cmltKCk7CiAgY29uc3Qgb3V0ID0geyBsb29zZTogW10sIGV4YWN0OiBbXSB9OwogIGlmICghY2xlYW4pIHJldHVybiBvdXQ7CiAgY29uc3QgZnVsbCA9IGZsYXQoY2xlYW4pLnJlcGxhY2UoL150aGUgLywgJycpOwogIGlmIChmdWxsLmxlbmd0aCA+IDIpIG91dC5sb29zZS5wdXNoKGZ1bGwpOwogIGNvbnN0IHBhcnRzID0gY2xlYW4uc3BsaXQoL1tccy1dKy8pLmZpbHRlcih3ID0+IHcgJiYgdy50b0xvd2VyQ2FzZSgpICE9PSAndGhlJyk7CiAgY29uc3QgbWFpbiA9IHBhcnRzLmZpbHRlcih3ID0+ICFTS0lQLmhhcyh3LnRvTG93ZXJDYXNlKCkpKTsKICBpZiAobWFpbi5sZW5ndGggPj0gMykgewogICAgb3V0LmV4YWN0LnB1c2gobWFpbi5tYXAodyA9PiB3WzBdLnRvVXBwZXJDYXNlKCkpLmpvaW4oJycpKTsKICAgIGNvbnN0IGFsbCA9IHBhcnRzLmZpbHRlcih3ID0+IHcgIT09ICcmJykubWFwKHcgPT4gd1swXS50b1VwcGVyQ2FzZSgpKS5qb2luKCcnKTsKICAgIGlmICghb3V0LmV4YWN0LmluY2x1ZGVzKGFsbCkpIG91dC5leGFjdC5wdXNoKGFsbCk7CiAgICBvdXQubG9vc2UucHVzaChmbGF0KG1haW4uc2xpY2UoMCwgMikuam9pbignICcpKSk7CiAgfQogIGlmIChtYWluLmxlbmd0aCA+PSAyKSB7CiAgICBjb25zdCBmaXJzdCA9IG1haW5bMF0udG9Mb3dlckNhc2UoKTsKICAgIGlmIChmaXJzdC5sZW5ndGggPj0gNSAmJiAhR0VORVJJQy5oYXMoZmlyc3QpKSBvdXQuZXhhY3QucHVzaChtYWluWzBdKTsKICAgIGlmIChtYWluLmxlbmd0aCA9PT0gMiAmJiBHRU5FUklDLmhhcyhmaXJzdCkpIG91dC5sb29zZS5wdXNoKGZsYXQobWFpbi5qb2luKCcgJykpKTsKICB9CiAgcmV0dXJuIG91dDsKfQoKZnVuY3Rpb24gZmluZFNlbGZOYW1lKHRleHQsIGFsKSB7CiAgY29uc3QgZiA9ICcgJyArIGZsYXQodGV4dCkgKyAnICc7CiAgZm9yIChjb25zdCBhIG9mIGFsLmxvb3NlKSB7CiAgICBjb25zdCBhdCA9IGYuaW5kZXhPZignICcgKyBhICsgJyAnKTsKICAgIGNvbnN0IHBvc3MgPSBhdCA8IDAgPyBmLmluZGV4T2YoJyAnICsgYSArICIncyAiKSA6IGF0OwogICAgaWYgKHBvc3MgPj0gMCkgcmV0dXJuIHRydWU7CiAgfQogIHJldHVybiBhbC5leGFjdC5zb21lKGEgPT4gbmV3IFJlZ0V4cCgnXFxiJyArIGEucmVwbGFjZSgvW15cd10vZywgJycpICsgJ1xcYicpLnRlc3QodGV4dCkpOwp9CgovLyBDYXBpdGFsaXplZCBvcmdhbml6YXRpb24gbmFtZXMgdGhhdCBhcmUgbm90IHRoaXMgZ3JvdXAuCmZ1bmN0aW9uIG90aGVyTmFtZXModGV4dCwgYWwpIHsKICBjb25zdCBmb3VuZCA9IFtdOwogIGZvciAoY29uc3QgbSBvZiB0ZXh0Lm1hdGNoQWxsKE5BTUVEKSkgewogICAgY29uc3QgbiA9IG1bMV0ucmVwbGFjZSgvXig/Oig/OlRoZXxPdXJ8V2V8SW58QXR8V2l0aHxBbmR8QXxBbnxXaGVufEFmdGVyfFRvZGF5fE5vdykgKSsvLCAnJyk7CiAgICBpZiAoIW4uaW5jbHVkZXMoJyAnKSkgY29udGludWU7IC8vIGEgbG9uZSAiVGVuYW50cyIgb3IgIkNvdW5jaWwiIGlzIG5vdCBhIG5hbWUKICAgIC8vICJPdXIgT3JnYW5pemluZyBDb21taXR0ZWUiIGlzIG91cnM7IHBhcnRuZXJzIHdlcmUgYWxyZWFkeSBjYXVnaHQgYWJvdmUuCiAgICBpZiAoL15PdXIgLy50ZXN0KG1bMV0pKSBjb250aW51ZTsKICAgIGlmICghZmluZFNlbGZOYW1lKG4sIGFsKSkgZm91bmQucHVzaCh7IG5hbWU6IG4sIGF0OiBtLmluZGV4IH0pOwogIH0KICByZXR1cm4gZm91bmQ7Cn0KCmZ1bmN0aW9uIHN1YmplY3Qoc2VudGVuY2UsIGN0eCkgewogIGNvbnN0IHMgPSBzZW50ZW5jZSB8fCB7fTsKICBjb25zdCB0ZXh0ID0gU3RyaW5nKHR5cGVvZiBzID09PSAnc3RyaW5nJyA/IHMgOiBzLnRleHQgfHwgcy5ub3JtIHx8ICcnKS5zbGljZSgwLCAyMDAwKTsKICBpZiAoIXRleHQpIHJldHVybiAndW5rbm93bic7CiAgY29uc3QgYWwgPSBhbGlhc2VzKGN0eCAmJiBjdHgubmFtZSk7CiAgY29uc3QgbG93ID0gdGV4dC50b0xvd2VyQ2FzZSgpLnJlcGxhY2UoL1tcdTIwMThcdTIwMTldL2csICInIik7CgogIGlmIChQRVJTT05BTC50ZXN0KHRleHQpIHx8IFRIRVlfSEVMUEVELnRlc3QodGV4dCkpIHJldHVybiAnb3RoZXInOwogIGlmIChQQVNUX0pPQi50ZXN0KHRleHQpKSByZXR1cm4gJ290aGVyJzsKICBpZiAoT1RIRVJfUk9MRS50ZXN0KGxvdykpIHJldHVybiAnb3RoZXInOwoKICBjb25zdCBuYW1lZCA9IGZpbmRTZWxmTmFtZSh0ZXh0LCBhbCk7CiAgY29uc3Qgd2UgPSBTRUxGX1dPUkQudGVzdCh0ZXh0LnJlcGxhY2UoQ09VTlRSWSwgJyAnKSk7CiAgaWYgKFNBSUQudGVzdCh0ZXh0KSkgcmV0dXJuICdvdGhlcic7CiAgaWYgKEdPVl9BQ1RPUi50ZXN0KGxvdykgJiYgIS9cYig/OndlfG91ciBtZW1iZXJzKVxiL2kudGVzdCh0ZXh0KSkgcmV0dXJuICdvdGhlcic7CgogIGNvbnN0IG90aGVycyA9IG90aGVyTmFtZXModGV4dCwgYWwpOwogIGlmIChJTlZJVEUudGVzdCh0ZXh0KSAmJiAhd2UpIHJldHVybiBuYW1lZCA/ICdzZWxmJyA6ICd1bmtub3duJzsKICBpZiAob3RoZXJzLmxlbmd0aCAmJiAhd2UgJiYgIW5hbWVkICYmIE9XTi50ZXN0KHRleHQpKSByZXR1cm4gJ3Vua25vd24nOwogIGlmIChvdGhlcnMubGVuZ3RoKSB7CiAgICBpZiAobmFtZWQpIHJldHVybiAnc2VsZic7CiAgICAvLyBBbGxpZXMgYXJlIGZpbmUgd2hlbiB3ZSBhcmUgYWxzbyBhbiBhY3Rvci4KICAgIGlmICh3ZSAmJiAoQUxMSUVELnRlc3QodGV4dCkgfHwgL1xid2VcYi9pLnRlc3QodGV4dC5zbGljZSgwLCBvdGhlcnNbMF0uYXQpKSkpIHJldHVybiAnc2VsZic7CiAgICBpZiAod2UpIHJldHVybiAndW5rbm93bic7CiAgICByZXR1cm4gJ290aGVyJzsKICB9CiAgcmV0dXJuIG5hbWVkIHx8IHdlID8gJ3NlbGYnIDogJ3Vua25vd24nOwp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgc3ViamVjdCB9OwoKfSwKJ2RldGVjdC93aW5zLmpzJzpmdW5jdGlvbihtb2R1bGUsZXhwb3J0cyxyZXF1aXJlKXsndXNlIHN0cmljdCc7Ci8vIENvbmNyZXRlIGNoYW5nZXMgYSBncm91cCBzYXlzIGl0IHdvbi4gQSBnb2FsLCBhIGdpZnQgb3IgYW5vdGhlciBncm91cCdzIHdpbiBlbWl0cyBub3RoaW5nLgpjb25zdCB7IHNjb3BlIH0gPSByZXF1aXJlKCdjb3JlL3Njb3BlLmpzJyk7CmNvbnN0IHsgc3ViamVjdCB9ID0gcmVxdWlyZSgnY29yZS9zdWJqZWN0LmpzJyk7CmNvbnN0IHsgd2hlbiB9ID0gcmVxdWlyZSgnY29yZS9kYXRlcy5qcycpOwoKLy8gUmVzdWx0IG5vdW5zLiAibGF3IiByZXN1bHRzIGNoYW5nZSBydWxlczsgImRlYWwiIHJlc3VsdHMgYmluZCBhIGNvbXBhbnkgb3Igb3duZXIuCmNvbnN0IExBVyA9IC9cYig/Omxhd3M/KD8hICg/OnNjaG9vbHxmaXJtfGNsaW5pY3xlbmZvcmNlbWVudHxvZmZpY2V8c3R1ZGVudCkpfG9yZGluYW5jZXM/fGxlZ2lzbGF0aW9ufGJpbGxzPyg/OiBvZiByaWdodHMpP3woPzpoYnxzYnxhYnxob3VzZSBiaWxsfHNlbmF0ZSBiaWxsfGFzc2VtYmx5IGJpbGwpID9cZHsxLDV9fGJhbGxvdCAoPzptZWFzdXJlfGluaXRpYXRpdmV8cXVlc3Rpb24pcz98KD86cHJvcG9zaXRpb258bWVhc3VyZSkgXGR7MSw0fVthLXpdP3xhbWVuZG1lbnR8bW9yYXRvcml1bXxyZW50ICg/OmNvbnRyb2x8c3RhYmlsaXphdGlvbnxjYXApfGp1c3RbLSBdY2F1c2UoPzogZXZpY3Rpb24pP3xyaWdodCB0byBjb3Vuc2VsfCg/OnBheXx3YWdlfHNhZmV0eXxsYWJvcikgc3RhbmRhcmR8KD86YmFufGNhcHxsaW1pdCkgb24gW2Etel17MywyMH18W2Etel17MiwyMH0gYWN0KVxiLzsKY29uc3QgREVBTCA9IC9cYig/Oig/OmNvbW11bml0eVstIF0pPyg/OmJlbmVmaXRzP3xiaW5kaW5nfHdyaXR0ZW58c2lnbmVkfGxlZ2FsbHkgYmluZGluZykgYWdyZWVtZW50cz98Y29sbGVjdGl2ZSBiYXJnYWluaW5nIGFncmVlbWVudHM/fGFncmVlbWVudHM/fGNvbnRyYWN0cz98c2V0dGxlbWVudHwoPzphfHRoZSkgZGVhbClcYi87CmNvbnN0IEdBSU4gPSAvXGIoPzpyZXBhaXJzfGZpeCAoPzp0aGV8b3VyfHRoZWlyKSAoPzpoZWF0fHJvb2Z8ZWxldmF0b3JzP3xib2lsZXJ8cGx1bWJpbmd8bGVha3N8bW9sZCl8bmV3ICg/OmJvaWxlcnM/fHJvb2ZzP3xlbGV2YXRvcnM/fHdpbmRvd3N8Y3Jvc3N3YWxrcz8pfGJhY2sgPyg/OndhZ2VzfHBheSl8KD86c3RvbGVufHVucGFpZCkgKD86d2FnZXN8dGlwcyl8cG9saWMoPzp5fGllcyl8cGFpZCAoPzpzaWNrfGZhbWlseSkgKD86bGVhdmV8ZGF5c3x0aW1lKXxzaWNrIGRheXN8bGl2aW5nIHdhZ2V8d2FnZSBmbG9vcnxtaW5pbXVtICg/OndhZ2V8cGF5KXxcJFxkezEsM30oPzpcLlxkXGQpPyAoPzphbiBob3VyfHBlciBob3VyfHdhZ2V8bWluaW11bSl8KD86cGF5IHx3YWdlICk/cmFpc2VzP3xyZW50ICg/OnJlZHVjdGlvbnM/fGZyZWV6ZXxyb2xsYmFjayl8dm90aW5nIHJpZ2h0c3xjcm9zc3dhbGtzP3xidXMgKD86cm91dGV8bGluZXxzZXJ2aWNlKXxhaXIgY29uZGl0aW9uaW5nfHRyYW5zbGF0KD86b3JzfGlvbiBzZXJ2aWNlcyl8cmVzdG9yYXRpdmUgW2Etel0rfCg/OlxkW1xkLF17MCw4fSApP2FmZm9yZGFibGUgKD86dW5pdHN8aG9tZXN8YXBhcnRtZW50cykpXGIvOwpjb25zdCBUSElORyA9IC9cYig/OnBpcGVsaW5lfGluY2luZXJhdG9yfGxhbmRmaWxsfCg/Om5ldyApPyg/OmphaWx8cHJpc29uKSg/OiBleHBhbnNpb24pP3xkZXRlbnRpb24gY2VudGVyfGRhdGEgY2VudGVyfGNvbXByZXNzb3Igc3RhdGlvbnxzdGFkaXVtfGhpZ2h3YXkgKD86ZXhwYW5zaW9ufHdpZGVuaW5nKXwoPzpwb3dlcnxnYXN8YXNwaGFsdHxjaGVtaWNhbHxjZW1lbnQpIHBsYW50fHBsYW50fHdhcmVob3VzZXxxdWFycnl8bWluZXwoPzphaXIgfHdhdGVyIHxidWlsZGluZyB8em9uaW5nICk/cGVybWl0fHJlem9uaW5nfHByb2plY3R8ZGV2ZWxvcG1lbnR8ZGVtb2xpdGlvbnxwcml2YXRpemF0aW9ufHNlbGxbLSBdb2ZmfCg/OnNjaG9vbCB8Y2xpbmljIHxob3NwaXRhbCB8bGlicmFyeSB8YnJhbmNoICk/Y2xvc3VyZXM/fCg/OnJlbnR8ZmFyZXxyYXRlfGZlZXx0b2xsKSAoPzppbmNyZWFzZXM/fGhpa2VzPyl8KD86YnVkZ2V0IHxzZXJ2aWNlICk/Y3V0c3xtYXNzIGV2aWN0aW9ucz98KD86cGxhbnxwcm9wb3NhbCkgdG8gW2Etel0rKVxiLzsKCi8vIFBhc3QgdGVuc2Ugb25seTogIndlIGZpZ2h0IHRvIHdpbiIgaXMgYSBnb2FsLgpjb25zdCBHRVQgPSAvXGIoPzp3b258c2VjdXJlZHxwYXNzZWQoPyEgKD86YXdheXxvdXR8b258Ynl8b3Zlcnxkb3dufHVwfGFsb25nfGFyb3VuZClcYil8ZW5hY3RlZHxhZG9wdGVkfGFwcHJvdmVkfHJhdGlmaWVkfG5lZ290aWF0ZWR8cmVjb3ZlcmVkfGZvcmNlZHxnb3R8c2lnbmVkfHJlYWNoZWR8c2V0fGNyZWF0ZWR8YmFubmVkfHJlc3RvcmVkfGFncmVlZCB0b3xleHRyYWN0ZWR8cHJlc3N1cmVkfG1hZGV8d3J1bmd8Y2xhd2VkIGJhY2spXGIvZzsKY29uc3QgU1RPUCA9IC9cYig/OnN0b3BwZWQoPyEgKD86Ynl8aW58YXR8dG8pXGIpfGJsb2NrZWR8ZGVmZWF0ZWR8aGFsdGVkfGtpbGxlZHxiZWF0IGJhY2t8YmVhdHxzaHV0IGRvd258ZGVyYWlsZWR8b3ZlcnR1cm5lZHxyZXBlYWxlZHxkZW5pZWR8cmVqZWN0ZWR8d2l0aGRyZXd8Y2FuY2VsbD9lZHxzY3JhcHBlZHxkcm9wcGVkfHB1bGxlZHxmb3VnaHQgb2ZmfHR1cm5lZCBiYWNrfHNhdmVkKVxiL2c7Ci8vIFJlc3VsdCBmaXJzdDogInRoZSBvcmRpbmFuY2UgaXMgbm93IGxhdyIsICJ0aGUgcGVybWl0IHdhcyBkZW5pZWQiLgpjb25zdCBQQVNTSVZFID0gL1xiKD86KD86d2FzIHx3ZXJlIHxiZWVuIHxnb3QgKSg/OmZpbmFsbHkgfGxhdGVyICk/KD86cGFzc2VkfGVuYWN0ZWR8cmF0aWZpZWR8YXBwcm92ZWR8YWRvcHRlZHxzaWduZWR8c2VjdXJlZHx3b258ZXh0cmFjdGVkfHJlc3RvcmVkfHN0b3BwZWR8YmxvY2tlZHxkZWZlYXRlZHxoYWx0ZWR8Y2FuY2VsbD9lZHxzY3JhcHBlZHx3aXRoZHJhd258ZGVuaWVkfHJlamVjdGVkfGRyb3BwZWR8a2lsbGVkKXxzaWduZWQgaW50byBsYXd8YmVjYW1lIGxhd3xpcyBub3cgKD86dGhlICk/bGF3fHBhc3NlZHx3aWxsIG5vdCBiZSBidWlsdHx3b24ndCBiZSBidWlsdHxpcyAoPzpkZWFkfG9mZiB0aGUgdGFibGUpKVxiL2c7CmNvbnN0IFNUT1BQRURfSVQgPSAvXGIoPzpzdG9wcGVkfGJsb2NrZWR8ZGVmZWF0ZWR8a2lsbGVkfGJlYXR8aGFsdGVkKSAoPzppdHx0aGVtfHRoYXR8dGhpcylcYi87Cgpjb25zdCBOT1RfQV9XSU4gPSAvXGIoPzphd2FyZHM/fGF3YXJkLXdpbm5pbmd8Z3JhbnRzPyg/ISBwZXJtaXRzPyl8cHJpemVzP3xjaGFtcGlvbnNoaXBzP3xyYWZmbGVzP3x0cm9waHl8dG91cm5hbWVudHxzY2hvbGFyc2hpcHM/fHJlY29nbml0aW9ufGhlYXJ0c3xsb3R0ZXJ5fGJpZHxtaWxlc3RvbmV8d2luLXdpbnxjb29rLW9mZnxjb250ZXN0fGdhbWV8bWF0Y2gpXGIvOwpjb25zdCBSRVZFUlNFRCA9IC9cYig/OnN0cnVjayBkb3dufG5vIGxvbmdlciBpbiAoPzpmb3JjZXxlZmZlY3QpfCg/Ondhc3x3ZXJlfGJlZW4pICg/OmxhdGVyICk/KD86cmVwZWFsZWR8b3ZlcnR1cm5lZHxyZXZlcnNlZHxndXR0ZWQpfHJvbGxlZCBpdCBiYWNrKVxiLzsKY29uc3QgQkVGT1JFX0JBRCA9IC9cYig/OnRvfHdpbGx8d291bGR8Y291bGR8c2hvdWxkfG11c3R8bWF5fG1pZ2h0fGNhbnxpZnx1bnRpbHx1bmxlc3N8aG9wZVtzZF0/fG5vdHxuZXZlcnxub3xuZWFybHl8YWxtb3N0KVxiKD86IFthLXonXXsxLDE1fSl7MCwyfSA/JC87CmNvbnN0IFdJU0ggPSAvXGIoPzp3ZSAoPzpuZWVkfHdhbnR8ZGVtYW5kfHNlZWt8YWltfGhvcGV8cGxhbil8ZmlnaHQoPzppbmcpPyAoPzpmb3J8dG8pfHB1c2goPzppbmcpPyAoPzpmb3J8dG8pfGFza2luZ3xjYWxsaW5nICg/OmZvcnxvbil8dXJnKD86ZXxpbmcpfGhlbHAgdXN8am9pbiB1c3xvdXIgZ29hbHM/fG5leHQgdXB8d29ya2luZyAoPzpmb3J8dG98dG93YXJkKXxjYW1wYWlnbig/OmluZyk/IGZvcnxzaG91bGR8bXVzdHx3b3VsZHxjb3VsZHxpZilcYi87CmNvbnN0IE1PTkVZX0JJTEwgPSAvXGIoPzptZWRpY2FsfHV0aWxpdHl8d2F0ZXJ8ZWxlY3RyaWN8ZW5lcmd5fGdhc3xwaG9uZXxob3NwaXRhbHxoZWF0aW5nfHRoZWlyfGhpc3xoZXJ8bXl8dW5wYWlkfHBheXxwYWlkfHBheWluZykgKD86XHd7MSwxMn0gKT9iaWxscz9cYi87CmNvbnN0IE9GRklDSUFMID0gL1xiKD86Y29uZ3Jlc3N8bGVnaXNsYXR1cmV8bGF3bWFrZXJzfGNvdW5jaWwoPzptZW1iZXJzKT98dm90ZXJzfGdvdmVybm9yfG1heW9yfHNlbmF0ZXxhc3NlbWJseXxib2FyZHxzdGF0ZXxjaXR5fGNvdW50eXxjb21taXNzaW9uKD86ZXJzKT98Y291cnR8anVkZ2V8YWdlbmN5fGRlcGFydG1lbnR8ZGlzdHJpY3QpXGIvOwpjb25zdCBDT01QQU5ZID0gL1xiKD86Y29tcGFueXxlbXBsb3llcnxsYW5kbG9yZHxvd25lcnM/fG1hbmFnZW1lbnR8ZGV2ZWxvcGVyfGNvcnBvcmF0aW9ufHVuaXZlcnNpdHl8aG9zcGl0YWx8c2Nob29sfGRpc3RyaWN0fGJvc3MoPzplcyk/fGNvbnRyYWN0b3J8Y2hhaW4pXGIvOwpjb25zdCBVUyA9IC9cYig/OndlfG91cnx1c3xtZW1iZXJzfG5laWdoYm9yc3x0ZW5hbnRzfHdvcmtlcnN8cmVzaWRlbnRzfHBhcmVudHN8c3R1ZGVudHN8cmlkZXJzfGRyaXZlcnN8cmVudGVyc3xvcmdhbml6ZXJzfGNhbXBhaWdufGNvYWxpdGlvbilcYi87CmNvbnN0IEFDVElPTiA9IC9cYig/OndlfG91cnxtZW1iZXJzfG5laWdoYm9yc3x0ZW5hbnRzfHdvcmtlcnN8cmVzaWRlbnRzfHBhcmVudHN8c3R1ZGVudHN8cmlkZXJzfGRyaXZlcnN8cmVudGVyc3xvcmdhbml6ZXJzKVxiW14uIT9dezAsOTB9XGIoPzp0ZXN0aWZ8cmFsbHxtYXJjaHxvcmdhbml6fGNhbXBhaWdufHBldGl0aW9ufHBhY2tlZHxmaWxsZWR8a25vY2t8c3RydWNrfHN0cmlrZXx3cm90ZXxwdXNoZWR8cHJlc3N1cnxmb3VnaHR8c2hvd2VkIHVwfHR1cm5lZCBvdXR8bG9iYnxwaWNrZXQpfFxiKD86YWZ0ZXJ8dGhhbmtzIHRvKSAoPzpbYS16MC05LCddezEsMTV9ICl7MCw2fSg/OnRlc3RpZnxyYWxsfG1hcmNofG9yZ2FuaXp8cGV0aXRpb258cHJlc3N1cmV8Y2FtcGFpZ258c3RyaWtlfHBpY2tldHxwcm90ZXN0KS87CmNvbnN0IEFMTFkgPSAvXGIoPzpvdXJ8YSkgKD86cGFydG5lcnM/fGFsbGllc3xncmFudGVlcz8pXGJ8XGIoPzpncmFudGVlcz98cGFydG5lcnMpIC87CmNvbnN0IFdJTl9IRUFEID0gL1xiKD86d2hhdCB3ZSg/Oid2ZXwgaGF2ZSk/IHdvbnx3ZSB3b258d2lucz98dmljdG9yKD86eXxpZXMpfHdoYXQgd2UoPzondmV8IGhhdmUpICg/OmNoYW5nZWR8ZG9uZSB0b2dldGhlcikpXGIvOwpjb25zdCBOT1RfV0lOX0hFQUQgPSAvXGIoPzphd2FyZHx3YW50fGhvdyB0b3xoZWxwfG5leHR8d2lsbHx0byB3aW58d2luLXdpbnxwcml6ZXxyYWZmbGUpXGIvOwoKY29uc3Qgd2luSGVhZGluZyA9IChoKSA9PiBXSU5fSEVBRC50ZXN0KGgpICYmICFOT1RfV0lOX0hFQUQudGVzdChoKTsKCmZ1bmN0aW9uIGxhd0hpdChvYmosIHRleHQpIHsKICBjb25zdCBtID0gTEFXLmV4ZWMob2JqKTsKICBpZiAoIW0pIHJldHVybiBudWxsOwogIGNvbnN0IHcgPSBtWzBdOwogIGlmICgvXGJiaWxscz9cYi8udGVzdCh3KSAmJiAhL2JpbGwgb2YgcmlnaHRzfCg/OmhvdXNlfHNlbmF0ZXxhc3NlbWJseSkgYmlsbCBcZC8udGVzdCh3KSkgewogICAgLy8gIkJpbGwiIHRoZSBwZXJzb24gb3IgYW4gaW52b2ljZTogbmVlZCBhbiBhcnRpY2xlIG9yIGEgbGF3bWFraW5nIHdvcmQgaW4gZnJvbnQuCiAgICBpZiAoTU9ORVlfQklMTC50ZXN0KG9iaikgfHwgIS9cYig/OnRoZXxhfGFufHRoaXN8dGhhdHxvdXJ8Zmlyc3R8c3RhdGV8c2VuYXRlfGhvdXNlfHJlZm9ybXxcZHs0fXxbYS16XSsoPzppbmd8dGlvbikpICg/OlthLXonLV17MSwyMH0gKXswLDN9YmlsbHM/XGJ8XiA/YmlsbHNcYi8udGVzdChvYmopKSByZXR1cm4gbnVsbDsKICB9CiAgaWYgKC8gYWN0JC8udGVzdCh3KSAmJiAhL1tBLVpdW0EtWmEtel0rIEFjdFxiLy50ZXN0KHRleHQpKSByZXR1cm4gbnVsbDsKICByZXR1cm4gbTsKfQoKLy8gV2hpY2ggY29kZSBkb2VzIGEgZ2FpbmVkIHJlc3VsdCBlYXJuPyB2ZXJiIG1heSBiZSAnJyBmb3IgbGlzdCBpdGVtcy4KZnVuY3Rpb24gZ2FpbmVkKHZlcmIsIG9iaiwgcywgYXJvdW5kKSB7CiAgY29uc3QgbiA9IHMubm9ybTsKICBsZXQgbTsKICBpZiAoKG0gPSBERUFMLmV4ZWMob2JqKSkpIHsKICAgIC8vIEEgc2VydmljZSBvciBidXNpbmVzcyBjb250cmFjdCBpcyBub3QgYSB3aW47IGEgZGVhbCBuZWVkcyB3b3JrZXJzLCBhbiBvd25lciBvciBwcmVzc3VyZS4KICAgIGlmICgvY29udHJhY3RzPyAoPzp0byAoPzpwcm92aWRlfHJ1bnxvcGVyYXRlfGRlbGl2ZXIpfGZyb218d2l0aCB0aGUgKD86Y2l0eXxjb3VudHl8c3RhdGUpIHRvKXxcYig/OnN0YXRlfGdvdmVybm1lbnR8c2VydmljZXxmZWRlcmFsKSBjb250cmFjdHNcYi8udGVzdChuKSkgcmV0dXJuIG51bGw7CiAgICBjb25zdCBwYXJ0eSA9IC9cYig/OnVuaW9ufGJhcmdhaW5pbmd8Zmlyc3QgY29udHJhY3R8d29ya2Vyc3xsb2NhbCBcZCspXGIvLnRlc3QoYXJvdW5kKSB8fCAoQ09NUEFOWS50ZXN0KG4pICYmIFVTLnRlc3QoYXJvdW5kKSAmJiAvXGIoPzp0ZW5hbnRzfHdvcmtlcnN8cmVzaWRlbnRzfG5laWdoYm9yc3xkcml2ZXJzfHJpZGVyc3xzdHVkZW50c3xyZW50ZXJzfGFmdGVyfHByZXNzdXJcdyp8Y2FtcGFpZ258b3JnYW5pelx3KnxzdHJpa2V8Zm9yY2VkfHdydW5nfGV4dHJhY3RlZClcYi8udGVzdChhcm91bmQpKTsKICAgIHJldHVybiBwYXJ0eSA/IFsnd2luLWNvbnRyYWN0JywgbV0gOiBudWxsOwogIH0KICBpZiAoKG0gPSAvXGIoPzpiYWNrID8oPzp3YWdlc3xwYXkpfCg/OnN0b2xlbnx1bnBhaWQpICg/OndhZ2VzfHRpcHMpKVxiLy5leGVjKG9iaikpKSByZXR1cm4gL1xiY2xpZW50cz9cYi8udGVzdChuKSA/IG51bGwgOiBbJ3dpbi1jYW1wYWlnbicsIG1dOwogIGlmICgobSA9IGxhd0hpdChvYmosIHMudGV4dCkpKSByZXR1cm4gWyd3aW4tbGF3JywgbV07CiAgaWYgKChtID0gR0FJTi5leGVjKG9iaikpKSB7CiAgICBpZiAoL1xiKD86aW5zdXJhbmNlfHByaXZhY3l8Y29va2llfHJlZnVuZCkgcG9saWMvLnRlc3Qob2JqKSkgcmV0dXJuIG51bGw7CiAgICBpZiAoL14oPzpyZXBhaXJzfGZpeCB8bmV3ICkvLnRlc3QobVswXSkgJiYgIS9cYig/OmxhbmRsb3Jkcz98dGVuYW50cz98bWFuYWdlbWVudHxvd25lcnxob3VzaW5nIGF1dGhvcml0eXxjaXR5fGRpc3RyaWN0KVxiLy50ZXN0KGFyb3VuZCkgJiYgIXdpbkhlYWRpbmcoYXJvdW5kKSkgcmV0dXJuIG51bGw7CiAgICAvLyAiV2UgYWRvcHRlZCBhIHBvbGljeSIgb3IgIndlIGNyZWF0ZWQgYSBwcm9ncmFtIiBpcyB0aGUgZ3JvdXAncyBvd24gaG91c2VrZWVwaW5nLgogICAgaWYgKC9eKD86YWRvcHRlZHxhcHByb3ZlZHxlbmFjdGVkfHBhc3NlZHxzZXR8Y3JlYXRlZHxzaWduZWR8bWFkZXxyZWFjaGVkKSQvLnRlc3QodmVyYikgJiYgIS9cYig/Om91ciBjYW1wYWlnbnx3ZSB3b258YWZ0ZXJ8cHJlc3N1cnxvcmdhbml6KS8udGVzdChuKSAmJiAhT0ZGSUNJQUwudGVzdChuKSAmJiAhQ09NUEFOWS50ZXN0KG4pKSByZXR1cm4gbnVsbDsKICAgIHJldHVybiBbJ3dpbi1jYW1wYWlnbicsIG1dOwogIH0KICByZXR1cm4gbnVsbDsKfQoKZnVuY3Rpb24gc3RvcHBlZCh2ZXJiLCBvYmosIG4pIHsKICBjb25zdCBtID0gVEhJTkcuZXhlYyhvYmopIHx8ICgvXig/Om92ZXJ0dXJuZWR8cmVwZWFsZWR8ZGVmZWF0ZWR8a2lsbGVkfGJsb2NrZWQpJC8udGVzdCh2ZXJiKSAmJiBMQVcuZXhlYyhvYmopKTsKICBpZiAoIW0pIHJldHVybiBudWxsOwogIC8vICJkcm9wcGVkIG9mZiBhdCB0aGUgcHJvamVjdCIsICJzYXZlZCBmb3IgdGhlIGRldmVsb3BtZW50IiBhcmUgbm90IHZpY3Rvcmllcy4KICBjb25zdCBsZWFkID0gb2JqLnNsaWNlKDAsIG0uaW5kZXgpOwogIGlmICgvXGIoPzpvZmZ8Ynl8YXR8Zm9yfGludG98b3ZlcnxvdXIpXGIvLnRlc3QobGVhZCkpIHJldHVybiBudWxsOwogIGlmICh2ZXJiID09PSAnc2F2ZWQnICYmICEvY2xvc3VyZXxjdXRzfGRlbW9saXRpb24vLnRlc3QobVswXSkpIHJldHVybiBudWxsOwogIGlmICgvXig/OmRyb3BwZWR8cHVsbGVkfGRlbmllZHxyZWplY3RlZHxzYXZlZCkkLy50ZXN0KHZlcmIpICYmICFPRkZJQ0lBTC50ZXN0KG4pICYmICFDT01QQU5ZLnRlc3QobikgJiYgIS9jbG9zdXJlfGN1dHMvLnRlc3QobVswXSkpIHJldHVybiBudWxsOwogIHJldHVybiBbTEFXLnRlc3QobVswXSkgJiYgIVRISU5HLnRlc3QobVswXSkgPyAnd2luLWxhdycgOiAnd2luLWNhbXBhaWduJywgbV07Cn0KCmZ1bmN0aW9uIHN0cmVuZ3RoKGZvdW5kLCBzLCB5ZWFyLCBjcmVkaXRlZCkgewogIC8vIFZhZ3VlIHBsdXJhbHMgKCJ3ZSBwYXNzZWQgbGF3cyIpIGFyZSBvbmx5IGEgaGludC4KICBpZiAoL14oPzpsYXdzfGJpbGxzfG9yZGluYW5jZXN8Y29udHJhY3RzfHBvbGljaWVzfGFncmVlbWVudHN8cHJvamVjdHxyZXBhaXJzKSQvLnRlc3QoZm91bmQpICYmICEvXGIoPzpcZHsxLDR9fHR3b3x0aHJlZXxmb3VyfGZpdmV8c2l4KVxiLy50ZXN0KHMubm9ybSkpIHsKICAgIGlmIChmb3VuZCAhPT0gJ3JlcGFpcnMnICYmIGZvdW5kICE9PSAncHJvamVjdCcpIHJldHVybiAxOwogIH0KICBjb25zdCBwbGFjZSA9IC9cYig/OltJaV1ufFtBYV10fFtBYV1jcm9zc3xbT29dbikgKD86dGhlICk/KD8hKD86SmFudWFyeXxGZWJydWFyeXxNYXJjaHxBcHJpbHxNYXl8SnVuZXxKdWx5fEF1Z3VzdHxTZXB0ZW1iZXJ8T2N0b2JlcnxOb3ZlbWJlcnxEZWNlbWJlcnxTcHJpbmd8U3VtbWVyfEZhbGx8V2ludGVyfFRoZXxPdXJ8VGhpcylcYilbQS1aXVthLXpdKy8udGVzdChzLnRleHQpCiAgICB8fCAvXGIoPzpjaXR5d2lkZXxzdGF0ZXdpZGV8Y291bnR5d2lkZXxjaXR5fGNvdW50eXxzdGF0ZXxzY2hvb2wgZGlzdHJpY3QpXGIvLnRlc3Qocy5ub3JtKTsKICByZXR1cm4geWVhciB8fCBwbGFjZSB8fCBjcmVkaXRlZCA/IDMgOiAyOwp9CgpmdW5jdGlvbiBkZXRlY3Qoc2VudGVuY2VzLCBjdHgpIHsKICBjb25zdCBvdXQgPSBbXTsKICBzZW50ZW5jZXMuZm9yRWFjaCgocywgYXQpID0+IHsKICAgIGNvbnN0IG4gPSBzLm5vcm07CiAgICBpZiAoIW4gfHwgcy50ZXh0LnRyaW0oKS5lbmRzV2l0aCgnPycpIHx8IFJFVkVSU0VELnRlc3QobikpIHJldHVybjsKICAgIGNvbnN0IGhlYWQgPSAocy5oZWFkaW5nIHx8ICcnKS50b0xvd2VyQ2FzZSgpLnJlcGxhY2UoL1vigJldL2csICInIik7CiAgICBjb25zdCBsaXN0ZWQgPSB3aW5IZWFkaW5nKGhlYWQpIHx8IC9eKD86dmljdG9yeXx3ZSB3b258b3VyIHdpbnM/fGJpZyB3aW4pXHMqWzohLV0vLnRlc3Qobik7CiAgICBjb25zdCBuZWFyID0gKGspID0+IHsKICAgICAgY29uc3QgbyA9IHNlbnRlbmNlc1thdCArIGtdOwogICAgICByZXR1cm4gbyAmJiBvLnVybCA9PT0gcy51cmwgJiYgKG8uaGVhZGluZyB8fCAnJykgPT09IChzLmhlYWRpbmcgfHwgJycpID8gby5ub3JtIDogJyc7CiAgICB9OwogICAgY29uc3QgcHJldiA9IG5lYXIoLTEpOwogICAgY29uc3QgYXJvdW5kID0gbiArICcgJyArIGhlYWQgKyAnICcgKyBwcmV2OwogICAgLy8gIk91ciBib2FyZCBhZG9wdGVkIGEgYnlsYXciIGlzIGludGVybmFsIGJ1c2luZXNzLgogICAgaWYgKC9cYmJ5bGF3cz9cYnxcYm91ciAoPzpib2FyZHxzdGFmZikgKD86YWRvcHRlZHxhcHByb3ZlZHxwYXNzZWQpXGIvLnRlc3QobikpIHJldHVybjsKICAgIC8vIERpZCB0aGUgZ3JvdXAgKG9yIGl0cyBwZW9wbGUpIGhhdmUgYSBoYW5kIGluIGl0PwogICAgY29uc3QgY3JlZGl0ID0gbGlzdGVkIHx8IEFDVElPTi50ZXN0KG4pIHx8IEFDVElPTi50ZXN0KG5lYXIoMSkpIHx8IEFDVElPTi50ZXN0KHByZXYpOwogICAgY29uc3Qgc2VlbiA9IG5ldyBTZXQoKTsKICAgIGxldCB3aG87CgogICAgY29uc3QgZW1pdCA9IChoaXQsIHN0YXJ0LCBlbmQpID0+IHsKICAgICAgaWYgKCFoaXQpIHJldHVybjsKICAgICAgY29uc3QgW2NvZGUsIG1dID0gaGl0OwogICAgICBpZiAoc2Vlbi5oYXMoY29kZSkpIHJldHVybjsKICAgICAgY29uc3Qgc2MgPSBzY29wZShuLCBzdGFydCwgZW5kKTsKICAgICAgLy8gIndpbGwgbm90IGJlIGJ1aWx0IiByZXBvcnRzIGEgc3RvcCwgc28gaXRzIG93biB3b3JkcyBtdXN0IG5vdCB2ZXRvIGl0LgogICAgICBjb25zdCBidWlsdCA9IC8oPzp3aWxsIG5vdHx3b24ndCkgYmUgYnVpbHQvLnRlc3Qobi5zbGljZShzdGFydCwgZW5kKSk7CiAgICAgIGlmICghYnVpbHQgJiYgKHNjLm5lZ2F0ZWQgfHwgc2MucGxhbm5lZCB8fCBzYy5oeXBvdGhldGljYWwgfHwgc2MuYXNrZWQpKSByZXR1cm47CiAgICAgIGlmICh3aG8gPT09IHVuZGVmaW5lZCkgd2hvID0gc3ViamVjdChzLCBjdHgpOwogICAgICAvLyBPZmZpY2lhbHMgZG8gdGhlIHNpZ25pbmc7IHRoYXQgaXMgc3RpbGwgYSB3aW4gd2hlbiB0aGUgZ3JvdXAgc2hvd3MgaXRzIHBhcnQuCiAgICAgIGNvbnN0IG9mZmljaWFsID0gT0ZGSUNJQUwudGVzdChuKSAmJiAoY3JlZGl0IHx8IFVTLnRlc3QobikpICYmICFBTExZLnRlc3Qobik7CiAgICAgIGlmICh3aG8gPT09ICdvdGhlcicgJiYgIW9mZmljaWFsICYmICFsaXN0ZWQpIHJldHVybjsKICAgICAgaWYgKEFMTFkudGVzdChuKSkgcmV0dXJuOwogICAgICBzZWVuLmFkZChjb2RlKTsKICAgICAgY29uc3QgeWVhciA9IHdoZW4obiwgY3R4LnllYXIpLnllYXIgfHwgKGxpc3RlZCA/IHdoZW4oaGVhZCwgY3R4LnllYXIpLnllYXIgOiBudWxsKTsKICAgICAgY29uc3Qgc2lnID0geyBkaW06ICdyb290JywgY29kZSwgcG9sYXJpdHk6IDEsIHN0cmVuZ3RoOiBzdHJlbmd0aChtWzBdLCBzLCB5ZWFyLCBsaXN0ZWQpLCBpOiBzLmksIHF1b3RlOiBzLnRleHQsIG1hdGNoOiBuLnNsaWNlKHN0YXJ0LCBlbmQpIH07CiAgICAgIGlmICh5ZWFyKSBzaWcueWVhciA9IHllYXI7CiAgICAgIG91dC5wdXNoKHNpZyk7CiAgICB9OwoKICAgIGNvbnN0IHNjYW4gPSAocmUsIHBpY2spID0+IHsKICAgICAgZm9yIChjb25zdCB2IG9mIG4ubWF0Y2hBbGwocmUpKSB7CiAgICAgICAgY29uc3QgaSA9IHYuaW5kZXgsIGFmdGVyID0gaSArIHZbMF0ubGVuZ3RoOwogICAgICAgIGNvbnN0IGJlZm9yZSA9IG4uc2xpY2UoTWF0aC5tYXgoMCwgaSAtIDQwKSwgaSk7CiAgICAgICAgaWYgKEJFRk9SRV9CQUQudGVzdChiZWZvcmUpKSBjb250aW51ZTsKICAgICAgICBjb25zdCBvYmogPSBuLnNsaWNlKGFmdGVyLCBhZnRlciArIDkwKS5zcGxpdCgvWy4hPztdLylbMF07CiAgICAgICAgY29uc3QgaGl0ID0gcGljayh2WzBdLCBvYmopOwogICAgICAgIGlmICghaGl0KSBjb250aW51ZTsKICAgICAgICBjb25zdCBsZWFkID0gb2JqLnNsaWNlKDAsIGhpdFsxXS5pbmRleCk7CiAgICAgICAgaWYgKE5PVF9BX1dJTi50ZXN0KGxlYWQpIHx8IC9cYig/OmNhc2V8bGF3c3VpdClcYi8udGVzdChsZWFkKSkgY29udGludWU7CiAgICAgICAgLy8gT2ZmaWNpYWxzIGFjdGluZyBvbiB0aGVpciBvd24gaXMgbmV3cywgbm90IHRoaXMgZ3JvdXAncyB3aW4uCiAgICAgICAgaWYgKE9GRklDSUFMLnRlc3QoYmVmb3JlKSAmJiAhVVMudGVzdChuKSAmJiAhY3JlZGl0KSBjb250aW51ZTsKICAgICAgICBlbWl0KGhpdCwgaSwgYWZ0ZXIgKyBoaXRbMV0uaW5kZXggKyBoaXRbMV1bMF0ubGVuZ3RoKTsKICAgICAgfQogICAgfTsKCiAgICBzY2FuKEdFVCwgKHZlcmIsIG9iaikgPT4gewogICAgICBpZiAodmVyYiA9PT0gJ2dvdCcgJiYgIS9cYnBhc3NlZFxifFxidG8gKD86bWFrZXxmaXh8YWRvcHR8cGF5fHBhc3N8c2lnbnxhZ3JlZXxkcm9wfGluc3RhbGx8aGlyZSlcYnxeICg/OnVzIHxvdXIgfHRoZSB8YSB8YW4gKT8oPzpcdysgKXswLDN9KD86b3JkaW5hbmNlfGxhd3xyYWlzZXxjb250cmFjdCl8XiAoPzpcdysgKT9yZXBhaXJzLy50ZXN0KG9iaikpIHJldHVybiBudWxsOwogICAgICBpZiAoL14oPzpzZXR8bWFkZXxjcmVhdGVkfHJlYWNoZWR8c2lnbmVkKSQvLnRlc3QodmVyYikgJiYgIShPRkZJQ0lBTC50ZXN0KG4pIHx8IENPTVBBTlkudGVzdChuKSB8fCBsaXN0ZWQgfHwgL1xiKD86Y2l0eXxoYXJib3IpXGIvLnRlc3QobikpKSByZXR1cm4gbnVsbDsKICAgICAgcmV0dXJuIGdhaW5lZCh2ZXJiLCBvYmosIHMsIGFyb3VuZCk7CiAgICB9KTsKICAgIHNjYW4oU1RPUCwgKHZlcmIsIG9iaikgPT4gc3RvcHBlZCh2ZXJiLCBvYmosIG4pKTsKCiAgICBmb3IgKGNvbnN0IHYgb2Ygbi5tYXRjaEFsbChQQVNTSVZFKSkgewogICAgICBjb25zdCBmcm9tID0gTWF0aC5tYXgoMCwgdi5pbmRleCAtIDkwKTsKICAgICAgY29uc3QgbGVhZCA9IG4uc2xpY2UoZnJvbSwgdi5pbmRleCkuc3BsaXQoL1suIT87XS8pLnBvcCgpOwogICAgICBjb25zdCBiZWdpbiA9IHYuaW5kZXggLSBsZWFkLmxlbmd0aDsKICAgICAgaWYgKE5PVF9BX1dJTi50ZXN0KGxlYWQpIHx8IEJFRk9SRV9CQUQudGVzdChsZWFkKSB8fCAhKFVTLnRlc3QobikgfHwgVVMudGVzdChwcmV2KSB8fCBVUy50ZXN0KG5lYXIoMSkpIHx8IGxpc3RlZCkpIGNvbnRpbnVlOwogICAgICBpZiAoL1xiKD86aG9wZVtzZF0/fHdhbnRzP3xuZWVkcz98Z2V0fGdldHRpbmd8d2lsbHx3b3VsZHxjb3VsZHxzaG91bGR8bXVzdHxpZnx1bnRpbHxub3R8bmV2ZXIpXGIvLnRlc3QobGVhZCkpIGNvbnRpbnVlOwogICAgICBjb25zdCBzdG9wID0gL3N0b3BwZWR8YmxvY2tlZHxkZWZlYXRlZHxoYWx0ZWR8Y2FuY2VsfHNjcmFwcGVkfHdpdGhkcmF3bnxkZW5pZWR8cmVqZWN0ZWR8ZHJvcHBlZHxraWxsZWR8YnVpbHR8ZGVhZHx0YWJsZS8udGVzdCh2WzBdKTsKICAgICAgY29uc3QgaGl0ID0gc3RvcCA/IHN0b3BwZWQoJ2Jsb2NrZWQnLCBsZWFkLCBuKSA6IGdhaW5lZCgnJywgbGVhZCwgcywgYXJvdW5kKTsKICAgICAgaWYgKGhpdCkgZW1pdChoaXQsIGJlZ2luICsgaGl0WzFdLmluZGV4LCB2LmluZGV4ICsgdlswXS5sZW5ndGgpOwogICAgfQoKICAgIC8vICJOZWlnaGJvcnMgaGVyZSBzdG9wcGVkIGl0IjogdGhlIHRoaW5nIGlzIG5hbWVkIGVhcmxpZXIgaW4gdGhpcyBzZW50ZW5jZSBvciB0aGUgbGFzdC4KICAgIGNvbnN0IGl0ID0gU1RPUFBFRF9JVC5leGVjKG4pOwogICAgaWYgKGl0ICYmIChVUy50ZXN0KG4pIHx8IGNyZWRpdCkgJiYgIUJFRk9SRV9CQUQudGVzdChuLnNsaWNlKE1hdGgubWF4KDAsIGl0LmluZGV4IC0gNDApLCBpdC5pbmRleCkpKSB7CiAgICAgIGNvbnN0IGVhcmxpZXIgPSBuLnNsaWNlKDAsIGl0LmluZGV4KTsKICAgICAgY29uc3QgbSA9IFRISU5HLmV4ZWMoZWFybGllcikgfHwgVEhJTkcuZXhlYyhwcmV2KTsKICAgICAgaWYgKG0pIGVtaXQoWyd3aW4tY2FtcGFpZ24nLCBtXSwgaXQuaW5kZXgsIGl0LmluZGV4ICsgaXRbMF0ubGVuZ3RoKTsKICAgIH0KCiAgICAvLyBVbmRlciAiV2hhdCB3ZSB3b24iLCBhIGJhcmUgcmVzdWx0IGlzIHRoZSBjbGFpbTogIlBhaWQgc2ljayBkYXlzIGZvciBzY2hvb2wgc3RhZmYuIgogICAgaWYgKGxpc3RlZCAmJiAhc2Vlbi5zaXplICYmICFXSVNILnRlc3QobikpIHsKICAgICAgY29uc3QgaXRlbSA9IGdhaW5lZCgnJywgbiwgcywgYXJvdW5kICsgJyAnICsgbik7CiAgICAgIGlmIChpdGVtKSBlbWl0KGl0ZW0sIGl0ZW1bMV0uaW5kZXgsIGl0ZW1bMV0uaW5kZXggKyBpdGVtWzFdWzBdLmxlbmd0aCk7CiAgICB9CiAgfSk7CiAgcmV0dXJuIG91dDsKfQoKbW9kdWxlLmV4cG9ydHMgPSB7IG5hbWU6ICd3aW5zJywgZGV0ZWN0IH07Cgp9LAonY29yZS9kYXRlcy5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwovLyBGaW5kcyB5ZWFycyBhbmQgdGltaW5nIGluIG5vcm1hbGl6ZWQgdGV4dC4gQSBmYWxzZSB5ZWFyIG1ha2VzIG9sZCB3b3JrIGxvb2sgbmV3LCBzbyBkb3VidGZ1bCBudW1iZXJzIGFyZSBkcm9wcGVkLgoKY29uc3QgTUlOID0gMTg1MDsKY29uc3QgTlVNUyA9IHsgYTogMSwgb25lOiAxLCB0d286IDIsIHRocmVlOiAzLCBmb3VyOiA0LCBmaXZlOiA1LCBzaXg6IDYsIHNldmVuOiA3LCBlaWdodDogOCwgbmluZTogOSwgdGVuOiAxMCB9Owpjb25zdCBUSU1FX1BSRVAgPSAvXGIoPzppbnxzaW5jZXxkdXJpbmd8dW50aWx8ZWFybHl8bGF0ZXxtaWQtP3xzcHJpbmd8c3VtbWVyfGZhbGx8d2ludGVyfG9mIHRoZSB5ZWFyfHRoZSB5ZWFyKSA/JC87CmNvbnN0IEJJTEwgPSAvKD86XGIoPzpoYnxzYnxhYnxocnxoXC5yXC58c1wuYlwufGhcLmJcLnxiaWxsfGFjdHxsYXd8b3JkaW5hbmNlfHJlc29sdXRpb258bWVhc3VyZXxwcm9wfHByb3Bvc2l0aW9ufGluaXRpYXRpdmV8c2VjdGlvbnxjaGFwdGVyfG51bWJlcnxub1wufGJveHxzdWl0ZXxzdGVcLj98cm9vbXx1bml0fGl0ZW18ZWlufGV4dFwuPyl8I3zCpykgPyQvOwpjb25zdCBNT05FWSA9IC8oPzpcJHzigqx8wqN8XGJ1c2QpID8oPzpbXGQsLl17MSwxNX0gPyg/Oi18dG98YW5kKSA/XCQ/KT8kLzsKY29uc3QgQU1PVU5UID0gL1xiKD86b3Zlcnxtb3JlIHRoYW58bmVhcmx5fGFwcHJveGltYXRlbHl8c29tZXxzZXJ2ZXM/fHNlcnZlZHxzZXJ2aW5nfHJlYWNoKD86ZXN8ZWQpPykgJC87CmNvbnN0IENPVU5UID0gL14oPzpcK3wgPyg/OmRvbGxhcnN8bWlsbGlvbnx0aG91c2FuZHxwZXJjZW50fCUpfCAoPzpbYS16LV17MSwyMH0gKXswLDJ9Pyg/Om1lbWJlcnN8bWVtYmVyIGZhbWlsaWVzfGZhbWlsaWVzfHBlb3BsZXxob3VzZWhvbGRzfHJlc2lkZW50c3x3b3JrZXJzfHN0dWRlbnRzfHRlbmFudHN8Y2hpbGRyZW58a2lkc3x5b3V0aHxtZWFsc3xwb3VuZHN8bGJzfGhvbWVzfHVuaXRzfGFjcmVzfG1pbGVzfHNpZ25hdHVyZXN8dm9sdW50ZWVyc3xkb25vcnN8c3VwcG9ydGVyc3xpbmRpdmlkdWFsc3xuZWlnaGJvcnN8am9ic3xob3Vyc3x0cmVlc3xwYXJ0aWNpcGFudHN8Y2xpZW50c3xwYXRpZW50c3xwZXRpdGlvbnN8ZG9vcnN8Y2FsbHN8bGV0dGVyc3xhdHRlbmRlZXN8bGVhZGVyc3xyZW50ZXJzfHZvdGVyc3xzZW5pb3JzfHdvbWVufG1lbnxpbW1pZ3JhbnRzfGZhcm1lcnN8cGFyZW50c3xkcml2ZXJzfGNvcGllc3xib29rc3xiYWNrcGFja3N8YW5pbWFsc3xkb2dzfGNhdHN8c3F1YXJlIGZlZXQpXGIpLzsKY29uc3QgU1RSRUVUID0gL14gKD86W25zZXddXC4/ICk/KD86W2EtejAtOSddezEsMjB9XC4/ICl7MSwzfT8oPzpzdHJlZXR8c3R8YXZlbnVlfGF2ZXxyb2FkfHJkfGJvdWxldmFyZHxibHZkfGRyaXZlfGRyfGxhbmV8bG58cGlrZXxoaWdod2F5fGh3eXxwYXJrd2F5fHBrd3l8Y291cnR8Y3QpXGIvOwpjb25zdCBGT1VOREVEID0gLyg/OlxiKD86Zm91bmRlZHxlc3RhYmxpc2hlZHxpbmNvcnBvcmF0ZWR8ZXN0XC4pW14uIT9cZF17MCw0MH18XGIoPzpzdGFydGVkfGJlZ2FufGZvcm1lZHxib3JuKSAoPzpiYWNrICk/KD86aW4gKT8oPzp0aGUgKT8pJC87CgovLyBUcnVlIHdoZW4gdGhlIGZvdXIgZGlnaXRzIGF0IFtzLGUpIGFyZSByZWFsbHkgYSB5ZWFyIGFuZCBub3QgcGFydCBvZiBzb21lIG90aGVyIG51bWJlci4KZnVuY3Rpb24gaXNZZWFyKHQsIHMsIGUpIHsKICBjb25zdCBiZWZvcmUgPSB0LnNsaWNlKE1hdGgubWF4KDAsIHMgLSA0OCksIHMpOwogIGNvbnN0IGFmdGVyID0gdC5zbGljZShlLCBlICsgNzApOwogIGlmICgvW2EtejAtOV9dJC8udGVzdChiZWZvcmUpKSByZXR1cm4gZmFsc2U7CiAgaWYgKC9eKD86WzAtOWEtcnQtel9dfHNbYS16MC05XSkvLnRlc3QoYWZ0ZXIpKSByZXR1cm4gZmFsc2U7CiAgaWYgKC9cZFssLl0kLy50ZXN0KGJlZm9yZSkgJiYgIS9cZHsxLDJ9LCAkLy50ZXN0KGJlZm9yZSkpIHJldHVybiBmYWxzZTsKICBpZiAoL15bLC5dXGQvLnRlc3QoYWZ0ZXIpKSByZXR1cm4gZmFsc2U7CiAgaWYgKE1PTkVZLnRlc3QoYmVmb3JlKSB8fCBCSUxMLnRlc3QoYmVmb3JlKSkgcmV0dXJuIGZhbHNlOwogIC8vIERhc2hlczogYWxsb3cgeWVhciByYW5nZXMgYW5kIElTTyBkYXRlcywgcmVqZWN0IHBob25lIG51bWJlcnMgYW5kIFpJUCs0LgogIGlmICgvXGQgPy0kfFxkLSAkLy50ZXN0KGJlZm9yZSkgJiYgIS8oPzpefFteXGQuLV0pKD86MTh8MTl8MjApXGRcZCA/LSA/JC8udGVzdChiZWZvcmUpKSByZXR1cm4gZmFsc2U7CiAgaWYgKC9eLVxkLy50ZXN0KGFmdGVyKSAmJgogICAgICAhL14tKD86KD86MTh8MTl8MjApXGRcZCg/IVstLl0/XGQpfCg/OjBbMS05XXwxWzAtMl0pLVxkXGQoPyFcZCl8XGRcZCg/IVstLl0/XGQpKS8udGVzdChhZnRlcikpIHJldHVybiBmYWxzZTsKICAvLyBTbGFzaGVzOiBhbGxvdyAzLzE1LzIwMTkgYW5kIDIwMTgvMTksIHJlamVjdCB3ZWIgcGF0aHMuCiAgaWYgKC9cLyQvLnRlc3QoYmVmb3JlKSAmJiAhLyg/OlxiXGR7MSwyfVwvKD86XGR7MSwyfVwvKT98XGIoPzoxOXwyMClcZFxkXC8pJC8udGVzdChiZWZvcmUpKSByZXR1cm4gZmFsc2U7CiAgaWYgKEFNT1VOVC50ZXN0KGJlZm9yZSkpIHJldHVybiBmYWxzZTsKICBpZiAoIVRJTUVfUFJFUC50ZXN0KGJlZm9yZSkgJiYgKENPVU5ULnRlc3QoYWZ0ZXIpIHx8IFNUUkVFVC50ZXN0KGFmdGVyKSkpIHJldHVybiBmYWxzZTsKICByZXR1cm4gdHJ1ZTsKfQoKLy8gQWxsIHllYXIgbWVudGlvbnMgd2l0aCBwb3NpdGlvbiwgc28gd2hlbigpIGNhbiB0ZWxsIGEgZm91bmRpbmcgeWVhciBmcm9tIGEgbGF0ZXIgb25lLgpmdW5jdGlvbiBtZW50aW9ucyhub3JtLCBjdHhZZWFyKSB7CiAgY29uc3QgdCA9IFN0cmluZyhub3JtIHx8ICcnKS50b0xvd2VyQ2FzZSgpLnJlcGxhY2UoL1tcdTIwMTNcdTIwMTRdL2csICctJykucmVwbGFjZSgvXHUyMDE5L2csICInIik7CiAgY29uc3Qgb3V0ID0gW107CiAgY29uc3QgYWRkID0gKHllYXIsIGF0KSA9PiB7CiAgICBpZiAoeWVhciA+PSBNSU4gJiYgeWVhciA8PSBjdHhZZWFyKSBvdXQucHVzaCh7IHllYXIsIGZvdW5kaW5nOiBGT1VOREVELnRlc3QodC5zbGljZShNYXRoLm1heCgwLCBhdCAtIDYwKSwgYXQpKSB9KTsKICB9OwogIGxldCBtOwogIGNvbnN0IGZ1bGwgPSAvKD86MTh8MTl8MjApXGRcZC9nOwogIHdoaWxlICgobSA9IGZ1bGwuZXhlYyh0KSkpIHsKICAgIGNvbnN0IHMgPSBtLmluZGV4LCBlID0gcyArIDQ7CiAgICBpZiAoIWlzWWVhcih0LCBzLCBlKSkgY29udGludWU7CiAgICBjb25zdCB5ID0gTnVtYmVyKG1bMF0pOwogICAgYWRkKHksIHMpOwogICAgY29uc3Qgc2hvcnQgPSAvXlstXC9dKFxkXGQpKD8hWy1cLy5dP1xkKS8uZXhlYyh0LnNsaWNlKGUsIGUgKyA1KSk7IC8vIDIwMTgtMTkKICAgIGlmIChzaG9ydCkgewogICAgICBjb25zdCBlbmQgPSB5IC0gKHkgJSAxMDApICsgTnVtYmVyKHNob3J0WzFdKTsKICAgICAgaWYgKGVuZCA+IHkgJiYgZW5kIC0geSA8IDEwKSBhZGQoZW5kLCBzKTsKICAgIH0KICB9CiAgY29uc3QgZGVjYWRlID0gLyg/PCFbYS16MC05JF0pJyhcZDApJz9zXGIvZzsKICB3aGlsZSAoKG0gPSBkZWNhZGUuZXhlYyh0KSkpIHsKICAgIGNvbnN0IG4gPSBOdW1iZXIobVsxXSk7CiAgICBhZGQoKG4gPiBjdHhZZWFyICUgMTAwID8gMTkwMCA6IDIwMDApICsgbiwgbS5pbmRleCk7CiAgfQogIGNvbnN0IHJlbCA9IC9cYig/OihsYXN0fHRoaXMpICh5ZWFyfHNwcmluZ3xzdW1tZXJ8ZmFsbHx3aW50ZXJ8bW9udGgpfChcZHsxLDN9fGF8b25lfHR3b3x0aHJlZXxmb3VyfGZpdmV8c2l4fHNldmVufGVpZ2h0fG5pbmV8dGVuKSB5ZWFycz8gYWdvKVxiL2c7CiAgd2hpbGUgKChtID0gcmVsLmV4ZWModCkpKSB7CiAgICBpZiAobVszXSkgYWRkKGN0eFllYXIgLSAoTlVNU1ttWzNdXSB8fCBOdW1iZXIobVszXSkpLCBtLmluZGV4KTsKICAgIGVsc2UgYWRkKG1bMV0gPT09ICdsYXN0JyAmJiBtWzJdID09PSAneWVhcicgPyBjdHhZZWFyIC0gMSA6IGN0eFllYXIsIG0uaW5kZXgpOwogIH0KICByZXR1cm4gb3V0Owp9CgpmdW5jdGlvbiB5ZWFycyhub3JtLCBjdHhZZWFyKSB7CiAgcmV0dXJuIG1lbnRpb25zKG5vcm0sIGN0eFllYXIpLm1hcCgoeCkgPT4geC55ZWFyKTsKfQoKY29uc3QgT05HT0lORyA9IFsKICAvXGJzaW5jZSAoPzooPzplYXJseSB8bGF0ZSB8bWlkLT8pPyg/OnRoZSApPyg/OjE4fDE5fDIwKVxkXGR8dGhlblxifCg/Om91ciB8aXRzICk/KD86Zm91bmRpbmd8aW5jZXB0aW9uKXwoPzpqYW51YXJ5fGZlYnJ1YXJ5fG1hcmNofGFwcmlsfG1heXxqdW5lfGp1bHl8YXVndXN0fHNlcHRlbWJlcnxvY3RvYmVyfG5vdmVtYmVyfGRlY2VtYmVyKVxiKS8sCiAgL1xiKD86b25nb2luZ3xjb250aW51ZXM/fGNvbnRpbnVpbmd8Y3VycmVudGx5fHN0aWxsfHRvZGF5fHRvIHRoaXMgZGF5fHRvIGRhdGV8cmlnaHQgbm93KVxiLywKICAvKD86MTh8MTl8MjApXGRcZCA/KD86LXx0bykgPyg/OnByZXNlbnR8bm93fHRvZGF5KVxiLywKICAvLyBQcmVzZW50IHByb2dyZXNzaXZlOyB0aGUgZXhjbHVkZWQgd29yZHMgYXJlIGFkamVjdGl2ZXMgYW5kIHBsYW5zLCBub3QgY3VycmVudCB3b3JrLgogIC9cYig/OndlIGFyZXx3ZSdyZXx0aGV5IGFyZXx0aGV5J3JlfG1lbWJlcnMgYXJlfGlzfGFyZSkgKD86bm93IHxhbHNvIHxhY3RpdmVseSApPyg/ISg/OmdvaW5nfHBsYW5uaW5nfGhvcGluZ3xsb29raW5nIGZvcndhcmR8bm90aGluZ3xzb21ldGhpbmd8YW55dGhpbmd8ZXZlcnl0aGluZ3xhbWF6aW5nfGludGVyZXN0aW5nfGV4Y2l0aW5nfG91dHN0YW5kaW5nfGluc3BpcmluZ3xtaXNzaW5nfHdpbGxpbmd8ZHVyaW5nfGFjY29yZGluZ3xsYXN0aW5nfGRhdW50aW5nfHN0cmlraW5nKVxiKVthLXpdezIsMjB9aW5nXGIvLApdOwoKZnVuY3Rpb24gd2hlbihub3JtLCBjdHhZZWFyKSB7CiAgY29uc3QgYWxsID0gbWVudGlvbnMobm9ybSwgY3R4WWVhcik7CiAgY29uc3QgbGF0ZXIgPSBhbGwuZmlsdGVyKCh4KSA9PiAheC5mb3VuZGluZyk7CiAgY29uc3QgcG9vbCA9IGxhdGVyLmxlbmd0aCA/IGxhdGVyIDogYWxsOwogIGNvbnN0IHllYXIgPSBwb29sLmxlbmd0aCA/IE1hdGgubWF4KC4uLnBvb2wubWFwKCh4KSA9PiB4LnllYXIpKSA6IG51bGw7CiAgY29uc3QgdCA9IFN0cmluZyhub3JtIHx8ICcnKS50b0xvd2VyQ2FzZSgpLnJlcGxhY2UoL1tcdTIwMTNcdTIwMTRdL2csICctJykucmVwbGFjZSgvXHUyMDE5L2csICInIik7CiAgY29uc3Qgb25nb2luZyA9IE9OR09JTkcuc29tZSgocmUpID0+IHJlLnRlc3QodCkpOwogIGNvbnN0IHBhc3QgPSAhb25nb2luZyAmJiAoKHllYXIgIT09IG51bGwgJiYgeWVhciA8IGN0eFllYXIpIHx8IC9cYig/OnByZXZpb3VzbHl8Zm9ybWVybHl8dXNlZCB0b3x5ZWFycyBhZ298YmFjayB0aGVuKVxiLy50ZXN0KHQpKTsKICByZXR1cm4geyB5ZWFyLCBwYXN0LCBvbmdvaW5nLCBzdGFsZTogIW9uZ29pbmcgJiYgeWVhciAhPT0gbnVsbCAmJiBjdHhZZWFyIC0geWVhciA+IDUgfTsKfQoKbW9kdWxlLmV4cG9ydHMgPSB7IHllYXJzLCB3aGVuIH07Cgp9LAonZGV0ZWN0L2NhdXNlcy5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwpjb25zdCB7IHNjb3BlIH0gPSByZXF1aXJlKCdjb3JlL3Njb3BlLmpzJyk7CmNvbnN0IHsgc3ViamVjdCB9ID0gcmVxdWlyZSgnY29yZS9zdWJqZWN0LmpzJyk7CmNvbnN0IHsgd2hlbiB9ID0gcmVxdWlyZSgnY29yZS9kYXRlcy5qcycpOwpjb25zdCB7IG5vcm0gfSA9IHJlcXVpcmUoJ2NvcmUvbm9ybWFsaXplLmpzJyk7CgovLyBMb29rLWFsaWtlcyBhcmUgYmxhbmtlZCAoc2FtZSBsZW5ndGgsIHNvIG9mZnNldHMgc3RpbGwgZml0IG5vcm0pIGJlZm9yZSBtYXRjaGluZy4KY29uc3QgTE9PS0FMSUtFID0gL1xiKD86Y2FwaXRhbHxmdW5kLT9yYWlzaW5nfG1hcmtldGluZ3xhZHZlcnRpc2luZ3xhd2FyZW5lc3N8YW5udWFsIGZ1bmR8YW5udWFsIGdpdmluZ3xhbm51YWx8Z2l2aW5nfHBsZWRnZXxtZW1iZXJzaGlwIGRyaXZlfGRvbm9yfGVuZG93bWVudHxlbmRbLSBdb2ZbLSBdKD86dGhlWy0gXSk/eWVhcnx5ZWFyWy0gXWVuZCkgY2FtcGFpZ25zP1xifFxiY2FtcGFpZ25zPyBmaW5hbmNlIHJlcG9ydHM/XGJ8XGJyb290ICg/OmNhbmFscz98dmVnZXRhYmxlcz98Y2F1c2UgYW5hbHlzaXMpXGJ8XGJmaWdodGluZyAoPzpjYW5jZXJ8ZGlzZWFzZXxodW5nZXIgcGFuZ3MpXGJ8XGIoPzpwcml2YWN5fHJlZnVuZHxyZXR1cm58Y2FuY2VsbGF0aW9ufGF0dGVuZGFuY2V8cGhvdG8pIHBvbGljKD86eXxpZXMpXGJ8XGIoPzpob3VzZXxncm91bmR8cGFya2luZykgcnVsZXNcYnxcYmJ1ZGdldFstIF0oPzpmcmllbmRseXx0aXBzfGNsYXNzZXN8Y2xhc3N8Y291bnNlbGluZ3x3b3Jrc2hvcHM/KVxiL2c7CmNvbnN0IG1hc2sgPSAocykgPT4gcy5yZXBsYWNlKExPT0tBTElLRSwgKG0pID0+ICdfJy5yZXBlYXQobS5sZW5ndGgpKTsKCi8vIEEgcHVzaCBvbmx5IGNvdW50cyBpZiBpdCBhaW1zIGF0IGEgcnVsZSwgbGF3LCBidWRnZXQsIGEgcHVibGljIGZpZ2h0LCBvciBzb21lb25lIHdobyBkZWNpZGVzLgpjb25zdCBUQVJHRVQgPSAvXGIoPzpsYXdzP3xiaWxscz98b3JkaW5hbmNlcz98bGVnaXNsYXRpb258cG9saWMoPzp5fGllcyl8YnVkZ2V0cz98cnVsZXM/fHJlZ3VsYXRpb25zP3xiYWxsb3QgKD86bWVhc3VyZXxpbml0aWF0aXZlfHF1ZXN0aW9uKXM/fGFtZW5kbWVudHM/fG1vcmF0b3JpdW18YmFuKD86bmluZyk/fGNvbnRyYWN0cz98bWluaW11bSB3YWdlfGxpdmluZyB3YWdlfGZhaXIgKD86d2FnZXM/fHBheSl8cGF5IHN0YW5kYXJkfHJlbnQgKD86Y29udHJvbHxzdGFiaWxpemF0aW9ufGZyZWV6ZXxoaWtlcz98aW5jcmVhc2VzPyl8cGFpZCAoPzpzaWNrfGZhbWlseSkgbGVhdmV8anVzdFstIF1jYXVzZXwoPzpsZWdhbCB8dGVuYW50IHxoZWF0IHx3b3JrZXIgKT9wcm90ZWN0aW9ucz98em9uaW5nfHBlcm1pdHM/fGV2aWN0aW9ucz98c2h1dC0/b2Zmcz98Y2xvc3VyZXM/fCg/OnNlcnZpY2V8ZnVuZGluZ3xidWRnZXQpIGN1dHN8cmF0ZSAoPzpoaWtlcz98aW5jcmVhc2VzPyl8dGF4ICg/Omhpa2VzP3xicmVha3M/fGFiYXRlbWVudHM/KXxjYXNoIGJhaWx8bmV3IGphaWx8ZmluZXMgYW5kIGZlZXN8b2xkIGZpbmVzfHN1c3BlbnNpb25zP3xwaXBlbGluZXxpbmNpbmVyYXRvcnxmYXJlWy0gXWZyZWV8YnVzKD86ZXN8IHNlcnZpY2V8IGxpbmVzP3wgcm91dGVzP3wgc2hlbHRlcnM/KT98dHJhbnNpdHxjaXR5fGNvdW50eXxzdGF0ZXxzdGF0ZWhvdXNlfGNhcGl0b2x8Y2l0eSBjb3VuY2lsfGNvdW5jaWx8Y291bnR5ICg/OmJvYXJkfGNvbW1pc3Npb24oPzplcnMpPyl8c2Nob29sIGJvYXJkfHNjaG9vbCBkaXN0cmljdHxkaXN0cmljdHxsZWdpc2xhdHVyZXxsZWdpc2xhdG9yc3xsYXdtYWtlcnN8Y29uZ3Jlc3N8Z292ZXJub3J8bWF5b3J8Y2l0eSBoYWxsfGNvcnBvcmF0aW9ucz98dGhlIGNvbXBhbnl8bGFuZGxvcmRzP3xlbXBsb3llcnM/fHVuaXZlcnNpdCg/Onl8aWVzKSlcYi87Cgpjb25zdCBXSE8gPSAnKD86d2V8b3VyICg/Om1lbWJlcnN8ZmFtaWxpZXN8Y29hbGl0aW9ufGFsbGlhbmNlfHVuaW9ufHRlbmFudHN8d29ya2Vyc3xyaWRlcnN8cGFyZW50c3x5b3V0aHxuZWlnaGJvcnN8bGVhZGVyc3xvcmdhbml6YXRpb258Z3JvdXApfCg/Om5laWdoYm9yc3xyZXNpZGVudHN8dGVuYW50c3xwYXJlbnRzfG1lbWJlcnN8d29ya2Vyc3xyaWRlcnN8c3R1ZGVudHN8ZmFtaWxpZXMpIGhlcmV8dGhlICg/OmFsbGlhbmNlfGNvYWxpdGlvbnx1bmlvbikpJzsKY29uc3QgQURWID0gJyg/Oig/OmN1cnJlbnRseXxub3d8YWxzb3xhY3RpdmVseXxzdGlsbHxidXN5fGJhY2sgdG8pICl7MCwyfSc7CmNvbnN0IEdPQUwgPSAnKD86cGFzc3x3aW58c3RvcHxyZXBlYWx8Y2hhbmdlfGVuZHxiYW58YmxvY2t8c2F2ZXxzZWN1cmV8Z2V0fG1ha2V8a2VlcHxjbG9zZXxjbGVhcnxyYWlzZXxmdW5kfHJlc3RvcmV8cHJvdGVjdHxmcmVlemV8ZXhwYW5kKSc7CmNvbnN0IFZFUkJTID0gJyg/OmZpZ2h0KD86aW5nfHMpP3xjYW1wYWlnbig/OmluZ3xzKT98b3JnYW5peig/OmV8ZXN8aW5nKSAoPzpmb3J8dG8gJyArIEdPQUwgKyAnfGFnYWluc3R8YXJvdW5kKXxwdXNoKD86aW5nfGVzKT98ZGVtYW5kKD86aW5nfHMpP3xjYWxsKD86aW5nfHMpPyAoPzpvbnxmb3IpfHVyZyg/OmV8ZXN8aW5nKXxwcmVzcyg/OmluZ3xlcykgKD86Zm9yfHRoZSl8YWR2b2NhdCg/OmV8ZXN8aW5nKXxsb2JieSg/OmluZyk/fCg/OndvcmsoPzppbmd8cyk/fG9yZ2FuaXppbmcpIHRvICcgKyBHT0FMICsgJyknOwpjb25zdCBQVVNIID0gWwogIG5ldyBSZWdFeHAoJ1xcYicgKyBXSE8gKyAnICg/Oig/OmFyZXxpc3xrZWVwfGtlZXBzKSApPycgKyBBRFYgKyBWRVJCUyArICdcXGInKSwKICBuZXcgUmVnRXhwKCJcXGJ3ZSdyZSAiICsgQURWICsgVkVSQlMgKyAnXFxiJyksCiAgLy8gImFza2luZyIgYWxvbmUgaXMgdG9vIGNvbW1vbiwgc28gaXQgbmVlZHMgYSBkZWNpc2lvbiBtYWtlciByaWdodCBhZnRlciBpdAogIC9cYig/OndlIGFyZXx3ZSdyZXxtZW1iZXJzIGFyZXxwYXJlbnRzIGFyZXx0ZW5hbnRzIGFyZSkgKD86bm93IHxhbHNvIHwpKD86YXNraW5nfHRlbGxpbmd8cHJlc3N1cmluZykgKD86dGhlICk/KD89KD86Y2l0eXxjb3VudHl8c3RhdGV8Y291bmNpbHxzY2hvb2x8bWF5b3J8Z292ZXJub3J8bGVnaXNsYXR1cmV8bGF3bWFrZXJzfGxhbmRsb3JkfGNvbXBhbnl8ZGlzdHJpY3R8dW5pdmVyc2l0eSkpLywKICBuZXcgUmVnRXhwKCJcXGIoPzp3ZSB3YW50fHdlIG5lZWR8d2Ugd29uJ3QgKD86c3RvcHxyZXN0KSB1bnRpbHx3ZSB3aWxsIG5vdCAoPzpzdG9wfHJlc3QpIHVudGlsKSAoPzp0aGUgKT8oPz0oPzpjaXR5fGNvdW50eXxzdGF0ZXxjb3VuY2lsfHNjaG9vbCBib2FyZHxtYXlvcnxnb3Zlcm5vcnxsZWdpc2xhdHVyZXxsYXdtYWtlcnN8bGFuZGxvcmRzP3xjb21wYW55fGRpc3RyaWN0fHVuaXZlcnNpdHkpXFxiW14uIT9dezAsMzB9XFxiKD86dG8gIiArIEdPQUwgKyAnfHBhc3Nlc3xlbmRzfHN0b3BzfGZ1bmRzfHNpZ25zKVxcYiknKSwKICAvXGIoPzpvdXIgKD86Y3VycmVudCB8bmV3IHxsYXRlc3QgfG5leHQgfCkoPzpjYW1wYWlnbnM/fGZpZ2h0fHB1c2gpICg/OnRvfGZvcnxhZ2FpbnN0fGlzIGZvcnxpcyB0byl8d2UgKD86YXJlfGhhdmUpICg/OmxhdW5jaCg/OmluZ3xlZCl8cnVubmluZ3xsZWFkaW5nKSAoPzphfG91cnx0aGUpICg/Om5ldyApP2NhbXBhaWduICg/OnRvfGZvcnxhZ2FpbnN0KXx3ZSg/OidyZXwgYXJlKSBydW5uaW5nIGEgY2FtcGFpZ24pXGIvLAogIC9cYig/OnRoZSB8b3VyICk/KD86ZmlnaHR8cHVzaHxjYW1wYWlnbikgKD86Zm9yfHRvfGFnYWluc3QpXGIoPz1bXi4hP117MCw4MH1cYig/OmNvbnRpbnVlc3xnb2VzIG9ufGlzIG9ufGlzIG5vdCBvdmVyfGlzbid0IG92ZXJ8aXMgdW5kZXJ3YXl8aXMganVzdCAoPzpiZWdpbm5pbmd8c3RhcnRpbmcpKVxiKS8sCiAgLy8gaGVhZGxpbmUgYW5kIGxpc3Qgc3R5bGUsIHdoZXJlIHRoZSBncm91cCBpcyBsZWZ0IG91dAogIG5ldyBSZWdFeHAoJ14oPzooPzpyaWdodCBub3d8dGhpcyAoPzp5ZWFyfHNwcmluZ3xzdW1tZXJ8ZmFsbHx3aW50ZXIpfG5leHQgdXB8bm93KVssOl0gKT8oPzpjdXJyZW50bHkgKT8oPzpwdXNoaW5nfGZpZ2h0aW5nfGNhbXBhaWduaW5nfG9yZ2FuaXppbmd8d29ya2luZykgKD86Zm9yfGFnYWluc3R8dG8gJyArIEdPQUwgKyAnKVxcYicpLAogIG5ldyBSZWdFeHAoJ1xcYig/OndlICg/OndpbGx8cGxhbiB0b3xpbnRlbmQgdG8pICcgKyBBRFYgKyAnKD86ZmlnaHR8Y2FtcGFpZ258cHVzaHxkZW1hbmR8b3JnYW5pemUgKD86Zm9yfHRvfGFnYWluc3QpKSlcXGInKSwKXTsKLy8gV2l0aG91dCAid2UiLCBvbmx5IHRydXN0IGl0IHVuZGVyIGEgaGVhZGluZyB0aGF0IHNheXMgdGhlc2UgYXJlIHRoZWlyIGN1cnJlbnQgZmlnaHRzLgpjb25zdCBMSVNURUQgPSBuZXcgUmVnRXhwKCdcXGJjYW1wYWlnbiAoPzp0byAoPzonICsgR09BTC5zbGljZSgzKSArICd8Zm9yfGFnYWluc3QpXFxifF4oPzonICsgR09BTCArICd8cGFzc3xubyBtb3JlKSAnKTsKY29uc3QgTElTVF9IRUFESU5HID0gL1xiKD86KD86Y3VycmVudHxvdXJ8YWN0aXZlKSAoPzpjYW1wYWlnbnM/fGRlbWFuZHN8ZmlnaHRzPyl8d2hhdCB3ZSg/OiBhcmV8J3JlKSAoPzpmaWdodGluZyBmb3J8d29ya2luZyB0byAoPzp3aW58Y2hhbmdlKXxkZW1hbmRpbmcpfCg/OndoYXQgKT93ZSg/OiBhcmV8J3JlKSBmaWdodGluZylcYi87Ci8vIFRoZSBwdXNoIGlzIGFpbWVkIGF0ICJpdCI6IHRoZSB0aGluZyBpdHNlbGYgd2FzIG5hbWVkIG9uZSBzZW50ZW5jZSBlYXJsaWVyLgpjb25zdCBCQUNLUkVGID0gbmV3IFJlZ0V4cCgnXFxiJyArIFdITyArICcoPzogKD86YXJlfGlzKXxcJ3JlKT8gJyArIEFEViArICIoPzpmaWdodGluZyAoPzp0byAoPzpzdG9wfHBhc3N8cmVwZWFsfGVuZHxibG9jaykgKT98cHVzaGluZyB0byAoPzpzdG9wfHBhc3N8cmVwZWFsfGVuZHxibG9jaykgfHdvcmtpbmcgdG8gKD86c3RvcHxwYXNzfHJlcGVhbHxlbmR8YmxvY2spIHxjYW1wYWlnbmluZyAoPzpmb3J8YWdhaW5zdCkgKSg/Oml0fHRoaXN8dGhhdHx0aGVtKVxcYiIpOwoKY29uc3QgUkVBREVSID0gL14oPzpwbGVhc2UgfG5vdyw/ICk/KD86am9pbnxzaWdufHRlbGx8ZW1haWx8Y2FsbHxjb250YWN0fHVyZ2V8aGVscHxzdXBwb3J0fGRvbmF0ZXx0YWtlIGFjdGlvbnxzdGFuZCB3aXRofGFkZCB5b3VyfG1ha2UgeW91cnx2b3RlfHJzdnB8Y29tZSlcYnxcYig/OmpvaW4gKD86dXN8b3VyKXxzaWduICg/OnRoZXxvdXIpIHBldGl0aW9ufHdpbGwgeW91fHlvdSBjYW4pXGIvOwpjb25zdCBPVkVSID0gL1xiKD86d2Ugd29uKD8hJyl8d2FzIHdvbnx2aWN0b3J5fHBhc3NlZCBpbnxlbmRlZCBpbnxjb25jbHVkZWR8YmFjayB0aGVufHVzZWQgdG8pXGIvOwovLyBGdW5kcmFpc2luZyBkcmVzc2VkIGFzIGEgY2FtcGFpZ24sIG9yIHNvbWVib2R5IGVsc2UncyBmaWdodCBmYXIgYXdheS4KY29uc3QgTk9UX1BVU0ggPSAvXGJ0byAoPzpidXl8cHVyY2hhc2V8cmVwbGFjZSBvdXJ8cmVub3ZhdGV8cmFpc2UgKD86XCR8ZnVuZHN8bW9uZXkpKXxcYnJlYWNoZWQgKD86aXRzfG91cnx0aGUpIGdvYWxcYnxcYig/OmFjcm9zcyB0aGUgY291bnRyeXxuYXRpb253aWRlfGFyb3VuZCB0aGUgd29ybGQpXGJ8XGJmb3IgYW5kIGFnYWluc3RcYi87CgpmdW5jdGlvbiBmaW5kUHVzaChzLCBjdHgsIHRleHQsIHByZXYpIHsKICBjb25zdCBiYWNrID0gQkFDS1JFRi5leGVjKHRleHQpOwogIGlmIChiYWNrICYmIHByZXYgJiYgKHByZXYuYmxvY2sgPT09IHMuYmxvY2sgJiYgcHJldi5oZWFkaW5nID09PSBzLmhlYWRpbmcpICYmIFRBUkdFVC50ZXN0KG1hc2socHJldi5ub3JtKSkpIHJldHVybiB7IG06IGJhY2ssIGJhY2s6IHRydWUgfTsKICBmb3IgKGNvbnN0IHJlIG9mIFBVU0gpIHsKICAgIGNvbnN0IG0gPSByZS5leGVjKHRleHQpOwogICAgaWYgKG0pIHJldHVybiB7IG0gfTsKICB9CiAgY29uc3QgbmFtZSA9IG5vcm0oY3R4Lm5hbWUgfHwgJycpOwogIGlmIChuYW1lICYmIHRleHQuaW5jbHVkZXMobmFtZSkpIHsKICAgIGNvbnN0IG0gPSBuZXcgUmVnRXhwKCdcXGIoPzppc3xhcmUpICcgKyBBRFYgKyBWRVJCUyArICdcXGInKS5leGVjKHRleHQpOwogICAgaWYgKG0gJiYgdGV4dC5zbGljZSgwLCBtLmluZGV4KS50cmltKCkuZW5kc1dpdGgobmFtZSkpIHJldHVybiB7IG0gfTsKICB9CiAgaWYgKExJU1RfSEVBRElORy50ZXN0KG5vcm0ocy5oZWFkaW5nIHx8ICcnKSkpIHsKICAgIGNvbnN0IG0gPSBMSVNURUQuZXhlYyh0ZXh0KTsKICAgIGlmIChtKSByZXR1cm4geyBtIH07CiAgfQogIHJldHVybiBudWxsOwp9CgpmdW5jdGlvbiBjYW1wYWlnbihzLCBjdHgsIHRleHQsIHByZXYpIHsKICBpZiAoL1w/XHMqWyInKV0qJC8udGVzdCh0ZXh0KSB8fCBSRUFERVIudGVzdCh0ZXh0KSB8fCBPVkVSLnRlc3QodGV4dCkgfHwgTk9UX1BVU0gudGVzdCh0ZXh0KSkgcmV0dXJuIG51bGw7CiAgY29uc3QgaGl0ID0gZmluZFB1c2gocywgY3R4LCB0ZXh0LCBwcmV2KTsKICBpZiAoIWhpdCkgcmV0dXJuIG51bGw7CiAgY29uc3QgeyBtIH0gPSBoaXQ7CiAgbGV0IGVuZCA9IG0uaW5kZXggKyBtWzBdLmxlbmd0aDsKICBpZiAoIWhpdC5iYWNrKSB7CiAgICAvLyB0aGUgdGFyZ2V0IG11c3QgYmUgY2xvc2UgdG8gdGhlIHB1c2gsIG5vdCBlbHNld2hlcmUgaW4gYSBsb25nIHNlbnRlbmNlCiAgICBjb25zdCB0ID0gVEFSR0VULmV4ZWModGV4dC5zbGljZShtLmluZGV4LCBlbmQgKyAxMDApKTsKICAgIC8vIGEgYmxhbmtlZCBsb29rLWFsaWtlIGJldHdlZW4gcHVzaCBhbmQgdGFyZ2V0IG1lYW5zIHRoZSBwdXNoIHdhcyBhYm91dCB0aGF0CiAgICBpZiAoIXQgfHwgdGV4dC5zbGljZShtLmluZGV4LCBtLmluZGV4ICsgbVswXS5sZW5ndGggKyB0LmluZGV4KS5pbmNsdWRlcygnXycpKSByZXR1cm4gbnVsbDsKICAgIC8vICJvdXIgYnVkZ2V0IiBpcyB0aGVpciBvd24gaG91c2VrZWVwaW5nCiAgICBpZiAoL1xib3VyICg/Om93biApPyQvLnRlc3QodGV4dC5zbGljZSgwLCBtLmluZGV4ICsgdC5pbmRleCkpKSByZXR1cm4gbnVsbDsKICAgIGVuZCA9IE1hdGgubWF4KGVuZCwgbS5pbmRleCArIHQuaW5kZXggKyB0WzBdLmxlbmd0aCk7CiAgfQogIGlmICghdXNhYmxlKHMsIGN0eCwgbS5pbmRleCwgbS5pbmRleCArIG1bMF0ubGVuZ3RoLCB0cnVlKSkgcmV0dXJuIG51bGw7CiAgY29uc3QgdyA9IHdoZW4ocy5ub3JtLCBjdHgueWVhcik7CiAgLy8gIndlIGFyZSIgcmVhZHMgYXMgb25nb2luZywgc28gYW4gb2xkIHllYXIgd2l0aG91dCAic2luY2UiIHN0aWxsIG1hcmtzIGFuIGFyY2hpdmVkIHBhZ2UKICBpZiAody5zdGFsZSB8fCAody5wYXN0ICYmICF3Lm9uZ29pbmcpIHx8ICh3LnllYXIgJiYgdy55ZWFyIDwgY3R4LnllYXIgLSAyICYmICEvXGJzaW5jZVxiLy50ZXN0KHRleHQpKSkgcmV0dXJuIG51bGw7CiAgcmV0dXJuIHNpZ25hbChzLCAnYWN0aXZlLWNhbXBhaWduJywgL2NhbXBhaWduLy50ZXN0KG1bMF0pID8gMyA6IDIsIG0uaW5kZXgsIGVuZCk7Cn0KCmNvbnN0IElMTCA9ICcoPzpwb3ZlcnR5fGh1bmdlcnxob21lbGVzc25lc3N8ZXZpY3Rpb258ZXZpY3Rpb25zfGRpc3BsYWNlbWVudHxpbmVxdWFsaXR5fHZpb2xlbmNlfHBvbGx1dGlvbnxpbmNhcmNlcmF0aW9ufGxvdyB3YWdlc3xoaWdoIHJlbnRzP3xmb29kIGRlc2VydHM/KSc7CmNvbnN0IENBVVNFID0gWwogIHsgcmU6IC9cYnJvb3QgY2F1c2VzP1xiKD8hIG9mICg/OnlvdXIgfHRoZSApPyg/OmFjbmV8cGFpbnxpbGxuZXNzfGRpc2Vhc2V8ZmF0aWd1ZXxzeW1wdG9tc3xoYWlyfHRvb3RofG91dGFnZXxlcnJvcnxmYWlsdXJlfGRlZmVjdCkpLyB9LAogIHsgcmU6IC9cYnN5c3RlbWljICg/OnJhY2lzbXxjaGFuZ2V8aW5lcXVhbGl0KD86eXxpZXMpfGluZXF1aXQoPzp5fGllcyl8aW5qdXN0aWNlcz98YmFycmllcnN8b3BwcmVzc2lvbnxwb3ZlcnR5fGlzc3Vlc3xwcm9ibGVtc3xjYXVzZXN8ZGlzY3JpbWluYXRpb258c29sdXRpb25zfHJlZm9ybXM/KVxiLyB9LAogIHsgcmU6IC9cYnN0cnVjdHVyYWwgKD86cmFjaXNtfGluZXF1YWxpdCg/Onl8aWVzKXxpbmVxdWl0KD86eXxpZXMpfGluanVzdGljZXM/fG9wcHJlc3Npb258cG92ZXJ0eXxjYXVzZXN8Y2hhbmdlKVxiLyB9LAogIHsgcmU6IC9cYig/OnN5c3RlbXM/IGNoYW5nZXxpbnN0aXR1dGlvbmFsIHJhY2lzbXx1bmRlcmx5aW5nIGNhdXNlcyBvZiAoPzpwb3ZlcnR5fGh1bmdlcnxob21lbGVzc25lc3N8aW5lcXVhbGl0eXx2aW9sZW5jZXxpbmp1c3RpY2UpKVxiLyB9LAogIHsgcmU6IC9cYndoeSAoPzpwZW9wbGV8ZmFtaWxpZXN8b3VyIG5laWdoYm9yc3xzbyBtYW55ICg/OnBlb3BsZXxmYW1pbGllcykpICg/OmFyZXxzdGF5fHJlbWFpbnxiZWNvbWUpICg/OnBvb3J8aHVuZ3J5fGhvbWVsZXNzfGluIHBvdmVydHkpXGIvIH0sCiAgeyByZTogL1xiY2hhbmcoPzplfGVzfGluZykgdGhlICg/OmNvbmRpdGlvbnN8c3lzdGVtc3xwb2xpY2llc3xydWxlcykgdGhhdFxiLywgYWN0czogdHJ1ZSB9LAogIHsgcmU6IG5ldyBSZWdFeHAoJ1xcYicgKyBJTEwgKyAiICg/OmlzfGFyZSkoPzogbm90fG4ndCkgKD86YW4gYWNjaWRlbnR8YWNjaWRlbnRzfGluZXZpdGFibGV8KD86YSApPyg/OnBlcnNvbmFsfGluZGl2aWR1YWwpICg/OmZhaWx1cmV8ZmFpbGluZ3xjaG9pY2Upcz8pXFxiIikgfSwKICB7IHJlOiBuZXcgUmVnRXhwKCdcXGInICsgSUxMICsgJyAoPzppc3xhcmUpICg/OmEgKT8oPzpwb2xpY3kgKD86Y2hvaWNlfGZhaWx1cmV8ZGVjaXNpb24pcz98YnkgZGVzaWdufCg/OnRoZSApPyg/OnJlc3VsdHxwcm9kdWN0KXM/IG9mICg/OnBvbGljeXxwb2xpY2llc3xkZWNpc2lvbnN8bGF3c3xydWxlc3xkZWNhZGVzIG9mKSlcXGInKSB9LAogIHsgcmU6IG5ldyBSZWdFeHAoJ1xcYicgKyBJTEwgKyAnICg/OmlzfGFyZXx3YXN8d2VyZSkgcm9vdGVkIGluXFxiJykgfSwKICB7IHJlOiAvXGIoPzpjYXVzZXM/LD8gbm90ICg/Omp1c3QgfG9ubHkgKT8oPzp0aGUgKT9zeW1wdG9tc3xub3QgKD86anVzdCB8b25seSApKD86dGhlICk/c3ltcHRvbXMpXGIvLCBhY3RzOiB0cnVlIH0sCiAgeyByZTogL1xiY2hhcml0eSAoPzphbG9uZSApPyg/OmlzIG5vdHxpc24ndHx3aWxsIG5vdCBiZXx3b24ndCBiZSkgZW5vdWdoXGJ8XGJjaGFyaXR5IGFsb25lICg/OndpbGwgbm90fHdvbid0fGNhbm5vdHxjYW4ndCkgKD86Zml4fHNvbHZlfGVuZClcYi8gfSwKICB7IHJlOiAvXGIoPzp0aGUgKT8oPzpzeXN0ZW18cnVsZXMpICg/OmlzfGFyZSkgKD86cmlnZ2VkfHN0YWNrZWQgYWdhaW5zdHx3cml0dGVuIGFnYWluc3R8YnVpbHQgdG8gKD86a2VlcHxmYWlsfGV4Y2x1ZGUpKVxiLyB9LAogIHsgcmU6IC9cYndoeSAoPzpyZW50cz8gKD86a2VlcHM/ICk/KD86cmlzZXxyaXNpbmd8Z28oPzplcyk/IHVwKXx3YWdlcyAoPzpzdGF5fGFyZSkgKD86c28gKT9sb3d8KD86b3VyfHRoaXMpICg/Om5laWdoYm9yaG9vZHxjb21tdW5pdHkpICg/OmlzfHN0YXlzKSAoPzpwb29yfHBvbGx1dGVkKSlcYi8gfSwKICB7IHJlOiAvXGJ1cHN0cmVhbSAoPzpjYXVzZXN8c29sdXRpb25zKVxiLyB9LApdOwpjb25zdCBBQ1RJT04gPSAvXGIoPzphZGRyZXNzKD86ZXN8aW5nKT98dGFja2woPzplfGVzfGluZyl8ZGlzbWFudGwoPzplfGVzfGluZyl8b3JnYW5peig/OmV8ZXN8aW5nKXxjaGFuZyg/OmV8ZXN8aW5nKXxjaGFsbGVuZyg/OmV8ZXN8aW5nKXxjb25mcm9udCg/OnN8aW5nKT98ZmlnaHQoPzpzfGluZyk/fGVuZCg/OnN8aW5nKT98dHJhbnNmb3JtKD86c3xpbmcpP3xhZHZvY2F0KD86ZXxlc3xpbmcpfGVsaW1pbmF0KD86ZXxlc3xpbmcpfHNvbHYoPzplfGVzfGluZykpXGIvOwoKZnVuY3Rpb24gdXNhYmxlKHMsIGN0eCwgc3RhcnQsIGVuZCwgYWxsb3dQbGFubmVkKSB7CiAgY29uc3Qgc2MgPSBzY29wZShzLm5vcm0sIHN0YXJ0LCBlbmQpOwogIGlmIChzYy5uZWdhdGVkIHx8IHNjLmh5cG90aGV0aWNhbCB8fCBzYy5hc2tlZCB8fCAoc2MucGxhbm5lZCAmJiAhYWxsb3dQbGFubmVkKSkgcmV0dXJuIGZhbHNlOwogIGlmICgvXGJvdGhlciAoPzpncm91cHN8b3JnYW5pW3N6XWF0aW9uc3xub25wcm9maXRzKVxiLy50ZXN0KHMubm9ybS5zbGljZSgwLCBzdGFydCkpKSByZXR1cm4gZmFsc2U7CiAgcmV0dXJuIHN1YmplY3QocywgY3R4KSAhPT0gJ290aGVyJzsKfQoKZnVuY3Rpb24gc2lnbmFsKHMsIGNvZGUsIHN0cmVuZ3RoLCBzdGFydCwgZW5kKSB7CiAgcmV0dXJuIHsgZGltOiAncm9vdCcsIGNvZGUsIHBvbGFyaXR5OiAxLCBzdHJlbmd0aCwgaTogcy5pLCBxdW90ZTogcy50ZXh0LCBtYXRjaDogcy5ub3JtLnNsaWNlKHN0YXJ0LCBlbmQpIH07Cn0KCmZ1bmN0aW9uIGFuYWx5c2lzKHMsIGN0eCwgdGV4dCkgewogIGZvciAoY29uc3QgeyByZSwgYWN0cyB9IG9mIENBVVNFKSB7CiAgICBjb25zdCBtID0gcmUuZXhlYyh0ZXh0KTsKICAgIGlmICghbSkgY29udGludWU7CiAgICBjb25zdCBlbmQgPSBtLmluZGV4ICsgbVswXS5sZW5ndGg7CiAgICBpZiAoL1w/XHMqWyInKV0qJC8udGVzdCh0ZXh0KSB8fCAhdXNhYmxlKHMsIGN0eCwgbS5pbmRleCwgZW5kLCBmYWxzZSkpIGNvbnRpbnVlOwogICAgY29uc3QgcmVzdCA9IHRleHQuc2xpY2UoTWF0aC5tYXgoMCwgbS5pbmRleCAtIDgwKSwgbS5pbmRleCkgKyAnIHwgJyArIHRleHQuc2xpY2UoZW5kLCBlbmQgKyA4MCk7CiAgICByZXR1cm4gc2lnbmFsKHMsICdyb290LWFuYWx5c2lzJywgYWN0cyB8fCBBQ1RJT04udGVzdChyZXN0KSA/IDIgOiAxLCBtLmluZGV4LCBlbmQpOwogIH0KICByZXR1cm4gbnVsbDsKfQoKbW9kdWxlLmV4cG9ydHMgPSB7CiAgbmFtZTogJ2NhdXNlcycsCiAgZGV0ZWN0KHNlbnRlbmNlcywgY3R4KSB7CiAgICBjb25zdCBvdXQgPSBbXTsKICAgIHNlbnRlbmNlcy5mb3JFYWNoKChzLCBuKSA9PiB7CiAgICAgIGNvbnN0IHRleHQgPSBtYXNrKHMubm9ybSk7CiAgICAgIGZvciAoY29uc3Qgc2lnIG9mIFtjYW1wYWlnbihzLCBjdHgsIHRleHQsIHNlbnRlbmNlc1tuIC0gMV0pLCBhbmFseXNpcyhzLCBjdHgsIHRleHQpXSkgaWYgKHNpZykgb3V0LnB1c2goc2lnKTsKICAgIH0pOwogICAgcmV0dXJuIG91dDsKICB9LAp9OwoKfSwKJ2RldGVjdC9zZXJ2aWNlLmpzJzpmdW5jdGlvbihtb2R1bGUsZXhwb3J0cyxyZXF1aXJlKXsndXNlIHN0cmljdCc7Ci8vIFNwb3RzIGRpcmVjdCBoZWxwIChtZWFscywgc2hlbHRlciwgdHV0b3JpbmcuLi4pLiBQb2xhcml0eSAtMSBhbnN3ZXJzIHRoZSByb290IHF1ZXN0aW9uIG9ubHk7IG5vdCBhIGNyaXRpY2lzbS4KY29uc3QgeyBzY29wZSB9ID0gcmVxdWlyZSgnY29yZS9zY29wZS5qcycpOwpjb25zdCB7IHN1YmplY3QgfSA9IHJlcXVpcmUoJ2NvcmUvc3ViamVjdC5qcycpOwoKLy8gUGhyYXNlcyB0aGF0IGJvcnJvdyBzZXJ2aWNlIHdvcmRzLiBCbGFua2VkIGF0IGVxdWFsIGxlbmd0aCBzbyBtYXRjaCBwb3NpdGlvbnMgc3RpbGwgbGluZSB1cC4KY29uc3QgTE9PS0FMSUtFID0gL1xic2VydmljZVstIF0oPzp3b3JrZXJzP3xpbmR1c3RyeXxzZWN0b3J8ZW1wbG95ZWVzP3xtZW1iZXJzPylcYnxcYig/Om1pbGl0YXJ5fGN1c3RvbWVyfHdvcnNoaXB8cHVibGljfGNpdmlsfGNvbW11bml0eSBzZXJ2aWNlIGhvdXJzfHRlcm1zIG9mfGZvb2Qgc2VydmljZSlbLSBdPyg/OnNlcnZpY2VzPyk/XGIoPzogc2VydmljZXM/XGIpP3xcYnNlcnYoPzplfGVzfGVkfGluZykgKD86b258YXN8aW4pKD86IHRoZXwgb3VyfCBhfCBhbik/ICg/OmJvYXJkfGNvbW1pdHRlZXxjb3VuY2lsfGFybXl8bmF2eXxtYXJpbmVzfGFpciBmb3JjZXxtaWxpdGFyeXxjaGFpcnxwcmVzaWRlbnR8ZGlyZWN0b3J8dm9sdW50ZWVyKVxifFxic2VydmVkPyAoPzp0d298dGhyZWV8XGQpIHRlcm1zP1xiL2c7Cgpjb25zdCBQRU9QTEUgPSAnKD86cGVvcGxlfHBlcnNvbnN8aW5kaXZpZHVhbHN8Y2xpZW50c3xmYW1pbGllc3xob3VzZWhvbGRzfGNoaWxkcmVufGtpZHN8c3R1ZGVudHN8eW91dGh8c2VuaW9yc3x2ZXRlcmFuc3xyZXNpZGVudHN8bmVpZ2hib3JzfHBhdGllbnRzfHdvbWVufG1lbnxhZHVsdHMpJzsKY29uc3QgTlVNID0gJyg/OlxcZFtcXGQsLl17MCwxMn1cXCs/KD86ICg/OnRob3VzYW5kfG1pbGxpb24pKT8pJzsKCmNvbnN0IFRISU5HUyA9ICcoPzptZWFscz98Z3JvY2VyaWVzfGZvb2R8cHJvZHVjZXxsdW5jaGVzfGRpbm5lcnN8YnJlYWtmYXN0c3xzYW5kd2ljaGVzfHNvdXB8ZGlhcGVyc3xjb2F0c3xjbG90aGluZ3xjbG90aGVzfGJsYW5rZXRzfGJhY2twYWNrc3xzY2hvb2wgc3VwcGxpZXN8aHlnaWVuZSBraXRzfGZvb2QgKD86Ym94ZXN8YmFncyl8ZnVybml0dXJlKSc7CgovLyBbc3RyZW5ndGgsIHBhdHRlcm5dOiAyID0gcGxhaW5seSBhIHNlcnZpY2UgdGhleSBydW4sIDEgPSBhIGhpbnQKY29uc3QgVEVSTVMgPSBbCiAgWzIsIGBcXGIoPzpzZXJ2KD86ZXxlc3xlZHxpbmcpfHByb3ZpZCg/OmV8ZXN8ZWR8aW5nKXxkZWxpdmVyKD86c3xlZHxpbmcpP3xkaXN0cmlidXQoPzplfGVzfGVkfGluZyl8Y29vayg/OnN8ZWR8aW5nKT8pXFxiW14uIT87XXswLDQwfT9cXGIoPzptZWFscz98Z3JvY2VyaWVzfGZvb2QgYm94ZXMpXFxiYF0sCiAgWzIsIGBcXGIke05VTX0gKD86aG90IHxmcmVlICk/bWVhbHNcXGJgXSwKICBbMiwgJ1xcYig/OmZvb2QgcGFudHJ5fGZvb2QgYmFua3xzb3VwIGtpdGNoZW58bWVhbCBkZWxpdmVyeXxtZWFsIHByb2dyYW0pXFxiJ10sCiAgWzIsICdcXGIoPzplbWVyZ2VuY3l8b3Zlcm5pZ2h0fGhvbWVsZXNzfHRlbXBvcmFyeSkgc2hlbHRlcnM/XFxifFxcYnRyYW5zaXRpb25hbCBob3VzaW5nXFxifFxcYig/OnByb3ZpZCg/OmV8ZXN8aW5nKXxvZmZlcig/OnN8aW5nKT8pICg/OnNhZmUgKT9zaGVsdGVyXFxiJ10sCiAgWzIsICdcXGJjYXNlICg/Om1hbmFnZW1lbnR8bWFuYWdlcnM/KVxcYiddLAogIFsyLCAnXFxiKD86dHV0b3Jpbmd8YWZ0ZXJbLSBdc2Nob29sIHByb2dyYW1zPylcXGInXSwKICBbMiwgJ1xcYig/OmZyZWV8aGVhbHRofGRlbnRhbHxtZWRpY2FsfGxlZ2FsfG1vYmlsZXx3YWxrLWlufHdlZWtseXxtb250aGx5KSBjbGluaWNzP1xcYiddLAogIFsyLCAnXFxic2Nob2xhcnNoaXBzP1xcYiddLAogIFsyLCAnXFxiKD86Y2xvdGhpbmd8Y29hdHxmb29kfGJhY2twYWNrfHRveXxkaWFwZXJ8c2Nob29sIHN1cHBseSkgZHJpdmVzP1xcYiddLAogIFsyLCAnXFxiZnJlZSBsZWdhbCAoPzphaWR8aGVscHxzZXJ2aWNlc3xhc3Npc3RhbmNlfHJlcHJlc2VudGF0aW9ufGFkdmljZSlcXGJ8XFxibGVnYWwgKD86YWlkfHNlcnZpY2VzfHJlcHJlc2VudGF0aW9uKSAoPzp0b3xmb3IpICg/Omxvd1stIF1pbmNvbWUgKT8oPzppbmRpdmlkdWFsc3xmYW1pbGllc3xwZW9wbGV8dGVuYW50c3xpbW1pZ3JhbnRzfHNlbmlvcnN8Y2xpZW50c3xzdXJ2aXZvcnMpXFxiJ10sCiAgWzIsIGBcXGIoPzpzZXJ2KD86ZXxlc3xlZHxpbmcpfGhlbHAoPzpzfGVkfGluZyk/fGFzc2lzdCg/OnN8ZWR8aW5nKT8pKD86IG92ZXJ8IG1vcmUgdGhhbnwgbmVhcmx5fCBhYm91dCk/ICR7TlVNfSAke1BFT1BMRX1cXGJgXSwKICBbMiwgYFxcYiR7TlVNfSAoPzpjbGllbnRzfCR7UEVPUExFfSAoPzp3ZXJlICk/c2VydmVkKVxcYmBdLAogIC8vIEV2ZXJ5ZGF5IHdvcmRpbmc6IHBsYWluIHZlcmJzIHdpdGggdGhlIHRoaW5nIGhhbmRlZCBvdmVyCiAgWzIsIGBcXGIoPzpoYW5kKD86c3xlZHxpbmcpPyBvdXR8Zyg/Oml2ZXxpdmVzfGF2ZXxpdmVufGl2aW5nKSAoPzpvdXR8YXdheSl8ZHJvcCg/OnN8cGVkfHBpbmcpPyBvZmZ8cGFjayg/OnN8ZWR8aW5nKT98c3RvY2soPzpzfGVkfGluZyk/fGJyaW5nKD86c3xpbmcpP3xicm91Z2h0KVxcYlteLiE/O117MCw0MH0/XFxiJHtUSElOR1N9XFxiYF0sCiAgWzIsIGBcXGIoPzpzZXJ2KD86ZXxlc3xlZHxpbmcpfGNvb2soPzpzfGVkfGluZyk/fGRlbGl2ZXIoPzpzfGVkfGluZyk/fGRpc3RyaWJ1dCg/OmV8ZXN8ZWR8aW5nKXxwcm92aWQoPzplfGVzfGVkfGluZyl8b2ZmZXIoPzpzfGVkfGluZyk/KVxcYlteLiE/O117MCw0MH0/XFxiKD86JHtUSElOR1N9fGJyZWFrZmFzdHxsdW5jaHxkaW5uZXJ8c3VwcGVyKVxcYmBdLAogIFsyLCBgXFxiJHtUSElOR1N9ICg/OmFyZSB8aXMgfGdldCApPyg/OmhhbmRlZCBvdXR8Z2l2ZW4gKD86b3V0fGF3YXkpfGRlbGl2ZXJlZHxkaXN0cmlidXRlZHxzZXJ2ZWQpXFxiYF0sCiAgWzIsIGBcXGIoPzpmZWR8ZmVlZHM/fGZlZWRpbmd8c2hlbHRlcig/OnN8ZWR8aW5nKXxob3VzKD86ZXN8ZWQpKVxcYig/OiBvdmVyfCBtb3JlIHRoYW58IG5lYXJseXwgYWJvdXQpPyg/OiAke05VTX0pPyg/OiBvZik/KD86IG91cnwgbG9jYWx8IGh1bmdyeXwgaG9tZWxlc3MpPyAke1BFT1BMRX1cXGJgXSwKICBbMiwgYFxcYiR7TlVNfSAoPzoke1BFT1BMRX0gKT8oPzp3ZXJlIHxnb3QgKT8oPzpmZWR8c2hlbHRlcmVkfHR1dG9yZWR8aG91c2VkfHRyZWF0ZWQpXFxiYF0sCiAgWzIsIGBcXGIke05VTX0gKD86ZnJlZSApPyg/Oig/OmJhZ3N8Ym94ZXN8cG91bmRzKSBvZiAoPzpmb29kfGdyb2Nlcmllc3xwcm9kdWNlfGRpYXBlcnMpfCg/OmZvb2R8Z3JvY2VyeXxwcm9kdWNlKSAoPzpiYWdzfGJveGVzKXxyaWRlc3xsdW5jaGVzfGRpbm5lcnN8YnJlYWtmYXN0c3xiYWNrcGFja3N8Y29hdHN8ZGlhcGVyc3xuaWdodHMgb2Ygc2hlbHRlcnwoPzpwYXRpZW50fGNsaW5pY3xwYW50cnkpIHZpc2l0cylcXGJgXSwKICBbMiwgJ1xcYig/OmRyaXZlfGRyaXZlc3xkcml2aW5nfGdpdmV8Z2l2ZXN8b2ZmZXJ8b2ZmZXJzfHByb3ZpZGV8cHJvdmlkZXMpXFxiW14uIT87XXswLDMwfT9cXGJyaWRlcz8gKD86dG98Zm9yKVxcYnxcXGJmcmVlIHJpZGVzXFxiJ10sCiAgWzIsICdcXGIoPzp3ZXx2b2x1bnRlZXJzPykgKD86YWxzbyApPyg/OnR1dG9yfG1lbnRvcnxyZWFkIHdpdGh8c2hlbHRlcnxmZWVkKXM/XFxiJ10sCiAgWzIsICdcXGIoPzpmcmVlfHdlZWtseXxuaWdodGx5fGV2ZW5pbmd8YWZ0ZXJbLSBdc2Nob29sKSAoPzplbmdsaXNofGVzbHxnZWR8Y2l0aXplbnNoaXB8Y29tcHV0ZXJ8bGl0ZXJhY3l8aG9tZXdvcmspKD86IGxhbmd1YWdlKT8gKD86Y2xhc3Nlc3xsZXNzb25zfGhlbHApXFxifFxcYig/OmhvbWV3b3JrIGhlbHB8ZXNsIGNsYXNzZXN8Z2VkIGNsYXNzZXMpXFxiJ10sCiAgWzIsICdcXGIoPzpvZmZlcnxvZmZlcnN8b2ZmZXJpbmd8cHJvdmlkZXxwcm92aWRlc3xwcm92aWRpbmd8cnVufHJ1bnN8cnVubmluZylcXGJbXi4hPztdezAsNDB9P1xcYig/OmNvdW5zZWxpbmd8bWVudG9yaW5nfGpvYiB0cmFpbmluZ3xoZWFsdGggc2NyZWVuaW5ncz98cHJpbWFyeSBjYXJlfG1lZGljYWwgY2FyZXxkZW50YWwgY2FyZXxjaGlsZCA/Y2FyZXxyZXNwaXRlIGNhcmV8c3VtbWVyIGNhbXB8aG9tZSByZXBhaXJzP3xyZW50KD86YWwpPyBhc3Npc3RhbmNlfHV0aWxpdHkgYXNzaXN0YW5jZXxlbWVyZ2VuY3kgKD86Y2FzaHxhc3Npc3RhbmNlKXx0YXggKD86aGVscHxwcmVwYXJhdGlvbil8aG90bGluZXxkcm9wWy0gXWluICg/OmNlbnRlcnxob3Vycyl8YmVkcz8pXFxiJ10sCiAgWzIsICdcXGIoPzpkcm9wWy0gXWluIGNlbnRlcnxjcmlzaXMgKD86aG90KT9saW5lfHdhcm1pbmcgKD86Y2VudGVyfHNoZWx0ZXIpfGNvb2xpbmcgY2VudGVyfGRpYXBlciBiYW5rfGNsb3RoaW5nIGNsb3NldHxjb2F0IGNsb3NldHxjb21tdW5pdHkgKD86ZnJpZGdlfGNsb3NldCkpXFxiJ10sCiAgWzEsICdcXGIoPzpiZWRzPyBmb3IgdGhlIG5pZ2h0fGEgKD86d2FybSB8c2FmZSApPyg/OmJlZHxwbGFjZSB0byBzbGVlcCl8aG90ICg/Om1lYWx8bHVuY2h8ZGlubmVyfGJyZWFrZmFzdClzP3xmcmVlIGdyb2NlcmllcylcXGInXSwKXS5tYXAoKFtzLCBwXSkgPT4gW3MsIG5ldyBSZWdFeHAocCldKTsKCi8vIFdvcmRzIHRoYXQgbWVhbiB0aGUgaGVscCBtYXkgYmUgcGFydCBvZiBidWlsZGluZyBwb3dlciBvciBjaGFuZ2luZyBydWxlcwpjb25zdCBBRFZPQ0FDWSA9IC9cYig/Om9yZ2FuaXooPzplfGVzfGVkfGluZykgKD8hKD86YSB8YW4gfG91ciB8dGhlICk/KD86W2Etel17MSwxNX0gKXswLDJ9KD86ZHJpdmVzP3xldmVudHM/fGZ1bmRyYWlzZXJzP3xnYWxhcz8pXGIpfG9yZ2FuaXplcnM/XGJ8YmFzZVstIF1idWlsZGluZ3xidWlsZCg/OnN8aW5nKT8gKD86Y29sbGVjdGl2ZSB8cGVvcGxlIHx0ZW5hbnQgfHdvcmtlciApP3Bvd2VyfGFkdm9jYSg/OnRlfHRlc3x0ZWR8dGluZ3xjeSl8Y2FtcGFpZ24oPzpzfGVkfGluZyk/ICg/OmZvcnx0b3xhZ2FpbnN0KXxmaWdodCg/OnN8aW5nKT9cYnxmb3VnaHRcYnxkZW1hbmQoPzpzfGVkfGluZyk/XGJ8bGVnaXNsYXR8YmFsbG90fGxvYmJ5fHBvbGljeXxwb2xpY2llc3xzeXN0ZW1pY3xyb290IGNhdXNlcz98dW5pb25zP1xifHB1c2goPzplc3xlZHxpbmcpPyAoPzp0aGV8Zm9yKVxifHJhbGx5fHJhbGxpZXN8cHJvdGVzdHxtb3ZlbWVudHx3b25cYig/IScpfHBhc3MoPzplZCk/ICg/OmEgfHRoZSApPyg/Omxhd3xiaWxsfG9yZGluYW5jZSl8Y2hhbmcoPzplfGVzfGluZykgKD86dGhlICk/KD86bGF3cz98cnVsZXN8c3lzdGVtcz8pfGp1c3RpY2V8bGliZXJhdGlvbnxtb2JpbGl6KS87Ci8vIEZvb3RlciBhbmQgZG9ub3IgYm9pbGVycGxhdGUgdGhhdCBvbmx5IHNvdW5kcyBwb2xpdGljYWwKY29uc3QgQk9JTEVSID0gL1xiKD86cHJpdmFjeXxjb29raWV8cmVmdW5kfHJldHVybnxub25kaXNjcmltaW5hdGlvbnxub24tZGlzY3JpbWluYXRpb258Z2lmdCBhY2NlcHRhbmNlfGNvbmZsaWN0IG9mIGludGVyZXN0KSBwb2xpYyg/Onl8aWVzKVxifFxiYWxsIHJpZ2h0cyByZXNlcnZlZFxifFxiKD86Y2FwaXRhbHxmdW5kcmFpc2luZ3xhbm51YWx8Z2l2aW5nKSBjYW1wYWlnbnM/XGJ8XGJjcmVkaXQgdW5pb25zP1xifFxic3R1ZGVudCB1bmlvblxifFxiKD86ZGVwYXJ0bWVudHxzeXN0ZW0pIG9mIGp1c3RpY2VcYnxcYmNyaW1pbmFsIGp1c3RpY2UgKD86ZGVncmVlfG1ham9yKVxiL2c7Cgpjb25zdCBNVVRVQUwgPSAvXGJtdXR1YWwgYWlkXGJ8XGIoPzptZW1iZXJbLSBdKD86cnVufGxlZCl8cnVuIGJ5ICg/Om91ciApP21lbWJlcnN8YnkgYW5kIGZvciAoPzpvdXIgKT9tZW1iZXJzfG1lbWJlcnMgKD86Y29va3xmZWVkfGhlbHB8c3VwcG9ydCkgKD86ZWFjaCBvdGhlcnxvbmUgYW5vdGhlcikpXGIvOwoKY29uc3QgTUlTU0lPTiA9IC9cYig/Om91ciBtaXNzaW9uKD86IGlzKT98KD86dGhlICk/bWlzc2lvbiBvZiBbXi4hP117MSw2MH0/IGlzfG91ciBwdXJwb3NlIGlzfHdlIGV4aXN0KVxzPzo/XHM/KD86aXMgKT90byAoPzpwcm92aWRlfHNlcnZlfGZlZWR8b2ZmZXJ8ZGVsaXZlcnxkaXN0cmlidXRlfHNoZWx0ZXJ8aG91c2V8dHV0b3IpXGIvOwpjb25zdCBIRUxQID0gL1xiKD86c291cHxwYW50cnl8bWVhbHM/fGZvb2R8Z3JvY2VyaWVzfGZlZWR8c2hlbHRlcnxob3VzaW5nfGhvdXNlfHR1dG9yKD86aW5nKT98c2Nob2xhcnNoaXBzP3xjbG90aGluZ3xjbG90aGVzfGNhc2UgbWFuYWdlbWVudHxoZWFsdGggP2NhcmV8bWVkaWNhbCBjYXJlfGRlbnRhbCBjYXJlfGNvdW5zZWxpbmd8bGVnYWwgKD86YWlkfHNlcnZpY2VzfGhlbHApfGRpYXBlcnN8dHJhbnNwb3J0YXRpb24pXGIvOwoKLy8gU2F5aW5nIGhlbHAgaXMgZnJlZSBpcyBub3QgYSAibm8iOyBibGFuayBpdCBzbyBzY29wZSgpIGRvZXMgbm90IHJlYWQgb25lCmNvbnN0IEZSRUVfTk8gPSAvXGIoPzphdCApP25vWy0gXSg/OmNvc3R8Y2hhcmdlfGZlZSlcYnxcYndpdGhvdXQgKD86Y2hhcmdlfGNvc3R8aW5zdXJhbmNlKVxifFxiKD86bm8gb25lfG5vYm9keSkgaXMgKD86ZXZlciApP3R1cm5lZCBhd2F5XGJ8XGJuZXZlciB0dXJucz8gKD86YW55b25lfGFueWJvZHkpIGF3YXlcYnxcYm5vICg/OmFwcG9pbnRtZW50fHF1ZXN0aW9uc3xpZHxpbnN1cmFuY2UpKD86IGlzKT8oPzogbmVlZGVkfCByZXF1aXJlZHwgYXNrZWQpP1xiL2c7CgovLyAiVGhhdCBpcyBhbGwgd2UgZG8iOiB0aGUgZ3JvdXAgaXRzZWxmIHJ1bGVzIG91dCBhbnl0aGluZyBtb3JlCmNvbnN0IE9OTFkgPSAvXGIoPzp0aGF0KD86J3N8IGlzKSAoPzphbGx8dGhlIHdob2xlIG9mIHdoYXR8ZXZlcnl0aGluZykgd2UgZG98KD86dGhhdHx0aGlzKSBpcyAoPzpvdXJ8dGhlKSAoPzpvbmx5fHdob2xlKSAoPzpqb2J8d29ya3xwdXJwb3NlfGZvY3VzKXx3ZSBkbyBvbmUgdGhpbmd8b3VyICg/Om9ubHl8c29sZSkgKD86am9ifHdvcmt8cHVycG9zZXxmb2N1c3xhaW0pIGlzfCg/OmFsbHx0aGUgb25seSB0aGluZykgd2UgZG8gaXN8d2UgKD86c2ltcGx5fGp1c3R8b25seSkgKD86ZmVlZHxzZXJ2ZXxwcm92aWRlfGhhbmQgb3V0fHNoZWx0ZXJ8dHV0b3J8ZGVsaXZlcnxnaXZlKSlcYi87Ci8vIFB1cnBvc2Ugc3RhdGVtZW50cyBiZXlvbmQgdGhlIHRleHRib29rICJvdXIgbWlzc2lvbiBpcyB0byIKY29uc3QgUFVSUE9TRSA9IC9cYig/Om91ciAoPzptaXNzaW9ufHB1cnBvc2V8am9ifHdvcmspKD86IGlzfDp8IC0pfHdlICg/OmV4aXN0fGFyZSBoZXJlfHdlcmUgZm91bmRlZHxhcmUgKD86ZGVkaWNhdGVkfGNvbW1pdHRlZHxkZXZvdGVkKSl8KD86ZXhpc3RzP3x3YXMgZm91bmRlZHxpcyAoPzpkZWRpY2F0ZWR8Y29tbWl0dGVkfGRldm90ZWQpKSlccz8oPzp0byB8aXMgKT8oPzp0byApPyg/OnByb3ZpZCg/OmV8aW5nKXxzZXJ2KD86ZXxpbmcpfGZlZWQoPzppbmcpP3xvZmZlcig/OmluZyk/fGRlbGl2ZXIoPzppbmcpP3xkaXN0cmlidXQoPzplfGluZyl8c2hlbHRlcig/OmluZyk/fGhvdXMoPzplfGluZyl8dHV0b3IoPzppbmcpPylcYi87Ci8vICJYIGlzIGEgZm9vZCBwYW50cnkiOiBuYW1pbmcgaXRzZWxmIGFzIGEgc2VydmljZSBpcyBpdHMgd2hvbGUgZGVzY3JpcHRpb24KY29uc3QgSURFTlRJVFkgPSAvKD86XndlIGFyZXxed2UncmV8XGJpcykgKD86YXxhbikgKD86W2Etei1dezEsMTV9ICl7MCwzfT8oPzpmb29kIHBhbnRyeXxmb29kIGJhbmt8c291cCBraXRjaGVufGZyZWUgY2xpbmljfGhvbWVsZXNzIHNoZWx0ZXJ8ZW1lcmdlbmN5IHNoZWx0ZXJ8dHV0b3JpbmcgcHJvZ3JhbXxjbG90aGluZyBjbG9zZXR8ZGlhcGVyIGJhbmspXGIvOwpjb25zdCBGT09EX0JFRk9SRSA9IC9cYig/Om1lYWxzP3xncm9jZXJpZXN8Zm9vZHxsdW5jaGVzfGRpbm5lcnN8c2FuZHdpY2hlc3xjb2F0c3xkaWFwZXJzfGJhY2twYWNrc3xwcm9kdWNlKVxiLzsKY29uc3QgUEFTU19PTiA9IC9cYig/OmRlbGl2ZXIoPzpzfGVkKT98aGFuZCg/OnN8ZWQpPyAoPzp0aGVtfGl0KSBvdXR8aGFuZCg/OnN8ZWQpPyBvdXR8ZHJvcCg/OnN8cGVkKT8gKD86dGhlbXxpdCkgb2ZmfGdpdmVzPyAoPzp0aGVtfGl0KSAoPzphd2F5fG91dCl8YnJpbmcoPzpzKT98YnJvdWdodCkgKD86dGhlbXxpdClcYnxcYig/OnRoZXl8dGhlc2UpICg/OmdvfGFyZSBkZWxpdmVyZWQpIHRvXGIvOwoKLy8gc3ViamVjdCgpIGxlYXZlcyB0aGVzZSAndW5rbm93bicsIGJ1dCBhIGdvdmVybm1lbnQncyBwcm9ncmFtIGlzIHBsYWlubHkgbm90IHRoZWlycwpjb25zdCBHT1YgPSAvXig/OnRoZSApPyg/OmNpdHl8Y291bnR5fHN0YXRlfGdvdmVybm1lbnQpICg/OnJ1bnN8b3BlcmF0ZXN8cHJvdmlkZXN8b2ZmZXJzfGZ1bmRzKVxiLzsKCmNvbnN0IGxvb2thbGlrZXMgPSAodCkgPT4gdC5yZXBsYWNlKExPT0tBTElLRSwgKG0pID0+ICcgJy5yZXBlYXQobS5sZW5ndGgpKTsKY29uc3QgYWR2b2NhdGVzID0gKHQpID0+IEFEVk9DQUNZLnRlc3QodC5yZXBsYWNlKEJPSUxFUiwgJyAnKSk7CgpmdW5jdGlvbiBjb3VudHMoc2VudGVuY2UsIGN0eCwgc3RhcnQsIGVuZCkgewogIGlmIChHT1YudGVzdChzZW50ZW5jZS5ub3JtKSkgcmV0dXJuIGZhbHNlOwogIGNvbnN0IHMgPSBzY29wZShzZW50ZW5jZS5ub3JtLnJlcGxhY2UoRlJFRV9OTywgKG0pID0+ICdfJy5yZXBlYXQobS5sZW5ndGgpKSwgc3RhcnQsIGVuZCk7CiAgLy8gIkpvaW4gb3VyIGNvYXQgZHJpdmUiIGludml0ZXMsIGJ1dCBpdCBhbHNvIHNheXMgdGhlIGRyaXZlIGlzIHRoZWlycwogIGNvbnN0IHRoZWlycyA9ICFzZW50ZW5jZS5ub3JtLmVuZHNXaXRoKCc/JykgJiYgL1xib3VyXGJbXi4hP117MCwzMH1cYig/OmRyaXZlfHBhbnRyeXxraXRjaGVufGNsaW5pY3xzaGVsdGVyKVxiLy50ZXN0KHNlbnRlbmNlLm5vcm0pOwogIGlmIChzLm5lZ2F0ZWQgfHwgcy5wbGFubmVkIHx8IHMuaHlwb3RoZXRpY2FsIHx8IChzLmFza2VkICYmICF0aGVpcnMpKSByZXR1cm4gZmFsc2U7CiAgaWYgKC9cYm5vICg/OmZvb2R8bWVhbHM/fGdyb2Nlcmllc3xzaGVsdGVyKVxiLy50ZXN0KHNlbnRlbmNlLm5vcm0uc2xpY2Uoc3RhcnQsIGVuZCkpKSByZXR1cm4gZmFsc2U7CiAgcmV0dXJuIHN1YmplY3Qoc2VudGVuY2UsIGN0eCkgIT09ICdvdGhlcic7Cn0KCmZ1bmN0aW9uIHNpZ25hbChzLCBjb2RlLCBzdHJlbmd0aCwgbWF0Y2gpIHsKICByZXR1cm4geyBkaW06ICdyb290JywgY29kZSwgcG9sYXJpdHk6IC0xLCBzdHJlbmd0aCwgaTogcy5pLCBxdW90ZTogcy50ZXh0LCBtYXRjaCwgbGFuZzogJ2VuJyB9Owp9CgpmdW5jdGlvbiBkZXRlY3Qoc2VudGVuY2VzLCBjdHgpIHsKICBjb25zdCB0ZXh0cyA9IHNlbnRlbmNlcy5tYXAoKHMpID0+IGxvb2thbGlrZXMocy5ub3JtKSk7CiAgY29uc3QgYW55QWR2b2NhY3kgPSB0ZXh0cy5zb21lKGFkdm9jYXRlcyk7CiAgLy8gTXV0dWFsIGFpZCBtZW1iZXJzIHJ1biwgb3IgYSBzaXRlIHRoYXQgc2F5cyBpdCBvcmdhbml6ZXMsIGlzIG5ldmVyICJzZXJ2aWNlIG9ubHkiCiAgY29uc3QgcHJvdGVjdGVkU2l0ZSA9IHRleHRzLnNvbWUoKHQpID0+IE1VVFVBTC50ZXN0KHQpIHx8IC9cYig/Om9yZ2FuaXplcnM/fGJhc2VbLSBdYnVpbGRpbmd8KD86d2V8bWVtYmVycykgb3JnYW5pemV8Y29tbXVuaXR5IG9yZ2FuaXppbmd8dGVuYW50IG9yZ2FuaXppbmcpXGIvLnRlc3QodCkpOwogIGNvbnN0IG91dCA9IFtdOwogIGNvbnN0IGhlbHBTZW50ZW5jZXMgPSBuZXcgTWFwKCk7CiAgbGV0IG1pc3Npb24gPSBmYWxzZTsKCiAgc2VudGVuY2VzLmZvckVhY2goKHMsIG4pID0+IHsKICAgIGNvbnN0IHQgPSB0ZXh0c1tuXTsKICAgIGNvbnN0IHByZXYgPSBzZW50ZW5jZXNbbiAtIDFdOwogICAgY29uc3QgbmVhciA9IHByZXYgJiYgKHByZXYuYmxvY2sgPT09IHMuYmxvY2sgfHwgcHJldi5oZWFkaW5nID09PSBzLmhlYWRpbmcpID8gdGV4dHNbbiAtIDFdIDogJyc7CiAgICBjb25zdCBvbmx5ID0gKCkgPT4gewogICAgICBjb25zdCBvID0gT05MWS5leGVjKHQpOwogICAgICBpZiAobyAmJiAoSEVMUC50ZXN0KHQpIHx8IEhFTFAudGVzdChuZWFyKSkpIHJldHVybiB7IG06IG8sIHN0cmVuZ3RoOiAzIH07CiAgICAgIGxldCBtID0gTUlTU0lPTi5leGVjKHQpIHx8IFBVUlBPU0UuZXhlYyh0KTsKICAgICAgLy8gVW5kZXIgYSAiT3VyIG1pc3Npb24iIGhlYWRpbmcgdGhlIHNlbnRlbmNlIG1heSBzdGFydCBhdCAiVG8gZmVlZC4uLiIKICAgICAgaWYgKCFtICYmIC9cYm1pc3Npb25cYi9pLnRlc3Qocy5oZWFkaW5nIHx8ICcnKSkgbSA9IC9edG8gKD86cHJvdmlkZXxzZXJ2ZXxmZWVkfG9mZmVyfGRlbGl2ZXJ8c2hlbHRlcnxob3VzZXx0dXRvcilcYi8uZXhlYyh0KTsKICAgICAgaWYgKG0gJiYgSEVMUC50ZXN0KHQuc2xpY2UobS5pbmRleCkpKSByZXR1cm4geyBtLCBzdHJlbmd0aDogMyB9OwogICAgICBjb25zdCBpZCA9ICFhbnlBZHZvY2FjeSAmJiBJREVOVElUWS5leGVjKHQpOwogICAgICByZXR1cm4gaWQgPyB7IG06IGlkLCBzdHJlbmd0aDogMiB9IDogbnVsbDsKICAgIH07CiAgICBjb25zdCBvID0gIXByb3RlY3RlZFNpdGUgJiYgIWFkdm9jYXRlcyh0KSAmJiAhL1xiZW1wb3dlci8udGVzdCh0KSAmJiBvbmx5KCk7CiAgICBpZiAobyAmJiBjb3VudHMocywgY3R4LCBvLm0uaW5kZXgsIG8ubS5pbmRleCArIG8ubVswXS5sZW5ndGgpKSB7CiAgICAgIG91dC5wdXNoKHNpZ25hbChzLCAnc2VydmljZS1vbmx5Jywgby5zdHJlbmd0aCwgby5tWzBdKSk7CiAgICAgIG1pc3Npb24gPSB0cnVlOwogICAgICByZXR1cm47CiAgICB9CiAgICAvLyBIZWxwIGluc2lkZSBhbiBvcmdhbml6aW5nIG9yIGxhdy1jaGFuZ2Ugc2VudGVuY2UgaXMgbm90IGV2aWRlbmNlIG9mIHNlcnZpY2Ugd29yawogICAgaWYgKGFkdm9jYXRlcyh0KSB8fCBNVVRVQUwudGVzdCh0KSkgcmV0dXJuOwogICAgY29uc3QgYWRkID0gKGhpdCwgc3RyZW5ndGgpID0+IHsKICAgICAgY29uc3Qgc2lnID0gc2lnbmFsKHMsICdkaXJlY3Qtc2VydmljZScsIHN0cmVuZ3RoLCBoaXRbMF0pOwogICAgICBvdXQucHVzaChzaWcpOwogICAgICBpZiAoIWhlbHBTZW50ZW5jZXMuaGFzKHQpKSBoZWxwU2VudGVuY2VzLnNldCh0LCBzaWcpOwogICAgfTsKICAgIGZvciAoY29uc3QgW3N0cmVuZ3RoLCByZV0gb2YgVEVSTVMpIHsKICAgICAgY29uc3QgaGl0ID0gcmUuZXhlYyh0KTsKICAgICAgaWYgKCFoaXQgfHwgIWNvdW50cyhzLCBjdHgsIGhpdC5pbmRleCwgaGl0LmluZGV4ICsgaGl0WzBdLmxlbmd0aCkpIGNvbnRpbnVlOwogICAgICBhZGQoaGl0LCBzdHJlbmd0aCk7CiAgICAgIHJldHVybjsKICAgIH0KICAgIC8vICJ0aGVtIiBpcyB0aGUgZm9vZCBvciBnb29kcyBuYW1lZCBvbmUgc2VudGVuY2UgYmFjawogICAgY29uc3QgcCA9IFBBU1NfT04uZXhlYyh0KTsKICAgIGlmIChwICYmIEZPT0RfQkVGT1JFLnRlc3QobmVhcikgJiYgY291bnRzKHMsIGN0eCwgcC5pbmRleCwgcC5pbmRleCArIHBbMF0ubGVuZ3RoKSkgYWRkKHAsIDEpOwogIH0pOwoKICAvLyBNYW55IGhlbHAgc2VudGVuY2VzIGFuZCBubyBvcmdhbml6aW5nIHdvcmRzIGFueXdoZXJlOiBzYXkgaXQgb25jZQogIGlmICghbWlzc2lvbiAmJiAhYW55QWR2b2NhY3kgJiYgIXByb3RlY3RlZFNpdGUgJiYgaGVscFNlbnRlbmNlcy5zaXplID49IDQpIHsKICAgIGNvbnN0IGZpcnN0ID0gaGVscFNlbnRlbmNlcy52YWx1ZXMoKS5uZXh0KCkudmFsdWU7CiAgICBvdXQucHVzaCh7IC4uLmZpcnN0LCBjb2RlOiAnc2VydmljZS1vbmx5Jywgc3RyZW5ndGg6IDIgfSk7CiAgfQogIHJldHVybiBvdXQ7Cn0KCm1vZHVsZS5leHBvcnRzID0geyBuYW1lOiAnc2VydmljZScsIGRldGVjdCB9OwoKfSwKJ2RldGVjdC9sZWQuanMnOmZ1bmN0aW9uKG1vZHVsZSxleHBvcnRzLHJlcXVpcmUpeyd1c2Ugc3RyaWN0JzsKLy8gV2hvIGxlYWRzIG9yIG93bnMgdGhlIGdyb3VwLiBQcmVjaXNpb24gZmlyc3Q6IHRoZSBwZW9wbGUgbmFtZWQgbXVzdCBsaXZlIHRoZSBwcm9ibGVtLgpjb25zdCB7IHNjb3BlIH0gPSByZXF1aXJlKCdjb3JlL3Njb3BlLmpzJyk7CmNvbnN0IHsgc3ViamVjdCB9ID0gcmVxdWlyZSgnY29yZS9zdWJqZWN0LmpzJyk7CgovLyBPbmx5IHRoZXNlIG1heSBzaXQgYmV0d2VlbiAiYnkiIGFuZCB0aGUgcGVvcGxlLCBzbyBuYW1lcywgdGl0bGVzIGFuZCAiZXhwZXJ0cyIgbmV2ZXIgc2xpcCB0aHJvdWdoLgpjb25zdCBNT0QgPSAiKD86KD86dGhlfG91cnxpdHN8dGhlaXJ8YXxhbnxhbmR8b3dufGxvY2FsfHZlcnl8c2FtZXxhY3R1YWx8bG93LWluY29tZXxsb3ctd2FnZXx3b3JraW5nLWNsYXNzfHBvb3J8eW91bmd8YmxhY2t8YnJvd258bGF0aW5vfGxhdGluYXxsYXRpbnh8aW5kaWdlbm91c3xuYXRpdmV8YXNpYW58cXVlZXJ8dHJhbnN8bGdidHFcXCs/fGRpc2FibGVkfHVuZG9jdW1lbnRlZHxpbW1pZ3JhbnR8cmVmdWdlZXxwdWJsaWMgaG91c2luZ3x3b3JraW5nfGZvcm1lcmx5IGluY2FyY2VyYXRlZHxmb3JtZXJseSBob21lbGVzc3xjdXJyZW50bHkgYW5kIGZvcm1lcmx5IGluY2FyY2VyYXRlZHxjdXJyZW50bHl8Zm9ybWVybHl8ZGlyZWN0bHl8bW9zdCkgKXswLDZ9IjsKCi8vIEhlYWRzIHRoYXQgY2xlYXJseSBsaXZlIGEgcHJvYmxlbS4KY29uc3QgU1RST05HID0gIig/OnJlbnRlcnM/fHRlbmFudHM/fHJlc2lkZW50cz98d29ya2Vycz98ZmFybXdvcmtlcnM/fGRheSBsYWJvcmVycz98ZHJpdmVycz98aW1taWdyYW50cz98cmVmdWdlZXM/fHN1cnZpdm9ycz98cGF0aWVudHM/fGNhcmVnaXZlcnM/fHBhcmVudHM/fHlvdXRofHlvdW5nIHBlb3BsZXxzdHVkZW50cz98c2VuaW9yc3xlbGRlcnN8dmV0ZXJhbnN8c2V4IHdvcmtlcnN8cmlkZXJzfGNvdXJpZXJzfGNsZWFuZXJzfGZhcm1lcnN8cGVvcGxlIHdpdGggKD86cmVjb3Jkc3xjb252aWN0aW9ucyl8cGVvcGxlIHdobyAoPzpoYXZlIGJlZW4gfHdlcmUgKSg/OmluY2FyY2VyYXRlZHxpbiBwcmlzb258ZXZpY3RlZHxob21lbGVzc3x1bmhvdXNlZHxkZXBvcnRlZHxkZXRhaW5lZCl8cGVvcGxlIHdobyB1c2UgZHJ1Z3N8ZHJ1ZyB1c2Vyc3xmb3JtZXJseSBpbmNhcmNlcmF0ZWQgKD86cGVvcGxlfHBlcnNvbnM/fGluZGl2aWR1YWxzP3x3b21lbnxtZW58bGVhZGVycyl8aW5jYXJjZXJhdGVkIHBlb3BsZXwoPzpwZW9wbGV8cGVyc29ucykgd2l0aCAoPzpkaXNhYmlsaXRpZXN8bGl2ZWQgZXhwZXJpZW5jZSl8ZGlzYWJsZWQgcGVvcGxlfHVuaG91c2VkICg/OnBlb3BsZXxuZWlnaGJvcnMpfGhvbWVsZXNzIHBlb3BsZXxwZW9wbGUgZXhwZXJpZW5jaW5nICg/OmhvbWVsZXNzbmVzc3xwb3ZlcnR5KXwoPzpwZW9wbGV8dGhvc2V8Zm9sa3N8aW5kaXZpZHVhbHMpICg/OndobyBhcmUgKT8oPzpkaXJlY3RseSB8bW9zdCApPyg/OmFmZmVjdGVkfGltcGFjdGVkKXwoPzpwZW9wbGV8dGhvc2V8Zm9sa3MpIGNsb3Nlc3QgdG8gdGhlICg/OnByb2JsZW18cGFpbnxpc3N1ZXM/KXwoPzpwZW9wbGV8dGhvc2V8Zm9sa3N8aW5kaXZpZHVhbHMpIHdobyAoPzpoYXZlICk/KD86ZXhwZXJpZW5jZWR8c3Vydml2ZWR8bGl2ZWQgdGhyb3VnaHxiZWVuIHRocm91Z2gpIFthLXogXXszLDMwfT98ZGlyZWN0bHkgKD86YWZmZWN0ZWR8aW1wYWN0ZWQpICg/OnBlb3BsZXxjb21tdW5pdGllc3xmYW1pbGllc3xyZXNpZGVudHMpfCg/OnBlb3BsZXx0aG9zZSkgd2hvIGxpdmUgKD86aGVyZXx0aGVyZSl8d29tZW4gb2YgY29sb3J8cGVvcGxlIG9mIGNvbG9yKSI7CmNvbnN0IE1FTUJFUiA9ICIoPzptZW1iZXJzKD8hIG9mKXxtZW1iZXItbGVhZGVycykiOwpjb25zdCBDT01NVU5JVFkgPSAiKD86Y29tbXVuaXR5IG1lbWJlcnN8bWVtYmVycyBvZiAoPzp0aGV8b3VyKSBjb21tdW5pdHl8dGhlIGNvbW11bml0eXxuZWlnaGJvcnN8ZmFtaWxpZXN8d29tZW4pIjsKY29uc3QgSEVBRCA9IGAoPzooJHtTVFJPTkd9KXwoJHtNRU1CRVJ9KXwoJHtDT01NVU5JVFl9KSlgOwoKLy8gV2hhdCBtYXkgZm9sbG93IHRoZSBoZWFkLiBBIGZ1cnRoZXIgbm91biAoImltbWlncmFudCByaWdodHMgZ3JvdXBzIiwgInBhcmVudCB2b2x1bnRlZXJzIikgZmFpbHMuCmNvbnN0IEVORCA9ICIoPz0kfFteYS16MC05JyAtXXwgKD86d2hvfGFuZHxvcnxpbnxvZnxmcm9tfGFjcm9zc3x0aGVtc2VsdmVzfGhlcmV8d2l0aHx0aGF0fHNpbmNlfGZvcnxvbnx0b3xhdHxsaXZpbmd8bGlrZXxtb3N0fGRpcmVjdGx5fGJ5fGlzfGFyZSlcXGIpIjsKLy8gTWl4ZWQgbGVhZGVyc2hpcCB3aXRoIG5vbi1hZmZlY3RlZCBwZW9wbGUgaXMgb25seSBhIGhpbnQuCmNvbnN0IE1JWEVEID0gL15bXi4hPztdezAsNDB9XGIoPzphbmR8d2l0aHxhbG9uZ3NpZGUpICg/Om91ciB8dGhlIHxhICk/KD86XHcrICk/KD86c3RhZmZ8ZXhwZXJ0cz98ZXhlY3V0aXZlcz98cHJvZmVzc2lvbmFscz98Ym9hcmR8ZGlyZWN0b3JzP3xvZmZpY2lhbHN8bGVhZGVycylcYi87Cgpjb25zdCBBQ1QgPSAiKD86dG91cnM/fHdhbGtzP3x3b3Jrc2hvcHM/fGNsYXNzKD86ZXMpP3xzZXNzaW9ucz98ZGlzY3Vzc2lvbnM/fHRyYWluaW5ncz98ZXZlbnRzP3xyZXNlYXJjaHxzdHVkKD86eXxpZXMpfHBhbmVscz98Y29uZmVyZW5jZXM/fHdvcnNoaXB8c2VydmljZXM/fHByYXllcnM/fGRldm90aW9ucz98YmlibGV8Y2x1YnM/fGRyaWxscz98cHJhY3RpY2VzP3xhY3Rpdml0KD86eXxpZXMpfHBlcmZvcm1hbmNlcz98cHJvamVjdHM/fGhpa2VzP3xyZXBvcnRzP3xnYW1lcz98ZnVuZHJhaXNlcnM/KSI7CmNvbnN0IEFDVF9BRlRFUiA9IG5ldyBSZWdFeHAoYF4gKD86W2Etel0rICk/JHtBQ1R9XFxiYCk7CmNvbnN0IEFDVF9CRUZPUkUgPSBuZXcgUmVnRXhwKGBcXGIke0FDVH0gKD86aXMgfGFyZSB8d2FzIHx3ZXJlICk/JGApOwovLyBZb3V0aC1sZWQgaW5zaWRlIGEgc3BvcnRzIG9yIGNodXJjaCBwcm9ncmFtIHNheXMgbm90aGluZyBhYm91dCB3aG8gcnVucyB0aGUgZ3JvdXAuCmNvbnN0IFlPVVRIWSA9IC9eKD86eW91dGh8eW91bmd8c3R1ZGVudHM/fHRlZW5zP3xwZWVycz8pLzsKY29uc3QgUFJPR1JBTSA9IC9cYig/OmNodXJjaHxtaW5pc3RyeXx3b3JzaGlwfHN1bmRheXxzb2NjZXJ8YmFza2V0YmFsbHxiYXNlYmFsbHxmb290YmFsbHxhdGhsZXRpY3xzcG9ydHM/fGxlYWd1ZXx0ZWFtfGNhbXB8dG91cnxjaGFwZWx8Y29uZ3JlZ2F0aW9uKVxiLzsKY29uc3QgTUVESUNBTCA9IC9cYig/Om1lZGljYWx8cGh5c2ljaWFufGhvc3BpdGFsfHJlc2lkZW5jeXxzdXJnZXJ5fGRvY3RvcnM/KVxiLzsKLy8gVGhlIGdyb3VwIGRlc2NyaWJlcyBzb21lb25lIGVsc2UgaXQgaGVscHMsIG9yIHdoYXQgb3VnaHQgdG8gYmUuCmNvbnN0IE9USEVSUyA9IC9cYig/OnN1cHBvcnQoPzpzfGluZyk/fGZ1bmQoPzpzfGluZyk/fHBhcnRuZXIoPzpzfGluZyk/IHdpdGh8d29yayg/OnN8aW5nKT8gd2l0aHxoZWxwKD86c3xpbmcpP3x0cmFpbig/OnN8aW5nKT98c3RhcnQoPzpzfGluZyk/fGJ1aWxkKD86c3xpbmcpP3xjcmVhdCg/OmV8ZXN8aW5nKXxncmFudHM/IHRvfGxvYW5zPyB0b3xsZW5kKD86c3xpbmcpPyB0b3xzZXJ2KD86ZXxlc3xpbmcpfGludmVzdCg/OnN8aW5nKT8gaW58YmFjayg/OnN8aW5nKXxwcm9tb3QoPzplfGVzfGluZyl8dXBsaWZ0KD86c3xpbmcpP3xhbXBsaWYoPzp5fGllc3x5aW5nKXxjb25uZWN0KD86c3xpbmcpPyB3aXRofGRvbmF0KD86ZXxlc3xpbmcpIHRvKVxiW14uIT87XXswLDUwfSQvOwpjb25zdCBTRUxGID0gL1xiKD86d2UgYXJlfHdlJ3JlfGlzfGFzfHByb3VkbHkpICg/OmEgfGFuICk/KD86W2Etei1dKyw/ICl7MCwzfSQvOwovLyBUYWxrIGFib3V0IHNvbWVvbmUgZWxzZSdzIGNsYXVzZSwgb3IgYWJvdXQgd2hhdCBncm91cHMgY2xhaW0uCmNvbnN0IEFTSURFID0gL14oPzphZnRlcnx3aGVufG9uY2UpICg/IXdlXGJ8b3VyXGIpW14sXSokfFxiKD86ZWFzeSB0byBzYXl8Y2xhaW1zPyB0byBiZXxzYXkoPzpzKT8gKD86YXxhbnl8ZXZlcnkpIClbXi4hP117MCw0MH0kLzsKY29uc3QgT1VHSFQgPSAvXGIoPzpzaG91bGR8bXVzdHxvdWdodCB0b3xkZXNlcnZlcz8gdG98bmVlZCg/OnMpPyB0b3x3ZSAoPzpob3BlfHdhbnR8d2lzaHxkcmVhbSl8c28gdGhhdHxpbWFnaW5lKVxiW14uIT87XXswLDQwfSQvOwoKY29uc3QgVkVSQiA9ICIoPzooPzpsZWR8cnVufGdvdmVybmVkfGRpcmVjdGVkfGNvbnRyb2xsZWQpKD86ICg/OmFuZHwmKSAoPzpsZWR8cnVufGdvdmVybmVkfG93bmVkfHN0YWZmZWQpKT8oPzogYnkgYW5kIGZvcik/KD86IGVudGlyZWx5fCBwcmltYXJpbHl8IGRpcmVjdGx5fCBkZW1vY3JhdGljYWxseSk/KSI7CmNvbnN0IE9CSiA9ICIoPzpvdXJ8dGhlfHRoaXN8ZXZlcnl8YWxsKSAoPzpvZiBvdXIgKT8oPzp3b3JrfG9yZ2FuaXphdGlvbnxncm91cHx1bmlvbnxjb2FsaXRpb258Y28tP29wfGNvb3BlcmF0aXZlfGNhbXBhaWducz98ZGVjaXNpb25zfG1vdmVtZW50fGNlbnRlcnxjb2xsZWN0aXZlfGV2ZXJ5dGhpbmcpIjsKY29uc3QgQURKID0gIihyZW50ZXJ8dGVuYW50fHJlc2lkZW50fHdvcmtlcnxpbW1pZ3JhbnR8cmVmdWdlZXxzdXJ2aXZvcnxwYXRpZW50fHBhcmVudHx5b3V0aHxzdHVkZW50fG1lbWJlcnxjb21tdW5pdHl8d29tZW58cGVvcGxlIG9mIGNvbG9yfHBlZXJ8YmxhY2t8bGF0aW5hfGluZGlnZW5vdXN8cXVlZXJ8dHJhbnN8ZGlzYWJsZWQpIjsKCi8vIFtyZWdleCwga2luZF07IGtpbmQgZGVjaWRlcyBjb2RlIGFuZCBzdHJlbmd0aC4KY29uc3QgUlVMRVMgPSBbCiAgW25ldyBSZWdFeHAoYFxcYiR7VkVSQn0gKD86KD86Zm9yIGFuZCApP2J5IHwoPzw9YnkgYW5kIGZvciApKSR7TU9EfSR7SEVBRH0ke0VORH1gLCAnZycpLCAnYnknXSwKICBbbmV3IFJlZ0V4cChgXFxiKD86Zm9yIGFuZCBieXxieSBhbmQgZm9yKSAke01PRH0ke0hFQUR9JHtFTkR9YCwgJ2cnKSwgJ2ZvcmJ5J10sCiAgW25ldyBSZWdFeHAoYFxcYiR7SEVBRH0gKD86dGhlbXNlbHZlcyApPyg/OmxlYWR8bGVhZHN8cnVufHJ1bnN8Z292ZXJufGdvdmVybnN8YXJlIGxlYWRpbmd8bWFrZSB0aGUgZGVjaXNpb25zIGlufHNldCB0aGUgYWdlbmRhIGZvcikgJHtPQkp9XFxiYCwgJ2cnKSwgJ2xlYWQnXSwKICBbbmV3IFJlZ0V4cChgXFxiJHtBREp9Wy0gXShsZWR8cnVufGdvdmVybmVkKVxcYmAsICdnJyksICdhZGonXSwKICBbL1xiKHdvcmtlcnxlbXBsb3llZXx0ZW5hbnR8cmVzaWRlbnR8bWVtYmVyfGNvbW11bml0eSlbLSBdb3duZWRcYi9nLCAnb3duJ10sCiAgW25ldyBSZWdFeHAoYFxcYm93bmVkKD86IGFuZCAoPzpydW58b3BlcmF0ZWR8Z292ZXJuZWR8Y29udHJvbGxlZCkpPyBieSAke01PRH0ke0hFQUR9JHtFTkR9YCwgJ2cnKSwgJ293bmJ5J10sCl07CgovLyBSb3VuZCAyOiBldmVyeWRheSB3b3JkaW5nLiBFYWNoIGVudHJ5IGlzIFtyZWdleCwgY29kZSwgc3RyZW5ndGhdLgpjb25zdCBXSE8gPSBgJHtNT0R9KD86ZGVsaXZlcnkgfGFwcCB8bWVtYmVyICk/KD86cmVudGVyc3x0ZW5hbnRzfHJlc2lkZW50c3x3b3JrZXJzfGZhcm13b3JrZXJzfGRyaXZlcnN8cmlkZXJzfGNvdXJpZXJzfGNsZWFuZXJzfGZhcm1lcnN8aW1taWdyYW50c3xyZWZ1Z2Vlc3xzdXJ2aXZvcnN8cGFyZW50c3xmYW1pbGllc3x5b3V0aHxzdHVkZW50c3xzZW5pb3JzfG5laWdoYm9yc3xwYXRpZW50c3xjYXJlZ2l2ZXJzfHZldGVyYW5zfGRheSBsYWJvcmVyc3x3b3JrZXItb3duZXJzfG1lbWJlcnN8cGVvcGxlIHdobyBsaXZlICg/OmhlcmV8dGhlcmUpKSg/ISBvZiB0aGUgcHVibGljKWA7CmNvbnN0IEJPRFkgPSAnKD86Ym9hcmR8Y29tbWl0dGVlfGNvdW5jaWx8bGVhZGVyc2hpcHxzdGVlcmluZyBjb21taXR0ZWV8Y29vcmRpbmF0aW5nIGNvbW1pdHRlZXxzZWF0cz8pJzsKY29uc3QgQ0hPSUNFUyA9ICcoPzooPzpvdXJ8dGhlKSAoPzpwcmlvcml0aWVzfGNhbXBhaWducz98YnVkZ2V0fGFnZW5kYXxkaXJlY3Rpb258c3RyYXRlZ3l8cnVsZXN8d29yayl8d2hhdCAoPzp3ZXx0aGUgZ3JvdXApICg/OmRvfGRvZXN8d29ya3x3b3Jrc3xmaWdodHxmaWdodHN8dGFrZXx0YWtlcylcXGJ8cmF0ZXN8cm91dGVzfHdoaWNoICg/OmZpZ2h0c3xjYW1wYWlnbnN8aXNzdWVzKSknOwpjb25zdCBMRUFERVJTID0gJyg/OmJvYXJkfGNvbW1pdHRlZXxzdGVlcmluZyBjb21taXR0ZWV8Y291bmNpbHxsZWFkZXJzfGxlYWRlcnNoaXB8b2ZmaWNlcnN8cHJlc2lkZW50fGNoYWlyfGNvb3JkaW5hdG9ycz98Y29vcmRpbmF0aW5nIGNvbW1pdHRlZXxkaXNwYXRjaGVyLW1hbmFnZXIpJzsKY29uc3QgRE9FUlMgPSAnKD86cmVudGVyc3x0ZW5hbnRzfHdvcmtlcnN8ZHJpdmVyc3xyaWRlcnN8Y291cmllcnN8Y2xlYW5lcnN8ZmFybXdvcmtlcnN8ZmFybWVyc3xpbW1pZ3JhbnRzfHJlZnVnZWVzfHN1cnZpdm9yc3xwYXJlbnRzKD86IGFuZCBncmFuZHBhcmVudHMpP3xyZXNpZGVudHN8ZGF5IGxhYm9yZXJzfHBlb3BsZSB3aXRoICg/OnJlY29yZHN8Y29udmljdGlvbnMpfHBlb3BsZSB3aG8gKD86aGF2ZSBiZWVufHdlcmUpICg/OmluY2FyY2VyYXRlZHxldmljdGVkfGhvbWVsZXNzfGRlcG9ydGVkKSknOwovLyBBIHNlbGYtZGVzY3JpcHRpb24gZW5kcyBvciBnb2VzIG9uIHRvIHNheSB3aG8gdGhleSBhcmU7ICJ0ZW5hbnQgYWR2b2NhdGVzIiBvciAicGFyZW50cyBhbmQgdGVhY2hlcnMiIGRvIG5vdCBjb3VudC4KY29uc3QgR09FU19PTiA9ICcoPz0kfFsuLCE6O118ICg/Ondob3xpbnxmcm9tfGF0fG9ufHdpdGh8bGl2aW5nfHdob3NlKVxcYnwgb2YgKD8hdGhlICg/Om5vbnByb2ZpdHxmaWVsZHxpbmR1c3RyeXxzZWN0b3IpKSkoPyEsPyAoPzphbmQgKT8oPzp0ZWFjaGVyc3xudXJzZXN8dm9sdW50ZWVyc3xkb25vcnN8cHJvZmVzc2lvbmFsc3xhZHZvY2F0ZXN8YWxsaWVzfHN0YWZmfGV4cGVydHMpXFxiKSc7CmNvbnN0IHJlID0gKHgpID0+IG5ldyBSZWdFeHAoeCwgJ2cnKTsKY29uc3QgUExBSU4gPSBbCiAgW3JlKGBcXGIoPzp3ZSBhcmV8d2UncmUpKD86IGFsbCk/ICg/Oig/OmEgKT8oPzpncm91cHx1bmlvbnxhc3NvY2lhdGlvbnxvcmdhbml6YXRpb258bmV0d29ya3xjb21taXR0ZWV8YmFzZXxjb29wZXJhdGl2ZXxjcmV3KSBvZiAoPzpvdmVyIHxtb3JlIHRoYW4gKT8oPzpcXGRbXFxkLF0qICk/fG1hZGUgdXAgb2YgKT8oPzoke01PRH0pKD86ZGVsaXZlcnkgfGFwcCApPyR7RE9FUlN9JHtHT0VTX09OfWApLCAnbGVkLWJ5LWFmZmVjdGVkJywgMl0sCiAgW3JlKGBcXGIoPzppc3xhcmUpICg/OmEgfGFuICk/KD86dW5pb258YXNzb2NpYXRpb258b3JnYW5pemF0aW9ufGdyb3VwKSAoPzpvZnxtYWRlIHVwIG9mfHJ1biBieSkgKD86JHtNT0R9KSg/OmRlbGl2ZXJ5IHxhcHAgKT8ke0RPRVJTfSR7R09FU19PTn1gKSwgJ2xlZC1ieS1hZmZlY3RlZCcsIDJdLAogIFtyZShgXFxiKD86cmVudGVyfHRlbmFudHxyZXNpZGVudHx3b3JrZXJ8cGFyZW50fGltbWlncmFudHxzdXJ2aXZvcnx5b3V0aHxtZW1iZXJ8bmVpZ2hib3IpIGxlYWRlcnMgKD86cnVufGxlYWR8Z292ZXJufGRpcmVjdCkgJHtPQkp9XFxiYCksICdsZWQtYnktYWZmZWN0ZWQnLCAyXSwKICBbcmUoYFxcYiR7V0hPfSAoPzp0aGVtc2VsdmVzICk/KD86Y2FsbCB0aGUgc2hvdHN8bWFrZSB0aGUgKD86ZGVjaXNpb25zfGNhbGxzKXxhcmUgaW4gY2hhcmdlfGhhdmUgdGhlICg/OmZpbmFsIHNheXxsYXN0IHdvcmQpfCg/OmRlY2lkZXxzZXR8Y2hvb3NlfHBpY2t8dm90ZSBvbikgJHtDSE9JQ0VTfXwoPzpydW58bGVhZCkgKD86dGhlIHNob3d8dGhpbmdzfGl0IHRoZW1zZWx2ZXMpKWApLCAnbGVkLWJ5LWFmZmVjdGVkJywgMl0sCiAgW3JlKGBcXGIoPzptZW1iZXJzfG1lbWJlciBbYS16XSt8d29ya2VyLW93bmVycykgKD86ZWxlY3R8dm90ZSBpbnxwaWNrfGNob29zZSkgKD86dGhlfGF8b3VyfGFufHRoZWlyKSg/OiBbYS16LV0rKXswLDN9PyAke0xFQURFUlN9XFxiYCksICdtZW1iZXItbGVkJywgMV0sCiAgW3JlKGBcXGIke0JPRFl9ICg/OmlzfGFyZSkgKD86YWxsfGVudGlyZWx5fG1hZGUgdXAgKD86ZW50aXJlbHkgfG9ubHkgKT9vZnxjb21wb3NlZCBvZnxyZXNlcnZlZCBmb3J8aGVsZCBieSkgKD86JHtNT0R9KSR7RE9FUlN9XFxiYCksICdsZWQtYnktYWZmZWN0ZWQnLCAyXSwKICBbcmUoYFxcYig/Om1ham9yaXR5IG9mICg/OnRoZSB8b3VyICk/fG1vc3Qgb2YgKD86dGhlIHxvdXIgKT98ZXZlcnkgc2VhdCBvbiAoPzp0aGUgfG91ciApP3xhbGwgb2YgKD86dGhlIHxvdXIgKT8pJHtCT0RZfSg/OiBzZWF0cyk/ICg/OmlzfGFyZXxtdXN0IGJlfGdvZXMgdG8pICg/OiR7TU9EfSkke0RPRVJTfVxcYmApLCAnbGVkLWJ5LWFmZmVjdGVkJywgMl0sCiAgW3JlKGBcXGJvbmx5ICg/OiR7TU9EfSkke0RPRVJTfVteLiE/O117MCw2MH0/ICg/Om1heXxjYW4pICg/OnNlcnZlfHNpdHxydW4gZm9yfHZvdGUpXFxiYCksICdsZWQtYnktYWZmZWN0ZWQnLCAyXSwKICBbcmUoYFxcYig/OmluIHRoZSBoYW5kcyBvZnx1bmRlciB0aGUgY29udHJvbCBvZikgKD86JHtNT0R9KSR7RE9FUlN9XFxiYCksICdsZWQtYnktYWZmZWN0ZWQnLCAyXSwKICBbcmUoYFxcYmdyYW50cz8gKD86YXJlIHxpcyApPyg/OmNob3NlbnxwaWNrZWR8ZGVjaWRlZCkgYnkgKD86YSApPyg/OmNvbW1pdHRlZXxwYW5lbCkgb2YgKD86W2Etel0rIGFuZCApPyg/OnJlc2lkZW50c3xvcmdhbml6ZXJzIGFuZCByZXNpZGVudHN8dGVuYW50c3x3b3JrZXJzKVxcYmApLCAnbGVkLWJ5LWFmZmVjdGVkJywgMl0sCiAgW3JlKCdcXGIoPzpjYW1wYWlnbnxlZmZvcnR8ZmlnaHQpIHdhcyAoPzpidWlsdHxkcml2ZW58cnVuKSBieSAoPzpyaWRlcnN8dGVuYW50c3x3b3JrZXJzfGRyaXZlcnN8cmVzaWRlbnRzfHBhcmVudHN8bWVtYmVycylcXGInKSwgJ2xlZC1ieS1hZmZlY3RlZCcsIDJdLAogIFtyZShgXFxiKD86dGhlICk/KD86cGVyc29ufHBlb3BsZSkgKD86d2hvIFthLXpdKyg/OiBbYS16XSspezAsM30/fFthLXpdK2luZyAoPzp5b3VyfHRoZSkgW2Etel0rKSAoPzpvd25zP3xjby1vd24pICg/OnRoZXx0aGlzKSAoPzpjb21wYW55fGJ1c2luZXNzfHNob3B8YmFrZXJ5fHN0b3JlfGNvLT9vcClcXGJgKSwgJ2FmZmVjdGVkLW93bmVkJywgM10sCiAgW3JlKGBcXGJiZWxvbmdzIHRvICg/OnRoZSApPyg/OlthLXowLTldKyApPyg/OnBlb3BsZSB3aG8gW2Etel0rfCg/OndvcmtlcnN8ZHJpdmVyc3xyaWRlcnN8YmFrZXJzfGNsZWFuZXJzfHJlc2lkZW50c3x0ZW5hbnRzfGZhcm1lcnMpIHdobylcXGJgKSwgJ2FmZmVjdGVkLW93bmVkJywgMl0sCiAgW3JlKGBcXGIoPzp3b3JrZXJzfGRyaXZlcnN8cmlkZXJzfGNvdXJpZXJzfGNsZWFuZXJzfGJha2Vyc3xyZXNpZGVudHN8dGVuYW50c3xmYXJtZXJzfGVtcGxveWVlcykoPzogaGVyZSk/ICg/Oig/OmpvaW50bHl8Y29sbGVjdGl2ZWx5fHRvZ2V0aGVyKSApPyg/Om93bnxjby1vd24pICg/OnRoZXx0aGlzfG91cikgKD86Y29tcGFueXxidXNpbmVzc3xzaG9wfGJha2VyeXxzdG9yZXxjby0/b3B8Y29vcGVyYXRpdmV8YnVpbGRpbmd8cGFya3xsYW5kfGZpcm0pXFxiYCksICdhZmZlY3RlZC1vd25lZCcsIDNdLAogIFtyZShgXFxiKD86b3VyICk/KD86d29ya2Vyc3xkcml2ZXJzfHJpZGVyc3xjbGVhbmVyc3xiYWtlcnN8ZW1wbG95ZWVzKSBhcmUgKD86dGhlfGFsc28gdGhlKSBvd25lcnNcXGJgKSwgJ2FmZmVjdGVkLW93bmVkJywgM10sCiAgW3JlKCdcXGIoPzpldmVyeXxlYWNoKSAoPzp3b3JrZXItKT9vd25lciAoPzpoYXN8Z2V0cykgKD86b25lfGFuIGVxdWFsKSAoPzp2b3RlfHNheSlcXGJ8XFxiYm9ycm93ZXItbWVtYmVycyBvd25cXGJ8XFxid2Ugb3duIGl0IHRvZ2V0aGVyXFxiJyksICdhZmZlY3RlZC1vd25lZCcsIDJdLApdOwovLyAiQWxsIG5pbmUgcmVudCBpbiB0aGUgbmVpZ2hib3Job29kIiBvbmx5IG1lYW5zIGxlYWRlcnNoaXAgd2hlbiB0aGUgdGFsayBpcyBhYm91dCB3aG8gZGVjaWRlcy4KY29uc3QgTE9DQUxTID0gL1xiYWxsICg/Olx3KyApPyg/Om9mICg/OnRoZW18d2hvbSkgKT8oPzpyZW50fGxpdmUpICg/OmluICg/OnRoZXx0aGlzKSAoPzpuZWlnaGJvcmhvb2R8YnVpbGRpbmdzP3xwYXJrfGNvbW11bml0eSl8aGVyZSlcYi9nOwpjb25zdCBERUNJRElORyA9IC9cYig/OmJvYXJkfGNvbW1pdHRlZXxjb3VuY2lsfHdobyBkZWNpZGVzfHdobyBydW5zfGxlYWRlcnNoaXB8aG93IHdlIGFyZSBydW4pXGIvOwoKZnVuY3Rpb24gcmVhZChraW5kLCBtLCBzKSB7CiAgY29uc3QgYWZ0ZXIgPSBzLnNsaWNlKG0uaW5kZXggKyBtWzBdLmxlbmd0aCk7CiAgaWYgKGtpbmQgPT09ICdvd24nKSB7CiAgICBjb25zdCBzdHJlbmd0aCA9IG1bMV0gPT09ICdjb21tdW5pdHknID8gMSA6IG1bMV0gPT09ICdlbXBsb3llZScgfHwgbVsxXSA9PT0gJ21lbWJlcicgPyAyIDogMzsKICAgIHJldHVybiB7IGNvZGU6ICdhZmZlY3RlZC1vd25lZCcsIHN0cmVuZ3RoLCB3aG86IG1bMV0gfTsKICB9CiAgaWYgKGtpbmQgPT09ICdhZGonKSB7CiAgICBjb25zdCB3aG8gPSBtWzFdOwogICAgaWYgKG1bMF0uaW5jbHVkZXMoJyAnKSkgcmV0dXJuIG51bGw7IC8vIHVuaHlwaGVuYXRlZCAicGFyZW50IGxlZCIgaXMgdG9vIG9mdGVuIGEgdmVyYiBwaHJhc2UKICAgIGlmICgvXiBieVxiLy50ZXN0KGFmdGVyKSkgcmV0dXJuIG51bGw7IC8vICJjb21tdW5pdHktbGVkIGJ5IG91ciBzdGFmZiIKICAgIGlmICh3aG8gPT09ICdjb21tdW5pdHknKSByZXR1cm4geyBjb2RlOiAnbGVkLWJ5LWFmZmVjdGVkJywgc3RyZW5ndGg6IDEsIHdobyB9OwogICAgaWYgKHdobyA9PT0gJ21lbWJlcicpIHJldHVybiB7IGNvZGU6ICdtZW1iZXItbGVkJywgc3RyZW5ndGg6IEFDVF9BRlRFUi50ZXN0KGFmdGVyKSA/IDEgOiAyLCB3aG8gfTsKICAgIHJldHVybiB7IGNvZGU6ICdsZWQtYnktYWZmZWN0ZWQnLCBzdHJlbmd0aDogQUNUX0FGVEVSLnRlc3QoYWZ0ZXIpID8gMSA6IDIsIHdobyB9OwogIH0KICBjb25zdCBbLCBzdHJvbmcsIG1lbWJlciwgY29tbXVuaXR5XSA9IG07CiAgY29uc3Qgd2hvID0gc3Ryb25nIHx8IG1lbWJlciB8fCBjb21tdW5pdHk7CiAgbGV0IGNvZGUgPSBtZW1iZXIgPyAnbWVtYmVyLWxlZCcgOiAnbGVkLWJ5LWFmZmVjdGVkJzsKICBsZXQgc3RyZW5ndGggPSBjb21tdW5pdHkgPyAxIDogL29mIGNvbG9yLy50ZXN0KHdobykgfHwga2luZCA9PT0gJ2ZvcmJ5JyA/IDIgOiAzOwogIGlmIChraW5kID09PSAnb3duYnknKSBjb2RlID0gJ2FmZmVjdGVkLW93bmVkJzsKICBpZiAoTUlYRUQudGVzdChhZnRlcikpIHN0cmVuZ3RoID0gMTsKICByZXR1cm4geyBjb2RlLCBzdHJlbmd0aCwgd2hvIH07Cn0KCi8vIFdvcmRpbmctYmFzZWQgbWF0Y2hlcywgZWFjaCB3aXRoIGl0cyBvd24gY29kZSBhbmQgc3RyZW5ndGguCmZ1bmN0aW9uIGhpdHMocywgaGVhZGluZykgewogIGNvbnN0IGxpc3QgPSBbXTsKICBmb3IgKGNvbnN0IFtyeCwga2luZF0gb2YgUlVMRVMpIHsKICAgIHJ4Lmxhc3RJbmRleCA9IDA7CiAgICBmb3IgKGxldCBtOyAobSA9IHJ4LmV4ZWMocykpOykgewogICAgICBjb25zdCBoID0gcmVhZChraW5kLCBtLCBzKTsKICAgICAgaWYgKGgpIGxpc3QucHVzaCh7IC4uLmgsIGluZGV4OiBtLmluZGV4LCBtYXRjaDogbVswXSB9KTsKICAgIH0KICB9CiAgZm9yIChjb25zdCBbcngsIGNvZGUsIHN0cmVuZ3RoXSBvZiBQTEFJTikgewogICAgcngubGFzdEluZGV4ID0gMDsKICAgIGZvciAobGV0IG07IChtID0gcnguZXhlYyhzKSk7KSBsaXN0LnB1c2goeyBjb2RlLCBzdHJlbmd0aCwgd2hvOiBtWzBdLCBpbmRleDogbS5pbmRleCwgbWF0Y2g6IG1bMF0sIHBsYWluOiB0cnVlIH0pOwogIH0KICBMT0NBTFMubGFzdEluZGV4ID0gMDsKICBjb25zdCBsb2NhbCA9IExPQ0FMUy5leGVjKHMpOwogIGlmIChsb2NhbCAmJiBERUNJRElORy50ZXN0KGAke2hlYWRpbmd9ICR7c31gKSkgbGlzdC5wdXNoKHsgY29kZTogJ2xlZC1ieS1hZmZlY3RlZCcsIHN0cmVuZ3RoOiAyLCB3aG86ICcnLCBpbmRleDogbG9jYWwuaW5kZXgsIG1hdGNoOiBsb2NhbFswXSB9KTsKICByZXR1cm4gbGlzdDsKfQoKZnVuY3Rpb24gZGV0ZWN0KHNlbnRlbmNlcywgY3R4KSB7CiAgY29uc3Qgb3V0ID0gW107CiAgZm9yIChjb25zdCBzZW50IG9mIHNlbnRlbmNlcykgewogICAgY29uc3QgcyA9IHNlbnQubm9ybTsKICAgIGlmICghL1xiKD86bGVkfHJ1bnxydW5zfGxlYWR8bGVhZHN8bGVhZGluZ3xvd258b3duc3xvd25lZHxvd25lcnxvd25lcnN8Z292ZXJufGdvdmVybnN8Z292ZXJuZWR8ZGlyZWN0ZWR8Y29udHJvbGxlZHxieSBhbmQgZm9yfGZvciBhbmQgYnl8ZGVjaXNpb25zfGRlY2lkZXxzZXR8Y2hvb3NlfHBpY2t8dm90ZXxlbGVjdHxzaG90c3xjYWxsc3xjaGFyZ2V8c2F5fHdvcmR8d2UgYXJlfHdlJ3JlfGlzfGFyZXxyZW50fGxpdmV8YmVsb25nc3xzZXJ2ZXxzaXR8Y2hvc2VufHBpY2tlZHxidWlsdHxkcml2ZW58aGFuZHN8Z29lc3xtdXN0KVxiLy50ZXN0KHMpKSBjb250aW51ZTsKICAgIGNvbnN0IGJlc3QgPSBuZXcgTWFwKCk7CiAgICBmb3IgKGNvbnN0IGhpdCBvZiBoaXRzKHMsIFN0cmluZyhzZW50LmhlYWRpbmcgfHwgJycpLnRvTG93ZXJDYXNlKCkpKSB7CiAgICAgIGNvbnN0IHN0YXJ0ID0gaGl0LmluZGV4OwogICAgICBjb25zdCBlbmQgPSBzdGFydCArIGhpdC5tYXRjaC5sZW5ndGg7CiAgICAgIGNvbnN0IGJlZm9yZSA9IHMuc2xpY2UoTWF0aC5tYXgoMCwgc3RhcnQgLSA5MCksIHN0YXJ0KTsKICAgICAgaWYgKE9VR0hULnRlc3QoYmVmb3JlKSB8fCBBU0lERS50ZXN0KGJlZm9yZSkgfHwgKE9USEVSUy50ZXN0KGJlZm9yZSkgJiYgIVNFTEYudGVzdChiZWZvcmUpKSkgY29udGludWU7CiAgICAgIGlmIChBQ1RfQkVGT1JFLnRlc3QoYmVmb3JlKSkgY29udGludWU7CiAgICAgIGlmIChZT1VUSFkudGVzdChoaXQud2hvKSAmJiAoUFJPR1JBTS50ZXN0KHMpIHx8IEFDVF9BRlRFUi50ZXN0KHMuc2xpY2UoZW5kKSkpKSBjb250aW51ZTsKICAgICAgaWYgKC9cYnJlc2lkZW50cz9cYi8udGVzdChoaXQubWF0Y2gpICYmIE1FRElDQUwudGVzdChzKSkgY29udGludWU7CiAgICAgIGlmIChoaXQucGxhaW4gJiYgL1xiKD86c3R1ZGVudHM/fHlvdXRoKVxiLy50ZXN0KGhpdC5tYXRjaCkgJiYgUFJPR1JBTS50ZXN0KHMpKSBjb250aW51ZTsKICAgICAgY29uc3Qgc2MgPSBzY29wZShzLCBzdGFydCwgZW5kKTsKICAgICAgaWYgKHNjLm5lZ2F0ZWQgfHwgc2MucGxhbm5lZCB8fCBzYy5oeXBvdGhldGljYWwgfHwgc2MuYXNrZWQpIGNvbnRpbnVlOwogICAgICBjb25zdCBwcmV2ID0gYmVzdC5nZXQoaGl0LmNvZGUpOwogICAgICBpZiAoIXByZXYgfHwgaGl0LnN0cmVuZ3RoID4gcHJldi5zdHJlbmd0aCkgYmVzdC5zZXQoaGl0LmNvZGUsIHsgc3RyZW5ndGg6IGhpdC5zdHJlbmd0aCwgbWF0Y2g6IGhpdC5tYXRjaCB9KTsKICAgIH0KICAgIGlmICghYmVzdC5zaXplKSBjb250aW51ZTsKICAgIGlmIChzdWJqZWN0KHNlbnQsIGN0eCkgPT09ICdvdGhlcicpIGNvbnRpbnVlOwogICAgZm9yIChjb25zdCBbY29kZSwgaGl0XSBvZiBiZXN0KSB7CiAgICAgIG91dC5wdXNoKHsgZGltOiAnbGVhZCcsIGNvZGUsIHBvbGFyaXR5OiAxLCBzdHJlbmd0aDogaGl0LnN0cmVuZ3RoLCBpOiBzZW50LmksIHF1b3RlOiBzZW50LnRleHQsIG1hdGNoOiBoaXQubWF0Y2ggfSk7CiAgICB9CiAgfQogIHJldHVybiBvdXQ7Cn0KCm1vZHVsZS5leHBvcnRzID0geyBuYW1lOiAnbGVkJywgZGV0ZWN0IH07Cgp9LAonZGV0ZWN0L2dvdmVybmFuY2UuanMnOmZ1bmN0aW9uKG1vZHVsZSxleHBvcnRzLHJlcXVpcmUpeyd1c2Ugc3RyaWN0JzsKLy8gSG93IHRoZSBncm91cCBwaWNrcyBsZWFkZXJzIGFuZCBtYWtlcyBkZWNpc2lvbnMsIGluIHRoZWlyIG93biB3b3Jkcy4KY29uc3QgeyBzY29wZSB9ID0gcmVxdWlyZSgnY29yZS9zY29wZS5qcycpOwpjb25zdCB7IHN1YmplY3QgfSA9IHJlcXVpcmUoJ2NvcmUvc3ViamVjdC5qcycpOwoKLy8gUGVvcGxlIHdobyBiZWxvbmcgdG8gdGhlIGdyb3VwLiAiYm9hcmQgbWVtYmVycyIgb3IgImNvdW5jaWwgbWVtYmVycyIgYXJlIG5vdCB0aGVtLgpjb25zdCBDT1JFID0gJyg/Oig/Om1lbWJlcnx3b3JrZXJ8cmVzaWRlbnR8dGVuYW50fGJvcnJvd2VyfHByb2R1Y2VyfHBhdHJvbilbLSBdKD86b3duZXJzfG1lbWJlcnN8ZmFtaWxpZXN8cmlkZXJzfGRyaXZlcnN8ZmFybWVyc3xob3VzZWhvbGRzfGxlYWRlcnMoPz0gKD86ZWxlY3R8dm90ZXxwaWNrfGNob29zZSkpKXxtZW1iZXIgb3JnYW5pW3N6XWF0aW9uc3xtZW1iZXJzfG1lbWJlcnNoaXB8b3duZXJzKSc7CmNvbnN0IFdJREUgPSAnKD86cmVzaWRlbnRzfHRlbmFudHN8cmVudGVyc3x3b3JrZXJzfHBhcmVudHN8ZmFtaWxpZXN8bmVpZ2hib3U/cnN8ZmFybWVyc3xmaXNoZXJzfGZpc2hlcm1lbnxncm93ZXJzfGRyaXZlcnN8cmlkZXJzfGFydGlzdHN8dmVuZG9yc3xjbGVhbmVyc3xzdHVkZW50c3x5b3V0aHxob3VzZWhvbGRzKSc7CmNvbnN0IE5PVEJPQVJEID0gJyg/PCFcXGIoPzpib2FyZHxjb3VuY2lsfGNvbW1pdHRlZXxzdGFmZnxmYW1pbHl8dGVhbXxidXNpbmVzc3xob21lfHByb3BlcnR5fHBldCkgKSg/PCFcXGJvZiB0aGUgKSc7CmNvbnN0IE0gPSBgJHtOT1RCT0FSRH0oPzwhLSlcXGIoPzoke0NPUkV9fCR7V0lERX0pXFxiKD8hWy0gXSg/Om9mICg/OnRoZSApPyg/OmJvYXJkfGNvbmdyZXNzfHBhcmxpYW1lbnR8cHVibGljKXxlbGVjdGVkfG93bmVkKSlgOwpjb25zdCBCT0RZID0gJyg/OmJvYXJkIG1lbWJlcnN8Ym9hcmQgb2YgZGlyZWN0b3JzfGJvYXJkIHNlYXRzfGJvYXJkfGRpcmVjdG9yc3x0cnVzdGVlc3xzdGVlcmluZyAoPzpjb21taXR0ZWV8dGVhbXxjaXJjbGUpfGNvb3JkaW5hdGluZyAoPzpjb21taXR0ZWV8Y2lyY2xlfGNvdW5jaWwpfGxlYWRlcnNoaXAgKD86dGVhbXxjb21taXR0ZWV8Y291bmNpbHxjaXJjbGUpfGV4ZWN1dGl2ZSAoPzpjb21taXR0ZWV8Ym9hcmQpfG9yZ2FuaVtzel1pbmcgY29tbWl0dGVlfCg/OnRlbmFudHxtZW1iZXJ8d29ya2VyfHBhcmVudCkgY291bmNpbHxjb21taXR0ZWV8b2ZmaWNlcnN8c3Rld2FyZHN8bGVhZGVyc3xsZWFkZXJzaGlwfHByZXNpZGVudHx2aWNlWy0gXXByZXNpZGVudHx0cmVhc3VyZXJ8c2VjcmV0YXJ5fGNvLWNoYWlyc3xjaGFpcnM/fGNoYWlycGVyc29ufGRpc3BhdGNoZXIoPzotbWFuYWdlcik/fGNvb3JkaW5hdG9yc3xkZWxlZ2F0ZXN8cmVwcmVzZW50YXRpdmVzKVxcYic7CmNvbnN0IFBMQU4gPSAnKD86cHJpb3JpdGllc3xjYW1wYWlnbnM/fGFnZW5kYXxidWRnZXR8ZGlyZWN0aW9ufHN0cmF0ZWd5fHBsYXRmb3JtfHBvbGljKD86eXxpZXMpfGJ5bGF3c3x3b3JrID9wbGFufGRlY2lzaW9uc3xnb2Fsc3xyYXRlc3xyb3V0ZXN8ZHVlc3xjb250cmFjdHM/fGRlbWFuZHN8aXNzdWVzfHJ1bGVzfHNwZW5kaW5nfHdhZ2VzfHByaWNlc3xzY2hlZHVsZXM/fHByb2plY3RzfGZpZ2h0cz98bmV4dCBzdGVwcylcXGInOwpjb25zdCBXSEVOID0gJyg/Oig/Ondob3x0aGF0fHRoZW58YWxzb3xzdGlsbHxhbGx8dGhlbXNlbHZlc3xlYWNofGFubnVhbGx5fGRpcmVjdGx5fGRlbW9jcmF0aWNhbGx5fHRvZ2V0aGVyfCg/OmVhY2h8ZXZlcnkpICg/OnllYXJ8c3ByaW5nfGZhbGx8c3VtbWVyfHdpbnRlcnxtb250aHxqYW51YXJ5fGZlYnJ1YXJ5fG1hcmNofGFwcmlsfG1heXxqdW5lfHNlcHRlbWJlcnxvY3RvYmVyfG5vdmVtYmVyfGRlY2VtYmVyfHR3byB5ZWFyc3xvdGhlciB5ZWFyKXxvbmNlIGEgeWVhcnwoPzphdHxpbikgKD86KD86b3VyfHRoZXxhbnxhKSApPyg/OmFubnVhbHx5ZWFybHl8c3ByaW5nfGZhbGx8bW9udGhseXxnZW5lcmFsKSAoPzptZWV0aW5nfGFzc2VtYmx5fGNvbnZlbnRpb258Z2F0aGVyaW5nKSksPyApezAsM30nOwpjb25zdCBERVQgPSAnKD86KD86b3VyfHRoZXxpdHN8dGhlaXJ8YXxhbnxuZXd8YWxsfGV2ZXJ5fHdoaWNofHdoYXR8bG9jYWx8bmluZXxzZXZlbnxmaXZlfHRocmVlKSApezAsM30nOwpjb25zdCBBREogPSAnKD86KD8hKD86ZnJvbXx0b3xvbnxvZnxmb3J8d2l0aHxieXxpbnxhdHxhbmR8b3IpXFxiKVthLXowLTktXSsgKXswLDN9Pyc7CmNvbnN0IE1PRCA9ICcoPzooPzpvdXJ8dGhlfGl0c3x0aGVpcnxhbGx8bG9jYWx8ZHVlcy1wYXlpbmd8dm90aW5nfGEgKD86dm90ZXxtYWpvcml0eXxzaG93IG9mIGhhbmRzKSBvZiAoPzp0aGUgKT8pID8pezAsM30nOwpjb25zdCBQSUNLID0gJyg/OmVsZWN0KD86c3xlZCk/fHZvdGUoPzpzfGQpPyAoPzppbnxmb3J8dG8gZWxlY3QpfHBpY2soPzpzfGVkKT98Y2hvb3NlKD86cyk/fGNob3NlfHNlbGVjdCg/OnN8ZWQpP3xoaXJlKD86cyk/IGFuZCBmaXJlKD86cyk/KSc7CmNvbnN0IEJZID0gJyg/OmVsZWN0ZWR8Y2hvc2VufHBpY2tlZHx2b3RlZCAoPzppbnxvbil8c2VsZWN0ZWR8bmFtZWQpJzsKY29uc3QgcmUgPSAocykgPT4gbmV3IFJlZ0V4cChzLCAnZycpOwoKLy8gZmxhZ3M6ICdoZWxwJyA9IHNraXAgYWR2aWNlIHRvIGNsaWVudHM7ICdjdHgnID0gbmVlZHMgbWVtYmVyIHdvcmRpbmcgbmVhcmJ5OyAncHJldicgPSAidGhlbSIgbmVlZHMgYSBib2R5IGJlZm9yZTsgJ2hlYWQnID0gbmVlZHMgYSBoZWFkaW5nCmNvbnN0IFJVTEVTID0gWwogIFsnbGVhZGVycy1lbGVjdGVkJywgMywgcmUoYCR7TX0sPyAke1dIRU59JHtQSUNLfSAke1dIRU59JHtERVR9JHtBREp9JHtCT0RZfWApLCAnaGVscCddLAogIFsnbGVhZGVycy1lbGVjdGVkJywgMywgcmUoYCR7TX0sPyAoPzooPzooPyFcXGIoPzpub3R8bmV2ZXJ8Ym9hcmR8c3RhZmZ8ZGlyZWN0b3J8d2hpbGUpXFxiKVteLiE/O10pezAsNDV9PyBhbmQgKSR7UElDS30gJHtERVR9JHtBREp9JHtCT0RZfWApLCAnaGVscCddLAogIFsnbGVhZGVycy1lbGVjdGVkJywgMywgcmUoYFxcYiR7Qk9EWX1bXi4hPztdezAsNDV9P1xcYiR7Qll9ICg/OlthLXpdKyApezAsNH0/KD86Ynl8ZnJvbSBhbmQgYnkpICR7TU9EfSR7TX1gKV0sCiAgWydsZWFkZXJzLWVsZWN0ZWQnLCAzLCByZShgKD88IS0pXFxiKD86KD86bWVtYmVyfHRlbmFudHx3b3JrZXJ8cmVzaWRlbnR8cGFyZW50KVstIF1lbGVjdGVkfGVsZWN0ZWQgYnkgKD86b3VyIHx0aGUgKT8oPzptZW1iZXJzfG1lbWJlcnNoaXApKSAke0FESn0ke0JPRFl9YCldLAogIFsnbGVhZGVycy1lbGVjdGVkJywgMiwgcmUoYFxcYmRlbW9jcmF0aWNhbGx5Wy0gXWVsZWN0ZWQgKD86Ym9hcmR8c3RlZXJpbmcgY29tbWl0dGVlfGxlYWRlcnNoaXAgKD86dGVhbXxjb21taXR0ZWUpfG9mZmljZXJzKVxcYmApXSwKICBbJ2xlYWRlcnMtZWxlY3RlZCcsIDIsIHJlKGBcXGIke0JPRFl9W14uIT87XXswLDQwfT9cXGIoPzpzdGFuZHxzdGFuZHN8YXJlIHVwfGlzIHVwfHJ1bnxydW5zKSBmb3IgKD86KD86cmUtPyk/ZWxlY3Rpb258YSB2b3RlKSAoPzpieXxiZWZvcmV8b2YpICR7TU9EfSR7TX1gKV0sCiAgWydsZWFkZXJzLWVsZWN0ZWQnLCAyLCByZShgJHtNfSw/ICR7V0hFTn0oPzplbGVjdHx2b3RlfHBpY2t8Y2hvb3NlKXM/ICg/OnRoZW18aGVyfGhpbXx0aGVzZSBwZW9wbGUpXFxiKD86IGluXFxiKT9gKSwgJ3ByZXYnXSwKICBbJ2xlYWRlcnMtZWxlY3RlZCcsIDIsIHJlKGBcXGIoPzp0aGV5fGVhY2ggb25lKSAoPzppc3xhcmUpICR7Qll9ICg/OlthLXpdKyApezAsM30/YnkgJHtNT0R9JHtNfWApLCAncHJldiddLAogIFsnbGVhZGVycy1lbGVjdGVkJywgMiwgcmUoYF4oPzphbGwgKT8oPzplbGVjdGVkfGNob3NlbnxwaWNrZWR8dm90ZWQgaW4pICg/OlthLXpdKyApezAsM30/YnkgJHtNT0R9JHtNfWApLCAnaGVhZCddLAogIFsnbGVhZGVycy1lbGVjdGVkJywgMiwgcmUoYFxcYndlICR7V0hFTn0oPzplbGVjdHx2b3RlIGluKXM/ICR7REVUfSR7QURKfSR7Qk9EWX1gKSwgJ2N0eCddLAogIFsnbWVtYmVycy12b3RlJywgMywgcmUoYFxcYm9uZVstIF0oPzptZW1iZXJ8b3duZXJ8d29ya2VyfGZhbWlseXxob3VzZWhvbGR8cmVudGVyfHRlbmFudCksPyAoPzphbmQgfGdldHMgKT9vbmVbLSBddm90ZVxcYmApXSwKICBbJ21lbWJlcnMtdm90ZScsIDMsIHJlKGBcXGIoPzpldmVyeXxlYWNoKSAoPzpbYS16XStbLSBdKT8oPzptZW1iZXJ8b3duZXJ8aG91c2Vob2xkfHJlbnRlcnx0ZW5hbnR8d29ya2VyfGZhbWlseXxyaWRlcnxkcml2ZXIpKD86LW93bmVyKT8gKD86Z2V0c3xoYXN8aG9sZHN8Y2FzdHMpICg/Oig/Om9uZXxhfGFuKSApPyg/OmVxdWFsICk/KD86dm90ZXxzYXkpXFxiYCldLAogIFsnbWVtYmVycy12b3RlJywgMywgcmUoYCR7Tk9UQk9BUkR9XFxiJHtDT1JFfSw/ICR7V0hFTn0oPzpvd24gKD86YXxvbmUpIHZvdGluZyBzaGFyZXwoPzpoYXZlfGdldHxob2xkKSB0aGUgKD86ZmluYWx8bGFzdCkgKD86c2F5fHdvcmR8dm90ZSkpXFxiYCldLAogIFsnbWVtYmVycy12b3RlJywgMywgcmUoYCR7TX0sPyAke1dIRU59KD86dm90ZSBvbnx2b3RlcyBvbnx2b3RlZCBvbnx2b3RlIHRvICg/OnNldHxhcHByb3ZlfGRlY2lkZXxjaG9vc2V8cmF0aWZ5fHN0cmlrZXxlbmRvcnNlKSkgJHtXSEVOfSg/Oig/Om91cnx0aGV8aXRzfHRoZWlyfHdoaWNofHdoYXR8YWxsfG1ham9yfGtleXxldmVyeXxlYWNofGFueXx3aGV0aGVyfHdob3xob3cpICk/KD86KD86W2Etei1dKyApezAsM30/JHtQTEFOfXwoPzw9KD86d2hldGhlcnx3aG98aG93fHdoaWNofHdoYXQpICkpYCksICdoZWxwJ10sCiAgWydtZW1iZXJzLXZvdGUnLCAzLCByZShgXFxiJHtDT1JFfSw/ICR7V0hFTn0oPzpzZXR8ZGVjaWRlKD86IG9uKT98ZGV0ZXJtaW5lfGNob29zZXxwaWNrfGFwcHJvdmV8cmF0aWZ5fGNvbnRyb2wpcz8gJHtXSEVOfSg/Oig/Om91cnx0aGV8aXRzfHRoZWlyfHdoaWNofHdoYXR8ZWFjaHxldmVyeSkgKT8oPzooPzpbYS16LV0rICl7MCwyfT8ke1BMQU59fCg/PD0oPzp3aGljaHx3aGF0KSApfCg/Omhvd3x3aGVyZSkgKD86dGhlfG91cikgKD86bW9uZXl8ZHVlc3xmdW5kcylcXGJ8d2hhdCAoPzp3ZXx0aGUgKD86Z3JvdXB8dW5pb258Y28tP29wKSkgKWApLCAnaGVscCddLAogIFsnbWVtYmVycy12b3RlJywgMywgcmUoYCR7TX0sPyAke1dIRU59KD86c2V0fGRlY2lkZXxkZXRlcm1pbmV8Y2hvb3NlfHBpY2t8YXBwcm92ZSlzPyAke1dIRU59KD86KD86b24gKT9vdXIgKD86W2Etei1dKyApezAsMn0/JHtQTEFOfXwoPzp3aGljaHx3aGF0KSAoPzooPzpbYS16LV0rICl7MCwyfT8oPzoke1BMQU59ICk/KT93ZVxcYnwoPzp3aGljaHx3aGF0KSAke1BMQU59KWApLCAnaGVscCddLAogIFsnbWVtYmVycy12b3RlJywgMywgcmUoYFxcYiR7UExBTn1bXi4hPztdezAsMzB9P1xcYig/OmlzfGFyZXxnZXRzPykgJHtXSEVOfSg/OnNldHxkZWNpZGVkfGNob3NlbnxwaWNrZWR8ZGV0ZXJtaW5lZHx2b3RlZCBvbnxhcHByb3ZlZHxtYWRlKSAke1dIRU59KD86Ynl8dGhyb3VnaCkgKD86KD86YSApPyg/OnZvdGV8Y29uc2Vuc3VzKSBvZiApPyR7TU9EfSg/OiR7TX18bWVtYmVyICg/OmNvbW1pdHRlZXxhc3NlbWJseXxjb3VuY2lsfHZvdGUpXFxiKWApXSwKICBbJ21lbWJlcnMtdm90ZScsIDIsIHJlKGBcXGJjb25zZW5zdXMgb2YgJHtNT0R9KD86bWVtYmVyICg/OmNvbW1pdHRlZXxhc3NlbWJseXxjb3VuY2lsKXxtZW1iZXJzaGlwfG1lbWJlcnMpXFxiYCldLAogIFsnbWVtYmVycy12b3RlJywgMiwgcmUoYCR7TX0gKD86W2Etel0rICl7MCwyfT8oPzptYWtlfG1ha2VzfHJlYWNofHJlYWNoZXMpICg/OmFsbCB8b3VyIHx0aGUgfG1ham9yIHxrZXkgfGJpZyApPyg/OlthLXpdKyApPyg/OmRlY2lzaW9uc3xjYWxscykgKD86dG9nZXRoZXJ8YnkgY29uc2Vuc3VzfGRlbW9jcmF0aWNhbGx5fGJ5IHZvdGUpXFxiYCldLAogIFsnbWVtYmVycy12b3RlJywgMiwgcmUoYFxcYig/OmdvZXM/fHB1dHxicm91Z2h0fGNvbWVzPykgKD86Zmlyc3QgKT90byAoPzphICk/KD86dm90ZSAoPzpvZnxieSkgKD86dGhlIHxvdXIgKT8oPzpmdWxsICk/KD86bWVtYmVyc3xtZW1iZXJzaGlwfG93bmVycyl8KD86ZnVsbCApPyg/Om1lbWJlcnxtZW1iZXJzaGlwfG93bmVyKSB2b3RlKVxcYmApXSwKICBbJ21lbWJlcnMtdm90ZScsIDIsIHJlKGBcXGIoPzp0aGUgKT8oPzpmaW5hbHxsYXN0KSAoPzpzYXl8d29yZCkgKD86KD86aXN8cmVzdHN8YmVsb25nc3xzaXRzKSApPyg/OndpdGh8dG8pICR7TU9EfSR7TX1gKV0sCiAgWydtZW1iZXJzLXZvdGUnLCAyLCByZShgXFxiKD86bm90aGluZ3xubyAoPzpjYW1wYWlnbnxidWRnZXR8Y29udHJhY3QpKSBbXi4hPztdezAsNDB9P3dpdGhvdXQgKD86YSApPyg/Om1lbWJlcnxtZW1iZXJzaGlwfG93bmVyKSB2b3RlXFxiYCldLAogIFsnYXBwb2ludGVkLWJvYXJkJywgMywgcmUoYCg/PCFcXGJleGVjdXRpdmUgKSg/PCFcXGJwcm9ncmFtIClcXGIoPzpib2FyZCBtZW1iZXJzfGJvYXJkIG9mIGRpcmVjdG9yc3xib2FyZHxkaXJlY3RvcnN8dHJ1c3RlZXMpXFxiW14uIT87XXswLDMwfT9cXGIoPzooPzppc3xhcmUpICk/KD86YWxsIHxlYWNoICk/KD86bm9taW5hdGVkLD8gKD86YW5kfHRoZW4pICk/KD86YXBwb2ludGVkfHNlbGVjdGVkfG5hbWVkfGNob3NlbikgKD86c29sZWx5IHxkaXJlY3RseSApP2J5ICg/OnRoZSB8b3VyIHxpdHMgKT8oPzpbYS16LV0rICl7MCwyfT8oPzpib2FyZHxiaXNob3B8YXJjaGJpc2hvcHxkaW9jZXNlfGNvbXBhbnl8Y29ycG9yYXRpb258cGFyZW50IG9yZ2FuaVtzel1hdGlvbnxtYXlvcnxnb3Zlcm5vcnxjb3VudHl8Zm91bmRlcnM/fGNlb3xwcmVzaWRlbnR8Zm91bmRhdGlvbnxob3NwaXRhbHx1bml2ZXJzaXR5KVxcYmApXSwKICBbJ2FwcG9pbnRlZC1ib2FyZCcsIDIsIHJlKGBcXGIoPzpkaXJlY3RvcnN8dHJ1c3RlZXN8Ym9hcmQgbWVtYmVycylcXGJbXi4hPztdezAsMjB9P1xcYig/OmVsZWN0ZWR8Y2hvc2VuKSBieSAoPzp0aGUgKT8oPzpjdXJyZW50IHxzaXR0aW5nIHxleGlzdGluZyApP2JvYXJkXFxiYCldLAogIFsnYXBwb2ludGVkLWJvYXJkJywgMywgcmUoYFxcYig/OmJpc2hvcHxhcmNoYmlzaG9wfGRpb2Nlc2V8Y29tcGFueXxjb3Jwb3JhdGlvbnxwYXJlbnQgb3JnYW5pW3N6XWF0aW9ufG1heW9yfGdvdmVybm9yfGZvdW5kZXJ8Y2VvKVxcYiAoPzpkaXJlY3RseSApPyg/OmFwcG9pbnRzfG5hbWVzfHBpY2tzfGNob29zZXN8c2VsZWN0cykgKD86YWxsIHx0aGUgbWVtYmVycyBvZiB8ZXZlcnkgbWVtYmVyIG9mICk/KD86b3VyfHRoZXxpdHMpICg/OmJvYXJkXFxiKD8hICg/OmNoYWlyfHByZXNpZGVudHxzZWNyZXRhcnl8dHJlYXN1cmVyKSl8ZGlyZWN0b3JzXFxifHRydXN0ZWVzXFxiKWApXSwKICBbJ2FwcG9pbnRlZC1ib2FyZCcsIDMsIHJlKGBcXGIoPzpvdXJ8dGhlKSBib2FyZCAoPzphcHBvaW50c3xzZWxlY3RzfHBpY2tzfGNob29zZXN8bmFtZXMpICg/Oml0cyBvd24gKD86bWVtYmVyc3xzdWNjZXNzb3JzfHJlcGxhY2VtZW50cyl8bmV3ICg/OmRpcmVjdG9yc3x0cnVzdGVlc3xib2FyZCBtZW1iZXJzKSlcXGJ8XFxic2VsZi1wZXJwZXR1YXRpbmcgYm9hcmRcXGJgKV0sCiAgWydhcHBvaW50ZWQtYm9hcmQnLCAyLCByZShgXFxiKD86Ym9hcmQgKD86bWVtYmVyc3xzZWF0cyl8c2VhdHMgb24gKD86b3VyfHRoZSkgYm9hcmR8ZGlyZWN0b3JzfHRydXN0ZWVzKVxcYlteLiE/O117MCwyMH0/XFxiKD86ZmlsbGVkIGJ5fHNlcnZlIGF0IHRoZSBwbGVhc3VyZSBvZikgKD86dGhlIHxvdXIgKT8oPzpbYS16LV0rICl7MCwyfT8oPzpiaXNob3B8ZGlvY2VzZXxjb21wYW55fGNvcnBvcmF0aW9ufHBhcmVudCBvcmdhbmlbc3pdYXRpb258bWF5b3J8Z292ZXJub3J8Zm91bmRlcnM/KVxcYmApXSwKICBbJ2FwcG9pbnRlZC1ib2FyZCcsIDIsIHJlKGBeKD86YWxsICk/YXBwb2ludGVkIGJ5ICg/OnRoZSB8b3VyICkoPzpbYS16LV0rICl7MCwyfT8oPzpib2FyZHxiaXNob3B8ZGlvY2VzZXxjb21wYW55fGNvcnBvcmF0aW9ufHBhcmVudCBvcmdhbmlbc3pdYXRpb258bWF5b3J8Z292ZXJub3J8Zm91bmRlcilcXGJgKSwgJ2hlYWQnXSwKICBbJ2FwcG9pbnRlZC1ib2FyZCcsIDIsIHJlKGBcXGIoPzp0aGV5IGFyZSAoPzphbGwgKT9hcHBvaW50ZWQgYnkgKD86dGhlICk/KD86Ym9hcmR8YmlzaG9wfGRpb2Nlc2V8Y29tcGFueXxtYXlvcnxnb3Zlcm5vcil8KD86YmlzaG9wfGRpb2Nlc2V8Y29tcGFueXxtYXlvcnxnb3Zlcm5vcikgYXBwb2ludHMgdGhlbSlcXGJgKSwgJ3ByZXYnXSwKXTsKCi8vIEdvdmVybm1lbnQgZWxlY3Rpb25zIHNoYXJlIHRoZSB3b3Jkcywgc28gbG9vayBhcm91bmQgdGhlIG1hdGNoIHRvby4KY29uc3QgUFVCTElDID0gL1xiKD86dm90ZXJzP3xlbGVjdGVkIG9mZmljaWFscz98YmFsbG90ICg/Om1lYXN1cmV8cXVlc3Rpb258aW5pdGlhdGl2ZXxib3gpfGVsZWN0aW9uIGRheXxtYXlvcmFsfGNpdHl8dG93biAoPzpjb3VuY2lsfG1lZXRpbmcpfHZpbGxhZ2UgKD86Y291bmNpbHxib2FyZCl8Y291bnR5ICg/OmNvdW5jaWx8Y29tbWlzc2lvbnxib2FyZHxzdXBlcnZpc29ycyl8c2Nob29sIGJvYXJkfGNvdW5jaWwgPyg/Om1lbWJlcnx3byl8Y29uZ3Jlc3N8c2VuYXR8bGVnaXNsYXR8cGFybGlhbWVudHxzaGFyZWhvbGRlcnM/KS87CmNvbnN0IEFQUE9JTlRfTk9JU0UgPSAvXGIoPzp2YWNhbmN8dW5leHBpcmVkfGludGVyaW0pLzsKLy8gQWR2aWNlIHRvIHRoZSBwZW9wbGUgc2VydmVkIGlzIG5vdCBhIHNheSBpbiB0aGUgZ3JvdXAuCmNvbnN0IEhFTFAgPSAvXGIoPzpoZWxwKD86c3xpbmcpP3x0ZWFjaCg/OmVzfGluZyk/fHRyYWluKD86c3xpbmcpP3xjb2FjaCg/OmVzfGluZyk/fGFzc2lzdCg/OnN8aW5nKT98ZW5jb3VyYWcoPzplfGVzfGluZyl8cHJlcGFyKD86ZXxlc3xpbmcpKVxiW14uIT87XXswLDMwfSQvOwpjb25zdCBNRU1CRVJJU0ggPSAvXGIoPzptZW1iZXJzP3xtZW1iZXJzaGlwfG93bmVycz98Y28tP29wfGNvb3BlcmF0aXZlfHVuaW9ufGNvbGxlY3RpdmUpXGIvOwpjb25zdCBCT0RZX1JFID0gbmV3IFJlZ0V4cChgXFxiJHtCT0RZfWApOwpjb25zdCBIRUFEID0gL1xiKD86Ym9hcmR8Y29tbWl0dGVlfGxlYWRlcnMoPzpoaXApP3xvZmZpY2Vyc3x3aG8gKD86ZGVjaWRlc3xydW5zfGxlYWRzKXxob3cgd2UoPzogYXJlfCdyZSk/ICg/OnJ1bnxkZWNpZGV8Z292ZXJuKXxnb3Zlcm5hbmNlfGRlbW9jcmFjeSlcYi9pOwoKLy8gVGhlIHNlbnRlbmNlIGp1c3QgYmVmb3JlLCBvbmx5IHdoZW4gaXQgYmVsb25ncyB0byB0aGUgc2FtZSBwYXNzYWdlLgpmdW5jdGlvbiBiZWZvcmUoc2VudGVuY2VzLCBuKSB7CiAgY29uc3QgcyA9IHNlbnRlbmNlc1tuXSwgcCA9IHNlbnRlbmNlc1tuIC0gMV07CiAgcmV0dXJuIHAgJiYgcC51cmwgPT09IHMudXJsICYmIChwLmJsb2NrID09PSBzLmJsb2NrIHx8IChzLmhlYWRpbmcgJiYgcC5oZWFkaW5nID09PSBzLmhlYWRpbmcpKSA/IHAubm9ybSA6ICcnOwp9CgpmdW5jdGlvbiBkZXRlY3Qoc2VudGVuY2VzLCBjdHgpIHsKICBjb25zdCBvdXQgPSBbXTsKICBzZW50ZW5jZXMuZm9yRWFjaCgocywgbikgPT4gewogICAgY29uc3QgZm91bmQgPSBuZXcgU2V0KCk7CiAgICBsZXQgd2hvID0gbnVsbDsKICAgIGZvciAoY29uc3QgW2NvZGUsIHN0cmVuZ3RoLCByeCwgZmxhZ10gb2YgUlVMRVMpIHsKICAgICAgaWYgKGZvdW5kLmhhcyhjb2RlKSkgY29udGludWU7CiAgICAgIGNvbnN0IGhlYWQgPSBzLmhlYWRpbmcgfHwgJyc7CiAgICAgIGlmIChmbGFnID09PSAnaGVhZCcgJiYgIUhFQUQudGVzdChoZWFkKSkgY29udGludWU7CiAgICAgIHJ4Lmxhc3RJbmRleCA9IDA7CiAgICAgIGxldCBtOwogICAgICB3aGlsZSAoKG0gPSByeC5leGVjKHMubm9ybSkpKSB7CiAgICAgICAgY29uc3Qgc3RhcnQgPSBtLmluZGV4LCBlbmQgPSBzdGFydCArIG1bMF0ubGVuZ3RoOwogICAgICAgIGNvbnN0IGFwcG9pbnRlZCA9IGNvZGUgPT09ICdhcHBvaW50ZWQtYm9hcmQnOwogICAgICAgIGNvbnN0IGxlYWQgPSBzLm5vcm0uc2xpY2UoTWF0aC5tYXgoMCwgc3RhcnQgLSA0MCksIHN0YXJ0KTsKICAgICAgICBpZiAoYXBwb2ludGVkID8gQVBQT0lOVF9OT0lTRS50ZXN0KHMubm9ybSkgOiBQVUJMSUMudGVzdChzLm5vcm0uc2xpY2UoTWF0aC5tYXgoMCwgc3RhcnQgLSAzMCksIGVuZCArIDIwKSkpIGNvbnRpbnVlOwogICAgICAgIGlmIChmbGFnID09PSAnaGVscCcgJiYgSEVMUC50ZXN0KGxlYWQpKSBjb250aW51ZTsKICAgICAgICBpZiAoZmxhZyA9PT0gJ2N0eCcgJiYgIU1FTUJFUklTSC50ZXN0KGAke2hlYWQudG9Mb3dlckNhc2UoKX0gJHtiZWZvcmUoc2VudGVuY2VzLCBuKX0gJHtzLm5vcm19YCkpIGNvbnRpbnVlOwogICAgICAgIGlmIChmbGFnID09PSAncHJldicgJiYgIUJPRFlfUkUudGVzdChgJHtiZWZvcmUoc2VudGVuY2VzLCBuKX0gJHtzLm5vcm0uc2xpY2UoMCwgc3RhcnQpfWApKSBjb250aW51ZTsKICAgICAgICAvLyAidm90ZSBvbiB3aGV0aGVyIHRvLi4uIiBpcyBhIHJlYWwgdm90ZSwgc28ganVkZ2Ugb25seSB0aGUgd29yZHMgdXAgdG8gaXQuCiAgICAgICAgY29uc3QgY3V0ID0gbVswXS5pbmRleE9mKCcgd2hldGhlcicpOwogICAgICAgIGNvbnN0IGYgPSBzY29wZShzLm5vcm0sIHN0YXJ0LCBjdXQgPCAwID8gZW5kIDogc3RhcnQgKyBjdXQpOwogICAgICAgIGlmIChmLm5lZ2F0ZWQgfHwgZi5wbGFubmVkIHx8IGYuaHlwb3RoZXRpY2FsIHx8IGYuYXNrZWQpIGNvbnRpbnVlOwogICAgICAgIC8vICJPdXIgbWVtYmVyIG9yZ2FuaXphdGlvbnMiIGFyZSB0aGUgbWVtYmVycyBoZXJlLCBub3QgYW4gb3V0c2lkZSBwYXJ0bmVyLgogICAgICAgIGlmICghd2hvKSB3aG8gPSBzdWJqZWN0KHMsIGN0eCk7CiAgICAgICAgaWYgKHdobyA9PT0gJ290aGVyJyAmJiAhL21lbWJlclstIF18LW1lbWJlcnMvLnRlc3QobVswXSkpIGJyZWFrOwogICAgICAgIC8vIEEgZmV3IGFwcG9pbnRlZCBzZWF0cyBzYXkgbGVzcyB0aGFuIGEgd2hvbGUgYXBwb2ludGVkIGJvYXJkLgogICAgICAgIGNvbnN0IHBhcnRpYWwgPSBhcHBvaW50ZWQgJiYgL1xiKD86c29tZXxvbmV8dHdvfHRocmVlfGZvdXJ8XGQrKSAoPzpvZiAoPzpvdXJ8dGhlfGl0cykgKT8oPzpcZCsgKT8oPzpib2FyZCBtZW1iZXJzfGRpcmVjdG9yc3x0cnVzdGVlcykvLnRlc3Qocy5ub3JtKTsKICAgICAgICBvdXQucHVzaCh7IGRpbTogJ2xlYWQnLCBjb2RlLCBwb2xhcml0eTogYXBwb2ludGVkID8gLTEgOiAxLCBzdHJlbmd0aDogcGFydGlhbCA/IDEgOiBzdHJlbmd0aCwgaTogcy5pLCBxdW90ZTogcy50ZXh0LCBtYXRjaDogbVswXSB9KTsKICAgICAgICBmb3VuZC5hZGQoY29kZSk7CiAgICAgICAgYnJlYWs7CiAgICAgIH0KICAgIH0KICB9KTsKICByZXR1cm4gb3V0Owp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgbmFtZTogJ2dvdmVybmFuY2UnLCBkZXRlY3QgfTsKCn0sCidkZXRlY3QvbGl2ZWQuanMnOmZ1bmN0aW9uKG1vZHVsZSxleHBvcnRzLHJlcXVpcmUpeyd1c2Ugc3RyaWN0JzsKLy8gT25seSB3aGF0IGEgZ3JvdXAgc2F5cyBvdXRyaWdodCBhYm91dCBpdHMgZm91bmRlcnMsIHN0YWZmIG9yIGJvYXJkIGFzIGEgZ3JvdXAuCi8vIE5vdGhpbmcgaXMgaW5mZXJyZWQgZnJvbSBuYW1lcywgcGhvdG9zIG9yIGJpb2dyYXBoaWVzOyBvbmUgcGVyc29uJ3Mgc3RvcnkgaXMgbmV2ZXIgcmVhZC4KY29uc3QgeyBzY29wZSB9ID0gcmVxdWlyZSgnY29yZS9zY29wZS5qcycpOwpjb25zdCB7IHN1YmplY3QgfSA9IHJlcXVpcmUoJ2NvcmUvc3ViamVjdC5qcycpOwoKLy8gUGx1cmFsIG5vdW5zIG9ubHksIHNvIGEgc2luZ2xlIHBlcnNvbiBjYW4gbmV2ZXIgbWF0Y2guCmNvbnN0IEtJTiA9ICcoPzpwYXJlbnRzfGNhcmVnaXZlcnN8bW90aGVyc3xtb21zfGZhdGhlcnN8ZGFkc3xmYW1pbGllc3xyZWxhdGl2ZXN8Z3JhbmRwYXJlbnRzfHBlb3BsZSknOwpjb25zdCBOT1VOID0gJyg/OnJlbnRlcnN8dGVuYW50c3xmYXJtd29ya2Vyc3xmYXJtIHdvcmtlcnN8d29ya2luZyBmYXJtZXJzfHN1cnZpdm9yc3xpbW1pZ3JhbnRzfHJlZnVnZWVzfGRheSBsYWJvcmVyc3xkb21lc3RpYyB3b3JrZXJzfGRlbGl2ZXJ5IHdvcmtlcnN8aG9tZSA/Y2FyZSB3b3JrZXJzfGhvdXNlID9jbGVhbmVyc3xsb3ctd2FnZSB3b3JrZXJzfHB1YmxpYyBob3VzaW5nIHJlc2lkZW50c3xtb2JpbGUgaG9tZSAoPzpvd25lcnN8cmVzaWRlbnRzKXwoPzpmb3JtZXIgKT9mb3N0ZXIgeW91dGh8KD86Y3VycmVudCB8Zm9ybWVyICk/KD86cGF0aWVudHN8Y2xpZW50cykpJzsKY29uc3QgUEVPUExFID0gJyg/OnBlb3BsZXx3b21lbnxtZW58eW91dGh8eW91bmcgcGVvcGxlfHJlc2lkZW50c3x3b3JrZXJzfGxlYWRlcnN8b3JnYW5pemVyc3xhZHZvY2F0ZXN8bmVpZ2hib3JzfGFkdWx0cyknOwpjb25zdCBIQVJEID0gJyg/OmluY2FyY2VyYXRpb258aG9tZWxlc3NuZXNzfHRoZSBmb3N0ZXIgKD86Y2FyZSApP3N5c3RlbXx0aGUgc3lzdGVtfGZvc3RlciBjYXJlfGV2aWN0aW9ufGFkZGljdGlvbnxkZXBvcnRhdGlvbnxwb3ZlcnR5fGRvbWVzdGljIHZpb2xlbmNlKSc7CmNvbnN0IFdITyA9ICcoPzp3aG98dGhhdCkgKD86KD86aGF2ZSB8aGFzICk/KD86YmVlbiAoPzpmb3JtZXJseSApPyg/OmluY2FyY2VyYXRlZHxob21lbGVzc3x1bmRvY3VtZW50ZWR8ZXZpY3RlZHxpbiBmb3N0ZXIgY2FyZXxpbiBwcmlzb24pfCg/OmV4cGVyaWVuY2VkfHN1cnZpdmVkKSAnICsgSEFSRCArICd8c2VydmVkIHRpbWV8ZG9uZSB0aW1lfHVzZSBkcnVnc3xyZW50KXwoPzp3ZXJlfGFyZSkgKD86Zm9ybWVybHkgKT8oPzppbmNhcmNlcmF0ZWR8aG9tZWxlc3N8dW5kb2N1bWVudGVkfGV2aWN0ZWR8aW4gZm9zdGVyIGNhcmUpKSc7CmNvbnN0IEFGRiA9ICcoPzonICsKICAnKD86JyArIEtJTiArICd8ZmFtaWxpZXMpICg/Om9mfHdpdGgpICg/OmNoaWxkcmVufGtpZHN8cGVvcGxlfGxvdmVkIG9uZXN8YWR1bHRzfHNvbWVvbmV8YSBjaGlsZClcXGJbXi4hPyw7XXswLDQwfT9cXGIoPzpwcmlzb258amFpbHxpbmNhcmNlcmF0ZWR8ZGlzYWJpbGl0aWVzfGF1dGlzbXxwb2xpY2UgdmlvbGVuY2V8Z3VuIHZpb2xlbmNlfG92ZXJkb3NlfGFmZmVjdGVkIGJ5IFthLXpdK3xzdXNwZW5kZWR8c3BlY2lhbCBuZWVkcyl8JyArCiAgJ2ZhbWlsaWVzIG9mICg/OnRoZSApP2luY2FyY2VyYXRlZCg/OiBwZW9wbGUpP3wnICsKICAnKD86Zm9ybWVybHl8cHJldmlvdXNseXxjdXJyZW50bHkpICg/OmluY2FyY2VyYXRlZHxob21lbGVzc3x1bmRvY3VtZW50ZWR8dW5ob3VzZWQpKD86ICcgKyBQRU9QTEUgKyAnKT98JyArCiAgUEVPUExFICsgJyAoPzonICsgV0hPICsgJ3x3aXRoICg/OmRpc2FiaWxpdGllc3xjcmltaW5hbCByZWNvcmRzfHJlY29yZHN8bGl2ZWQgZXhwZXJpZW5jZSg/OiAoPzpvZnx3aXRoKSAnICsgSEFSRCArICcpPyl8KD86ZGlyZWN0bHkgKT8oPzppbXBhY3RlZHxhZmZlY3RlZCkgYnkgW2Etel0rKXwnICsKICAnZGlyZWN0bHlbLSBdKD86aW1wYWN0ZWR8YWZmZWN0ZWQpICcgKyBQRU9QTEUgKyAnfCg/OmRpc2FibGVkfHVuaG91c2VkfGhvbWVsZXNzKSAnICsgUEVPUExFICsgJ3wnICsgTk9VTiArICcpJzsKLy8gQmxvY2tzIGF0dHJpYnV0aXZlIHVzZSBzdWNoIGFzICJ0ZW5hbnQgbGF3eWVycyIgb3IgImltbWlncmFudHMnIHJpZ2h0cyIuCmNvbnN0IEVORCA9ICIoPz0kfFsuLDs6IT8pXCJdfCAoPzppbnxvZnx3aG98ZnJvbXx0aGVtc2VsdmVzfGFuZHxvcnx3aXRofHRvfGhlcmV8dG9vfG9ufGF0fGJ5KVxcYnwgLSkiOwoKLy8gVGhpbmdzIG9ubHkgc29tZW9uZSB3aG8gbGl2ZWQgaXQgd291bGQgaGF2ZSBkb25lLiBFYWNoIG5hbWVzIHRoZSBoYXJkc2hpcCBvdXRyaWdodC4KY29uc3QgRElEID0gJyg/OmJlZW4gKD86aW5jYXJjZXJhdGVkfGhvbWVsZXNzfHVuaG91c2VkfHVuZG9jdW1lbnRlZHxldmljdGVkfGRlcG9ydGVkfGluIGZvc3RlciBjYXJlfGluIHByaXNvbnxpbiBqYWlsfG9uIHByb2JhdGlvbiknICsKICAnfCg/OmV4cGVyaWVuY2VkfHN1cnZpdmVkfGJlZW4gdGhyb3VnaHxsaXZlZCB0aHJvdWdofGdvbmUgdGhyb3VnaHx3ZW50IHRocm91Z2h8ZmFjZWQpICcgKyBIQVJEICsKICAnfCg/OnNlcnZlZHxkb25lfGRpZCkgKD86dGltZSg/PSR8Wy4sOyE/KV18ICg/OmluICg/OnByaXNvbnxqYWlsfHN0YXRlfGZlZGVyYWwpfGFuZHx0aGVtc2VsdmVzKVxcYil8KD86YSApPyg/OnByaXNvbnxqYWlsKSAoPzp0aW1lfHNlbnRlbmNlcz8pKScgKwogICd8KD86c2xlcHR8bGl2ZWQpICg/OmluICg/Oig/OmF8dGhlaXJ8dGhlKSApPyg/OnNoZWx0ZXJzP3xjYXJzP3xmb3N0ZXIgY2FyZXxwdWJsaWMgaG91c2luZyl8b24gdGhlIHN0cmVldHM/KScgKwogICd8YWdlZCBvdXQgb2YgZm9zdGVyIGNhcmV8bGl2ZWQgZXhwZXJpZW5jZSAoPzpvZnx3aXRoKSAnICsgSEFSRCArCiAgJ3woPzpsb3N0fGJ1cmllZCkgKD86YSBjaGlsZHxjaGlsZHJlbnxhIGxvdmVkIG9uZXxsb3ZlZCBvbmVzfHNvbWVvbmUpIHRvICg/Om92ZXJkb3NlfGd1biB2aW9sZW5jZXxwb2xpY2UgdmlvbGVuY2V8YWRkaWN0aW9uKScgKwogICd8cmVudCg/OnN8ZWQpPyAoPzooPzp0aGVpciApPyg/OmhvbWVzP3xhcGFydG1lbnRzP3x1bml0cz8pfGhlcmV8aW4gKD86dGhlfHRoaXN8dGhlc2V8b3VyKSAoPzpuZWlnaGJvcmhvb2R8YnVpbGRpbmdzP3xjb21tdW5pdHl8cGFyaykpJyArCiAgJ3woPzpsaXZlfGxpdmVkfGxpdmVzKSBpbiAoPzpwdWJsaWMgaG91c2luZ3x0aGUgYnVpbGRpbmdzICg/OndlfHRoZXkpIG9yZ2FuaXplfCg/OmEgKT9tb2JpbGUgaG9tZSBwYXJrcz8pJyArCiAgJ3woPzpyZWNlaXZlfHJlY2VpdmVzfGdldHxnZXRzKSAoPzp0aGVpciApPyg/OmNhcmV8c2VydmljZXN8Zm9vZHx0cmVhdG1lbnQpICg/OnRocm91Z2h8ZnJvbXxhdCkgKD86dGhlfG91cnx0aGlzKScgKwogICd8KD86dXNlfHVzZXN8dXNlZHxyZWx5IG9ufHJlbGllcyBvbnxyZWxpZWQgb24pICg/OnRoZSB8b3VyICkoPzpzZXJ2aWNlc3xwYW50cnl8Zm9vZCBiYW5rfGNsaW5pY3xzaGVsdGVyfHByb2dyYW1zPyknICsKICAnfCg/OnBpY2tlZHxoYXJ2ZXN0ZWQpICg/OmNyb3BzfGZydWl0fGluIHRoZSBmaWVsZHMpfHdvcmtlZCBpbiB0aGUgZmllbGRzJyArCiAgJ3woPzpjYW1lICg/OnVwICk/dGhyb3VnaHxncmFkdWF0ZWQgZnJvbSkgKD86b3VyfHRoZSkgKD86b3duICk/KD86cHJvZ3JhbXM/fHNoZWx0ZXJ8Y2xpbmljKSknOwpjb25zdCBMSU5LID0gJyg/Oig/OmFyZXx3ZXJlfGlzKSAoPzooPzphbGx8YWxzb3xtb3N0bHl8cHJpbWFyaWx5fHByZWRvbWluYW50bHl8dGhlbXNlbHZlc3xjdXJyZW50IG9yIGZvcm1lcnxjdXJyZW50IGFuZCBmb3JtZXJ8Zm9ybWVyfG9uY2V8bWFkZSB1cCBvZnxjb21wcmlzZWQgb2Z8Y29tcG9zZWQgb2Z8b3VyfHBlb3BsZXxuZWlnaGJvcnMpICl7MCwzfScgKyBBRkYgKyBFTkQgKwogICd8KD86KD86aGF2ZXxoYXN8aGFkKSApPyg/Oig/OmFsbHxhbHNvfGVhY2h8b25jZXxwZXJzb25hbGx5fHRoZW1zZWx2ZXMpICl7MCwzfScgKyBESUQgKyAnXFxiJyArCiAgJ3woPzpicmluZ3xicmluZ3N8aGF2ZXxoYXMpICg/OmRpcmVjdCApP2xpdmVkIGV4cGVyaWVuY2UnICsgRU5EICsKICAnfCg/OnN0YXJ0ZWR8YmVnYW58Y2FtZSB0byB1cykgKD86b3V0ICk/YXMgKD86b3VyICk/KD86Zm9ybWVyICk/JyArIEFGRiArIEVORCArICcpJzsKY29uc3QgSU5DTCA9ICcoPzppbmNsdWRlfGluY2x1ZGVzKSAoPzooPzpjdXJyZW50IGFuZCBmb3JtZXJ8Y3VycmVudCBvciBmb3JtZXJ8Zm9ybWVyfHNldmVyYWx8bWFueXxib3RofHNvbWUpICk/JyArIEFGRiArIEVORDsKCmNvbnN0IE5VTSA9ICcoPzpcXGR7MSwzfXx0d298dGhyZWV8Zm91cnxmaXZlfHNpeHxzZXZlbnxlaWdodHxuaW5lfHRlbnxlbGV2ZW58dHdlbHZlfHRoaXJ0ZWVufGZpZnRlZW58dHdlbnR5KSc7CmNvbnN0IFBBUlQgPSAnKD86YWxsfG1vc3R8bWFueXxzb21lfGhhbGZ8c2V2ZXJhbHxlYWNofGV2ZXJ5IG9uZXxhIG1ham9yaXR5fHRoZSBtYWpvcml0eXxtYWpvcml0eXx0aGUgKD86dmFzdHxsYXJnZSkgbWFqb3JpdHl8bW9yZSB0aGFuIGhhbGZ8b3ZlciBoYWxmfGF0IGxlYXN0IGhhbGZ8dHdvWy0gXXRoaXJkc3x0aHJlZVstIF1xdWFydGVyc3xcXGR7MSwzfSA/JXxcXGR7MSwzfSBwZXJjZW50fCg/OmFsbCApPycgKyBOVU0gKyAnKSc7CmNvbnN0IEJPQVJEID0gJyg/OmJvYXJkKD86IG9mICg/OmRpcmVjdG9yc3x0cnVzdGVlcykpP3xkaXJlY3RvcnN8dHJ1c3RlZXN8c3RlZXJpbmcgY29tbWl0dGVlfGxlYWRlcnNoaXAgY291bmNpbHxnb3Zlcm5pbmcgKD86Y291bmNpbHxjb21taXR0ZWV8Ym9hcmQpfGNvb3JkaW5hdGluZyBjb21taXR0ZWV8Ym9hcmQgc2VhdHMpJzsKY29uc3QgU1RBRkYgPSAnKD86c3RhZmZ8b3JnYW5pemVyc3x0ZWFtfGNhc2V3b3JrZXJzfGNvdW5zZWxvcnN8ZW1wbG95ZWVzfGNvYWNoZXN8bWVudG9yc3xuYXZpZ2F0b3JzfGFkdm9jYXRlc3xvdXRyZWFjaCB3b3JrZXJzfGNyZXcpJzsKY29uc3QgRk9VTkRFUlMgPSAnKD86Zm91bmRlcnN8Y28tZm91bmRlcnMpJzsKY29uc3QgQU5ZID0gJyg/OnN0YWZmIGFuZCBib2FyZHxib2FyZCBhbmQgc3RhZmZ8JyArIEJPQVJEICsgJ3wnICsgU1RBRkYgKyAnfCcgKyBGT1VOREVSUyArICcpJzsKLy8gVGhlIGdyb3VwIHBocmFzZSBtdXN0IG9wZW4gYSBjbGF1c2UsIHNvICJ0aGUgY2xpZW50cyBvZiBvdXIgc3RhZmYiIGNhbm5vdCBtYXRjaC4KY29uc3QgU1RBUlQgPSAnKD86XnxbLDs6XSB8IC0gfFxcYmFuZCB8XFxidGhhdCB8XFxidG9kYXksPyB8XFxiaGVyZSw/IHxcXGJpbiBmYWN0LD8gKSc7CmNvbnN0IEZPVU5EID0gJyg/OmZvdW5kZWR8Y28tZm91bmRlZHxzdGFydGVkfGJlZ3VufGxhdW5jaGVkfGNyZWF0ZWR8Zm9ybWVkKSc7Cgpjb25zdCBXSVNIID0gL1xiKD86c2hvdWxkfHNoYWxsfHdpbGx8d291bGR8bWF5fG1pZ2h0fGNvdWxkfGFpbXM/fHNlZWtzP3x3YW50cz98aG9wZXM/fHN0cml2ZXM/fGdvYWx8aGlyKD86ZXxpbmcpfHJlY3J1aXQoPzppbmcpP3xpZnx3aGV0aGVyKVxiLzsKY29uc3QgSEVBRF9CT0FSRCA9IC9cYig/OmJvYXJkfHdobyBkZWNpZGVzfHdobyBydW5zfGhvdyB3ZSg/OiBhcmV8J3JlKT8gKD86cnVufGdvdmVybmVkKXxnb3Zlcm5hbmNlfHN0ZWVyaW5nfHRydXN0ZWVzKVxiLzsKY29uc3QgSEVBRF9TVEFGRiA9IC9cYig/Om91ciAoPzpzdGFmZnx0ZWFtfG9yZ2FuaXplcnMpfHN0YWZmfHdobyB3ZSBoaXJlKVxiLzsKY29uc3QgSEVBRF9GT1VORCA9IC9cYig/Om91ciAoPzpzdG9yeXxoaXN0b3J5fGZvdW5kZXJzfHJvb3RzfGJlZ2lubmluZ3MpfGhvdyB3ZSAoPzpzdGFydGVkfGJlZ2FuKSlcYi87Ci8vIEEgbmVhcmJ5IG1lbnRpb24gb2Ygb3RoZXIgcGVvcGxlIG1ha2VzICJ0aGVtIiBhbWJpZ3VvdXMuCmNvbnN0IE9USEVSUyA9IC9cYig/OnNlcnYoPzplfGVzfGVkfGluZyl8aGVscCg/OnN8ZWR8aW5nKT98d29yayg/OnN8ZWQpPyB3aXRofHN1cHBvcnQoPzpzfGVkKT98Y2xpZW50c3xjdXN0b21lcnN8cGVvcGxlfGZhbWlsaWVzfHJlc2lkZW50c3x0ZW5hbnRzfG5laWdoYm9yc3xzdHVkZW50c3xwYXJ0bmVycz8pXGIvOwoKY29uc3QgZXNjID0gKHQpID0+IHQucmVwbGFjZSgvWy4qKz9eJHt9KCl8W1xdXFxdL2csICdcXCQmJyk7CmNvbnN0IGxvdyA9ICh0KSA9PiBTdHJpbmcodCB8fCAnJykudG9Mb3dlckNhc2UoKS5yZXBsYWNlKC9bXHUyMDE4XHUyMDE5XS9nLCAiJyIpLnJlcGxhY2UoL1xzKy9nLCAnICcpLnRyaW0oKTsKY29uc3QgY29kZUZvciA9ICh3b3JkKSA9PiAvZm91bmRlci8udGVzdCh3b3JkKSA/ICdsaXZlZC1leHBlcmllbmNlLWZvdW5kZXInCiAgOiBuZXcgUmVnRXhwKCdeJyArIEJPQVJEICsgJyQnKS50ZXN0KHdvcmQpID8gJ2FmZmVjdGVkLW9uLWJvYXJkJyA6ICdsaXZlZC1leHBlcmllbmNlLXN0YWZmJzsKCmZ1bmN0aW9uIHBhdHRlcm5zKG5hbWUpIHsKICBjb25zdCBuID0gbG93KG5hbWUpOwogIGNvbnN0IG93biA9IG4gPyAnKD86b3VyfCcgKyBlc2MobikgKyAiJ3M/KSIgOiAnb3VyJzsKICBjb25zdCBzZWxmID0gJyg/OndlfHVzfCcgKyAobiA/IGVzYyhuKSArICd8JyA6ICcnKSArICcoPzp0aGlzfG91cikgKD86b3JnYW5pemF0aW9ufGdyb3VwfGNvYWxpdGlvbnxwcm9qZWN0fGNlbnRlcnx1bmlvbnxjby0/b3ApKSc7CiAgY29uc3Qga2luZCA9ICcoPzogKD86YXxhbikoPzogW2Etei1dKyl7MCwzfSAoPzpvcmdhbml6YXRpb258Z3JvdXB8bm9ucHJvZml0fGNvYWxpdGlvbnxwcm9qZWN0fGNlbnRlcnxjb2xsZWN0aXZlfHVuaW9ufG5ldHdvcmt8ZWZmb3J0KSk/JzsKICBjb25zdCBzb21lID0gJyg/Oig/OmEgKD86c21hbGwgKT8oPzpncm91cHxjaXJjbGV8aGFuZGZ1bCkgb2Z8YSBmZXd8JyArIE5VTSArICcpKD86IGxvY2FsKT8gfGxvY2FsICk/JzsKICBjb25zdCByeCA9IChzcmMpID0+IG5ldyBSZWdFeHAoc3JjLCAnZycpOwogIHJldHVybiB7CiAgICAvLyAiU2V2ZW4gb2Ygb3VyIG5pbmUgZGlyZWN0b3JzIC4uLiIsICJvdXIgYm9hcmQgbWVtYmVycyBhcmUgLi4uIgogICAgZ3JvdXA6IHJ4KFNUQVJUICsgJyg/OignICsgUEFSVCArICcpKD86IG9mKT8gKT8oPzooPzpldmVyeXxlYWNoKSAoPzptZW1iZXIgb2Z8b25lIG9mfHBlcnNvbiBvbikgfGV2ZXJ5b25lIG9uICk/KD86JyArIG93biArICd8dGhlKD89IGJvYXJkKSkoPzogKCcgKyBOVU0gKyAnKSk/KD86ICg/Om91dHJlYWNofGZpZWxkfGN1cnJlbnR8b3dufGZyb250bGluZXxlbnRpcmV8d2hvbGUpKT8gKCcgKyBBTlkgKyAnKSg/OiBtZW1iZXJzPyg/OiBhbmQgc3RhZmYpPyk/Wyw6XT8gKCcgKyBMSU5LICsgJ3wnICsgSU5DTCArICcpJyksCiAgICAvLyAiRXZlcnkgb3JnYW5pemVyIG9uIG91ciBzdGFmZiBoYXMgLi4uIgogICAgZWFjaDogcngoU1RBUlQgKyAnKD86ZXZlcnl8ZWFjaCkgKD86c2luZ2xlICk/KG9yZ2FuaXplcnxjYXNld29ya2VyfGNvdW5zZWxvcnxjb2FjaHxtZW50b3J8ZGlyZWN0b3J8dHJ1c3RlZXxzdGFmZiBtZW1iZXJ8Ym9hcmQgbWVtYmVyKSg/OiAoPzpvbnxhdCkgKD86JyArIG93biArICd8dGhlKSAoPzpzdGFmZnx0ZWFtfGJvYXJkKSk/ICgnICsgTElOSyArICcpJyksCiAgICAvLyBIZWFkbGluZSBzdHlsZTogIk91ciBib2FyZDogYWxsIHJlbnRlcnMuIiAvICJTdGFmZjogODAlIGZvcm1lcmx5IGluY2FyY2VyYXRlZC4iCiAgICBsYWJlbDogcngoJ14oPzooPzpvdXJ8dGhlKSApPygnICsgQU5ZICsgJykoPzogbWVtYmVycyk/KD86OnwgLSkgKD86KCcgKyBQQVJUICsgJykoPzogb2YgKD86dGhlbXx1cykpPyg/OiBhcmUpPyApPygnICsgQUZGICsgJ3wnICsgRElEICsgJyknICsgRU5EKSwKICAgIC8vICJBbGwgbmluZSByZW50IGhlcmUiOiB0aGUgZ3JvdXAgaXMgbmFtZWQgZWFybGllciBvciBpbiB0aGUgaGVhZGluZy4KICAgIHBybzogcngoU1RBUlQgKyAnKCcgKyBQQVJUICsgJykoPzogb2YgKD86dGhlbXx3aG9tfHRoZXNlKSk/KD86IG9mICg/OnRoZSApPygnICsgTlVNICsgJykpPyAoJyArIExJTksgKyAnKScpLAogICAgdGhleTogcngoJ14oPzp0aGV5fGFsbCBvZiB0aGVtfGVhY2ggb2YgdGhlbSkgKCkoKSgnICsgTElOSyArICcpJyksCiAgICAvLyBTZWF0IHJ1bGVzIGRlc2NyaWJlIHdobyBpcyBvbiB0aGUgYm9hcmQgbm93LgogICAgc2VhdHM6IHJ4KCcoPzooJyArIFBBUlQgKyAnKSg/OiBvZik/ICg/Oig/OnRoZXxvdXJ8aXRzKSApPyg/OicgKyBOVU0gKyAnICk/KD86Ym9hcmQgKT8oPzpzZWF0c3xib2FyZHxkaXJlY3RvcnN8dHJ1c3RlZXN8c3RlZXJpbmcgY29tbWl0dGVlKSg/OiBzZWF0c3wgbWVtYmVycyk/ICg/Oig/OmFyZXxpcykgKD86cmVzZXJ2ZWR8aGVsZHxzZXQgYXNpZGV8ZmlsbGVkKSg/OiBmb3J8IGJ5KXxtdXN0IGJlfGFyZSByZXF1aXJlZCB0byBiZSkoPzogY3VycmVudCBvciBmb3JtZXJ8IGN1cnJlbnR8IHdvcmtpbmcpPyAnICsgQUZGICsgRU5EICsgJyknKSwKICAgIG9ubHk6IHJ4KCdcXGJvbmx5ICcgKyBBRkYgKyAnICg/Om1heXxjYW4pICg/OnNlcnZlfHNpdHx2b3RlKVxcYicpLAogICAgLy8gQW5jaG9yZWQgdG8gdGhlIHNlbnRlbmNlIHN0YXJ0IG9yIHRvIHRoZSBncm91cCBpdHNlbGYsIHNvIHBhcnRuZXIgaGlzdG9yaWVzIGRvIG5vdCBjb3VudC4KICAgIGZvdW5kZWQ6IHJ4KCcoPzpefF4nICsgc2VsZiArICcoPzogKD86d2FzfHdlcmV8aXN8YXJlKSk/JyArIGtpbmQgKyAnIHxeJyArIHNlbGYgKyAnICg/OmdvdHxoYWQpICg/Oml0c3xvdXIpIHN0YXJ0IHdoZW4gfFxcYndlICg/OndlcmV8YXJlKScgKyBraW5kICsgJyApKD86Zmlyc3QgKT8nICsKICAgICAgRk9VTkQgKyAnKD86IGFuZCAoPzpsZWR8cnVuKSk/KD86IGluIFxcZHs0fSk/KD86IGJ5IGFuZCBmb3J8IGJ5KSAnICsgc29tZSArICcoPzonICsgQUZGICsgRU5EICsgJ3woPzptZW58d29tZW58cGVvcGxlfG5laWdoYm9yc3xmcmllbmRzKSAoPzonICsgV0hPICsgJ3x3aG8gbWV0ICg/OmlufGF0KSAoPzphIHx0aGUgKT8oPzpyZWVudHJ5fHByaXNvbnxqYWlsfHNoZWx0ZXJ8cmVjb3Zlcnl8ZGV0ZW50aW9uKVxcYikpJyksCiAgICBhY3RpdmU6IHJ4KCdeKD86aW4gXFxkezR9LD8gKT8nICsgc29tZSArIEFGRiArICcoPzogdGhlbXNlbHZlcyk/ICcgKyBGT1VORCArICcgKD86JyArIHNlbGYgKyAnfHRoaXMpXFxiJyksCiAgfTsKfQoKZnVuY3Rpb24gc3RyZW5ndGhPZihxLCB0b3RhbCwgdmVyYikgewogIGlmICgvXig/OmluY2x1ZGV8aW5jbHVkZXMpIC8udGVzdCh2ZXJiKSkgcmV0dXJuIDE7CiAgaWYgKCFxKSByZXR1cm4gMzsKICBpZiAocSA9PT0gJ3NvbWUnIHx8IHEgPT09ICdzZXZlcmFsJykgcmV0dXJuIDE7CiAgaWYgKHEgPT09ICdtYW55JykgcmV0dXJuIDI7CiAgY29uc3Qgd29yZHMgPSBbJ3R3bycsICd0aHJlZScsICdmb3VyJywgJ2ZpdmUnLCAnc2l4JywgJ3NldmVuJywgJ2VpZ2h0JywgJ25pbmUnLCAndGVuJywgJ2VsZXZlbicsICd0d2VsdmUnLCAndGhpcnRlZW4nXTsKICBjb25zdCB2YWwgPSAodykgPT4gKC9eXGQvLnRlc3QodykgPyBwYXJzZUludCh3LCAxMCkgOiB3b3Jkcy5pbmNsdWRlcyh3KSA/IHdvcmRzLmluZGV4T2YodykgKyAyIDogTmFOKTsKICBpZiAoLyV8cGVyY2VudC8udGVzdChxKSkgcmV0dXJuIHBhcnNlSW50KHEsIDEwKSA+PSA1MCA/IDMgOiBwYXJzZUludChxLCAxMCkgPiAwID8gMiA6IDA7CiAgY29uc3QgY291bnQgPSB2YWwocS5yZXBsYWNlKC9eYWxsIC8sICcnKSk7CiAgaWYgKE51bWJlci5pc05hTihjb3VudCkpIHJldHVybiAzOwogIGlmICgvXmFsbCAvLnRlc3QocSkpIHJldHVybiAzOwogIHJldHVybiB0b3RhbCAmJiBjb3VudCAqIDIgPj0gdmFsKHRvdGFsKSA/IDMgOiBjb3VudCA+IDAgPyAyIDogMDsKfQoKLy8gV2hvICJ0aGVtIiBvciAiYWxsIG5pbmUiIG1lYW5zOiB0aGlzIHNlbnRlbmNlLCB0aGVuIHRoZSBvbmUgYmVmb3JlLCB0aGVuIHRoZSBoZWFkaW5nLgpmdW5jdGlvbiBhbnRlY2VkZW50KHMsIHByZXYsIGJlZm9yZSkgewogIGNvbnN0IHdvcmQgPSBuZXcgUmVnRXhwKCdcXGIoJyArIEJPQVJEICsgJ3wnICsgU1RBRkYgKyAnKVxcYicsICdnJyk7CiAgY29uc3QgbGFzdCA9ICh0KSA9PiB7IGNvbnN0IGFsbCA9IHQubWF0Y2god29yZCk7IHJldHVybiBhbGwgJiYgYWxsW2FsbC5sZW5ndGggLSAxXTsgfTsKICBpZiAoYmVmb3JlLnRyaW0oKSkgcmV0dXJuIE9USEVSUy50ZXN0KGJlZm9yZSkgJiYgIWxhc3QoYmVmb3JlKSA/IG51bGwgOiBsYXN0KGJlZm9yZSk7CiAgaWYgKHByZXYgJiYgKHByZXYuYmxvY2sgPT09IHMuYmxvY2sgfHwgcHJldi5oZWFkaW5nID09PSBzLmhlYWRpbmcpKSB7CiAgICBjb25zdCB3ID0gIU9USEVSUy50ZXN0KHByZXYubm9ybSkgJiYgL1xiKD86b3VyfHdlKVxiLy50ZXN0KHByZXYubm9ybSkgJiYgbGFzdChwcmV2Lm5vcm0pOwogICAgaWYgKHcpIHJldHVybiB3OwogICAgaWYgKE9USEVSUy50ZXN0KHByZXYubm9ybSkpIHJldHVybiBudWxsOwogIH0KICBjb25zdCBoID0gbG93KHMuaGVhZGluZyk7CiAgcmV0dXJuIEhFQURfQk9BUkQudGVzdChoKSA/ICdib2FyZCcgOiBIRUFEX1NUQUZGLnRlc3QoaCkgPyAnc3RhZmYnIDogbnVsbDsKfQoKZnVuY3Rpb24gZGV0ZWN0KHNlbnRlbmNlcywgY3R4KSB7CiAgY29uc3QgcmUgPSBwYXR0ZXJucyhjdHggJiYgY3R4Lm5hbWUpOwogIGNvbnN0IG91dCA9IFtdOwogIGxldCBwcmV2ID0gbnVsbDsKICBmb3IgKGNvbnN0IHMgb2Ygc2VudGVuY2VzKSB7CiAgICBjb25zdCBub3JtID0gcy5ub3JtOwogICAgY29uc3QgYmVmb3JlID0gcHJldjsKICAgIHByZXYgPSBzOwogICAgLy8gQSBmaXJzdC1wZXJzb24gcXVvdGUgaXMgb25lIHBlcnNvbidzIHN0b3J5LgogICAgaWYgKC9eWyJcdTIwMWNdLy50ZXN0KHMudGV4dCkgJiYgL1xiKD86aXxteXxtZSlcYi8udGVzdChub3JtKSkgY29udGludWU7CiAgICBjb25zdCBzZWVuID0gbmV3IFNldCgpOwogICAgY29uc3QgYWRkID0gKGNvZGUsIHN0cmVuZ3RoLCBtLCBydWxlKSA9PiB7CiAgICAgIGNvbnN0IHN0YXJ0ID0gbS5pbmRleCwgZW5kID0gbS5pbmRleCArIG1bMF0ubGVuZ3RoOwogICAgICBpZiAoIXN0cmVuZ3RoIHx8IHNlZW4uaGFzKGNvZGUpIHx8IFdJU0gudGVzdChydWxlID8gbm9ybS5zbGljZSgwLCBzdGFydCkgOiBub3JtLnNsaWNlKDAsIGVuZCkpKSByZXR1cm47CiAgICAgIC8vICJub25lIG9mIiwgImZldyBvZiIsICJvbmUgb2YiIGFyZSBub3Qgc3RhdGVtZW50cyBhYm91dCB0aGUgZ3JvdXAuCiAgICAgIGlmICgvXGIoPzpub25lfGZld3xvbmV8bm90IGFsbHxuZWl0aGVyfG5vdCkoPzogb2YpP1ssOzpdPyA/JC8udGVzdChub3JtLnNsaWNlKDAsIHN0YXJ0ICsgMSkpKSByZXR1cm47CiAgICAgIGNvbnN0IHNjID0gc2NvcGUobm9ybSwgc3RhcnQsIGVuZCk7CiAgICAgIGlmIChzYy5uZWdhdGVkIHx8IHNjLnBsYW5uZWQgfHwgc2MuaHlwb3RoZXRpY2FsIHx8IHNjLmFza2VkIHx8IHN1YmplY3QocywgY3R4KSA9PT0gJ290aGVyJykgcmV0dXJuOwogICAgICBzZWVuLmFkZChjb2RlKTsKICAgICAgb3V0LnB1c2goeyBkaW06ICdsZWFkJywgY29kZSwgcG9sYXJpdHk6IDEsIHN0cmVuZ3RoLCBpOiBzLmksIHF1b3RlOiBzLnRleHQsIG1hdGNoOiBub3JtLnNsaWNlKHN0YXJ0LCBlbmQpLCBsYW5nOiAnZW4nIH0pOwogICAgfTsKICAgIGNvbnN0IGggPSBsb3cocy5oZWFkaW5nKTsKICAgIGZvciAoY29uc3QgbSBvZiBub3JtLm1hdGNoQWxsKHJlLmZvdW5kZWQpKSBhZGQoJ2xpdmVkLWV4cGVyaWVuY2UtZm91bmRlcicsIDMsIG0pOwogICAgZm9yIChjb25zdCBtIG9mIG5vcm0ubWF0Y2hBbGwocmUuYWN0aXZlKSkgYWRkKCdsaXZlZC1leHBlcmllbmNlLWZvdW5kZXInLCAzLCBtKTsKICAgIGZvciAoY29uc3QgbSBvZiBub3JtLm1hdGNoQWxsKHJlLmdyb3VwKSkgewogICAgICBjb25zdCBzdHJlbmd0aCA9IHN0cmVuZ3RoT2YobVsxXSwgbVsyXSwgbVs0XSk7CiAgICAgIGZvciAoY29uc3QgZyBvZiBtWzNdLnNwbGl0KCcgYW5kICcpKSBhZGQoY29kZUZvcihnKSwgc3RyZW5ndGgsIG0pOwogICAgfQogICAgZm9yIChjb25zdCBtIG9mIG5vcm0ubWF0Y2hBbGwocmUuZWFjaCkpIGFkZCgvZGlyZWN0b3J8dHJ1c3RlZXxib2FyZC8udGVzdChtWzFdKSA/ICdhZmZlY3RlZC1vbi1ib2FyZCcgOiAnbGl2ZWQtZXhwZXJpZW5jZS1zdGFmZicsIDMsIG0pOwogICAgZm9yIChjb25zdCBtIG9mIG5vcm0ubWF0Y2hBbGwocmUubGFiZWwpKSB7CiAgICAgIGZvciAoY29uc3QgZyBvZiBtWzFdLnNwbGl0KCcgYW5kICcpKSBhZGQoY29kZUZvcihnKSwgc3RyZW5ndGhPZihtWzJdLCAnJywgbVszXSksIG0pOwogICAgfQogICAgZm9yIChjb25zdCBtIG9mIG5vcm0ubWF0Y2hBbGwocmUuc2VhdHMpKSBhZGQoJ2FmZmVjdGVkLW9uLWJvYXJkJywgc3RyZW5ndGhPZihtWzFdLCAnJywgJycpID09PSAzID8gMyA6IDIsIG0sIHRydWUpOwogICAgaWYgKEhFQURfQk9BUkQudGVzdChoKSB8fCAvXGIoPzpib2FyZHxzdGVlcmluZyBjb21taXR0ZWV8bGVhZGVyc2hpcCBjb3VuY2lsKVxiLy50ZXN0KG5vcm0pKSB7CiAgICAgIGZvciAoY29uc3QgbSBvZiBub3JtLm1hdGNoQWxsKHJlLm9ubHkpKSBhZGQoJ2FmZmVjdGVkLW9uLWJvYXJkJywgMywgbSwgdHJ1ZSk7CiAgICB9CiAgICBmb3IgKGNvbnN0IHAgb2YgW3JlLnBybywgcmUudGhleV0pIHsKICAgICAgZm9yIChjb25zdCBtIG9mIG5vcm0ubWF0Y2hBbGwocCkpIHsKICAgICAgICBjb25zdCB3aG8gPSBhbnRlY2VkZW50KHMsIGJlZm9yZSwgbm9ybS5zbGljZSgwLCBtLmluZGV4KSk7CiAgICAgICAgaWYgKHdobykgYWRkKGNvZGVGb3Iod2hvKSwgc3RyZW5ndGhPZihtWzFdLCBtWzJdLCBtWzNdKSwgbSk7CiAgICAgIH0KICAgIH0KICB9CiAgcmV0dXJuIG91dDsKfQoKbW9kdWxlLmV4cG9ydHMgPSB7IG5hbWU6ICdsaXZlZCcsIGRldGVjdCB9OwoKfSwKJ2RldGVjdC9vdXRzaWRlLmpzJzpmdW5jdGlvbihtb2R1bGUsZXhwb3J0cyxyZXF1aXJlKXsndXNlIHN0cmljdCc7Ci8vIENvdW50ZXJwb2ludCBvbmx5OiB0aGUgZ3JvdXAgaXRzZWxmIHNheXMgcGVvcGxlIG90aGVyIHRoYW4gdGhvc2UgYWZmZWN0ZWQgcnVuIGl0Lgpjb25zdCB7IHNjb3BlIH0gPSByZXF1aXJlKCdjb3JlL3Njb3BlLmpzJyk7CmNvbnN0IHsgc3ViamVjdCB9ID0gcmVxdWlyZSgnY29yZS9zdWJqZWN0LmpzJyk7CgovLyBBbnkgbWVudGlvbiBvZiBhZmZlY3RlZCBwZW9wbGUgZHJvcHMgdGhlIHNlbnRlbmNlOiBhIG1pc3NlZCBjb3VudGVycG9pbnQgY29zdHMgbGVzcyB0aGFuIGEgd3Jvbmcgb25lLgpjb25zdCBBRkZFQ1RFRCA9IC9cYig/OnJlc2lkZW50cz98dGVuYW50cz98d29ya2Vycz98bWVtYmVycz98cGFyZW50cz98ZmFtaWwoPzp5fGllcyl8eW91dGh8eW91bmcgcGVvcGxlfHN0dWRlbnRzP3xuZWlnaGJvdT9yc3xpbW1pZ3JhbnRzP3xyZWZ1Z2Vlcz98c3Vydml2b3JzP3xwYXRpZW50cz98Y2xpZW50cz98cGFydGljaXBhbnRzP3xmYXJtZXJzP3xyZW50ZXJzP3xzZW5pb3JzfHZldGVyYW5zfGRpc2FiKD86bGVkfGlsaXR5fGlsaXRpZXMpfGhvbWVsZXNzKD86bmVzcyk/fGluY2FyY2VyYXQoPzplZHxpb24pfGxvd1stIF1pbmNvbWV8bGl2ZWQgKD86ZXhwZXJpZW5jZXxleHBlcnRpc2UpfCg/OmRpcmVjdGx5fG1vc3QpICg/OmFmZmVjdGVkfGltcGFjdGVkKXwoPzphZmZlY3RlZHxpbXBhY3RlZCkgKD86Ynl8cGVvcGxlfGNvbW11bml0KXxwZW9wbGUgKD86d2Ugc2VydmV8d2hvICg/OmhhdmUgKT8oPzp1c2V8ZXhwZXJpZW5jZWQ/fGxpdmV8bGl2ZWQpKSlcYi87Cgpjb25zdCBFTElURSA9ICIoPzooPzpidXNpbmVzc3xjb3Jwb3JhdGV8Y2l2aWN8aW5kdXN0cnl8cGhpbGFudGhyb3BpYykoPzooPzosfCBhbmR8ICZ8LCBhbmQpICg/OmJ1c2luZXNzfGNvcnBvcmF0ZXxjaXZpY3xjb21tdW5pdHl8aW5kdXN0cnl8cGhpbGFudGhyb3BpY3xnb3Zlcm5tZW50fGFjYWRlbWljKSl7MCwzfSBsZWFkZXJzfCg/Oig/OmJ1c2luZXNzfGNvcnBvcmF0ZXxiYW5rfHNlbmlvcikgKT9leGVjdXRpdmVzfGJ1c2luZXNzIHByb2Zlc3Npb25hbHN8Y2Vvc3xwaGlsYW50aHJvcGlzdHMpXFxiIjsKY29uc3QgTE9DQUwgPSAiKD86KD86bG9jYWx8cHJvbWluZW50fGFyZWF8bGVhZGluZ3xyZXRpcmVkfHJlZ2lvbmFsKSApezAsMn0iOwpjb25zdCBHT1YgPSAiKD86dGhlICk/KD86KD86Y2l0eXxzdGF0ZSkgb2YgW2Etel0rKD86IFthLXpdKyk/fCg/OlthLXpdKyApezAsMn0oPzpjb3VudHl8Y2l0eXxzdGF0ZSkpKD86IGdvdmVybm1lbnQpPyg/PSR8Wy4sOyE/KV18IGFuZCB8IHRoYXQgfCB3aGljaCApIjsKCmNvbnN0IGVzYyA9IChzKSA9PiBzLnJlcGxhY2UoL1suKis/XiR7fSgpfFtcXVxcXS9nLCAnXFwkJicpOwoKZnVuY3Rpb24gcnVsZXMobmFtZSkgewogIGNvbnN0IG4gPSBTdHJpbmcobmFtZSB8fCAnJykudG9Mb3dlckNhc2UoKS5yZXBsYWNlKC9bXHUyMDE4XHUyMDE5XS9nLCAiJyIpLnJlcGxhY2UoL1xzKy9nLCAnICcpLnRyaW0oKTsKICBjb25zdCBubSA9IG4gPyAnfCg/OnRoZSApPycgKyBlc2Mobi5yZXBsYWNlKC9edGhlIC8sICcnKSkgOiAnJzsKICBjb25zdCBpcyA9IGBcXGIoPzp3ZSBhcmV8d2UncmV8KD86b3VyIG9yZ2FuaXphdGlvbiR7bm19KSBpcykgYDsKICBjb25zdCB3YXMgPSBgKD86XFxiKD86d2Ugd2VyZXwoPzpvdXIgb3JnYW5pemF0aW9uJHtubX0pIHdhcykgfF4pYDsKICBjb25zdCBib2FyZCA9IGBcXGIoPzpvdXIgKD86Z292ZXJuaW5nICk/Ym9hcmQoPzogb2YgKD86ZGlyZWN0b3JzfHRydXN0ZWVzKSk/JHtuID8gYHwoPzp0aGUgKT8ke2VzYyhuLnJlcGxhY2UoL150aGUgLywgJycpKX0ncyBib2FyZCg/OiBvZiAoPzpkaXJlY3RvcnN8dHJ1c3RlZXMpKT9gIDogJyd9KWA7CiAgcmV0dXJuIFsKICAgIHsgcmU6IG5ldyBSZWdFeHAoYCR7Ym9hcmR9ICg/OmlzICg/Om1hZGUgdXB8Y29tcG9zZWR8Y29tcHJpc2VkKSAoPzplbnRpcmVseSB8cHJpbWFyaWx5IHxtb3N0bHkgKT9vZnxjb25zaXN0cyAoPzplbnRpcmVseSB8cHJpbWFyaWx5IHxtb3N0bHkgKT9vZnxjb21wcmlzZXMpICR7TE9DQUx9JHtFTElURX1gKSwgc3RyZW5ndGg6IDIgfSwKICAgIHsgcmU6IG5ldyBSZWdFeHAoYCR7d2FzfSg/OmZvdW5kZWR8ZXN0YWJsaXNoZWR8c3RhcnRlZHxjcmVhdGVkKSg/OiBpbiBcXGR7NH0pPyBieSAoPzphICg/OnNtYWxsICk/KD86Z3JvdXB8Y29hbGl0aW9ufGNvbW1pdHRlZSkgb2YgKT8ke0xPQ0FMfSR7RUxJVEV9YCksIHN0cmVuZ3RoOiAxIH0sCiAgICB7IHJlOiBuZXcgUmVnRXhwKGAoPzoke2lzfXxeKD86b3VyIG9yZ2FuaXphdGlvbiR7bm19KSwgKSg/OmF8dGhlKSBjb3Jwb3JhdGUgZm91bmRhdGlvbiAoPzpvZnxmb3IpIGApLCBzdHJlbmd0aDogMiB9LAogICAgeyByZTogbmV3IFJlZ0V4cChgKD86JHtpc318Xig/Om91ciBvcmdhbml6YXRpb24ke25tfSksICkoPzphfGFuKSAoPzpwcm9ncmFtfGRlcGFydG1lbnR8YWdlbmN5fGRpdmlzaW9uKSBvZiAke0dPVn1gKSwgc3RyZW5ndGg6IDIgfSwKICAgIHsgcmU6IG5ldyBSZWdFeHAoYFxcYm91ciAoPzooPzp0ZWFtfHBhbmVsfGNvbW1pdHRlZSkgb2YgKT8oPzooPzpvdXRzaWRlfHByb2Zlc3Npb25hbCkgKT9leHBlcnRzICg/OmRlY2lkZXM/fGRldGVybWluZXM/fGNob29zZXM/fHNldHM/KSAoPzp3aGF0fHdoaWNofGhvd3x3aGVyZXxvdXIgKD86cHJpb3JpdGllc3xhZ2VuZGF8c3RyYXRlZ3l8ZGlyZWN0aW9uKXx0aGUgKD86cHJpb3JpdGllc3xhZ2VuZGF8c3RyYXRlZ3l8ZGlyZWN0aW9uKSlcXGJgKSwgc3RyZW5ndGg6IDIgfSwKICBdOwp9CgpmdW5jdGlvbiBkZXRlY3Qoc2VudGVuY2VzLCBjdHgpIHsKICBjb25zdCBsaXN0ID0gcnVsZXMoY3R4ICYmIGN0eC5uYW1lKTsKICBjb25zdCBvdXQgPSBbXTsKICBmb3IgKGNvbnN0IHMgb2Ygc2VudGVuY2VzKSB7CiAgICBjb25zdCB0ID0gcy5ub3JtOwogICAgLy8gImJvYXJkIG1lbWJlcnMiIGFuZCAic3RhZmYgbWVtYmVycyIgbmFtZSB0aGUgb3V0c2lkZXJzLCBub3QgYW4gYWZmZWN0ZWQgbWVtYmVyc2hpcC4KICAgIGlmIChBRkZFQ1RFRC50ZXN0KHQucmVwbGFjZSgvXGIoPzpib2FyZHxzdGFmZnx0ZWFtfGNvbW1pdHRlZSkgbWVtYmVycz9cYi9nLCAnJykpKSBjb250aW51ZTsKICAgIGZvciAoY29uc3QgeyByZSwgc3RyZW5ndGggfSBvZiBsaXN0KSB7CiAgICAgIGNvbnN0IG0gPSByZS5leGVjKHQpOwogICAgICBpZiAoIW0pIGNvbnRpbnVlOwogICAgICBjb25zdCBmID0gc2NvcGUodCwgbS5pbmRleCwgbS5pbmRleCArIG1bMF0ubGVuZ3RoKTsKICAgICAgaWYgKGYubmVnYXRlZCB8fCBmLnBsYW5uZWQgfHwgZi5oeXBvdGhldGljYWwgfHwgZi5hc2tlZCB8fCBzdWJqZWN0KHMsIGN0eCkgPT09ICdvdGhlcicpIGNvbnRpbnVlOwogICAgICBvdXQucHVzaCh7IGRpbTogJ2xlYWQnLCBjb2RlOiAnb3V0c2lkZS1sZWQnLCBwb2xhcml0eTogLTEsIHN0cmVuZ3RoLCBpOiBzLmksIHF1b3RlOiBzLnRleHQsIG1hdGNoOiBtWzBdLnRyaW0oKSB9KTsKICAgICAgYnJlYWs7IC8vIG9uZSBjb3VudGVycG9pbnQgcGVyIHNlbnRlbmNlIGlzIGVub3VnaAogICAgfQogIH0KICByZXR1cm4gb3V0Owp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgbmFtZTogJ291dHNpZGUnLCBkZXRlY3QgfTsKCn0sCidkZXRlY3Qvc291cmNlcy5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwovLyBXaGVyZSB0aGUgZ3JvdXAncyBPV04gbW9uZXkgY29tZXMgZnJvbS4gTW9uZXkgaXQgZGVtYW5kcyBvciB3aW5zIGZvciBvdGhlcnMgbmV2ZXIgY291bnRzLgpjb25zdCB7IGFtb3VudHMgfSA9IHJlcXVpcmUoJ2NvcmUvbW9uZXkuanMnKTsKY29uc3QgeyBzY29wZSB9ID0gcmVxdWlyZSgnY29yZS9zY29wZS5qcycpOwpjb25zdCB7IHN1YmplY3QgfSA9IHJlcXVpcmUoJ2NvcmUvc3ViamVjdC5qcycpOwoKY29uc3QgQURWID0gJyg/Oig/OmFsc298ZW50aXJlbHl8ZnVsbHl8cHJpbWFyaWx5fG1haW5seXxtb3N0bHl8bGFyZ2VseXxwYXJ0bHl8cGFydGlhbGx5fHNvbGVseXxhbG1vc3R8cHJvdWRseXxnZW5lcm91c2x5fGZpbmFuY2lhbGx5fGN1cnJlbnRseXxpbiBwYXJ0fDEwMCA/JSksPyApezAsM30nOwpjb25zdCBQQUlEID0gJyg/OmZ1bmRlZHxzdXBwb3J0ZWR8c3VzdGFpbmVkfGZpbmFuY2VkfHVuZGVyd3JpdHRlbnxwb3dlcmVkfHBhaWQgZm9yKSc7CmNvbnN0IE1PTkVZID0gJyg/OmZ1bmRpbmd8YnVkZ2V0fHJldmVudWV8aW5jb21lfG1vbmV5fHN1cHBvcnQpJzsKCi8vIEVhY2ggZnJhbWUgZW5kcyByaWdodCBiZWZvcmUgdGhlIGxpc3Qgb2Ygc291cmNlcy4gJVMgPSB3ZSAvIG91ciB3b3JrIC8gdGhlIGdyb3VwJ3MgbmFtZS4KY29uc3QgRlJBTUVTID0gWwogIGAoPzolUykoPzogaXN8IGFyZXwncmV8J3N8IGhhcyBiZWVufCBoYXZlIGJlZW4pPyg/OiBwcm91ZCB0byBiZSk/ICR7QURWfSR7UEFJRH0sPyAke0FEVn0oPzpieXx0aHJvdWdoKSBgLAogIGBcXGJvdXIgKD86YW5udWFsIHxvcGVyYXRpbmcgKT8ke01PTkVZfSAoPzpjb21lcz98aXMgZHJhd258aXMgcHJvdmlkZWQpICR7QURWfSg/OmZyb218YnkpIGAsCiAgYCg/OlxcZHsxLDN9ID8oPzolfHBlcmNlbnQpfG1vc3R8YWxsfG11Y2h8dGhlIG1ham9yaXR5fGhhbGZ8YSB0aGlyZCkgb2YgKD86b3VyfHRoZSBvcmdhbml6YXRpb24ncykgKD86YW5udWFsIHxvcGVyYXRpbmcgKT8ke01PTkVZfSAoPzpjb21lcz8gZnJvbXxpcyBmcm9tfGlzIHByb3ZpZGVkIGJ5KSBgLAogIGBcXGJmdW5kaW5nIGZvciAoPzpvdXIgKD86d29ya3xwcm9ncmFtcz8pfHRoaXMgcHJvZ3JhbSkgKD86Y29tZXMgZnJvbXxpcyBwcm92aWRlZCBieSkgYCwKICBgKD86XFxid2V8JU4pICR7QURWfSg/OnJlY2VpdmVzP3xyZWNlaXZlZHxnZXRzP3xyZWx5cz8gb258cmVsaWVzIG9ufGRlcGVuZHM/IG9uKSAoPzooPzphfGFufHRoZXxvdXJ8Z2VuZXJvdXN8Z2VuZXJhbHxvcGVyYXRpbmd8XFwkW1xcZCwuXSsoPzogbWlsbGlvbnwgdGhvdXNhbmR8a3xtKT8pICl7MCwzfSg/Oig/OmZ1bmRpbmd8Z3JhbnRzP3xzdXBwb3J0fGRvbmF0aW9uc3xjb250cmlidXRpb25zfGdpZnRzfHNwb25zb3JzaGlwcz8pICg/OlxcdysgKXswLDJ9Pyg/OmZyb218YnkpIHwoPz0oPzpzbWFsbHxpbmRpdmlkdWFsfGdyYXNzcm9vdHN8Zm91bmRhdGlvbnxnb3Zlcm5tZW50fGZlZGVyYWx8c3RhdGV8Y291bnR5fGNpdHl8Y29ycG9yYXRlfG1lbWJlcnxtZW1iZXJzaGlwKVxcYikpYCwKICBgXFxib3VyICg/OmFubnVhbCB8b3BlcmF0aW5nICk/YnVkZ2V0XFxiW147IT9dezAsNjB9Pyg/OlxcZHsxLDN9ID8oPzolfHBlcmNlbnQpfG1vc3R8aGFsZikgb2YgaXQgKD86Y29tZXM/IGZyb218aXMgZnJvbSkgYCwKICBgXig/OnByb3VkbHkgKT8ke1BBSUR9ICR7QURWfWJ5IGAKXTsKLy8gRnVuZGVyIHNwZWFraW5nIGFib3V0IGl0cyBnaWZ0OiB0aGUgc291cmNlIGNvbWVzIGJlZm9yZSB0aGUgZnJhbWUuCmNvbnN0IEFXQVJERUQgPSAvXGIoPzphd2FyZGVkfGdyYW50ZWR8Z2F2ZSkgKD86dXN8b3VyICg/Om9yZ2FuaXphdGlvbnxncm91cHxjZW50ZXIpKSBbXi47IT9dezAsNTB9P1xiKD86Z3JhbnR8ZnVuZGluZ3xnaWZ0KVxiLzsKCmNvbnN0IEtJTkRTID0gWwogIFsnbWVtYmVyLWR1ZXMnLCAxLCAvXGIoPzptZW1iZXIoPzpzJ3xzaGlwKT8gKT9kdWVzXGIvXSwKICBbJ3NtYWxsLWRvbm9ycycsIDEsIC9cYig/OnNtYWxsfGluZGl2aWR1YWx8Z3Jhc3Nyb290c3xtb250aGx5KSAoPzpkb25vcnN8ZG9uYXRpb25zfGNvbnRyaWJ1dGlvbnN8Y29udHJpYnV0b3JzfGdpZnRzfHN1cHBvcnRlcnMpXGJ8XGJpbmRpdmlkdWFsc1xifFxicGVvcGxlIGxpa2UgeW91XGIvXSwKICBbJ2ZvdW5kYXRpb24tZnVuZGVkJywgLTEsIC9cYig/OmZvdW5kYXRpb25zP3xmYW1pbHkgZnVuZHM/KVxiL10sCiAgWydnb3Zlcm5tZW50LWZ1bmRlZCcsIC0xLCAvXGIoPzpnb3Zlcm5tZW50fGZlZGVyYWx8c3RhdGV8Y291bnR5fGNpdHl8bXVuaWNpcGFsfHB1YmxpYykgKD86Z3JhbnRzP3xmdW5kcz98ZnVuZGluZ3xjb250cmFjdHM/fGFnZW5jaWVzKVxifFxiKD86ZGVwYXJ0bWVudCBvZnxjaXR5IG9mfGNvdW50eSBvZnxzdGF0ZSBvZilcYnxcYnRoZSAoPzpjaXR5fGNvdW50eXxzdGF0ZSlcYig/ISAoPzpjb3VuY2lsfHVuaXZlcnNpdHkpKXxcYig/OmZlZGVyYWx8c3RhdGV8bG9jYWwpIGdvdmVybm1lbnRcYi9dLAogIFsnY29ycG9yYXRlLWZ1bmRlZCcsIC0xLCAvXGIoPzpjb3Jwb3JhdGV8YnVzaW5lc3MpICg/OnNwb25zb3JzP3xzcG9uc29yc2hpcHM/fGdyYW50cz98ZG9ub3JzP3xnaWZ0cz98ZG9uYXRpb25zP3xwYXJ0bmVycz98ZnVuZGluZ3xjb250cmlidXRpb25zP3xzdXBwb3J0KVxifFxiKD86Y29ycG9yYXRpb25zfGJ1c2luZXNzZXMpXGJ8XGJcdyssPyAoPzppbmN8bGxjfGNvcnApXGJ8XGJcdysgYmFua1xiL10KXTsKY29uc3QgRFVFUyA9IFsKICAvXGIoPzp3ZSBhcmV8d2UncmUpICg/Oig/OmF8YW4pICk/KD86KD86cHJvdWRseXxlbnRpcmVseXxmdWxseSkgKT8oPzptZW1iZXJ8ZHVlcylbLSBdKD86ZnVuZGVkfHN1cHBvcnRlZClcYi8sCiAgL1xiKD86b3VyICk/bWVtYmVycyAoPzplYWNoICk/cGF5ICg/Oig/Om1vbnRobHl8YW5udWFsfHllYXJseXxyZWd1bGFyfHRoZWlyfG91cikgKT8oPzptZW1iZXJzaGlwICk/ZHVlc1xiLywKICAvXGIoPzptZW1iZXIoPzpzJ3xzaGlwKT8gKT9kdWVzICg/OmZyb20gKD86b3VyICk/bWVtYmVycyApPyg/Om1ha2UgdXB8Y292ZXJ8ZnVuZHxwYXkgZm9yfHN1c3RhaW58c3VwcG9ydHxwcm92aWRlfGFjY291bnQgZm9yKXM/IFteLjshP117MCw0MH0/XGIoPzpvdXJ8dXN8d2UpXGIvLAogIC9cYm91ciAoPzptZW1iZXIoPzpzJ3xzaGlwKT8gKT9kdWVzXGIoPyEgKD86Y2FtcGFpZ258aW5jcmVhc2UpKS8sCiAgL1xid2UgKD86Y29sbGVjdHxjaGFyZ2UpICg/Oig/Om1vbnRobHl8YW5udWFsKSApPyg/Om1lbWJlcnNoaXAgKT9kdWVzXGIvCl07CmNvbnN0IEFWRVJBR0UgPSAvXGJvdXIgYXZlcmFnZSAoPzpnaWZ0fGRvbmF0aW9ufGNvbnRyaWJ1dGlvbikgKD86aXN8d2FzfG9mKSAoPzpqdXN0IHxvbmx5IHxhYm91dCApP1wkXGRbXGQsLl17MCwxMn0vOwoKLy8gRGVtYW5kcywgd2lucyBmb3Igb3RoZXJzIGFuZCBkb25hdGlvbiBhc2tzIHB1dCBtb25leSB3b3JkcyBuZXh0IHRvICJ3ZSIuCmNvbnN0IEdVQVJEID0gL1xiKD86ZGVtYW5kXHcqfHNob3VsZHxtdXN0fG91Z2h0fHdvbnx3aW58d2lubmluZ3xzZWN1cmVkfGZpZ2h0XHcqIGZvcnxjYWxsXHcqICg/Om9ufGZvcil8dXJnKD86ZXxlZHxpbmcpfHB1c2hcdyogZm9yfGFkdm9jYVx3KyBmb3J8Y2FtcGFpZ25cdyogZm9yKVxiLzsKY29uc3QgTk9UTU9ORVkgPSAvXGJpblstIF1raW5kXGIvOwpjb25zdCBORUcgPSAvXGIoPzpub3R8bm98bmV2ZXJ8d2l0aG91dHxub3J8emVyb3xyZWZ1c1x3K3xkZWNsaW5cdyt8cmVqZWN0XHcqKVxiW14sO117MCwzMH0kLzsKY29uc3QgVEhBTktTID0gL1xiKD86dGhhbmsgeW91fHRoYW5rcyB0byBvdXJ8d2UgdGhhbmt8Z3JhdGVmdWwgKD86dG98Zm9yKXxncmF0aXR1ZGUgdG98bWFkZSBwb3NzaWJsZSBieXxzcG9uc29yZWQgYnl8Z2VuZXJvdXMgc3VwcG9ydCAoPzpvZnxmcm9tKXxvdXIgKD86ZnVuZGVyc3xzcG9uc29ycykgKD86aW5jbHVkZXxhcmUpKVxiLzsKY29uc3QgR0lWSU5HID0gL1xiKD86c3VwcG9ydFx3KnxzcG9uc29yXHcqfGZ1bmRcdyp8Z3JhbnRcdyp8ZG9ub3Jcdyp8Z2VuZXJvdXNcdyp8bWFkZSBwb3NzaWJsZSlcYi87CmNvbnN0IExJU1RIRUFEID0gL14oPzp0aGFuayB5b3UgdG8gKT8oPzpvdXIgKT8oPzpcZHs0fSApPyg/OmdlbmVyb3VzICk/KD86ZnVuZGVyc3xzcG9uc29yc3xmdW5kaW5nIHBhcnRuZXJzfHN1cHBvcnRlcnN8ZG9ub3JzKSg/OiBhbmQgXHcrKT8kL2k7CmNvbnN0IFNUUk9ORyA9IC9cZHsxLDN9ID8oPzolfHBlcmNlbnQpfFxiKD86ZW50aXJlbHl8ZnVsbHl8c29sZWx5fHByaW1hcmlseXxtYWlubHl8bW9zdGx5fGxhcmdlbHl8bW9zdHxhbGx8bWFqb3JpdHkpXGIvOwoKY29uc3QgZXNjID0gKHMpID0+IHMucmVwbGFjZSgvWy4qKz9eJHt9KCl8W1xdXFxdL2csICdcXCQmJyk7CgpmdW5jdGlvbiBjb21waWxlKG5hbWUpIHsKICBjb25zdCBuID0gU3RyaW5nKG5hbWUgfHwgJycpLnRvTG93ZXJDYXNlKCkucmVwbGFjZSgvXHUyMDE5L2csICInIikudHJpbSgpOwogIGNvbnN0IG5hbWVkID0gbiA/IGBcXGIke2VzYyhuKX1gIDogJyg/ISknOwogIGNvbnN0IHNlbGYgPSBgXFxid2V8XFxib3VyICg/Ondvcmt8b3JnYW5pemF0aW9ufG9yZ2FuaXppbmd8Z3JvdXB8Y2VudGVyfHByb2dyYW1zP3x1bmlvbnxjb2FsaXRpb258YXNzb2NpYXRpb24pfCR7bmFtZWR9YDsKICByZXR1cm4gRlJBTUVTLm1hcCgoZikgPT4gbmV3IFJlZ0V4cChmLnJlcGxhY2UoJyVTJywgKCkgPT4gc2VsZikucmVwbGFjZSgnJU4nLCAoKSA9PiBuYW1lZCkpKTsKfQoKZnVuY3Rpb24gc2tpcChzLCBjdHgsIHN0YXJ0LCBlbmQpIHsKICBjb25zdCBzYyA9IHNjb3BlKHMubm9ybSwgc3RhcnQsIGVuZCk7CiAgcmV0dXJuIHNjLm5lZ2F0ZWQgfHwgc2MucGxhbm5lZCB8fCBzYy5oeXBvdGhldGljYWwgfHwgc2MuYXNrZWQgfHwgc3ViamVjdChzLCBjdHgpID09PSAnb3RoZXInOwp9CgpmdW5jdGlvbiBzb3VyY2VzKHMsIGN0eCwgZnJhbWVzLCBhZGQpIHsKICBjb25zdCB0ID0gcy5ub3JtOwogIGlmIChOT1RNT05FWS50ZXN0KHQpIHx8IC9cYmR1ZXMgKD86dG98dGhlcmUpXGJ8XGJoZXJcYnxcYmhpc1xiLy50ZXN0KHQpKSByZXR1cm47CiAgZm9yIChjb25zdCByZSBvZiBmcmFtZXMpIHsKICAgIGNvbnN0IG0gPSByZS5leGVjKHQpOwogICAgaWYgKCFtIHx8IEdVQVJELnRlc3QodC5zbGljZShNYXRoLm1heCgwLCBtLmluZGV4IC0gOTApLCBtLmluZGV4ICsgbVswXS5sZW5ndGgpKSkgY29udGludWU7CiAgICBjb25zdCBmcm9tID0gbS5pbmRleCArIG1bMF0ubGVuZ3RoOwogICAgLy8gU3RvcCB3aGVyZSB0aGUgbGlzdCBvZiBzb3VyY2VzIHR1cm5zIGludG8gd2hhdCB0aGUgbW9uZXkgaXMgZm9yLgogICAgY29uc3QgbGlzdCA9IHQuc2xpY2UoZnJvbSwgZnJvbSArIDE2MCkuc3BsaXQoL1suOyE/XSg/OlxzfCQpfCAoPzp0b3xzb3x3aGljaHx3aG98dGhhdHxmb3IpIC8pWzBdOwogICAgZm9yIChjb25zdCBbY29kZSwgcG9sLCBraW5kXSBvZiBLSU5EUykgewogICAgICBjb25zdCBrID0ga2luZC5leGVjKGxpc3QpOwogICAgICBpZiAoIWsgfHwgTkVHLnRlc3QobGlzdC5zbGljZSgwLCBrLmluZGV4KSkpIGNvbnRpbnVlOwogICAgICBjb25zdCBlbmQgPSBmcm9tICsgay5pbmRleCArIGtbMF0ubGVuZ3RoOwogICAgICBpZiAoc2tpcChzLCBjdHgsIG0uaW5kZXgsIGVuZCkpIGNvbnRpbnVlOwogICAgICBjb25zdCBsZWFkID0gdC5zbGljZShNYXRoLm1heCgwLCBtLmluZGV4IC0gMjApLCBmcm9tICsgay5pbmRleCk7CiAgICAgIGFkZChjb2RlLCBwb2wsIFNUUk9ORy50ZXN0KGxlYWQpID8gMyA6IDIsIHQuc2xpY2UobS5pbmRleCwgZW5kKSk7CiAgICB9CiAgfQogIGNvbnN0IGEgPSBBV0FSREVELmV4ZWModCk7CiAgaWYgKGEpIHsKICAgIGNvbnN0IGJlZm9yZSA9IHQuc2xpY2UoMCwgYS5pbmRleCk7CiAgICBmb3IgKGNvbnN0IFtjb2RlLCBwb2wsIGtpbmRdIG9mIEtJTkRTKSB7CiAgICAgIGlmIChraW5kLnRlc3QoYmVmb3JlKSAmJiAhc2tpcChzLCBjdHgsIGEuaW5kZXgsIGEuaW5kZXggKyBhWzBdLmxlbmd0aCkpIGFkZChjb2RlLCBwb2wsIDIsIGFbMF0pOwogICAgfQogIH0KICBmb3IgKGNvbnN0IHJlIG9mIERVRVMpIHsKICAgIGNvbnN0IG0gPSByZS5leGVjKHQpOwogICAgaWYgKG0gJiYgIUdVQVJELnRlc3QodC5zbGljZSgwLCBtLmluZGV4KSkgJiYgIXNraXAocywgY3R4LCBtLmluZGV4LCBtLmluZGV4ICsgbVswXS5sZW5ndGgpKSBhZGQoJ21lbWJlci1kdWVzJywgMSwgMiwgbVswXSk7CiAgfQogIGNvbnN0IGF2ID0gQVZFUkFHRS5leGVjKHQpOwogIGlmIChhdiAmJiAhc2tpcChzLCBjdHgsIGF2LmluZGV4LCBhdi5pbmRleCArIGF2WzBdLmxlbmd0aCkpIGFkZCgnc21hbGwtZG9ub3JzJywgMSwgMiwgYXZbMF0pOwp9CgovLyBUaGFuay15b3UgbGluZXMgYW5kIHNwb25zb3IgbGlzdHMgc2hvdyBhIHNvdXJjZSBleGlzdHMsIG5vdCBob3cgbXVjaCBpdCBtYXR0ZXJzLgpmdW5jdGlvbiB0aGFua2VkKHMsIGN0eCwgYWRkKSB7CiAgY29uc3QgdCA9IHMubm9ybTsKICBjb25zdCBsaXN0ZWQgPSBMSVNUSEVBRC50ZXN0KChzLmhlYWRpbmcgfHwgJycpLnRyaW0oKSk7CiAgY29uc3QgdGggPSBUSEFOS1MuZXhlYyh0KTsKICBpZiAoTk9UTU9ORVkudGVzdCh0KSB8fCAhKGxpc3RlZCB8fCAodGggJiYgR0lWSU5HLnRlc3QodCkpKSkgcmV0dXJuOwogIGZvciAoY29uc3QgW2NvZGUsIHBvbCwga2luZF0gb2YgS0lORFMpIHsKICAgIGlmIChwb2wgPiAwKSBjb250aW51ZTsKICAgIGNvbnN0IGsgPSBraW5kLmV4ZWModCk7CiAgICBpZiAoIWsgfHwgTkVHLnRlc3QodC5zbGljZSgwLCBrLmluZGV4KSkpIGNvbnRpbnVlOwogICAgLy8gTm90IHN1YmplY3QoKTogYSBzZW50ZW5jZSBuYW1pbmcgc3BvbnNvcnMgcmVhZHMgYXMgYmVpbmcgYWJvdXQgc29tZW9uZSBlbHNlLgogICAgY29uc3Qgc2MgPSBzY29wZSh0LCBrLmluZGV4LCBrLmluZGV4ICsga1swXS5sZW5ndGgpOwogICAgaWYgKCEoc2MubmVnYXRlZCB8fCBzYy5wbGFubmVkIHx8IHNjLmh5cG90aGV0aWNhbCB8fCBzYy5hc2tlZCkpIGFkZChjb2RlLCBwb2wsIDEsIGtbMF0pOwogIH0KfQoKZnVuY3Rpb24gZW5kb3dtZW50KHMsIGN0eCwgYWRkKSB7CiAgY29uc3QgdCA9IHMubm9ybTsKICBjb25zdCBtID0gL1xiKD86b3VyICg/OlwkW1xkLC5dKyA/KD86bWlsbGlvbnxiaWxsaW9ufG18Yik/ICk/ZW5kb3dtZW50fCg/OndlIGhhdmV8d2UgaG9sZHx3aXRoKSBhbiBlbmRvd21lbnQpXGIvLmV4ZWModCk7CiAgaWYgKCFtIHx8IC9cYig/OmJ1aWxkfGdyb3d8c3RhcnR8Y3JlYXRlfGxhdW5jaHxnaXZlIHRvfGRvbmF0ZSB0bylcdyogJC8udGVzdCh0LnNsaWNlKDAsIG0uaW5kZXgpKSkgcmV0dXJuOwogIGNvbnN0IG5lYXIgPSBhbW91bnRzKHQpLmZpbmQoKGEpID0+IGEuc3RhcnQgPj0gbS5pbmRleCAtIDUgJiYgYS5zdGFydCA8PSBtLmluZGV4ICsgbVswXS5sZW5ndGggKyAzMCk7CiAgaWYgKG5lYXIgJiYgbmVhci52YWx1ZSA8IDVlNikgcmV0dXJuOwogIGlmICghbmVhciAmJiAhL14gKD86ZnVuZHN8c3VwcG9ydHN8cHJvdmlkZXN8Y292ZXJzfHBheXMpXGIvLnRlc3QodC5zbGljZShtLmluZGV4ICsgbVswXS5sZW5ndGgpKSkgcmV0dXJuOwogIGlmIChza2lwKHMsIGN0eCwgbS5pbmRleCwgbS5pbmRleCArIG1bMF0ubGVuZ3RoKSkgcmV0dXJuOwogIGFkZCgnbGFyZ2UtZW5kb3dtZW50JywgLTEsICFuZWFyID8gMSA6IG5lYXIudmFsdWUgPj0gMWU3ID8gMyA6IDIsIG1bMF0pOwp9CgpmdW5jdGlvbiBidWRnZXQocywgY3R4LCBhZGQpIHsKICBjb25zdCB0ID0gcy5ub3JtOwogIGlmICghdC5pbmNsdWRlcygnYnVkZ2V0JykpIHJldHVybjsKICBjb25zdCByZSA9IC8oPzpcYig/Om91cnx0aGUgb3JnYW5pemF0aW9uJ3MpfCg/Olxid2UgKD86aGF2ZXxoYWR8b3BlcmF0ZSBvbnxvcGVyYXRlIHdpdGh8cnVuIG9ufHdvcmsgd2l0aCl8XndpdGgpICg/OmFuP3xvdXIpKSg/OiBbJFx3LC5dezEsMTJ9KXswLDN9PyBidWRnZXRcYig/ISAoPzpjYW1wYWlnbnxkZW1hbmR8cHJvcG9zYWx8cHJpb3JpdHxyZXF1ZXN0fGN1dHxhZHZvY2F8anVzdGljZSkpLzsKICBjb25zdCBtID0gcmUuZXhlYyh0KTsKICBpZiAoIW0pIHJldHVybjsKICBjb25zdCBzdG9wID0gbS5pbmRleCArIG1bMF0ubGVuZ3RoOwogIGNvbnN0IGEgPSBhbW91bnRzKHQpLmZpbmQoKHgpID0+IHgua2luZCAhPT0gJ3dvbicgJiYgeC5zdGFydCA+PSBtLmluZGV4ICYmIHguc3RhcnQgPD0gc3RvcCArIDQwICYmCiAgICAhL1xiKD86Y2l0eXxjb3VudHl8c3RhdGV8ZmVkZXJhbHx3b258Y3V0fHNlY3VyZWR8ZGVtYW5kXHcqKVxiLy50ZXN0KHQuc2xpY2UobS5pbmRleCwgeC5zdGFydCkpKTsKICBpZiAoIWEpIHJldHVybjsKICBjb25zdCBlbmQgPSBNYXRoLm1heChzdG9wLCBhLmVuZCk7CiAgaWYgKHNraXAocywgY3R4LCBtLmluZGV4LCBlbmQpKSByZXR1cm47CiAgY29uc3QgaW5UZXh0ID0gL1xiKD86aW58Zm9yfGZ5fGZpc2NhbCB5ZWFyKSA/KCg/OjE5fDIwKVxkXGQpXGIvLmV4ZWModCk7CiAgY29uc3QgeWVhciA9IGEueWVhciB8fCAoaW5UZXh0ICYmIE51bWJlcihpblRleHRbMV0pIDw9IGN0eC55ZWFyICsgMSA/IE51bWJlcihpblRleHRbMV0pIDogbnVsbCk7CiAgYWRkKCdidWRnZXQtbWVudGlvbmVkJywgMSwgMSwgdC5zbGljZShtLmluZGV4LCBlbmQpLCB5ZWFyKTsKfQoKLy8gLS0tLSBQbGFpbiB3b3JkaW5nOiBhIHNvdXJjZSwgYSBtb25leSB2ZXJiIGFuZCBhIHRpZSBiYWNrIHRvIHRoZSBncm91cCwgaW4gYW55IG9yZGVyLiAtLS0tCmNvbnN0IFBFT1BMRSA9ICcoPzptZW1iZXJzfG1lbWJlciBmYW1pbGllc3xmYW1pbGllc3xuZWlnaGJvcnN8cmVzaWRlbnRzfHRlbmFudHN8cmVudGVyc3x3b3JrZXJzfHJpZGVyc3xkcml2ZXJzfHBhcmVudHN8Z3Jvd2Vyc3xmYXJtZXJzfGZpc2hlcnN8dmVuZG9yc3xvd25lcnN8cGVvcGxlIHdobyBiZWxvbmcpJzsKY29uc3QgU1JDID0gWwogIFsnbWVtYmVyLWR1ZXMnLCAxLCBgXFxiZHVlc1xcYnxcXGJtZW1iZXIoPzpzaGlwKT8gKD86ZmVlc3xjb250cmlidXRpb25zfHBheW1lbnRzKVxcYnxcXGIoPzplYWNofGV2ZXJ5KSAoPzptZW1iZXJ8ZmFtaWx5KSg/OidzKT8gKD86KD86bW9udGhseSApP1xcJFxcZCt8KD86Y2hpcHN8cHV0c3xraWNrcykgaW5cXGJ8Y29udHJpYnV0ZXNcXGIpfFxcYiR7UEVPUExFfSg/OiB0aGVtc2VsdmVzKT8oPzogZWFjaHwgYWxsKT8gKD86cGF5fHBheXN8Y2hpcCBpbnxjaGlwcyBpbnxwdXQgaW58cHV0cyBpbnxraWNrIGlufGNvbnRyaWJ1dGUpXFxiKD8hW14uOyE/XXswLDUwfVxcYig/OnJlbnR8YmlsbHM/fGZhcmVzP3x0YXhlc3xtZWRpY2FsfHR1aXRpb258ZmluZXMpXFxiKSg/PVteLjshP117MCw0MH0oPzpcXCRcXGR8XFxiKD86bW9udGh8bW9udGhseXx3ZWVrfHdlZWtseXx5ZWFyfHllYXJseXxkb2xsYXJzP3xwZXJjZW50fHdoYXQgdGhleSBjYW4pXFxiKSlgXSwKICBbJ3NtYWxsLWRvbm9ycycsIDEsIGBcXGIoPzpzbWFsbHxpbmRpdmlkdWFsfGdyYXNzcm9vdHN8bW9kZXN0fHJlY3VycmluZ3xtb250aGx5KSAoPzpkb25vcnM/fGRvbmF0aW9ucz98Y29udHJpYnV0aW9ucz98Y29udHJpYnV0b3JzfGdpZnRzP3xnaXZlcnN8Y2hlY2tzfHN1cHBvcnRlcnMpXFxifFxcYnBlb3BsZSBsaWtlIHlvdVxcYnxcXGJpbmRpdmlkdWFsICg/OnBlb3BsZXxuZWlnaGJvcnMpXFxifFxcYig/OmJha2Ugc2FsZXN8ZmlzaCBmcmllc3xyYWZmbGVzfHBhc3NpbmcgdGhlIGhhdHxwYXNzIHRoZSBoYXR8cGFzc2VkIHRoZSBoYXR8cG90bHVjayBjb2xsZWN0aW9uc3xjb2ZmZWUgY2Fucz8pXFxifFxcYig/OmdpZnRzfGRvbmF0aW9uc3xjaGVja3MpIG9mIFxcJCg/OlsxLTldfFsxLTldXFxkKVxcYig/ISwpfFxcYig/OnBlb3BsZXxuZWlnaGJvcnN8Zm9sa3N8aHVuZHJlZHMgb2YgXFx3KykgKD86d2hvICk/KD86Z2l2ZXxnaXZpbmd8c2VuZHxzZW5kaW5nfGNoaXAgaW58Y2hpcHBpbmcgaW4pICg/OnVzICk/XFwkPyg/OlxcZHsxLDJ9XFxiKD8hLCl8Zml2ZXx0ZW58dHdlbnR5KWBdLAogIFsnZm91bmRhdGlvbi1mdW5kZWQnLCAtMSwgYFxcYmZvdW5kYXRpb25zP1xcYig/ISByZXBhaXIpfFxcYmZhbWlseSBmdW5kcz9cXGJ8XFxicHJpdmF0ZSBwaGlsYW50aHJvcFxcdyt8XFxicGhpbGFudGhyb3BpYyBncmFudHM/XFxiYF0sCiAgWydnb3Zlcm5tZW50LWZ1bmRlZCcsIC0xLCBgXFxiKD86Z292ZXJubWVudHxmZWRlcmFsfHN0YXRlfGNvdW50eXxjaXR5fG11bmljaXBhbHxwdWJsaWMpKD86J3MpPyAoPzpoZWFsdGggfGhvdXNpbmcgfGh1bWFuIHNlcnZpY2VzIHxibG9jayApPyg/OmdyYW50cz98ZnVuZHM/fGZ1bmRpbmd8bW9uZXl8ZG9sbGFyc3xjb250cmFjdHM/fGFnZW5jaWVzfHJlaW1idXJzZW1lbnRzPylcXGJ8XFxiKD86Y29udHJhY3RzP3xncmFudHM/fHJlaW1idXJzZW1lbnRzPykgKD86d2l0aHxmcm9tKSAoPzp0aGUgKT8oPzpbXFx3Jy1dKyApezAsMn0oPzpjaXR5fGNvdW50eXxzdGF0ZXxkZXBhcnRtZW50fGZlZGVyYWwpXFxifFxcYig/OmRlcGFydG1lbnQgb2Z8Y2l0eSBvZnxjb3VudHkgb2Z8c3RhdGUgb2YpXFxifFxcYnRoZSAoPzpjaXR5fGNvdW50eXxzdGF0ZSlcXGIoPyEgKD86Y291bmNpbHx1bml2ZXJzaXR5fG11c2V1bXxjYXBpdG9sKSl8XFxiKD86ZmVkZXJhbHxzdGF0ZXxsb2NhbCkgZ292ZXJubWVudFxcYnxcXGJtZWRpY2FpZFxcYnxcXGJ0YXhwYXllclxcdypgXSwKICBbJ2NvcnBvcmF0ZS1mdW5kZWQnLCAtMSwgYFxcYmNvcnBvcmF0KD86ZXxpb25zPykoPzogKD86c3BvbnNvcnM/fHNwb25zb3JzaGlwcz98Z3JhbnRzP3xkb25vcnM/fGdpZnRzP3xkb25hdGlvbnM/fHBhcnRuZXJzP3xmdW5kaW5nfGNvbnRyaWJ1dGlvbnM/fHN1cHBvcnR8bW9uZXl8ZG9sbGFyc3x1bmRlcndyaXRpbmcpKT9cXGJ8XFxiYnVzaW5lc3MoPzplcyk/ICg/OnNwb25zb3JzP3xzcG9uc29yc2hpcHM/fGRvbmF0aW9ucz98cGFydG5lcnM/fHN1cHBvcnQpXFxifFxcYig/OmxvY2FsfGFyZWF8b3VyKSBidXNpbmVzc2VzXFxifFxcYmNvbXBhbnkgKD86c3BvbnNvcnM/fHNwb25zb3JzaGlwcz98ZG9uYXRpb25zPylcXGJ8XFxiXFx3Kyw/ICg/OmluY3xsbGN8Y29ycClcXGJ8XFxiXFx3KyAoPzpiYW5rfGVuZXJneXx1dGlsaXRpZXMpXFxiKD8hICg/OmFjY291bnR8YmlsbHxmb29kKSlgXQpdLm1hcCgoW2NvZGUsIHBvbCwgc3JjXSkgPT4gW2NvZGUsIHBvbCwgbmV3IFJlZ0V4cChzcmMsICdnJyldKTsKCmNvbnN0IFBBWVYgPSAvXGIoPzpwYXlzP3xwYWlkfGNvdmVycz98Y292ZXJlZHxrZWVwcz98a2VwdHxmdW5kcz98ZnVuZGVkfHN1c3RhaW5zP3xzdXBwb3J0cz98dW5kZXJ3cml0ZXM/fGJhbmtyb2xscz98cG93ZXJzP3xmdWVscz98YnV5cz98bWFrZXM/IHVwfG1hZGUgdXB8cHJvdmlkZXM/fHByb3ZpZGVkfGFjY291bnRzPyBmb3J8aXMgaG93fGFyZSBob3d8aXMgd2hhdHxhcmUgd2hhdHxpcyBtb3N0IG9mfGFyZSBtb3N0IG9mfGlzIHdoZXJlfGZvb3RzPylcYi87CmNvbnN0IE9VUlMgPSAvXGIoPzp1c3xvdXJ8d2V8ZXZlcnl0aGluZ3x0aGUgbGlnaHRzfHRoZSBkb29yc3x0aGUgcmVudHx0aGUgd29ya3x0aGlzIHdvcmt8YWxsIG9mIGl0fHRoZSB3aG9sZSB0aGluZ3xvcGVyYXRpb25zfCg/OnRoaXN8dGhlKSAoPzpvcmdhbml6YXRpb258Z3JvdXB8dW5pb258Y2VudGVyfGFzc29jaWF0aW9ufG9mZmljZXxoYWxsfG5ld3NsZXR0ZXJ8cHJvZ3JhbSkpXGIvOwpjb25zdCBQQVNTSVZFID0gL1xiKD86cGFpZCBmb3J8ZnVuZGVkfGNvdmVyZWR8ZmluYW5jZWR8YmFua3JvbGxlZHxzdXBwb3J0ZWR8c3VzdGFpbmVkfHVuZGVyd3JpdHRlbnxwb3dlcmVkfGZ1ZWxlZHxtYWRlIHBvc3NpYmxlKVxiW14uOyE/XXswLDMwfT9cYig/OmJ5fHRocm91Z2h8d2l0aHxvdXQgb2Z8ZnJvbSlcYi87CmNvbnN0IEZST00gPSAvXGIoPzptb25leXxmdW5kaW5nfGJ1ZGdldHxpbmNvbWV8cmV2ZW51ZXxkb2xsYXJzP3xjZW50c3xjYXNofHBlcmNlbnR8JXxtb3N0IG9mIGl0fGFsbCBvZiBpdHx3aGF0IHdlICg/OnNwZW5kfHJhaXNlfGhhdmUpfG9wZXJhdGluZyBmdW5kcylbXjshP117MCw2MH0/XGIoPzpjb21lcz98Y2FtZXxpc3xhcmUpICg/OmVudGlyZWx5IHxtb3N0bHkgfGxhcmdlbHkgfHN0cmFpZ2h0ICk/KD86ZnJvbXxvdXQgb2YpXGIvOwpjb25zdCBMSVZFID0gL1xiKD86d2V8dGhlIGdyb3VwfHRoZSB1bmlvbilcYlteLjshP117MCwzMH0/XGIoPzpydW58cnVuc3xsaXZlfGxpdmVzfG9wZXJhdGV8b3BlcmF0ZXN8c3Vydml2ZXxnZXQgYnl8cmVseXxyZWxpZXN8ZGVwZW5kfGRlcGVuZHN8Z2V0fGdldHN8cmVjZWl2ZXxyZWNlaXZlc3xyYWlzZXxyYWlzZXN8Y291bnQpICg/OltcdyQsXSsgKXswLDR9Pyg/Om9ufG9mZnxmcm9tfHRocm91Z2gpXGJ8XGIoPzpvdXJ8dGhlKSAoPzpsYXJnZXN0fG1haW58YmlnZ2VzdHxwcmltYXJ5fGNoaWVmfG9ubHkpICg/OmZ1bmRlcnxmdW5kaW5nIHNvdXJjZXxzb3VyY2Ugb2YgKD86ZnVuZGluZ3xpbmNvbWV8bW9uZXkpKXM/ICg/OmlzfGFyZSlcYnxcYndlKD86IGFyZXwncmUpICg/OmVudGlyZWx5IHxtb3N0bHkgKT8oPzpmdW5kZWR8cGFpZCBmb3IpXGIvOwpjb25zdCBSVU5TT04gPSAvKD86XGIoPzp3ZXxncm91cHx1bmlvbnx3b3JrfG9yZ2FuaXphdGlvbil8XltcdycgXXszLDQwfSkgKD86cnVucz98bGl2ZXM/KSBvbiAoPzpbXHckXSsgKXswLDN9JC87CmNvbnN0IFRIUk9VR0ggPSAvXGIoPzpmdW5kfHN1cHBvcnR8c3VzdGFpbnxwYXkgZm9yKXM/ICg/OnVzfHRoaXMgKD86dW5pb258Z3JvdXB8YXNzb2NpYXRpb258b3JnYW5pemF0aW9ufHdvcmspKVxiW14uOyE/XXswLDMwfVxiKD86dGhyb3VnaHx3aXRofG91dCBvZikgKD86dGhlaXIgfG91ciApPyQvOwpjb25zdCBGVU5ESEVBRCA9IC9cYig/OmhvdyAoPzp3ZSdyZXx3ZSBhcmV8d2UpICg/OmdldCApPyg/OmZ1bmRlZHxwYWlkKXx3aG8gKD86ZnVuZHN8cGF5cyl8d2hlcmUgKD86b3VyfHRoZSkgKD86bW9uZXl8ZnVuZGluZykgKD86Y29tZXN8aXMpIGZyb218b3VyIGZ1bmRpbmd8ZnVuZGluZyBzb3VyY2VzfGhvdyB3ZSBwYXkpXGIvaTsKY29uc3QgSFlQSEVOID0gW1snbWVtYmVyLWR1ZXMnLCAxLCAvXGIoPzptZW1iZXJ8ZHVlcylbLSBdKD86ZnVuZGVkfHBvd2VyZWR8c3VwcG9ydGVkfGZpbmFuY2VkfHN1c3RhaW5lZClcYi9dLCBbJ3NtYWxsLWRvbm9ycycsIDEsIC9cYig/OmRvbm9yfHBlb3BsZXxjb21tdW5pdHl8Z3Jhc3Nyb290cylbLSBdKD86ZnVuZGVkfHBvd2VyZWQpXGIvXSwgWydnb3Zlcm5tZW50LWZ1bmRlZCcsIC0xLCAvXGIoPzpnb3Zlcm5tZW50fHB1YmxpY2x5fGNvdW50eXxzdGF0ZXxjaXR5KVstIF1mdW5kZWRcYi9dLCBbJ2ZvdW5kYXRpb24tZnVuZGVkJywgLTEsIC9cYmZvdW5kYXRpb25bLSBdZnVuZGVkXGIvXV07Ci8vIFNvbWVvbmUgZWxzZSdzIG1vbmV5OiBoZWxwaW5nIG90aGVycyBnZXQgaXQsIHBheWluZyBhbm90aGVyIGJvZHksIGFza2luZyB0aGUgcmVhZGVyLCBwbGFucyB0byBkcm9wIGl0Lgpjb25zdCBFTFNFV0hFUkUgPSAvXGIoPzphcHBseVx3KiBmb3J8aGVscFx3KiBbXi47IT9dezAsMzB9Pyg/OmdldHxmaW5kfGFjY2Vzc3x3aXRoKXxwcmFpc2VzP3xncm91cHMgKD86dGhhdHx3aG8pfG9yZ2FuaVtzel1hdGlvbnMgKD86dGhhdHx3aG8pfG5vbnByb2ZpdHMgKD86dGhhdHx3aG8pfHlvdXIgKD86XCR8Z2lmdHxkb25hdGlvbnxkdWVzfHN1cHBvcnQpfGhlcnxoaXN8d2UgKD86Z2l2ZXxtYWtlfGF3YXJkKXM/ICg/Oltcdy1dKyApP2dyYW50cylcYnxeKD86cGxlYXNlICk/KD86ZG9uYXRlfGdpdmV8c3VwcG9ydHxqb2lufGJlY29tZXxtYWtlKVxifFxiZHVlcyAoPzp0b3x0aGVyZSlcYnxcYig/OnBheXxwYWlkfHBheXMpICg/Om91ciB8aXRzICk/ZHVlcyB0b1xifFxiKD86aG9wZXxwbGFufHdhbnR8YWltfG5lZWQpcz8gdG9cYnxcYig/OnVzZWQgdG98bm8gbG9uZ2VyfHN0b3BwZWQpXGIvOwpjb25zdCBPVEhFUlMgPSAvXGIoPzp0aGV5fHRoZWlyfG90aGVyICg/Omdyb3Vwc3xub25wcm9maXRzfG9yZ2FuaXphdGlvbnMpfHBhcnRuZXJzP3xncmFudGVlcz98dGhlICg/Om11c2V1bXxsaWJyYXJ5fHNjaG9vbHxob3NwaXRhbHxjb21wYW55fGFnZW5jeSkpXGIvOwoKZnVuY3Rpb24gcGxhaW4ocywgY3R4LCBwcmV2LCBhZGQpIHsKICBjb25zdCB0ID0gcy5ub3JtOwogIGNvbnN0IG5hbWUgPSBTdHJpbmcoY3R4Lm5hbWUgfHwgJycpLnRvTG93ZXJDYXNlKCk7CiAgY29uc3Qgb3duID0gL1xiKD86d2V8b3VyfHVzfHdlJ3JlfHdlJ3ZlfHRoZSB3b3JrfHRoaXMgKD86dW5pb258Z3JvdXB8YXNzb2NpYXRpb258b3JnYW5pemF0aW9uKSlcYi8udGVzdCh0KSB8fCAobmFtZSAmJiB0LmluY2x1ZGVzKG5hbWUpKTsKICBpZiAodC5sZW5ndGggPiA2MDAgfHwgTk9UTU9ORVkudGVzdCh0KSB8fCBFTFNFV0hFUkUudGVzdCh0KSB8fCAvXD9ccyokLy50ZXN0KHQpKSByZXR1cm47CiAgaWYgKCFvd24gJiYgc3ViamVjdChzLCBjdHgpID09PSAnb3RoZXInKSByZXR1cm47CiAgY29uc3QgaGVhZGVkID0gRlVOREhFQUQudGVzdChzLmhlYWRpbmcgfHwgJycpOwogIGNvbnN0IGVtaXQgPSAoY29kZSwgcG9sLCBzdGFydCwgZW5kLCBzdXJlKSA9PiB7CiAgICBpZiAoR1VBUkQudGVzdCh0LnNsaWNlKE1hdGgubWF4KDAsIHN0YXJ0IC0gOTApLCBlbmQpKSB8fCAvXlteLjshP117MCwyMH1cYig/OnNob3VsZHxtdXN0fG91Z2h0KVxiLy50ZXN0KHQuc2xpY2UoZW5kKSkgfHwgL1xiKD86aWZ8d2hldGhlcnx3b3VsZHxjb3VsZHxtaWdodHx3aWxsKVxiLy50ZXN0KHQuc2xpY2UoTWF0aC5tYXgoMCwgc3RhcnQgLSA0MCksIGVuZCkpKSByZXR1cm47CiAgICBpZiAoL1xiKD86bm90fG5vfG5ldmVyfHdpdGhvdXR8bm9yfHplcm98cmVmdXNcdyt8ZGVjbGluXHcrfHJlamVjdFx3Knx0dXJuKD86c3xlZCk/IGRvd24pXGJbXi47IT9dezAsNDB9JC8udGVzdCh0LnNsaWNlKE1hdGgubWF4KDAsIHN0YXJ0IC0gNjApLCBzdGFydCkpICYmCiAgICAgICAgIS9cYig/Om5vdHxubykgKD86Zm91bmRhdGlvbnM/fGdvdmVybm1lbnR8Y29ycG9yYXRcdyspW14uOyE/XSosLy50ZXN0KHQuc2xpY2UoMCwgc3RhcnQpKSkgcmV0dXJuOwogICAgYWRkKGNvZGUsIHBvbCwgc3VyZSB8fCBTVFJPTkcudGVzdCh0KSA/IDMgOiAyLCB0LnNsaWNlKHN0YXJ0LCBlbmQpKTsKICB9OwogIGZvciAoY29uc3QgW2NvZGUsIHBvbCwgcmVdIG9mIEhZUEhFTikgewogICAgY29uc3QgbSA9IHJlLmV4ZWModCk7CiAgICBpZiAobSAmJiAob3duIHx8IGhlYWRlZCB8fCBtLmluZGV4IDwgMykgJiYgIU9USEVSUy50ZXN0KHQuc2xpY2UoMCwgbS5pbmRleCkpKSBlbWl0KGNvZGUsIHBvbCwgbS5pbmRleCwgbS5pbmRleCArIG1bMF0ubGVuZ3RoLCB0cnVlKTsKICB9CiAgZm9yIChjb25zdCBbY29kZSwgcG9sLCByZV0gb2YgU1JDKSB7CiAgICByZS5sYXN0SW5kZXggPSAwOwogICAgZm9yIChsZXQgaywgbiA9IDA7IG4gPCA1ICYmIChrID0gcmUuZXhlYyh0KSk7IG4rKykgewogICAgICBjb25zdCBhID0gTWF0aC5tYXgoMCwgay5pbmRleCAtIDEwMCk7CiAgICAgIGNvbnN0IGJlZm9yZSA9IHQuc2xpY2UoYSwgay5pbmRleCk7CiAgICAgIGNvbnN0IGFmdGVyID0gdC5zbGljZShrLmluZGV4ICsga1swXS5sZW5ndGgsIGsuaW5kZXggKyBrWzBdLmxlbmd0aCArIDgwKS5zcGxpdCgvWzshP118XC4gLylbMF07CiAgICAgIGlmIChPVEhFUlMudGVzdChiZWZvcmUpICYmICEvXGIoPzp3ZXxvdXJ8dXMpXGIvLnRlc3QoYmVmb3JlKSkgY29udGludWU7CiAgICAgIGNvbnN0IHBheSA9IFBBWVYuZXhlYyhhZnRlcik7CiAgICAgIGNvbnN0IHRpZWQgPQogICAgICAgIChwYXkgJiYgT1VSUy50ZXN0KGFmdGVyLnNsaWNlKHBheS5pbmRleCkpKSB8fAogICAgICAgIChQQVNTSVZFLnRlc3QoYmVmb3JlKSAmJiAob3duIHx8IC9eKD86W1x3Jy1dKyApPyg/OnBhaWR8ZnVuZGVkfHN1cHBvcnRlZHxtYWRlKS8udGVzdCh0KSkpIHx8CiAgICAgICAgRlJPTS50ZXN0KGJlZm9yZSkgfHwgTElWRS50ZXN0KGJlZm9yZSkgfHwgaGVhZGVkIHx8IFJVTlNPTi50ZXN0KGJlZm9yZSkgfHwgVEhST1VHSC50ZXN0KGJlZm9yZSkgfHwKICAgICAgICAvLyAid2UgcGF5IGR1ZXMiLCAibWVtYmVycyBwYXkgJDUgYSBtb250aCI6IHRoZSBwYXllcnMgYXJlIHRoZSBncm91cAogICAgICAgIChjb2RlID09PSAnbWVtYmVyLWR1ZXMnICYmICgvXGIoPzpwYXlzP3xjaGlwcz8gaW58cHV0cz8gaW58a2lja3M/IGlufGNvbnRyaWJ1dGVzPylcYi8udGVzdChrWzBdKSB8fCAvXGIoPzptZW1iZXJzfHdlKVxiW14uOyE/XXswLDMwfVxicGF5XHcqXGJbXi47IT9dezAsMzB9JC8udGVzdChiZWZvcmUpKSk7CiAgICAgIGlmICghdGllZCkgY29udGludWU7CiAgICAgIGVtaXQoY29kZSwgcG9sLCBrLmluZGV4LCBrLmluZGV4ICsga1swXS5sZW5ndGgsIGZhbHNlKTsKICAgIH0KICB9CiAgLy8gIk5laWdoYm9ycyBnaXZlICQxMCBhIG1vbnRoLiBUaGF0IGlzIHdoYXQga2VlcHMgb3VyIGRvb3JzIG9wZW4uIgogIGNvbnN0IGJhY2sgPSAvXig/OnRoYXR8dGhpc3xpdHx0aG9zZXx0aGVzZSkoPzogbW9uZXl8IGFsb25lKT8oPzogaXN8J3MpPyAvLmV4ZWModCk7CiAgY29uc3QgcGF5ID0gYmFjayAmJiBQQVlWLmV4ZWModCk7CiAgaWYgKHByZXYgJiYgcGF5ICYmIE9VUlMudGVzdCh0LnNsaWNlKHBheS5pbmRleCkpICYmICFOT1RNT05FWS50ZXN0KHByZXYubm9ybSkgJiYgIUVMU0VXSEVSRS50ZXN0KHByZXYubm9ybSkgJiYgIUdVQVJELnRlc3QocHJldi5ub3JtKSAmJiAhL1xiKD86bm90fG5vfG5ldmVyKVxifFw/Ly50ZXN0KHByZXYubm9ybSkpIHsKICAgIGZvciAoY29uc3QgW2NvZGUsIHBvbCwgcmVdIG9mIFNSQykgewogICAgICByZS5sYXN0SW5kZXggPSAwOwogICAgICBjb25zdCBrID0gcmUuZXhlYyhwcmV2Lm5vcm0pOwogICAgICBpZiAoaykgYWRkKGNvZGUsIHBvbCwgMiwga1swXSwgbnVsbCwgcHJldik7CiAgICB9CiAgfQp9CgovLyBTaG9ydCBidWRnZXQgYW5kIGVuZG93bWVudCBsaW5lczogIkFubnVhbCBidWRnZXQ6ICQxLjJNIiwgIldlIHJ1biBvbiAkOTAsMDAwIGEgeWVhciIuCmZ1bmN0aW9uIGZpZ3VyZXMocywgY3R4LCBhZGQpIHsKICBjb25zdCB0ID0gcy5ub3JtOwogIGlmICh0Lmxlbmd0aCA+IDYwMCB8fCAhL1wkfGRvbGxhci8udGVzdCh0KSB8fCBHVUFSRC50ZXN0KHQpKSByZXR1cm47CiAgY29uc3QgYiA9IC8oPzpeKD86YW5udWFsIHxvcGVyYXRpbmcgKT9idWRnZXQgPyg/Ojp8LXxvZil8XGJ3ZSAoPzpydW58b3BlcmF0ZXxsaXZlfGdldCBieXxzdXJ2aXZlKSBvbiAoPzphYm91dCB8cm91Z2hseSB8anVzdCB8dW5kZXIgfGxlc3MgdGhhbiApPyg/PVwkKXxcYndlICg/OnNwZW50fHNwZW5kKSAoPzphYm91dCB8cm91Z2hseSB8anVzdCApPyg/PVwkW1xkLC5dK1teLjshP117MCwyMH0oPzphIHllYXJ8bGFzdCB5ZWFyfGluICg/OjE5fDIwKVxkXGQpKXxcYig/Om91ciAoPzp0b3RhbCApPyg/OmV4cGVuc2VzfHNwZW5kaW5nKSAoPzp3ZXJlfHdhc3xhcmV8aXMpfHRoZSB3aG9sZSAoPzpvcGVyYXRpb258dGhpbmd8b3JnYW5pemF0aW9uKSAoPzpjb3N0cz98cnVucyBvbikpICkvLmV4ZWModCk7CiAgaWYgKGIpIHsKICAgIGNvbnN0IGEgPSBhbW91bnRzKHQpLmZpbmQoKHgpID0+IHguc3RhcnQgPj0gYi5pbmRleCAmJiB4LnN0YXJ0IDw9IGIuaW5kZXggKyBiWzBdLmxlbmd0aCArIDI1KTsKICAgIGlmIChhICYmIGEudmFsdWUgPj0gMTAwMCAmJiAhL14gKD86YXxwZXIpICg/Om1vbnRofHdlZWt8ZmFtaWx5fHBlcnNvbikvLnRlc3QodC5zbGljZShhLmVuZCkpKSBhZGQoJ2J1ZGdldC1tZW50aW9uZWQnLCAxLCAxLCB0LnNsaWNlKGIuaW5kZXgsIGEuZW5kKSwgYS55ZWFyKTsKICB9CiAgY29uc3QgZSA9IC9cYmVuZG93bWVudCg/OiBmdW5kKT8oPzogKD86b2Z8aXN8bm93IHN0YW5kcyBhdHxzdGFuZHMgYXR8dG90YWxzfGhvbGRzfGlzIHdvcnRofHdvcnRoKXw6KSg/OiBhYm91dHwgcm91Z2hseXwgbmVhcmx5fCBtb3JlIHRoYW58IG92ZXIpPyBcJD8oW1xkLC5dKykgPyhtaWxsaW9ufGJpbGxpb258bVxiKS8uZXhlYyh0KTsKICBpZiAoZSAmJiAhL1xiKD86YnVpbGR8Z3Jvd3xnb2FsfGNhbXBhaWdufHRoZWlyKVxiLy50ZXN0KHQpKSB7CiAgICBjb25zdCB2ID0gTnVtYmVyKGVbMV0ucmVwbGFjZSgvLC9nLCAnJykpICogKGVbMl0gPT09ICdiaWxsaW9uJyA/IDFlOSA6IDFlNik7CiAgICBpZiAodiA+PSA1ZTYpIGFkZCgnbGFyZ2UtZW5kb3dtZW50JywgLTEsIHYgPj0gMWU3ID8gMyA6IDIsIGVbMF0pOwogIH0KfQoKZnVuY3Rpb24gZGV0ZWN0KHNlbnRlbmNlcywgY3R4KSB7CiAgY29uc3QgZnJhbWVzID0gY29tcGlsZShjdHgubmFtZSk7CiAgY29uc3Qgb3V0ID0gW107CiAgbGV0IGxhc3QgPSBudWxsOwogIGZvciAoY29uc3QgcyBvZiBzZW50ZW5jZXMpIHsKICAgIGNvbnN0IHByZXYgPSBsYXN0ICYmIGxhc3QuaGVhZGluZyA9PT0gcy5oZWFkaW5nICYmIGxhc3QudXJsID09PSBzLnVybCA/IGxhc3QgOiBudWxsOwogICAgbGFzdCA9IHM7CiAgICBpZiAoIUZVTkRIRUFELnRlc3Qocy5oZWFkaW5nIHx8ICcnKSAmJiAhL2R1ZXN8cGF5fHBhaWR8Y2hpcHxraWNrIGlufHB1dCBpbnxcJHxkb2xsYXJ8Y292ZXJ8a2VlcHxydW58bGl2ZXxiYWtlfHJhZmZsZXxoYXR8Y29udHJpYnV0fG1lZGljYWlkfGNvbnRyYWN0fHBoaWxhbnRocm9wfGNvcnBvcmF0fGJ1c2luZXNzfGZ1bmR8c3VwcG9ydHxzdXN0YWlufGZpbmFuY3x1bmRlcndyaXR8cG93ZXJ8cGFpZHxkdWVzfGRvbmF0fGRvbm9yfGNvbnRyaWJ1dHxnaWZ0fGdyYW50fHNwb25zb3J8YnVkZ2V0fGVuZG93bWVudHxpbmNvbWV8cmV2ZW51ZXxtb25leXx0aGFua3xncmF0ZWZ1bHxncmF0aXR1ZGV8cG9zc2libGV8cmVjZWl2ZXxnZXR8cmVsW2l5XXxkZXBlbmQvLnRlc3Qocy5ub3JtKSAmJgogICAgICAgICFMSVNUSEVBRC50ZXN0KChzLmhlYWRpbmcgfHwgJycpLnRyaW0oKSkpIGNvbnRpbnVlOwogICAgY29uc3QgZm91bmQgPSBuZXcgTWFwKCk7IC8vIG9uZSBzaWduYWwgcGVyIGNvZGUgcGVyIHNlbnRlbmNlLCBzdHJvbmdlc3Qgd2lucwogICAgY29uc3QgYWRkID0gKGNvZGUsIHBvbGFyaXR5LCBzdHJlbmd0aCwgbWF0Y2gsIHllYXIsIGF0ID0gcykgPT4gewogICAgICBpZiAoZm91bmQuaGFzKGNvZGUpICYmIGZvdW5kLmdldChjb2RlKS5zdHJlbmd0aCA+PSBzdHJlbmd0aCkgcmV0dXJuOwogICAgICBjb25zdCBzaWcgPSB7IGRpbTogJ2Z1bmQnLCBjb2RlLCBwb2xhcml0eSwgc3RyZW5ndGgsIGk6IGF0LmksIHF1b3RlOiBhdC50ZXh0LCBtYXRjaCwgbGFuZzogJ2VuJyB9OwogICAgICBpZiAoeWVhcikgc2lnLnllYXIgPSB5ZWFyOwogICAgICBmb3VuZC5zZXQoY29kZSwgc2lnKTsKICAgIH07CiAgICBzb3VyY2VzKHMsIGN0eCwgZnJhbWVzLCBhZGQpOwogICAgdGhhbmtlZChzLCBjdHgsIGFkZCk7CiAgICBlbmRvd21lbnQocywgY3R4LCBhZGQpOwogICAgYnVkZ2V0KHMsIGN0eCwgYWRkKTsKICAgIHBsYWluKHMsIGN0eCwgcHJldiwgYWRkKTsKICAgIGZpZ3VyZXMocywgY3R4LCBhZGQpOwogICAgb3V0LnB1c2goLi4uZm91bmQudmFsdWVzKCkpOwogIH0KICByZXR1cm4gb3V0Owp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgbmFtZTogJ3NvdXJjZXMnLCBkZXRlY3QgfTsKCn0sCidjb3JlL21vbmV5LmpzJzpmdW5jdGlvbihtb2R1bGUsZXhwb3J0cyxyZXF1aXJlKXsndXNlIHN0cmljdCc7Ci8vIEZpbmRzIGRvbGxhciBhbW91bnRzIGFuZCBndWVzc2VzIHdoYXQgZWFjaCBvbmUgaXMsIGZyb20gdGhlIHdvcmRzIHJpZ2h0IGJlc2lkZSBpdC4KCmNvbnN0IE5VTSA9ICcoPzpcXGR7MSwzfSg/OixcXGR7M30pezEsNX18XFxkezEsMTV9KSg/OlxcLlxcZHsxLDR9KT8nOwpjb25zdCBNQUcgPSAnKD86ID8oPzp0aG91c2FuZHxtaWxsaW9ufGJpbGxpb24pXFxifCg/Omt8bXxtbXxibnxiKVxcYiknOwovLyAiJCIgb3IgdGhlIHdvcmQgImRvbGxhcnMiIGlzIHJlcXVpcmVkLCBzbyBwaG9uZSBudW1iZXJzIGFuZCBwZXJjZW50YWdlcyBuZXZlciBtYXRjaApjb25zdCBPTkUgPSBgXFwkID8ke05VTX0ke01BR30/YDsKY29uc3QgUkFOR0UgPSBgKD86YmV0d2VlbiApPyR7T05FfSg/Oig/OiA/LSA/fCB0byB8IGFuZCApXFwkID8ke05VTX0ke01BR30/fCg/OiA/LSA/JHtOVU19KD8hXFxkfCB5ZWFycz9cXGIpfCg/OiB0byB8IGFuZCApJHtOVU19KD89ID8oPzp0aG91c2FuZHxtaWxsaW9ufGJpbGxpb24pXFxiKSkke01BR30/KT9gOwpjb25zdCBXT1JEWSA9IGBcXGIoPzpoYWxmIGF8YSBoYWxmfGEgcXVhcnRlcig/OiBvZiBhKT98YXxvbmUpICg/Om1pbGxpb258YmlsbGlvbikgZG9sbGFyc1xcYmA7CmNvbnN0IFBMQUlOID0gYCg/PCFbXFxkLiwkLV0pJHtOVU19KD86ID8oPzp0aG91c2FuZHxtaWxsaW9ufGJpbGxpb24pKT8gZG9sbGFyc1xcYmA7CmNvbnN0IEZJTkQgPSBuZXcgUmVnRXhwKGAke1JBTkdFfXwke1dPUkRZfXwke1BMQUlOfWAsICdnJyk7CmNvbnN0IFBBUlQgPSBuZXcgUmVnRXhwKGAoJHtOVU19KSgke01BR30pP2AsICdnJyk7CmNvbnN0IFNDQUxFID0geyB0aG91c2FuZDogMWUzLCBrOiAxZTMsIG1pbGxpb246IDFlNiwgbTogMWU2LCBtbTogMWU2LCBiaWxsaW9uOiAxZTksIGJuOiAxZTksIGI6IDFlOSB9OwoKZnVuY3Rpb24gdmFsdWVPZih0ZXh0KSB7CiAgaWYgKC9eKD86aGFsZiBhfGEgaGFsZikgLy50ZXN0KHRleHQpKSByZXR1cm4gL2JpbGxpb24vLnRlc3QodGV4dCkgPyA1ZTggOiA1ZTU7CiAgaWYgKC9eYSBxdWFydGVyLy50ZXN0KHRleHQpKSByZXR1cm4gL2JpbGxpb24vLnRlc3QodGV4dCkgPyAyNWU3IDogMjVlNDsKICBpZiAoL14oPzphfG9uZSkgLy50ZXN0KHRleHQpKSByZXR1cm4gL2JpbGxpb24vLnRlc3QodGV4dCkgPyAxZTkgOiAxZTY7CiAgY29uc3QgcGFydHMgPSBbLi4udGV4dC5tYXRjaEFsbChQQVJUKV0ubWFwKChtKSA9PiAoewogICAgbjogTnVtYmVyKG1bMV0ucmVwbGFjZSgvLC9nLCAnJykpLCBzOiBtWzJdID8gU0NBTEVbbVsyXS50cmltKCldIDogMCwKICB9KSk7CiAgLy8gIiQxMC0yMCBtaWxsaW9uIjogdGhlIHVuaXQgb24gdGhlIHRvcCBlbmQgY292ZXJzIHRoZSBib3R0b20gZW5kIHRvbwogIGNvbnN0IHRvcCA9IHBhcnRzW3BhcnRzLmxlbmd0aCAtIDFdLnMgfHwgMTsKICByZXR1cm4gTWF0aC5yb3VuZChNYXRoLm1heCguLi5wYXJ0cy5tYXAoKHApID0+IHAubiAqIChwLnMgfHwgKHAubiA8IDEwMDAgPyB0b3AgOiAxKSkpKSk7Cn0KCmNvbnN0IExJTksgPSAnKD86ICg/Om9mfGlzfHdhc3xhdHx0b3xhYm91dHxhcm91bmR8bmVhcmx5fGFsbW9zdHxvdmVyfHVuZGVyfGp1c3R8b25seXxyb3VnaGx5fGFwcHJveGltYXRlbHl8bm93fGN1cnJlbnRseXxsZXNzIHRoYW58bW9yZSB0aGFufHVwIHRvfGdyZXd8Z3Jvd258aGFzfGhhZHxmcm9tfGF8YW58dGhlfGZvciAoPzpmeSA/KT8oPzoxOXwyMClcXGRcXGQpKXswLDV9Oj8gPyc7CmNvbnN0IEFESiA9ICcoPzooPzphbm51YWx8b3BlcmF0aW5nfHRvdGFsfG9yZ2FuaXphdGlvbmFsfHllYXJseSkgKXswLDJ9JzsKCi8vIEFza3MgYW5kIGdvYWxzIGNvbWUgZmlyc3Q6IHRoZXkgbXVzdCBuZXZlciBwYXNzIGFzIGEgYnVkZ2V0CmNvbnN0IEFTS19CRUZPUkUgPSAvKD86XGIoPzpkb25hdGV8ZG9uYXRpbmd8Y2hpcCBpbnxwbGVkZ2V8Z2l2ZXxnaXZpbmd8Zm9yIGp1c3R8Zm9yIG9ubHl8Zm9yIGFzIGxpdHRsZSBhc3x5b3VyfGdvYWwoPzogaXN8IG9mKT98dG8gcmFpc2V8aGVscCg/OiB1cyk/IHJhaXNlfG5lZWQgdG98d2UgbmVlZHx0cnlpbmcgdG8gcmFpc2V8aG9wZSB0byByYWlzZSlcYilbXiRdezAsMzB9JC87CmNvbnN0IEFTS19BRlRFUiA9IC9eXCs/LD8gPyg/Oig/OmF8cGVyfGVhY2h8ZXZlcnkpICg/Om1vbnRofHdlZWt8ZGF5KSApPyg/OmNhbiB8d2lsbCB8Y291bGQgfHdvdWxkIHxtYXkgKT8oPzpidXlzP3xwcm92aWRlcz98ZmVlZHM/fGNvdmVycz98cGF5cz8gZm9yfGhlbHBzP3xzcG9uc29ycz98c3VwcG9ydHM/fHNlbmRzP3xnaXZlcz98a2VlcHM/fGZ1bmRzP3w9fGdvYWxcYikvOwpjb25zdCBQUklDRV9CRUZPUkUgPSAvKD86XGIoPzpyZW50cz98d2FnZXM/fHByaWNlW2RzXT98ZmVlcz98Y29zdHM/fHRpY2tldHM/fGR1ZXN8c2FsYXJ5fHBheXxlYXJuKD86c3xpbmcpP3xmaW5lcz98ZGVidClcYilbXiRdezAsMzB9JC87CmNvbnN0IFBSSUNFX0FGVEVSID0gL14gPyg/OmFuIGhvdXJ8cGVyIGhvdXJ8XC8gPyg/OmhyfGhvdXJ8bW98bW9udGgpfGEgdGlja2V0fHBlciAoPzpwZXJzb258dGlja2V0fGZhbWlseSl8aW4gKD86cmVudHxkdWVzfGZlZXN8ZGVidCl8bWluaW11bSB3YWdlKVxiLzsKLy8gU29tZW9uZSBlbHNlJ3MgYnVkZ2V0IGlzIG5vdCB0aGVpcnMKY29uc3QgUFVCTElDX0JVREdFVCA9IC9cYig/OmNpdHl8Y291bnR5fHN0YXRlfGZlZGVyYWx8c2Nob29sfHBvbGljZXxkaXN0cmljdHxtaWxpdGFyeSkoPzoncyk/ICg/OlthLXpdKyApP2J1ZGdldFxifFxiYnVkZ2V0IGN1dHM/XGJ8XGJjdXRzPyAoPzp0b3xmcm9tKSB0aGVcYi87Cgpjb25zdCBXT05fQkVGT1JFID0gLyg/OlxiKD86d29ufHJlY292ZXJlZHxyZWNvdXBlZHxjbGF3ZWQgYmFja3xiYWNrICg/OndhZ2VzfHBheSkoPzogb2YpP3xzZXR0bGVtZW50ICg/Om9mfHdvcnRoKSkpXGJbXiRdezAsMzB9JC87CmNvbnN0IFdPTl9BRlRFUiA9IC9eXCs/ICg/OmluICg/OmJhY2sgKD86d2FnZXN8cGF5fHJlbnQpfHN0b2xlbiB3YWdlc3x1bnBhaWQgd2FnZXN8cmVzdGl0dXRpb258c2V0dGxlbWVudHM/fHJlbGllZnxwdWJsaWMgKD86ZnVuZHN8ZnVuZGluZ3xpbnZlc3RtZW50KSl8c2V0dGxlbWVudHwoPzppbiBbYS16XSsgKT9mb3IgKD86b3VyfHRoZSkgKD86Y29tbXVuaXR5fG5laWdoYm9yaG9vZHxyZXNpZGVudHN8d29ya2Vyc3x0ZW5hbnRzKSlcYi87CmNvbnN0IFNFQ1VSRUQgPSAvXGIoPzpzZWN1cmVkfGRlbGl2ZXJlZHxicm91Z2h0KVxiW14kXXswLDMwfSQvOwpjb25zdCBHUkFOVF9CRUZPUkUgPSAvXGIoPzpncmFudHM/KD86IG9mfCB0b3RhbGluZ3wgd29ydGgpP3xhd2FyZGVkfHJlZ3JhbnRlZClcYlteJF17MCwyNX0kLzsKY29uc3QgR1JBTlRfQUZURVIgPSAvXlwrPyAoPzooPzppbiApPyg/OlthLXotXSsgKXswLDJ9KD86Z3JhbnRzP3xyZWdyYW50cz8pXGJ8dG8gKD86W2Etel0rICl7MCwyfWdyYW50ZWVzXGIpLzsKY29uc3QgQlVER0VUX0JFRk9SRSA9IG5ldyBSZWdFeHAoYFxcYig/OmJ1ZGdldCg/OmVkKT98KD86YW5udWFsfG9wZXJhdGluZykgZXhwZW5zZXMpJHtMSU5LfSRgKTsKY29uc3QgQlVER0VUX0FGVEVSID0gbmV3IFJlZ0V4cChgXlxcKz8oPzogfC0pPyg/OmluICk/JHtBREp9KD86YnVkZ2V0XFxifGV4cGVuc2VzXFxiKWApOwpjb25zdCBSRVZfQkVGT1JFID0gbmV3IFJlZ0V4cChgXFxiKD86cmV2ZW51ZXM/fGluY29tZSkke0xJTkt9JGApOwpjb25zdCBSRVZfQUZURVIgPSBuZXcgUmVnRXhwKGBeXFwrPyAoPzppbiApPyR7QURKfSg/OnJldmVudWVzP3xpbmNvbWUpXFxiYCk7CmNvbnN0IFJBSVNFRF9CRUZPUkUgPSAvXGIoPzpyYWlzZWR8cmFpc2luZ3xmdW5kcmFpc2VkKVxiKD8hICg/OnRoZXxvdXJ8dGhlaXIpIClbXiRdezAsMzB9JC87CmNvbnN0IFJBSVNFRF9BRlRFUiA9IC9eXCs/ICg/OndhcyB8aGFzIGJlZW4gKT8oPzpyYWlzZWR8aW4gZG9uYXRpb25zKVxiLzsKCmZ1bmN0aW9uIGtpbmRPZihiZWZvcmUsIGFmdGVyKSB7CiAgY29uc3QgYnVkZ2V0aXNoID0gQlVER0VUX0JFRk9SRS50ZXN0KGJlZm9yZSk7CiAgaWYgKEFTS19CRUZPUkUudGVzdChiZWZvcmUpIHx8ICghYnVkZ2V0aXNoICYmIEFTS19BRlRFUi50ZXN0KGFmdGVyKSkpIHJldHVybiAnb3RoZXInOwogIGlmIChQUklDRV9BRlRFUi50ZXN0KGFmdGVyKSkgcmV0dXJuICdvdGhlcic7CiAgaWYgKEdSQU5UX0FGVEVSLnRlc3QoYWZ0ZXIpIHx8IEdSQU5UX0JFRk9SRS50ZXN0KGJlZm9yZSkpIHJldHVybiAnZ3JhbnQnOwogIGlmIChXT05fQUZURVIudGVzdChhZnRlcikgfHwgV09OX0JFRk9SRS50ZXN0KGJlZm9yZSkpIHJldHVybiAnd29uJzsKICBpZiAoU0VDVVJFRC50ZXN0KGJlZm9yZSkpIHJldHVybiAnb3RoZXInOwogIGlmIChidWRnZXRpc2ggfHwgQlVER0VUX0FGVEVSLnRlc3QoYWZ0ZXIpKSB7CiAgICByZXR1cm4gUFVCTElDX0JVREdFVC50ZXN0KGJlZm9yZSArICckJyArIGFmdGVyKSA/ICdvdGhlcicgOiAnYnVkZ2V0JzsKICB9CiAgaWYgKFJFVl9CRUZPUkUudGVzdChiZWZvcmUpIHx8IFJFVl9BRlRFUi50ZXN0KGFmdGVyKSkgcmV0dXJuICdyZXZlbnVlJzsKICBpZiAoUFJJQ0VfQkVGT1JFLnRlc3QoYmVmb3JlKSkgcmV0dXJuICdvdGhlcic7CiAgaWYgKFJBSVNFRF9CRUZPUkUudGVzdChiZWZvcmUpIHx8IFJBSVNFRF9BRlRFUi50ZXN0KGFmdGVyKSkgcmV0dXJuICdyYWlzZWQnOwogIHJldHVybiAnb3RoZXInOwp9Cgpjb25zdCBZRUFSX0FGVEVSID0gL15bXiRcZF17MCw0MH0/KD86XGIoPzppbnxmb3J8ZHVyaW5nfGZ5fGZpc2NhbCB5ZWFyKSA/fFwoKSgoPzoxOXwyMClcZFxkKVxiLzsKLy8gInNpbmNlIDIwMTAiIG1hcmtzIGEgcnVubmluZyB0b3RhbCwgbm90IHRoZSB5ZWFyIG9mIHRoZSBhbW91bnQKY29uc3QgWUVBUl9CRUZPUkUgPSAvKD88IVxiKD86c2luY2V8Zm91bmRlZCBpbnxmcm9tKSApXGIoPzpmeSA/KT8oKD86MTl8MjApXGRcZClcYlteJFxkXXswLDMwfSQvOwoKZnVuY3Rpb24gYW1vdW50cyhub3JtKSB7CiAgY29uc3QgZm91bmQgPSBbLi4ubm9ybS5tYXRjaEFsbChGSU5EKV07CiAgcmV0dXJuIGZvdW5kLm1hcCgobSwgbikgPT4gewogICAgY29uc3Qgc3RhcnQgPSBtLmluZGV4OwogICAgY29uc3QgZW5kID0gc3RhcnQgKyBtWzBdLmxlbmd0aDsKICAgIGNvbnN0IHByZXZFbmQgPSBuID8gZm91bmRbbiAtIDFdLmluZGV4ICsgZm91bmRbbiAtIDFdWzBdLmxlbmd0aCA6IDA7CiAgICBjb25zdCBuZXh0U3RhcnQgPSBuICsgMSA8IGZvdW5kLmxlbmd0aCA/IGZvdW5kW24gKyAxXS5pbmRleCA6IG5vcm0ubGVuZ3RoOwogICAgLy8gU3RheSBpbnNpZGUgdGhpcyBjbGF1c2UgYW5kIGF3YXkgZnJvbSBuZWlnaGJvcmluZyBhbW91bnRzCiAgICBjb25zdCBiZWZvcmUgPSBub3JtLnNsaWNlKE1hdGgubWF4KHByZXZFbmQsIHN0YXJ0IC0gNzApLCBzdGFydCkuc3BsaXQoL1suIT87XSB8IGJ1dCAvKS5wb3AoKTsKICAgIGNvbnN0IGFmdGVyID0gbm9ybS5zbGljZShlbmQsIE1hdGgubWluKG5leHRTdGFydCwgZW5kICsgNzApKS5zcGxpdCgvWy4hPztdKD86IHwkKXwgYnV0IC8pWzBdOwogICAgY29uc3QgeSA9IGFmdGVyLm1hdGNoKFlFQVJfQUZURVIpIHx8IGJlZm9yZS5tYXRjaChZRUFSX0JFRk9SRSk7CiAgICByZXR1cm4geyB2YWx1ZTogdmFsdWVPZihtWzBdKSwgc3RhcnQsIGVuZCwga2luZDoga2luZE9mKGJlZm9yZSwgYWZ0ZXIpLCB5ZWFyOiB5ID8gTnVtYmVyKHlbMV0pIDogbnVsbCB9OwogIH0pOwp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgYW1vdW50cyB9OwoKfSwKJ2RldGVjdC9iYXJyaWVycy5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwovLyBTaWducyBhIGdyb3VwIGlzIGhhcmQgdG8gZnVuZCBvdGhlciB3YXlzLiBQcmVjaXNpb24gZmlyc3Q6IG1vc3QgcnVsZXMgbmVlZCAid2UvdXMvb3VyIiBvciB0aGUgZ3JvdXAncyBuYW1lLgpjb25zdCB7IHNjb3BlIH0gPSByZXF1aXJlKCdjb3JlL3Njb3BlLmpzJyk7CmNvbnN0IHsgc3ViamVjdCB9ID0gcmVxdWlyZSgnY29yZS9zdWJqZWN0LmpzJyk7Cgpjb25zdCBTUkMgPSAiKD86Y29ycG9yYXRlfGNvcnBvcmF0aW9ucz98Y29tcGFuKD86eXxpZXMpfGdvdmVybm1lbnR8ZmVkZXJhbHxzdGF0ZXxjaXR5fGNvdW50eXxwb2xpY2V8Zm91bmRhdGlvbnM/fGRldmVsb3BlcnM/fGxhbmRsb3Jkcz98Ym9zc2VzfGVtcGxveWVycz98cG9sbHV0ZXJzP3xiaWcgYnVzaW5lc3MoPzplcyk/fG9pbCAoPzpjb21wYW5pZXN8bW9uZXkpKSI7CmNvbnN0IE1PTkVZID0gJyg/Om1vbmV5fGZ1bmRpbmd8ZnVuZHN8Z3JhbnRzP3xkb25hdGlvbnM/fGRvbGxhcnN8Y29udHJpYnV0aW9ucz98c3BvbnNvcnNoaXBzP3xjaGVja3M/fGdpZnRzP3xjYXNoKVxcYic7CmNvbnN0IExJU1QgPSBgJHtTUkN9KD86KD86LD8gKD86b3J8YW5kfG5vcil8LCkgKD86ZnJvbSApPyg/OmFueSApPyR7U1JDfSl7MCwzfWA7Ci8vICJnb3Zlcm5tZW50IG1vbmV5IiwgIm1vbmV5IGZyb20gZGV2ZWxvcGVycyBhbmQgbGFuZGxvcmRzIiwgImEgZGltZSBmcm9tIHRoZSBjaXR5Igpjb25zdCBTT1VSQ0VTID0gYCg/Oig/OmFueXxhfG9uZXx0aGVpcikgKT8oPzooPzpzaW5nbGUgKT8oPzpkaW1lfGNlbnR8cGVubnl8ZG9sbGFyfG5pY2tlbCkgKD86b2YgfGZyb20gKSg/OnRoZSB8YW55ICk/JHtMSVNUfSg/OiAke01PTkVZfSk/fCR7TElTVH0gJHtNT05FWX0oPzogKD86b3J8YW5kfG5vcikgKD86JHtTUkN9ICk/JHtNT05FWX0pP3woPzoke01PTkVZfXxhbnl0aGluZ3xub3RoaW5nKSBmcm9tICg/OnRoZSB8YW55ICk/JHtMSVNUfSlgOwovLyB0cmFpbGluZyB3b3JkcyB0aGF0IHR1cm4gYSBmbGF0IHJlZnVzYWwgaW50byBhIHBhcnRpYWwgb3IgZGlmZmVyZW50IGNsYWltCmNvbnN0IE5PVF9GTEFUID0gJyg/ISAoPzpsaWdodGx5fGZvciBncmFudGVkfHVubGVzc3x3aXRob3V0fHRoYXR8d2hpY2h8d2l0aCB8aWZ8d2hlbnxvZnxmb3IgfGFsb25lfHRvICg/OnBheXxmdW5kKSkpJzsKY29uc3QgRlVOREVSUyA9ICcoPzpmdW5kZXJzP3xmb3VuZGF0aW9ucz98ZG9ub3JzfGdyYW50bWFrZXJzfHBoaWxhbnRocm9weXxncmFudCA/bWFrZXJzKSc7CmNvbnN0IFdPUksgPSAiKD86KD86dGhpc3xvdXIpICg/Oig/OmtpbmR8dHlwZXxzb3J0KSBvZiApPyg/Ondvcmt8b3JnYW5pemluZ3xjYW1wYWlnbnM/fGZpZ2h0KXx3b3JrIGxpa2UgKD86b3Vyc3x0aGlzKXx3aGF0IHdlIGRvfHVzXFxifGdyb3VwcyBsaWtlICg/Om91cnN8dXMpKSI7CmNvbnN0IEJBTksgPSAnKD88IVxcYig/OmZvb2R8bGFuZHxibG9vZHxkaWFwZXJ8c2VlZHx0b29sfHRpbWUpIClcXGIoPzpiYW5rcz98bGVuZGVycz98Y3JlZGl0IHVuaW9ucz8pJzsKY29uc3QgRlVORElORyA9ICcoPzpncmFudHM/fGZ1bmRpbmd8ZnVuZGVyfGRvbm9yfGNvbnRyYWN0fHNwb25zb3JzaGlwfHN1cHBvcnQpJzsKY29uc3QgQ1VUID0gJyg/OnB1bGxlZHxjdXR8d2l0aGRyYXdufGNhbmNlbGVkfGNhbmNlbGxlZHxyZXNjaW5kZWR8cmV2b2tlZHx5YW5rZWR8ZW5kZWR8dGFrZW4gYXdheXxmcm96ZW58ZHJvcHBlZHxub3QgcmVuZXdlZCknOwpjb25zdCBOID0gJyg/Oig/OmF8YW58b25lfHR3b3x0aHJlZXxmb3VyfGZpdmV8c2V2ZXJhbHxoYWxmfG1vc3R8YWxsfHNvbWV8dGhlfG91cnx0aGVpcnxpdHN8b2Z8YmlnZ2VzdHxsYXJnZXN0fG1ham9yfG1haW58b25seXxjaXR5fHN0YXRlfGZlZGVyYWx8Y291bnR5fGZvdW5kYXRpb258YW5udWFsKSApezAsNH0nOwoKY29uc3QgUlVMRVMgPSBbCiAgeyBjb2RlOiAncmVmdXNlcy1mdW5kaW5nJywgc3RyZW5ndGg6IDMsIG5lZWRzOiAnbmFtZScsIHJlczogWwogICAgYCg/OmRvIG5vdHxkb24ndHxkb2VzIG5vdHxkb2Vzbid0fHdpbGwgbm90fHdvbid0fG5ldmVyfHJlZnVzZXM/IHRvfGRlY2xpbmVzPyB0bykgKD86KD86ZXZlcnxhbmQgd2lsbCBub3QpICk/KD86dGFrZXxhY2NlcHR8c2Vla3xzb2xpY2l0fGFwcGx5IGZvcnxjaGFzZXx0b3VjaClzPyAke1NPVVJDRVN9JHtOT1RfRkxBVH1gLAogICAgYCg/OmhhdmV8aGFzKSBuZXZlciAoPzp0YWtlbnxhY2NlcHRlZHxzb3VnaHR8YXBwbGllZCBmb3J8dG91Y2hlZCkgJHtTT1VSQ0VTfSR7Tk9UX0ZMQVR9YCwKICAgIGAoPzp0YWtlfHRha2VzfGFjY2VwdHxhY2NlcHRzfHdhbnR8d2FudHMpICg/Om5vICR7U09VUkNFU318bm90aGluZyBmcm9tICg/OnRoZSB8YW55ICk/JHtMSVNUfSkke05PVF9GTEFUfWAsCiAgICBgXFxiKD86cmVmdXNlfHJlZnVzZXN8cmVmdXNlZHxyZWplY3R8cmVqZWN0c3xyZWplY3RlZHx0dXJucz8gZG93bnx0dXJuZWQgZG93bnxzYXlzPyBubyB0b3xzYWlkIG5vIHRvfGRlY2xpbmVzP3xkZWNsaW5lZHxzZW50IGJhY2t8cmV0dXJuZWQpICg/OmFsbCApPyR7U09VUkNFU30ke05PVF9GTEFUfWAsCiAgICBgXFxib3VyICg/OmJ5bGF3c3xydWxlc3xwb2xpY3l8bWVtYmVycykgKD86Zm9yYmlkfGZvcmJpZHN8YmFufGJhbnN8YmFyfGJhcnN8cnVsZSBvdXR8cnVsZXMgb3V0KSAoPzphbGwgfHVzIGZyb20gdGFraW5nICk/JHtTT1VSQ0VTfSR7Tk9UX0ZMQVR9YCwKICAgIGBcXGIke1NPVVJDRVN9ICg/OmlzfGFyZSkgKD86bm90IGFjY2VwdGVkfG5ldmVyIGFjY2VwdGVkfHJlZnVzZWR8dHVybmVkIGRvd24pKD86ICg/OmJ5IHVzfGhlcmUpKT9cXGJgLAogIF0gfSwKICB7IGNvZGU6ICdyZWZ1c2VzLWZ1bmRpbmcnLCBzdHJlbmd0aDogMiwgcmVzOiBbCiAgICAvLyBoZWFkbGluZSBmb3JtOiB0aGUgd2hvbGUgc2VudGVuY2UgaXMgdGhlIHJlZnVzYWwKICAgIGBebm8gJHtMSVNUfSAke01PTkVZfSg/PVsuIV0/JHxbLC5dIG5vIHwsIGV2ZXJcXGIpYCwKICBdIH0sCiAgeyBjb2RlOiAnbG9zdC1mdW5kaW5nJywgc3RyZW5ndGg6IDIsIG5lZWRzOiAnd2UnLCByZXM6IFsKICAgIGBcXGIoPzpmdW5kZXJ8Zm91bmRhdGlvbnxkb25vcnxncmFudG1ha2VyfGNpdHl8Y291bnR5fHN0YXRlKVxcYig/OiBbYS16LV0rKT8gKD86cHVsbGVkfGN1dHx3aXRoZHJld3xjYW5jZWxlZHxjYW5jZWxsZWR8cmVzY2luZGVkfHJldm9rZWR8eWFua2VkfGVuZGVkfGZyb3plfGRyb3BwZWQpICg/Oig/Oml0c3x0aGVpcnx0aGUpICg/OmdyYW50fGZ1bmRpbmd8c3VwcG9ydHxjb250cmFjdCl8b3VyICR7RlVORElOR30pXFxiKD8hICg/OmZyb218dG98Zm9yKSAoPyF1c1xcYnxvdXJcXGIpKWAsCiAgICBgXFxiKD86cHVsbGVkfGN1dHx3aXRoZHJld3xjYW5jZWxlZHxjYW5jZWxsZWR8cmVzY2luZGVkfHJldm9rZWR8eWFua2VkfGZyb3plKSBvdXIgKD86Z3JhbnR8Z3JhbnRzfGZ1bmRpbmd8Y29udHJhY3QpXFxiYCwKICAgIGBcXGJ3ZSAoPzpoYXZlIHx0aGVuIHxhbHNvICk/bG9zdCAke059JHtGVU5ESU5HfVxcYig/ISAoPzpmb3J8dG8pICg/IXVzXFxifG91clxcYikpYCwKICAgIGBcXGIoPzpvdXIgJHtOfSR7RlVORElOR318KD86b2Z8aGFsZikgb3VyICR7Tn0ke0ZVTkRJTkd9KSAoPzp3YXN8d2VyZXxnb3R8aGFzIGJlZW58aGF2ZSBiZWVuKSAke0NVVH1cXGJgLAogICAgYFxcYmNvc3QgdXMgJHtOfSg/OmdyYW50cz98ZnVuZGluZ3xmdW5kZXJ8ZG9ub3J8Y29udHJhY3QpXFxiYCwKICAgIGBcXGJvdXIgJHtOfSg/OmZ1bmRlcnxkb25vcikgKD86d2Fsa2VkIGF3YXl8ZHJvcHBlZCB1c3xxdWl0IG9uIHVzfHN0b3BwZWQgZnVuZGluZyB1c3xjdXQgdXMgb2ZmKVxcYmAsCiAgICBgXFxiKD86ZnVuZGVycz98Zm91bmRhdGlvbnM/fGRvbm9ycz8pICg/OmRyb3BwZWQgdXN8Y3V0IHVzIG9mZnxzdG9wcGVkIGZ1bmRpbmcgdXN8d2Fsa2VkIGF3YXkgZnJvbSB1cylcXGJgLAogICAgYFxcYig/Omxvc3R8bG9zaW5nKSAke059KD86Z3JhbnRzP3xmdW5kaW5nfGZ1bmRlcnxkb25vcnxjb250cmFjdCkgKD86YWZ0ZXJ8d2hlbnxiZWNhdXNlKSAoPzp3ZXxvdXIpXFxiYCwKICBdIH0sCiAgeyBjb2RlOiAnY29udHJvdmVyc2lhbC10by1mdW5kZXJzJywgc3RyZW5ndGg6IDIsIHJlczogWwogICAgYFxcYiR7RlVOREVSU30gKD86KD86b2Z0ZW58dXN1YWxseXxzdGlsbHxtb3N0bHkpICk/KD86d29uJ3R8d2lsbCBub3R8ZG9uJ3R8ZG8gbm90fHJlZnVzZSB0b3xhcmUgdW53aWxsaW5nIHRvfGFyZSBhZnJhaWQgdG98YXJlIHNjYXJlZCB0b3xhcmUgcmVsdWN0YW50IHRvfHJhcmVseXxzZWxkb218bmV2ZXJ8c2h5IGF3YXkgZnJvbXxzdGVlciBjbGVhciBvZnx3YW50IG5vdGhpbmcgdG8gZG8gd2l0aCkgKD86KD86d2FudCB0byB8bGlrZSB0byApPyg/OmZ1bmQoPzppbmcpP3xzdXBwb3J0KD86aW5nKT98dG91Y2goPzppbmcpP3xiYWNrKD86aW5nKT98cGF5KD86aW5nKT8gZm9yKSApPyR7V09SS31gLAogICAgYFxcYig/OmZld3xub3xub3QgbWFueSkgJHtGVU5ERVJTfSAoPzp3aWxsfHdhbnQgdG98YXJlIHdpbGxpbmcgdG98ZGFyZSB0b3x3b3VsZCkgKD86ZnVuZHxzdXBwb3J0fHRvdWNofGJhY2t8cGF5IGZvcikgJHtXT1JLfWAsCiAgICBgXFxiKD86b3VyICg/Ondvcmt8b3JnYW5pemluZ3xjYW1wYWlnbnM/KXx0aGlzIHdvcmt8d2UpXFxiW14uIT9dezAsMzB9XFxidG9vICg/OmNvbnRyb3ZlcnNpYWx8cG9saXRpY2FsfHJhZGljYWx8cmlza3l8Ym9sZHxob3QpICg/OmZvcnx0byBnZXQpICg/Oig/Om1hbnl8bW9zdHx0cmFkaXRpb25hbHxiaWcpICk/KD86JHtGVU5ERVJTfXxncmFudHMpYCwKICAgIGBcXGIke0ZVTkRFUlN9ICg/OmNhbGx8Y29uc2lkZXJ8c2VlfHNheSkgKD86dXN8b3VyIHdvcmt8dGhpcyB3b3JrfG91ciBvcmdhbml6aW5nKSAoPzppcyApP3RvbyAoPzpjb250cm92ZXJzaWFsfHBvbGl0aWNhbHxyYWRpY2FsfHJpc2t5fGJvbGR8aG90KWAsCiAgXSB9LAogIHsgY29kZTogJ25vLXBhaWQtc3RhZmYnLCBzdHJlbmd0aDogMywgbmVlZHM6ICd3ZScsIHJlczogWwogICAgYFxcYmFsbFstIF12b2x1bnRlZXJcXGIoPyEgKD86Ym9hcmR8Y29tbWl0dGVlfGZpcmV8Y3Jld3xldmVudHxkYXl8c2hpZnQpKWAsCiAgICBgXFxiKD86ZW50aXJlbHl8Y29tcGxldGVseXwxMDAlfGZ1bGx5fHB1cmVseSkgdm9sdW50ZWVyKD86Wy0gXSg/OnJ1bnxsZWR8cG93ZXJlZCkpP1xcYig/ISAoPzpib2FyZHxjb21taXR0ZWV8cHJvZ3JhbXxldmVudCkpYCwKICAgIGBcXGIoPzp3ZSBhcmV8d2UncmUpICg/OmEgKT92b2x1bnRlZXJbLSBdKD86cnVufHBvd2VyZWQpXFxiYCwKICAgIGBcXGIoPzpydW58c3RhZmZlZHxwb3dlcmVkfGxlZCkgKD86ZW50aXJlbHl8b25seXxzb2xlbHl8Y29tcGxldGVseXwxMDAlKSBieSAoPzp1bnBhaWQgKT92b2x1bnRlZXJzXFxiYCwKICAgIGBcXGIoPzp3ZSBoYXZlfHdlJ3ZlIGdvdHx3aXRofHRoZXJlICg/OmlzfGFyZSkpICg/Om5vfHplcm8pICg/OnBhaWQgKT8oPzpzdGFmZnxlbXBsb3llZXMpXFxiKD8hICg/Om9ufGF0fGlufGZvcnxhdmFpbGFibGV8dGltZSlcXGIpYCwKICAgIGBcXGIoPzpub3x6ZXJvKSBwYWlkICg/OnN0YWZmfGVtcGxveWVlc3xwb3NpdGlvbnMpXFxiYCwKICAgIGBcXGIoPzp3ZSBoYXZlfHdlJ3ZlKSBuZXZlciAoPzpoYWR8aGlyZWQpICg/OmFueSApPyg/OnBhaWQgKT8oPzpzdGFmZnxlbXBsb3llZXMpXFxiYCwKICAgIGBcXGIoPzpub25lIG9mIHVzfG5vYm9keSg/OiBoZXJlKT98bm8gb25lKD86IGhlcmUpP3xub3Qgb25lIG9mIHVzfG5vIG1lbWJlcikgKD86KD86aXN8YXJlfGdldHM/fGhhcyBldmVyIGJlZW4pIHBhaWRcXGIoPyEgdG8pfCg/OmRyYXdzP3x0YWtlcz98ZWFybnM/fGdldHM/KSAoPzphIHxhbnkgKT8oPzpzYWxhcnl8cGF5Y2hlY2t8d2FnZXxwYXlcXGIpKWAsCiAgICBgXFxibm90ICg/OmEgc2luZ2xlfG9uZSkgKD86cGF5Y2hlY2t8c2FsYXJ5fHBhaWQgKD86c3RhZmZlcnxlbXBsb3llZXxwZXJzb258cG9zaXRpb24pKVxcYmAsCiAgICBgXFxiKD86YWxsIG9mIHVzfGV2ZXJ5b25lIGhlcmV8ZXZlcnkgb25lIG9mIHVzfHdlIGFsbHxlYWNoIG9mIHVzKSAoPzphcmUgdm9sdW50ZWVyc3xpcyBhIHZvbHVudGVlcnx2b2x1bnRlZXJzP1xcYig/ISB0byl8d29ya3M/ICg/OmZvciBmcmVlfHVucGFpZHx3aXRob3V0IHBheSkpYCwKICAgIGBcXGJ3ZSBhcmUgYWxsICg/OnVucGFpZCApP3ZvbHVudGVlcnNcXGJgLAogIF0gfSwKICB7IGNvZGU6ICdmaXNjYWxseS1zcG9uc29yZWQnLCBzdHJlbmd0aDogMywgcmVzOiBbCiAgICBgXFxiKD86aXN8YXJlfHdlJ3JlfGFzKSBhIGZpc2NhbGx5Wy0gXXNwb25zb3JlZCAoPzpwcm9qZWN0fHByb2dyYW18aW5pdGlhdGl2ZSkgb2ZcXGJgLAogICAgYFxcYig/OndlIGFyZXx3ZSdyZXxpc3xhcmUpIGZpc2NhbGx5IHNwb25zb3JlZCAoPzpieXx0aHJvdWdoKVxcYmAsCiAgICBgXig/OmEgKT9maXNjYWxseVstIF1zcG9uc29yZWQgKD86KD86cHJvamVjdHxwcm9ncmFtfGluaXRpYXRpdmUpIG9mfGJ5KVxcYmAsCiAgICBgXFxib3VyIGZpc2NhbCAoPzpzcG9uc29yfGFnZW50KVxcYmAsCiAgICBgXFxiKD86aXN8c2VydmVzIGFzfGFjdHMgYXMpICg/Om91cnx0aGUpIGZpc2NhbCAoPzpzcG9uc29yfGFnZW50KSAoPzpmb3J8b2YpICg/OnVzfG91cilcXGJgLAogICAgYF5maXNjYWwgc3BvbnNvcig/OnNoaXApPyg/OiBpcyk/KD86IHByb3ZpZGVkKT8oPzo6fCBieXwgdGhyb3VnaClgLAogICAgYFxcYig/OndlfG91cikgW14uIT9dezAsNjB9XFxidGhyb3VnaCAoPzp0aGUgKT9maXNjYWwgc3BvbnNvcnNoaXAgKD86b2Z8ZnJvbXxieSlcXGJgLAogIF0gfSwKICB7IGNvZGU6ICdiYW5rLXJlZnVzZWQnLCBzdHJlbmd0aDogMywgbmVlZHM6ICd3ZScsIHJlczogWwogICAgYCR7QkFOS30gKD86YWxsICk/KD86dHVybmVkICg/OnVzfG91ciAoPzpjby1vcHxjb29wfGdyb3VwfGFwcGxpY2F0aW9ufGxvYW4oPzogcmVxdWVzdCk/KSkgZG93bnx0dXJuZWQgZG93biBvdXIgKD86bG9hbnxhcHBsaWNhdGlvbnxyZXF1ZXN0KXxyZWplY3RlZCAoPzp1c1xcYnxvdXIgKD86bG9hbnxhcHBsaWNhdGlvbikpfHJlZnVzZWQgKD86dXNcXGJ8b3VyICg/OmxvYW58YXBwbGljYXRpb24pfHRvICg/OmxlbmQgdG8gdXN8Z2l2ZSB1cyBhIGxvYW58ZmluYW5jZSAoPzp1c3xvdXIpfG9wZW4gKD86dXMgKT9hbiBhY2NvdW50KSl8c2FpZCBubyB0byAoPzp1c1xcYnxvdXIpfCg/OndvdWxkIG5vdHx3b3VsZG4ndHx3aWxsIG5vdHx3b24ndCkgKD86bGVuZCB0byB1c3xmaW5hbmNlICg/OnVzfG91cil8Z2l2ZSB1cyBhIGxvYW58dG91Y2ggdXN8bG9hbiB1cyl8Y2xvc2VkIG91ciBhY2NvdW50cz98ZGVuaWVkICg/OnVzfG91ciAoPzpsb2FufGFwcGxpY2F0aW9uKSkpYCwKICAgIGBcXGJubyAke0JBTkt9ICg/OndvdWxkfHdpbGwpICg/OmxlbmQgdG8gdXN8ZmluYW5jZSAoPzp1c3xvdXIpfGdpdmUgdXMgYSBsb2FufHRvdWNoIHVzfGxvYW4gdXN8bGVuZCB1cylgLAogICAgYFxcYig/OndlIHdlcmV8d2UgZ290fG91ciAoPzpsb2FufGFwcGxpY2F0aW9uKSB3YXMpICg/OnR1cm5lZCBkb3dufHJlamVjdGVkfGRlbmllZHxyZWZ1c2VkKSg/OiAoPzphICk/KD86bG9hbnxjcmVkaXQpKT8gYnkgKD86KD86dGhlfGF8c2V2ZXJhbHxldmVyeXxtdWx0aXBsZXxsb2NhbHx0cmFkaXRpb25hbHx0aHJlZXx0d298Zm91cnxmaXZlKSApezAsMn0ke0JBTkt9XFxiYCwKICAgIGBcXGIoPzphZnRlcnx3aGVuKSAoPzooPzp0aGV8ZXZlcnl8dHdvfHRocmVlfGZvdXJ8Zml2ZXxzZXZlcmFsfGxvY2FsKSApezAsMn0ke0JBTkt9ICg/OnNhaWQgbm98dHVybmVkIHVzIGRvd24pXFxiYCwKICAgIGBcXGJ3ZSAoPzpjb3VsZCBub3R8Y291bGRuJ3QpIGdldCAoPzphICk/KD86YmFuayBsb2FufGxvYW4gZnJvbSAoPzphfGFueSkgYmFuaylcXGJgLAogIF0gfSwKXS5tYXAociA9PiAoeyAuLi5yLCByZXM6IHIucmVzLm1hcChzID0+IG5ldyBSZWdFeHAocykpIH0pKTsKCi8vIHNvbWVvbmUgZWxzZSdzIHNpdHVhdGlvbiwgZXZlbiB3aGVuICJ3ZSIgYWxzbyBhcHBlYXJzCmNvbnN0IE9USEVSUyA9IC9cYig/Om91ciBwYXJ0bmVycz98cGFydG5lciAoPzpncm91cHxvcmdhbml6YXRpb24pfGdyYW50ZWVzP3xzY2hvb2wgZGlzdHJpY3R8Y2xpZW50cz8pXGJ8XGJzY2hvb2xzPyc/ICQvOwpjb25zdCBQQVNUID0gL1xiKD86dXNlZCB0b3xiZWdhbiBhc3xzdGFydGVkIGFzfHN0YXJ0ZWQgb3V0fHdhc3x3ZXJlfHVudGlsKVxiW14uIT8sO117MCwzMH0kLzsKY29uc3QgTkVHQVRFRCA9IC8oPzpcYig/Om5vdHxuZXZlcnxubyBsb25nZXJ8Y2Fubm90KXxuJ3QpKD86ICg/IW9ubHlcYilbYS16LV0rKXswLDJ9ICQvOwpjb25zdCBGVU5EX0hFQUQgPSAvXGIoPzpob3cgd2UoPzoncmV8IGFyZSk/ICg/OmZ1bmRlZHxwYWlkIGZvcil8aG93IHdlIHBheXxvdXIgZnVuZGluZ3xvdXIgbW9uZXl8d2hvIGZ1bmRzIHVzfHdoZXJlICg/Om91cnx0aGUpIG1vbmV5KVxiLzsKCmZ1bmN0aW9uIGlzU2VsZih0LCBuYW1lLCBoZWFkKSB7CiAgcmV0dXJuIC9cYig/OndlfHdlJ3JlfHdlJ3ZlfHVzfG91cnxwYXljaGVjayBoZXJlfHBhaWQgaGVyZSlcYi8udGVzdCh0KSB8fCAobmFtZS5sZW5ndGggPiAyICYmIHQuaW5jbHVkZXMobmFtZSkpIHx8IEZVTkRfSEVBRC50ZXN0KGhlYWQpOwp9CgpmdW5jdGlvbiBhbGxvd2VkKHJ1bGUsIHQsIG0sIG5hbWUsIGhlYWQsIHByZXYpIHsKICBjb25zdCBzdGFydCA9IG0uaW5kZXgsIGVuZCA9IHN0YXJ0ICsgbVswXS5sZW5ndGg7CiAgY29uc3QgYmVmb3JlID0gdC5zbGljZShNYXRoLm1heCgwLCBzdGFydCAtIDYwKSwgc3RhcnQpOwogIGNvbnN0IGNsYXVzZSA9IGJlZm9yZS5zcGxpdCgvWzs6XXxcYmJ1dFxiLykucG9wKCk7CiAgaWYgKE9USEVSUy50ZXN0KGNsYXVzZSkpIHJldHVybiBmYWxzZTsKICBpZiAocnVsZS5uZWVkcyA9PT0gJ3dlJyAmJiAhaXNTZWxmKHQsIG5hbWUsIGhlYWQpKSByZXR1cm4gZmFsc2U7CiAgaWYgKHJ1bGUubmVlZHMgPT09ICduYW1lJykgewogICAgLy8gdGhlIHJlZnVzZXIgbXVzdCBiZSB0aGlzIGdyb3VwCiAgICBjb25zdCBsZWFkID0gdC5zbGljZShNYXRoLm1heCgwLCBzdGFydCAtIDkwKSwgZW5kKTsKICAgIGNvbnN0IHdobyA9IGlzU2VsZihsZWFkLCBuYW1lLCBoZWFkKSB8fCAoL14oPzphbmQgKT8oPzp3ZXxpdClcYi8udGVzdChwcmV2KSAmJiAvXig/OmFuZCApPyg/Om5ldmVyfHdvbid0fHJlZnVzZSkvLnRlc3QodCkpOwogICAgaWYgKCF3aG8gfHwgL1xiKD86dGhleXxoZXxzaGV8d2hvKVxiW14sXSokLy50ZXN0KGJlZm9yZSkpIHJldHVybiBmYWxzZTsKICB9CiAgaWYgKC9cYig/Om5vdCB0cnVlfG15dGh8ZG9lcyB0aGlzIG1lYW58dXNlZCB0b3x3aXNofGFmZm9yZCB0bylcYi8udGVzdChjbGF1c2UpKSByZXR1cm4gZmFsc2U7CiAgaWYgKE5FR0FURUQudGVzdChiZWZvcmUpKSByZXR1cm4gZmFsc2U7CiAgaWYgKHJ1bGUuY29kZSA9PT0gJ25vLXBhaWQtc3RhZmYnKSB7CiAgICBpZiAoUEFTVC50ZXN0KGJlZm9yZSkgfHwgL15bXi4hP117MCwzMH1cYig/OnVudGlsfGJhY2sgdGhlbnxhdCBmaXJzdClcYi8udGVzdCh0LnNsaWNlKGVuZCkpKSByZXR1cm4gZmFsc2U7CiAgICAvLyBzb21lb25lIG9uIHBheXJvbGwgZWxzZXdoZXJlIGluIHRoZSBzZW50ZW5jZQogICAgaWYgKC9cYig/OmFuZHxwbHVzfHdpdGh8YmVzaWRlcykgKD86YSB8b25lIHx0d28gfHRocmVlIHxvdXIgKT8oPzpwYWlkIHxwYXJ0Wy0gXXRpbWUgfGZ1bGxbLSBddGltZSApPyg/OmRpcmVjdG9yfGNvb3JkaW5hdG9yfG9yZ2FuaXplcnM/fHN0YWZmICg/Om9mfG1lbWJlcikpXGIvLnRlc3QodCkpIHJldHVybiBmYWxzZTsKICB9CiAgaWYgKHJ1bGUuY29kZSA9PT0gJ2Zpc2NhbGx5LXNwb25zb3JlZCcgJiYgL1xiKD86bm90fG5vIGxvbmdlcnxmb3JtZXJseXx3YXMpXGJbXi4hP117MCwyMH0kLy50ZXN0KGJlZm9yZSkpIHJldHVybiBmYWxzZTsKICBjb25zdCBzID0gc2NvcGUodCwgc3RhcnQsIGVuZCk7CiAgaWYgKHMuYXNrZWQpIHJldHVybiBmYWxzZTsKICAvLyAibm8gYmFuayB3b3VsZCBsZW5kIHRvIHVzIiBpcyBhIHJlcG9ydCwgbm90IGEgd2hhdC1pZgogIGlmICgvXGIoPzp3b3VsZHx3b3VsZG4ndClcYi8udGVzdChtWzBdKSkgcmV0dXJuICEvXGIoPzppZnxtaWdodHxpbWFnaW5lKVxiLy50ZXN0KGJlZm9yZSk7CiAgcmV0dXJuICFzLmh5cG90aGV0aWNhbDsKfQoKLy8gIlRoZW4gdGhleSBwdWxsZWQgdGhlIGdyYW50LiIgb25seSBjb3VudHMgd2hlbiB0aGUgc2VudGVuY2UgYmVmb3JlIGlzIGFib3V0IHRoaXMgZ3JvdXAKY29uc3QgRk9MTE9XID0gL14oPzp0aGVuIHxzbyB8YW5kIHxzb29uICk/KD86dGhleXx0aGUgKD86ZnVuZGVyfGZvdW5kYXRpb258ZG9ub3J8Y2l0eXxjb3VudHkpfGl0KSAoPzp0aGVuICk/KD86cHVsbGVkfGN1dHx3aXRoZHJld3xjYW5jZWxlZHxjYW5jZWxsZWR8cmVzY2luZGVkfHlhbmtlZCkgKD86dGhlfG91cnxpdHN8dGhlaXIpICg/OmdyYW50fGZ1bmRpbmd8Y29udHJhY3QpXGIvOwoKZnVuY3Rpb24gZGV0ZWN0KHNlbnRlbmNlcywgY3R4KSB7CiAgY29uc3QgbmFtZSA9IFN0cmluZygoY3R4ICYmIGN0eC5uYW1lKSB8fCAnJykudG9Mb3dlckNhc2UoKTsKICBjb25zdCBvdXQgPSBbXTsKICBsZXQgbGFzdCA9IG51bGw7CiAgZm9yIChjb25zdCBzIG9mIHNlbnRlbmNlcykgewogICAgY29uc3QgdCA9IHMubm9ybTsKICAgIGNvbnN0IGhlYWQgPSBTdHJpbmcocy5oZWFkaW5nIHx8ICcnKS50b0xvd2VyQ2FzZSgpLnJlcGxhY2UoL1x1MjAxOS9nLCAiJyIpOwogICAgY29uc3QgbmVhciA9IGxhc3QgJiYgbGFzdC51cmwgPT09IHMudXJsICYmIChsYXN0LmJsb2NrID09PSBzLmJsb2NrIHx8IGxhc3QuaGVhZGluZyA9PT0gcy5oZWFkaW5nKTsKICAgIGNvbnN0IHByZXYgPSBuZWFyID8gbGFzdC5ub3JtIDogJyc7CiAgICBsYXN0ID0gczsKICAgIGlmICgvXD9ccyokLy50ZXN0KHQpIHx8IC9eKD86aWZ8aW1hZ2luZXxzdXBwb3NlKVxiLy50ZXN0KHQpKSBjb250aW51ZTsKICAgIGNvbnN0IGFkZCA9IChydWxlLCBtYXRjaCkgPT4gewogICAgICBpZiAoIW91dC5zb21lKG8gPT4gby5pID09PSBzLmkgJiYgby5jb2RlID09PSBydWxlLmNvZGUpKSB7CiAgICAgICAgb3V0LnB1c2goeyBkaW06ICdmdW5kJywgY29kZTogcnVsZS5jb2RlLCBwb2xhcml0eTogMSwgc3RyZW5ndGg6IHJ1bGUuc3RyZW5ndGgsIGk6IHMuaSwgcXVvdGU6IHMudGV4dCwgbWF0Y2ggfSk7CiAgICAgIH0KICAgIH07CiAgICBjb25zdCBmID0gRk9MTE9XLmV4ZWModCk7CiAgICBpZiAoZiAmJiAvXGIoPzp3ZXxvdXIpXGIvLnRlc3QocHJldikgJiYgIS9cYnNjaG9vbHM/XGJ8XGJwYXJ0bmVyLy50ZXN0KHByZXYpKSBhZGQoeyBjb2RlOiAnbG9zdC1mdW5kaW5nJywgc3RyZW5ndGg6IDIgfSwgZlswXSk7CiAgICBsZXQgd2hvOwogICAgZm9yIChjb25zdCBydWxlIG9mIFJVTEVTKSB7CiAgICAgIGZvciAoY29uc3QgcmUgb2YgcnVsZS5yZXMpIHsKICAgICAgICBjb25zdCBtID0gcmUuZXhlYyh0KTsKICAgICAgICBpZiAoIW0gfHwgIWFsbG93ZWQocnVsZSwgdCwgbSwgbmFtZSwgaGVhZCwgcHJldikpIGNvbnRpbnVlOwogICAgICAgIC8vIHN1YmplY3QoKSByZWFkcyAiYSBmdW5kZXIiIGFzIGFub3RoZXIgYWN0b3IsIGJ1dCBoZXJlIHRoZSBsb3NzIG9yIHJlZnVzYWwgaXMgc3RpbGwgb3VycwogICAgICAgIGlmICh3aG8gPT09IHVuZGVmaW5lZCkgd2hvID0gc3ViamVjdCh7IC4uLnMsIHRleHQ6IFN0cmluZyhzLnRleHQpLnJlcGxhY2UoL1xiKD86ZnVuZGVyfHNwb25zb3IpKHM/KVxiL2dpLCAnb25lJDEnKS5yZXBsYWNlKC9cYmdyb3VwcyBsaWtlIChvdXJzfHVzKVxiL2dpLCAnJDEnKSB9LCBjdHgpOwogICAgICAgIGNvbnN0IG9wZW5lciA9IHJ1bGUuY29kZSA9PT0gJ2Zpc2NhbGx5LXNwb25zb3JlZCcgJiYgbS5pbmRleCA9PT0gMDsKICAgICAgICBpZiAod2hvID09PSAnb3RoZXInICYmICFvcGVuZXIpIGNvbnRpbnVlOwogICAgICAgIGFkZChydWxlLCBtWzBdKTsKICAgICAgICBicmVhazsKICAgICAgfQogICAgfQogIH0KICByZXR1cm4gb3V0Owp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgbmFtZTogJ2JhcnJpZXJzJywgZGV0ZWN0IH07Cgp9LAonZGV0ZWN0L3NwYW5pc2guanMnOmZ1bmN0aW9uKG1vZHVsZSxleHBvcnRzLHJlcXVpcmUpeyd1c2Ugc3RyaWN0JzsKLy8gU3BhbmlzaC1vbmx5IHJ1bGVzLiBzY29wZS5qcyBhbmQgc3ViamVjdC5qcyByZWFkIEVuZ2xpc2gsIHNvIGJvdGggY2hlY2tzIGFyZSBkb25lIGhlcmUuCgpjb25zdCBQRU9QTEUgPSAnKD86dHJhYmFqYWRvcig/OmVzfGFzfGEpP3xqb3JuYWxlcltvYV1zfGlucXVpbGluW29hXXN8aW5taWdyYW50ZXN8bWlncmFudGVzfGNhbXBlc2luW29hXXN8ZmFtaWxpW2FlXXN8dmVjaW5bb2Fdc3xyZXNpZGVudGVzfG11amVyZXN8am92ZW5lc3xwYWRyZXN8bWFkcmVzfGVtcGxlYWRbb2FdcyBkZWwgaG9nYXJ8dHJhYmFqYWRvcmFzIGRlbCBob2dhcnxjb211bmlkYWQoPzplcyk/fHBlcnNvbmFzIGFmZWN0YWRhc3xkb21lc3RpY2FzfGxhdmFwbGF0b3N8cmVwYXJ0aWRvcmVzfHZlbmRlZG9yW2FlXXMpJzsKLy8gTmFycm93ZXI6IHBlb3BsZSB3aG8gY2FuIGJlIHNhaWQgdG8gbGl2ZSB0aGUgcHJvYmxlbS4KY29uc3QgQUZGRUNURUQgPSAnKD86dHJhYmFqYWRvcig/OmVzfGFzKXxqb3JuYWxlcltvYV1zfGlucXVpbGluW29hXXN8aW5taWdyYW50ZXN8bWlncmFudGVzfGNhbXBlc2luW29hXXN8bXVqZXJlcyBpbm1pZ3JhbnRlc3xkb21lc3RpY2FzfHZlbmRlZG9yW2FlXXN8cmVwYXJ0aWRvcmVzfHBlcnNvbmFzICg/OmRpcmVjdGFtZW50ZSApP2FmZWN0YWRhc3xxdWllbmVzICg/OnZpdmVufHN1ZnJlbnx2aXZpbW9zfHN1ZnJpbW9zKSknOwpjb25zdCBBUlQgPSAnKD86KD86YXxkZSkgKT8oPzooPzpsb3N8bGFzfGxhfG51ZXN0cm9zfG51ZXN0cmFzfG51ZXN0cmF8c3VzfG1hcykgKT8nOwpjb25zdCBNRU1CRVJTID0gJyg/Om1pZW1icm9zfHNvY2lbb2Fdc3xpbnRlZ3JhbnRlc3xhZmlsaWFkW29hXXMpJzsKY29uc3QgV0hPID0gJyg/Oig/Omxvc3xsYXN8bnVlc3Ryb3N8bnVlc3RyYXMpICcgKyBNRU1CRVJTICsgJ3xsYSBtZW1icmVzaWF8bGEgYXNhbWJsZWEoPzogZGUgJyArIE1FTUJFUlMgKyAnKT8pJzsKY29uc3QgV09OID0gJyg/OmxvZ3JhbW9zfGxvZ3JvfGxvZ3JhbW9zIHF1ZXxnYW5hbW9zfGdhbm98Y29uc2VndWltb3N8Y29uc2lndWlvfCg/OmhlbW9zfGhhfGhhbikgKD86bG9ncmFkb3xnYW5hZG98Y29uc2VndWlkbykpJzsKY29uc3QgQSA9ICcoPzpsYXx1bmF8ZWx8dW58bGFzfGxvc3xudWVzdHJhfG51ZXN0cm8pJzsKY29uc3QgTkVXID0gJyg/Oig/Om51ZXZhfG51ZXZvfHByaW1lcmF8cHJpbWVyfGhpc3RvcmljYXxoaXN0b3JpY28pICk/JzsKY29uc3QgTEFXID0gJyg/OmxleXxvcmRlbmFuemF8bGVnaXNsYWNpb258cHJveWVjdG8gZGUgbGV5fG1vcmF0b3JpYSknOwpjb25zdCBQQUNUID0gJyg/OmNvbnRyYXRvfGNvbnZlbmlvfGFjdWVyZG8pICg/OmNvbGVjdGl2b3xzaW5kaWNhbHxkZSB0cmFiYWpvfGxhYm9yYWwpJzsKY29uc3QgR09WID0gJyg/Oig/OmVsfGxhKSApPyg/OmNvbmNlam8oPzogbXVuaWNpcGFsKT98Y2FiaWxkb3xheXVudGFtaWVudG98bGVnaXNsYXR1cmF8Y2l1ZGFkfGNvbmRhZG98ZXN0YWRvfGdvYmVybmFkb3JbYV0/fGFsY2FsZGUoPzpzYSk/fGp1bnRhIGVzY29sYXIpJzsKY29uc3QgT1VSUyA9ICcoPzppbXB1bHNhbW9zfGVzY3JpYmltb3N8cmVkYWN0YW1vc3xleGlnaW1vc3xwcm9wdXNpbW9zfGRlZmVuZGltb3N8cGVsZWFtb3MpJzsKY29uc3QgQk9TUyA9ICcoPzpqdW50YSg/OiBkaXJlY3RpdmEpP3xtZXNhIGRpcmVjdGl2YXxkaXJlY3RpdmF8Y29uc2Vqbyg/OiBkaXJlY3Rpdm8pP3xsaWRlcmVzfGxpZGVyYXpnb3xwcmVzaWRlbnRlcz98cHJlc2lkZW50YXxjb21pdGUoPzogZGlyZWN0aXZvfCBlamVjdXRpdm8pP3xjb29yZGluYWRvcig/OmVzfGEpPyknOwpjb25zdCBMRUQgPSAnKD86ZGlyaWdpZHxsaWRlcmFkfGVuY2FiZXphZHxnb2Jlcm5hZHxhZG1pbmlzdHJhZHxtYW5lamFkKVtvYV1zPyAoPzp5ICg/OmRpcmlnaWR8bGlkZXJhZClbb2Fdcz8gKT9wb3IgKD86eSBwYXJhICk/JzsKY29uc3QgRlVOREVSUyA9ICcoPzpnb2JpZXJub3xjb3Jwb3JhY2lvbmVzfGVtcHJlc2FzfGZ1bmRhY2lvbmVzfHBvbGljaWF8YmFuY29zfGRlc2Fycm9sbGFkb3Jlc3xwYXJ0aWRvc3xwYXRyb25lc3xjYXNlcm9zKSc7CmNvbnN0IE1PTkVZID0gJyg/OmRpbmVyb3xmb25kb3N8ZG9uYWNpb25lc3xmaW5hbmNpYW1pZW50b3xzdWJ2ZW5jaW9uZXN8dW4gKD86c29sbyApPyg/OmNlbnRhdm98cGVzb3xkb2xhcikpJzsKCmNvbnN0IHJlID0gKHMpID0+IG5ldyBSZWdFeHAoJ1xcYig/OicgKyBzICsgJykoPyFbYS16MC05XSknKTsKLy8gInNlbGYiIHJ1bGVzIHVzZSB0aGlyZCBwZXJzb24gdmVyYnMsIHNvIHRoZSBjbGF1c2UgbXVzdCBuYW1lIHRoaXMgZ3JvdXAgb3IgaXRzIHBlb3BsZS4KY29uc3QgcnVsZSA9IChkaW0sIGNvZGUsIHN0cmVuZ3RoLCBwYXR0ZXJucywgb3B0ID0ge30pID0+CiAgKHsgZGltLCBjb2RlLCBzdHJlbmd0aCwgcG9sYXJpdHk6IDEsIC4uLm9wdCwgcmVzOiBwYXR0ZXJucy5tYXAocmUpIH0pOwoKY29uc3QgUlVMRVMgPSBbCiAgcnVsZSgncm9vdCcsICdvcmdhbml6aW5nJywgMywgWwogICAgJyg/Om9yZ2FuaXphbW9zfG9yZ2FuaXphbmRvfHNlIGRlZGljYSBhIG9yZ2FuaXphcnxub3MgZGVkaWNhbW9zIGEgb3JnYW5pemFyfHRyYWJhamFtb3MgKD86cGFyYSApP29yZ2FuaXphcnwoPzptaXNpb258dHJhYmFqbykgZXMgb3JnYW5pemFyfHF1ZSBvcmdhbml6YSkgJyArIEFSVCArIFBFT1BMRSwKICAgICcoPzpub3Mgb3JnYW5pemFtb3N8KD86KD86bG9zfGxhcykgKT8nICsgUEVPUExFICsgJyAoPzpub3Mgb3JnYW5pemFtb3N8c2Ugb3JnYW5pemFuKSkgKD86cGFyYXxjb21vfHBvcnx5KSAoPzpsdWNoYXJ8ZXhpZ2lyfGRlZmVuZGVyfGNhbWJpYXJ8Z2FuYXJ8ZnJlbmFyfHBhcmFyfCcgKyBQRU9QTEUgKyAnKScsCiAgICAnKD86Zm9ybWFtb3N8Y3JlYW1vc3xsZXZhbnRhbW9zKSBjb21pdGVzICg/OmRlICcgKyBQRU9QTEUgKyAnfGVuICg/OmNhZGEgKT8oPzplZGlmaWNpb3xiYXJyaW98dGFsbGVyKXM/KScsCiAgICAndG9jYW1vcyBwdWVydGFzICg/OnBhcmF8eSkgKD86b3JnYW5pemFyfHN1bWFyKSddKSwKICBydWxlKCdyb290JywgJ29yZ2FuaXppbmcnLCAzLCBbJ29yZ2FuaXphICcgKyBBUlQgKyBQRU9QTEVdLCB7IHNlbGY6IHRydWUgfSksCiAgcnVsZSgncm9vdCcsICdvcmdhbml6aW5nJywgMiwgWycoPzpzb21vcyApPyg/OnVuYSApP29yZ2FuaXphY2lvbiAoPzpjb211bml0YXJpYSApP2RlIGJhc2UnLCAnb3JnYW5pemFjaW9uIGRlICcgKyBBRkZFQ1RFRCArICcgZGUgYmFzZSddKSwKICBydWxlKCdyb290JywgJ3dpbi1sYXcnLCAzLCBbCiAgICAnKD86bG9ncmFtb3N8Z2FuYW1vc3xjb25zZWd1aW1vc3xoZW1vcyAoPzpsb2dyYWRvfGdhbmFkb3xjb25zZWd1aWRvKSkoPzogYXByb2JhcnwgcXVlIHNlIGFwcm9iYXJhfCBxdWUgc2UgYXByb2Jhc2V8IGxhIGFwcm9iYWNpb24gZGUpPyAnICsgQSArICcgJyArIE5FVyArIExBVywKICAgICdhcHJvYig/Om98YXJvbikgJyArIEEgKyAnICcgKyBORVcgKyBMQVcgKyAnW14uIT9dezAsNjB9IHF1ZSAnICsgT1VSUywKICAgICcoPzpoaWNpbW9zfG9ibGlnYW1vcyBhIFteLiE/LF17MCwzMH0gYSkgYXByb2JhciAnICsgQSArICcgJyArIE5FVyArIExBVywKICAgIExBVyArICcgW14uIT8sXXswLDQwfXF1ZSAnICsgT1VSUyArICcgKD86eWEgKT8oPzplcyBsZXl8ZnVlIGFwcm9iYWRhfHNlIGFwcm9ibyknLAogICAgJ2NvbiBudWVzdHJhICg/OnByZXNpb258Y2FtcGFuYXxsdWNoYSksPyAnICsgR09WICsgJyBhcHJvYm8gJyArIEEgKyAnICcgKyBORVcgKyBMQVddKSwKICBydWxlKCdyb290JywgJ3dpbi1sYXcnLCAzLCBbV09OICsgJyg/OiBhcHJvYmFyfCBsYSBhcHJvYmFjaW9uIGRlKT8gJyArIEEgKyAnICcgKyBORVcgKyBMQVddLCB7IHNlbGY6IHRydWUgfSksCiAgcnVsZSgncm9vdCcsICd3aW4tbGF3JywgMiwgWycoPzonICsgTEFXICsgJ1teLiE/XXswLDYwfSAoPzphcHJvYmFkW29hXXxwcm9tdWxnYWRbb2FdKXwoPzphcHJvYmFtb3N8c2UgYXByb2JvKSAnICsgQSArICcgJyArIE5FVyArIExBVyArICcpJ10sIHsgaGVhZGluZzogJ3dpbnMnIH0pLAogIHJ1bGUoJ3Jvb3QnLCAnd2luLWNvbnRyYWN0JywgMywgWwogICAgJyg/OmxvZ3JhbW9zfGdhbmFtb3N8Y29uc2VndWltb3N8ZmlybWFtb3N8aGVtb3MgKD86bG9ncmFkb3xnYW5hZG98Y29uc2VndWlkb3xmaXJtYWRvKSkgJyArIEEgKyAnICcgKyBORVcgKyBQQUNULAogICAgJyg/OmdhbmFtb3N8bG9ncmFtb3N8aGVtb3MgZ2FuYWRvKSAoPzp1bnxudWVzdHJvKSAnICsgTkVXICsgJ2NvbnRyYXRvKD8hICg/OmRlfHBhcmF8Y29uKVxcYiknXSksCiAgcnVsZSgncm9vdCcsICd3aW4tY29udHJhY3QnLCAzLCBbJyg/Omdhbm98bG9ncm98Y29uc2lndWlvfGZpcm1vfGZpcm1hcm9ufGdhbmFyb24pICcgKyBBICsgJyAnICsgTkVXICsgUEFDVF0sIHsgc2VsZjogdHJ1ZSB9KSwKICBydWxlKCdyb290JywgJ3dpbi1jb250cmFjdCcsIDIsIFsnKD86cHJpbWVyIHxudWV2byApPycgKyBQQUNUICsgJyAoPzpmaXJtYWRvfGdhbmFkb3xyYXRpZmljYWRvKSddLCB7IGhlYWRpbmc6ICd3aW5zJyB9KSwKICBydWxlKCdyb290JywgJ3dpbi1jYW1wYWlnbicsIDIsIFsKICAgICcoPzpkZXR1dmltb3N8ZnJlbmFtb3N8cGFyYW1vc3xibG9xdWVhbW9zfHR1bWJhbW9zfGRlcnJvdGFtb3N8bG9ncmFtb3MgKD86ZGV0ZW5lcnxmcmVuYXJ8cGFyYXIpKSAoPzplbHxsYXxsb3N8bGFzfHVufHVuYSkgKD86W2Etel0rICk/KD86ZGVzYWxvam9zP3xkZXNhaHVjaW9zP3xkZXBvcnRhY2lvbig/OmVzKT98cmVkYWRhfHByb3llY3RvfHBsYW50YXxjaWVycmV8YWx6YXxhdW1lbnRvIGRlICg/OmxhICk/cmVudGF8ZGVtb2xpY2lvbiknLAogICAgJyg/Om9ibGlnYW1vc3xmb3J6YW1vcykgKD86YSApPyg/OmxhIGNpdWRhZHxlbCBjb25kYWRvfGVsIGVzdGFkb3xsYSBlbXByZXNhfGVsIGR1ZW5vfGVsIGNhc2Vyb3xlbCBwYXRyb24pIGEgW2Etel0rJywKICAgICcoPzpyZWN1cGVyYW1vc3xnYW5hbW9zKSBbXi4hP117MCwzMH0oPzpzYWxhcmlvcyByb2JhZG9zfHN1ZWxkb3Mgcm9iYWRvcyknXSksCiAgcnVsZSgncm9vdCcsICd3aW4tY2FtcGFpZ24nLCAyLCBbJyg/OmFsdG8gYXxzZSBkZXR1dm98c2UgZnJlbm8pICg/OmVsfGxhfGxvc3xsYXMpICg/OmRlc2Fsb2pvcz98ZGVwb3J0YWNpb258Y2llcnJlfGFsemEpJ10sIHsgaGVhZGluZzogJ3dpbnMnIH0pLAogIHJ1bGUoJ3Jvb3QnLCAnYWN0aXZlLWNhbXBhaWduJywgMiwgWwogICAgJyg/OmVzdGFtb3N8c2VndWltb3MpICg/Omx1Y2hhbmRvICg/OnBvcnxwYXJhfGNvbnRyYSl8cGVsZWFuZG8gKD86cG9yfHBhcmF8Y29udHJhKXxleGlnaWVuZG98b3JnYW5pemFuZG8gdW5hIGNhbXBhbmF8ZW4gKD86Y2FtcGFuYXxsYSBsdWNoYSkgKD86cG9yfHBhcmF8Y29udHJhKSknLAogICAgJyg/OmhveXxhaG9yYXxhY3R1YWxtZW50ZSkgKD86bHVjaGFtb3N8cGVsZWFtb3N8ZXhpZ2ltb3MpJywKICAgICcoPzpudWVzdHJhfGxhKSBjYW1wYW5hICg/OmFjdHVhbCApPyg/OnBvcnxwYXJhfGNvbnRyYXxleGlnZSkoPyEgKD86cmVjYXVkYXJ8Zm9uZG9zfGRvbmFjaW9uZXMpKScsCiAgICAnbnVlc3RyYSBjYW1wYW5hIGFjdHVhbCddKSwKICBydWxlKCdyb290JywgJ2RpcmVjdC1zZXJ2aWNlJywgMiwgWwogICAgJyg/Om9mcmVjZW1vc3xicmluZGFtb3N8cHJvcG9yY2lvbmFtb3N8cHJvdmVlbW9zfGRhbW9zfGRpc3RyaWJ1aW1vc3xyZXBhcnRpbW9zfGVudHJlZ2Ftb3N8c2Vydmltb3N8KD86b2ZyZWNlfGJyaW5kYXxyZXBhcnRlfGRpc3RyaWJ1eWV8ZW50cmVnYSkpICg/OlthLXpdKyApezAsM30/KD86Y29taWRhcz98YWxpbWVudG9zfGRlc3BlbnNhc3xyb3BhfHV0aWxlcyBlc2NvbGFyZXN8Y2xhc2VzfGFsYmVyZ3VlfHJlZnVnaW98cGFuYWxlc3xjb25zdWx0YXMoPzogbWVkaWNhcyk/fHNlcnZpY2lvcyg/OiAoPzpsZWdhbGVzfGRlIHNhbHVkfGRpcmVjdG9zfHNvY2lhbGVzKSk/fGFzaXN0ZW5jaWF8YXl1ZGEgKD86bGVnYWx8ZGUgZW1lcmdlbmNpYSkpJywKICAgICcoPzpiYW5jbyBkZSAoPzpjb21pZGF8YWxpbWVudG9zKXxjb21lZG9yIGNvbXVuaXRhcmlvfGNsaW5pY2EgZ3JhdHVpdGEpICg/OmFicmV8YWJpZXJ0b3xjYWRhfGxvcyknXSwgeyBwb2xhcml0eTogLTEgfSksCiAgcnVsZSgnbGVhZCcsICdsZWQtYnktYWZmZWN0ZWQnLCAzLCBbCiAgICBMRUQgKyAnKD86KD86bG9zfGxhcykgKT8oPzpwcm9waVtvYV1zICk/JyArIEFGRkVDVEVELAogICAgJyg/OmFxdWkgfGVuIFthLXpdKyApPyg/Oig/Omxvc3xsYXMpICk/KD86cHJvcGlbb2FdcyApPycgKyBBRkZFQ1RFRCArICcgKD86ZGlyaWdlbnxsaWRlcmFufG1hbmRhbnxkZWNpZGVufGRpcmlnaW1vc3xsaWRlcmFtb3N8bWFuZGFtb3MpICg/OmxhIG9yZ2FuaXphY2lvbnxlbCBjZW50cm98ZWwgZ3J1cG98dG9kb3xudWVzdHJvIHRyYWJham98ZWwgcnVtYm98Y2FkYSBjYW1wYW5hKScsCiAgICAnKD86c29tb3MgKT8oPzp1bmEgb3JnYW5pemFjaW9uIHx1biBncnVwbyB8dW5hIHJlZCApP2RlICg/OnkgcGFyYSApPycgKyBBRkZFQ1RFRCArICcsICg/OmRpcmlnaWRbb2FdfGxpZGVyYWRbb2FdKSBwb3IgKD86ZWxsW29hXXN8bm9zb3RyW29hXXMpJ10pLAogIHJ1bGUoJ2xlYWQnLCAnbWVtYmVyLWxlZCcsIDMsIFsKICAgIExFRCArICcoPzooPzpzdXN8bnVlc3Ryb3N8bnVlc3RyYXN8bG9zfGxhcykgKT8oPzpwcm9waVtvYV1zICk/JyArIE1FTUJFUlMsCiAgICBXSE8gKyAnICg/OmRpcmlnZW4/fGxpZGVyYW4/fG1hbmRhbj98dG9tYW4/ICg/Omxhc3x0b2RhcyBsYXMpIGRlY2lzaW9uZXN8ZGVjaWRlbj8gKD86dG9kb3xlbCBydW1ib3xsYXMgcHJpb3JpZGFkZXN8cXVlIGNhbXBhbmFzKSknLAogICAgJyg/OmFxdWkgKT8oPzptYW5kYW58ZGVjaWRlbnxkaXJpZ2VuKSAoPzpsb3N8bGFzKSAnICsgTUVNQkVSU10pLAogIHJ1bGUoJ2xlYWQnLCAnbGVhZGVycy1lbGVjdGVkJywgMywgWwogICAgQk9TUyArICcgKD86KD86ZXN8c29ufGVzdGF8ZnVlfHNlKSApPyg/OmRlbW9jcmF0aWNhbWVudGUgKT8oPzplbGVnaWRbb2Fdcz98ZWxlY3Rbb2Fdcz98ZWxpZ2V8ZWxpZ2VuKSAoPzpkZW1vY3JhdGljYW1lbnRlIHxjYWRhIFthLXpdKyApPyg/OnBvcnxlbikgJyArIEFSVCArICcoPzonICsgTUVNQkVSUyArICd8bWVtYnJlc2lhfGFzYW1ibGVhKScsCiAgICBXSE8gKyAnICg/OmVsaWdlbj98ZXNjb2dlbj98ZWxpZ2ltb3N8ZXNjb2dlbW9zKSAoPzpkZW1vY3JhdGljYW1lbnRlIHxjYWRhIFthLXpdKyApPyg/OmEgKT8oPzooPzpsYXxzdXxudWVzdHJhfHN1c3xsb3N8bGFzKSApPycgKyBCT1NTLAogICAgJ2VsZWdpbW9zICg/OmEgKT8oPzpudWVzdHJhfG51ZXN0cm98bnVlc3Ryb3N8bnVlc3RyYXMpICcgKyBCT1NTXSksCiAgcnVsZSgnbGVhZCcsICdsZWFkZXJzLWVsZWN0ZWQnLCAyLCBbJyg/OmVsZWdpZFtvYV1zP3xlbGVjdFtvYV1zPykgKD86Y2FkYSBbYS16XSsgKT8oPzpwb3J8ZW4pICg/Oig/OmxhfGxvc3xsYXMpICk/KD86JyArIE1FTUJFUlMgKyAnfGFzYW1ibGVhKSddLCB7IGhlYWRpbmc6ICdib2FyZCcgfSksCiAgcnVsZSgnbGVhZCcsICdtZW1iZXJzLXZvdGUnLCAzLCBbCiAgICBXSE8gKyAnICg/OnZvdGFuP3x2b3RhbW9zKSAoPzpzb2JyZXxwYXJhIGRlY2lkaXJ8ZW4gbGFzIGRlY2lzaW9uZXN8bGFzfGxvc3xwb3IgbGFzfHBvciBjYWRhfHF1ZXxjYWRhIGNhbXBhbmEpJywKICAgIFdITyArICcgKD86ZGVjaWRlbj98YXBydWViYW4/fGVzY29nZW4/KSAoPzpbYS16XSsgKXswLDN9Pyg/OnBvciB2b3RvfGNvbiBzdSB2b3RvfG1lZGlhbnRlICg/OmVsICk/dm90b3x2b3RhbmRvKScsCiAgICAnKD86Y2FkYXxsYXMpICg/OmNhbXBhbmFzP3xwcmlvcmlkYWQoPzplcyk/fGRlY2lzaW9uKD86ZXMpPykgc2UgKD86dm90YW4/fGRlY2lkZVtuXT8gcG9yIHZvdG8pICg/OmVufHBvcikgKD86bGEgYXNhbWJsZWF8KD86bG9zICk/JyArIE1FTUJFUlMgKyAnKSddKSwKICBydWxlKCdsZWFkJywgJ2FmZmVjdGVkLW9uLWJvYXJkJywgMiwgWwogICAgJyg/Oig/OmxhIG1heW9yaWF8bGEgbWl0YWR8dG9kb3N8dG9kYXMpICg/OmRlICk/KT8oPzooPzpudWVzdHJhfGxhKSApPyg/Omp1bnRhKD86IGRpcmVjdGl2YSk/fG1lc2EgZGlyZWN0aXZhfGRpcmVjdGl2YXxjb25zZWpvKVteLiE/XXswLDQwfSAoPzpzb258c29tb3N8ZXN0YSAoPzpjb21wdWVzdGF8Zm9ybWFkYXxpbnRlZ3JhZGEpICg/OnBvcnxkZSkpICcgKyBBUlQgKyBBRkZFQ1RFRCwKICAgICcoPzpsYSBtYXlvcmlhfGxhIG1pdGFkfHRvZG9zfHRvZGFzKSAoPzpkZSApPyg/OnF1aWVuZXMgaW50ZWdyYW4gfGxvcyBpbnRlZ3JhbnRlcyBkZSB8bG9zIG1pZW1icm9zIGRlICk/KD86bGF8bnVlc3RyYSkgKD86anVudGF8ZGlyZWN0aXZhfG1lc2EgZGlyZWN0aXZhKSAoPzpzb258c29tb3N8aGFuIHNpZG98ZnVlcm9uKSAnICsgQVJUICsgQUZGRUNURURdKSwKICBydWxlKCdsZWFkJywgJ2FmZmVjdGVkLW9uLWJvYXJkJywgMiwgWycoPzpsYSBtYXlvcmlhfHRvZG9zfHRvZGFzKSAoPzpzb258c29tb3MpICcgKyBBRkZFQ1RFRF0sIHsgaGVhZGluZzogJ2JvYXJkJyB9KSwKICBydWxlKCdsZWFkJywgJ2xpdmVkLWV4cGVyaWVuY2Utc3RhZmYnLCAyLCBbCiAgICAnKD86bnVlc3RybyAoPzpwZXJzb25hbHxlcXVpcG8pfG51ZXN0cltvYV1zICg/OmVtcGxlYWRbb2Fdc3xvcmdhbml6YWRvclthZV1zKSlbXi4hP117MCwzMH0gKD86aGFufGhlbW9zKSAoPzp2aXZpZG98c3Vmcmlkb3xwYXNhZG8gcG9yKSAoPzpbYS16XSsgKXswLDJ9Pyg/OmRlc2Fsb2pvfGRlcG9ydGFjaW9ufGRldGVuY2lvbnxmYWx0YSBkZSB2aXZpZW5kYXxtaXNtb3MgcHJvYmxlbWFzfGxvIG1pc21vfGVuIGNhcm5lIHByb3BpYSknLAogICAgJyg/Om51ZXN0cm8gKD86cGVyc29uYWx8ZXF1aXBvKXxudWVzdHJbb2FdcyBvcmdhbml6YWRvclthZV1zKVteLiE/XXswLDMwfSAoPzooPzpzb258c29tb3N8ZnVlcm9uKSAoPzp0YW1iaWVuICk/KD86ZXggKT8nICsgQUZGRUNURUQgKyAnfCg/OnZpZW5lbnx2ZW5pbW9zKSBkZSBsYSBjb211bmlkYWQpJ10pLAogIHJ1bGUoJ2xlYWQnLCAnbGl2ZWQtZXhwZXJpZW5jZS1mb3VuZGVyJywgMiwgWwogICAgJyg/OmZ1bmRhZFtvYV18Y3JlYWRbb2FdfGluaWNpYWRbb2FdfGZvcm1hZFtvYV0pICg/OmVuIFswLTldezR9ICk/cG9yICg/Oig/OnVufHVuYSkgKD86Z3J1cG8gZGUgKT8pPyg/Oig/Omxvc3xsYXMpICk/JyArIEFGRkVDVEVELAogICAgJyg/OnVuIGdydXBvIGRlICk/JyArIEFGRkVDVEVEICsgJyAoPzpmdW5kYXJvbnxmdW5kYW1vc3xjcmVhcm9ufGNyZWFtb3MpICg/OmxhIG9yZ2FuaXphY2lvbnxlbCBjZW50cm98ZWwgZ3J1cG98ZXN0ZSBncnVwb3xlc3RhIG9yZ2FuaXphY2lvbiknXSksCiAgcnVsZSgnZnVuZCcsICdtZW1iZXItZHVlcycsIDMsIFsKICAgIFdITyArICcgKD86cGFnYW4/fHBhZ2Ftb3N8YXBvcnRhbj98YXBvcnRhbW9zfGNvbnRyaWJ1eWVuPyg/OiBjb24pPykgKD86KD86dW5hfHN1c3xzdXxsYXMpICk/KD86Y3VvdGFzP3xbMC05XSsgZG9sYXJlcyAoPzphbHxjYWRhKSBtZXMpJywKICAgICcoPzpjYWRhICg/Om1pZW1icm98c29jaVtvYV18ZmFtaWxpYSkpICg/OnBhZ2F8YXBvcnRhKSAoPzp1bmEgfHN1ICk/Y3VvdGEnLAogICAgJyg/Om5vcyApPyg/OmZpbmFuY2lhbW9zfHNvc3RlbmVtb3N8bWFudGVuZW1vcykgKD86Y29ufG1lZGlhbnRlfGdyYWNpYXMgYXxkZSkgKD86bGFzICk/Y3VvdGFzICg/OmRlICg/Om51ZXN0cm9zIHxudWVzdHJhcyB8bG9zICk/KD86JyArIE1FTUJFUlMgKyAnfGZhbWlsaWFzKXxkZSBtZW1icmVzaWF8bWVuc3VhbGVzKScsCiAgICAnKD86bGFzICk/Y3VvdGFzIGRlICg/Oig/Omxvc3xsYXN8bnVlc3Ryb3MpICk/KD86JyArIE1FTUJFUlMgKyAnfG1lbWJyZXNpYSkgKD86cGFnYW58Y3VicmVufHNvc3RpZW5lbnxmaW5hbmNpYW58bWFudGllbmVuKSddKSwKICBydWxlKCdmdW5kJywgJ21lbWJlci1kdWVzJywgMiwgWycoPzpsYXMgKT9jdW90YXMgKD86ZGUgKD86bG9zIHxudWVzdHJvcyApPycgKyBNRU1CRVJTICsgJ3xkZSBtZW1icmVzaWF8bWVuc3VhbGVzKSddLCB7IGhlYWRpbmc6ICdmdW5kJyB9KSwKICBydWxlKCdmdW5kJywgJ25vLXBhaWQtc3RhZmYnLCAzLCBbCiAgICAnKD86bm8gKD86dGVuZW1vc3xjb250YW1vcyBjb258aGF5KXxzaW4pICg/Om5pbmd1biApPyg/OnBlcnNvbmFsfGVtcGxlYWRbb2Fdcz98c3RhZmZ8bmFkaWUpICg/Oig/OmNvbiApPyg/OnBhZ2FkfHJlbXVuZXJhZHxhc2FsYXJpYWQpW29hXXM/fGEgc3VlbGRvKScsCiAgICAnKD86bmFkaWUgKD86YXF1aSB8ZGUgbm9zb3Ryb3MgKT8oPzpjb2JyYXxyZWNpYmUpfG5pbmd1bltvYV0gZGUgbm9zb3RyW29hXXMgKD86Y29icmF8cmVjaWJlKSkgKD86dW4gKT8oPzpzdWVsZG98c2FsYXJpb3xwYWdvKScsCiAgICAndG9kbyAoPzpudWVzdHJvIHxlbCApPyg/OnRyYWJham98ZXF1aXBvKSAoPzplcyAoPzoxMDAlICk/dm9sdW50YXJpb3xsbyBoYWNlbiB2b2x1bnRhcmlbb2FdcyknLAogICAgJ3NvbW9zICg/OnVuYSBvcmdhbml6YWNpb24gKT8oPzooPzp0b3RhbG1lbnRlfGNvbXBsZXRhbWVudGV8MTAwJSkgKD86ZGUgKT92b2x1bnRhcmlbb2Fdc3woPzpkZSApP3B1cm9zIHZvbHVudGFyaW9zKScsCiAgICAnKD86ZnVuY2lvbmFtb3N8dHJhYmFqYW1vcykgKD86c29sb3x1bmljYW1lbnRlfGVudGVyYW1lbnRlKSAoPzpjb258Z3JhY2lhcyBhKSB2b2x1bnRhcmlbb2FdcycsCiAgICAnMTAwJSB2b2x1bnRhcmlbb2Fdcz8nXSksCiAgcnVsZSgnZnVuZCcsICdyZWZ1c2VzLWZ1bmRpbmcnLCAzLCBbCiAgICAnKD86bm8gKD86YWNlcHRhbW9zfHRvbWFtb3N8cGVkaW1vcyl8bnVuY2EgKD86YWNlcHRhbW9zfGhlbW9zIGFjZXB0YWRvfHRvbWFtb3MpfHJlY2hhemFtb3N8ZGVjaWRpbW9zIG5vIGFjZXB0YXIpICg/Om5pICk/KD86ZWwgKT8nICsgTU9ORVkgKyAnICg/OmFsfGRlbD98ZGUgcGFydGUgZGVsPykgJyArIEFSVCArIEZVTkRFUlMsCiAgICAnKD86bm98bnVuY2EpICg/OmFjZXB0YW1vc3xoZW1vcyBhY2VwdGFkbykgKD86ZGluZXJvICk/KD86Y29ycG9yYXRpdm98ZGVsIGdvYmllcm5vKSddKSwKICBydWxlKCdmdW5kJywgJ3JlZnVzZXMtZnVuZGluZycsIDIsIFsnKD86Y2Vyb3xuaSB1biAoPzpjZW50YXZvfHBlc298ZG9sYXIpKSAoPzpkZSBkaW5lcm8gKT8oPzpkZWw/KSAnICsgQVJUICsgRlVOREVSU10sIHsgaGVhZGluZzogJ2Z1bmQnIH0pLApdOwoKY29uc3QgSEVBRFMgPSB7CiAgd2luczogL1xiKD86bG8gcXVlICg/OmhlbW9zICk/KD86Z2FuYWRvfGxvZ3JhZG98Z2FuYW1vc3xsb2dyYW1vcyl8dmljdG9yaWFzfCg/Om51ZXN0cm9zICk/bG9ncm9zfHRyaXVuZm9zKVxiLywKICBib2FyZDogL1xiKD86anVudGF8ZGlyZWN0aXZhfHF1aWVuKD86ZXMpPyAoPzpkZWNpZGV8ZGlyaWdlfG1hbmRhKW4/fGxpZGVyYXpnbylcYi8sCiAgZnVuZDogL1xiKD86Y29tbyBub3MgKD86ZmluYW5jaWFtb3N8c29zdGVuZW1vcyl8ZmluYW5jaWFtaWVudG98bnVlc3Ryb3MgZm9uZG9zfHF1aWVuICg/Om5vcyApP3BhZ2EpXGIvLAp9Owpjb25zdCBTRUxGID0gJyg/Om5vc290cltvYV1zfG51ZXN0cltvYV1zPyBbYS16XSt8KD86bGF8ZXN0YSkgKD86b3JnYW5pemFjaW9ufGFsaWFuemF8YXNvY2lhY2lvbnx1bmlvbnxjb2FsaWNpb258cmVkfGNvb3BlcmF0aXZhKXwoPzplbHxlc3RlKSAoPzpjZW50cm98Y29taXRlfHNpbmRpY2F0b3xjb2xlY3Rpdm98Z3J1cG8pKSc7CgovLyBGb2xkIGFjY2VudHMgYnV0IHJlbWVtYmVyIHdoZXJlIGVhY2ggZm9sZGVkIGNoYXIgY2FtZSBmcm9tLCBzbyBtYXRjaCBzdGF5cyBhIHNsaWNlIG9mIG5vcm0uCmZ1bmN0aW9uIGZvbGQocykgewogIGxldCB0ZXh0ID0gJyc7CiAgY29uc3QgYXQgPSBbXTsKICBmb3IgKGxldCBpID0gMDsgaSA8IHMubGVuZ3RoOyBpKyspIHsKICAgIGNvbnN0IGMgPSBzW2ldLm5vcm1hbGl6ZSgnTkZEJykucmVwbGFjZSgvW1x1MDMwMC1cdTAzNmZdL2csICcnKS50b0xvd2VyQ2FzZSgpOwogICAgZm9yIChjb25zdCBjaCBvZiBjKSB7IHRleHQgKz0gY2g7IGF0LnB1c2goaSk7IH0KICB9CiAgYXQucHVzaChzLmxlbmd0aCk7CiAgcmV0dXJuIHsgdGV4dCwgYXQgfTsKfQoKY29uc3QgRVMgPSAvXGIoPzpkZXxkZWx8YWx8bGF8bGFzfGxvc3xlbHxxdWV8cG9yfHBhcmF8Y29ufGVufHVufHVuYXxzb21vc3xudWVzdHJbb2Fdcz98ZXN0YW1vc3xzZWd1aW1vc3xzdXN8c3V8eXxub3xub3N8c2V8Y2FkYXxhcXVpfG5hZGllfHRvZG98dG9kb3N8dG9kYXN8c29sb3xxdWllbmVzfHZvbHVudGFyaVtvYV1zfG9yZ2FuaXphbW9zfGxvZ3JhbW9zfGdhbmFtb3N8b2ZyZWNlbW9zfGJyaW5kYW1vc3xtaWVtYnJvc3xhcHJvYmFkW29hXSlcYi9nOwpjb25zdCBFTiA9IC9cYig/OnRoZXxhbmR8b2Z8dG98d2V8b3VyfGlzfGFyZXxmb3J8d2l0aClcYi9nOwpjb25zdCBzcGFuaXNoID0gKHQpID0+IHsKICBjb25zdCBlcyA9IG5ldyBTZXQodC5tYXRjaChFUykpLnNpemU7CiAgcmV0dXJuIGVzID49IDIgJiYgZXMgPiAodC5tYXRjaChFTikgfHwgW10pLmxlbmd0aDsKfTsKCi8vIENhbGxzIHRvIGFjdGlvbiBhc2sgdGhlIHJlYWRlcjsgdGhleSBkbyBub3QgcmVwb3J0IHdoYXQgdGhlIGdyb3VwIGRvZXMuCmNvbnN0IENUQSA9IC9eXFcqKD86dW5ldGV8dW5hc2V8dW5hbnNlfGRvbmF8ZG9uZXxhcG95YXxhcG95ZXxheXVkYXxheXVkYW5vc3xheXVkZW5vc3xmaXJtYXxmaXJtZXxwYXJ0aWNpcGF8cGFydGljaXBlfGxsYW1hfGxsYW1lfHZlbnx2ZW5nYXxpbnNjcmliZXRlfHJlZ2lzdHJhdGV8ZXhpZ2V8ZXhpamFtb3N8bHVjaGVtb3N8b3JnYW5pY2Vtb3MpXGIvOwpjb25zdCBORUcgPSAvXGIoPzpubyg/ISBzb2xvfCBzb2xhbWVudGUpfG51bmNhfGphbWFzfHNpbnxuaXx0YW1wb2NvfG5pbmd1bltvYV0/KVxiLzsKY29uc3QgUExBTiA9IC9cYig/OnF1ZXJlbW9zfHF1aXNpZXJhbW9zfGVzcGVyYW1vc3x2YW1vcyBhfHZhbW9zIHBhcmF8cGxhbmVhbW9zfHBlbnNhbW9zfGJ1c2NhbW9zfGFzcGlyYW1vc3xzb25hbW9zfHByb3hpbWFtZW50ZXxwcm9udG98ZW4gZWwgZnV0dXJvfGFsZ3VuIGRpYXxub3MgZ3VzdGFyaWF8bWV0YSBlc3xvYmpldGl2byBlc3xzdWVubyBlc3xwYXJhIHF1ZSlcYi87CmNvbnN0IEhZUE8gPSAvXGIoPzpjdWFuZG98b2phbGF8cXVpemFzP3x0YWwgdmV6fHBvZHJpYW1vc3xwb2RlbW9zfGRlYmVyaWFtb3N8ZGViZW1vc3xuZWNlc2l0YW1vc3xoYXkgcXVlfGhhc3RhIHF1ZXxpbWFnaW5hfGNvbW8gc2VyaWEpXGIvOwpjb25zdCBPVEhFUiA9IC9cYig/Om90cltvYV1zICg/Om9yZ2FuaXphY2lvbmVzfGdydXBvc3xzaW5kaWNhdG9zKXxlbGxvc3xlbGxhc3woPzphcG95YW1vc3x0cmFiYWphbW9zIGNvbnxhbGlhZG9zfGNvbGFib3JhbW9zIGNvbnxmZWxpY2l0YW1vc3xhcHJlbmRpbW9zIGRlfGluc3BpcmFkb3M/ICg/OmVufHBvcikpXGIpLzsKLy8gU29tZW9uZSBlbHNlIG5hbWVkIGFzIHRoZSBhY3RvciByaWdodCBiZWZvcmUgYSB0aGlyZCBwZXJzb24gdmVyYi4KY29uc3QgQUNUT1IgPSAvXGIoPzpnb2JpZXJub3xjaXVkYWR8Y29uY2Vqb3xlbXByZXNhfGNvbXBhbmlhfHBhdHJvbig/OmVzKT98YWxjYWxkZXxvdHJbb2FdIFthLXpdKylcYi87Cgpjb25zdCBlc2MgPSAodCkgPT4gdC5yZXBsYWNlKC9bLiorP14ke30oKXxbXF1cXF0vZywgJ1xcJCYnKTsKCmZ1bmN0aW9uIHNraXAobm9ybSwgdGV4dCwgc3RhcnQpIHsKICBpZiAoL1s/XHUwMGJmXS8udGVzdCh0ZXh0KSB8fCBDVEEudGVzdCh0ZXh0KSkgcmV0dXJuIHRydWU7CiAgY29uc3QgYmVmb3JlID0gdGV4dC5zbGljZSgwLCBzdGFydCk7CiAgY29uc3QgY2xhdXNlID0gYmVmb3JlLnNwbGl0KC9bLDs6KCldfFxiKD86cGVyb3xzaW5vfGF1bnF1ZSlcYi8pLnBvcCgpOwogIC8vICJzaSIgaXMgImlmIjsgInPDrSIgaXMgInllcyIsIHNvIGxvb2sgYXQgdGhlIGFjY2VudGVkIG9yaWdpbmFsLgogIGlmICgvKD86XnxccylzaVxzLy50ZXN0KG5vcm0pICYmIC9cYnNpXGIvLnRlc3QoYmVmb3JlKSkgcmV0dXJuIHRydWU7CiAgcmV0dXJuIC9cYig/OmRpam98ZGljZXxkaWNlbnxhZmlybWF8YWZpcm1vKSBxdWVcYi8udGVzdCh0ZXh0LnNsaWNlKDAsIHN0YXJ0ICsgNCkpIHx8IE5FRy50ZXN0KGNsYXVzZSkgfHwgUExBTi50ZXN0KGNsYXVzZSkgfHwgSFlQTy50ZXN0KGNsYXVzZSkgfHwgT1RIRVIudGVzdChiZWZvcmUpOwp9CgovLyBUaGlyZCBwZXJzb24gaXMgb3VycyBvbmx5IGlmIHRoZSB3b3JkcyBqdXN0IGJlZm9yZSB0aGUgdmVyYiBuYW1lIHRoaXMgZ3JvdXAgb3IgaXRzIHBlb3BsZS4KZnVuY3Rpb24gb3Vycyh0ZXh0LCBzdGFydCwgc2VsZikgewogIGNvbnN0IGJlZm9yZSA9IHRleHQuc2xpY2UoTWF0aC5tYXgoMCwgc3RhcnQgLSA4MCksIHN0YXJ0KS5zcGxpdCgvWy47Ol18XGJxdWVcYi8pLnBvcCgpOwogIGNvbnN0IG0gPSBzZWxmLmV4ZWMoYmVmb3JlKTsKICByZXR1cm4gISFtICYmICFBQ1RPUi50ZXN0KGJlZm9yZS5zbGljZShtLmluZGV4ICsgbVswXS5sZW5ndGgpKTsKfQoKLy8gIkxhIGdhbmFtb3MiIHBvaW50cyBiYWNrIG9uZSBzZW50ZW5jZSB0byB0aGUgbGF3IG9yIGNvbnRyYWN0IGl0IG5hbWVzLgpjb25zdCBCQUNLID0gLyg/Ol58Wyw7XSA/fFxiKD86eXxob3l8ZW4gWzAtOV17NH0pICkoPzpsYXxsbykgKD86Z2FuYW1vc3xsb2dyYW1vc3xjb25zZWd1aW1vc3xmaXJtYW1vcylcYi87CgpmdW5jdGlvbiBkZXRlY3Qoc2VudGVuY2VzLCBjdHggPSB7fSkgewogIGNvbnN0IG91dCA9IFtdOwogIGNvbnN0IG5hbWUgPSBmb2xkKFN0cmluZyhjdHgubmFtZSB8fCAnJykudG9Mb3dlckNhc2UoKSkudGV4dC50cmltKCk7CiAgY29uc3Qgc2VsZiA9IG5ldyBSZWdFeHAoJ1xcYig/OicgKyAobmFtZS5sZW5ndGggPiAyID8gZXNjKG5hbWUpICsgJ3wnIDogJycpICsgU0VMRiArICd8KD86bG9zfGxhcykgJyArIFBFT1BMRSArICcpKD8hW2EtejAtOV0pJyk7CiAgbGV0IHByZXYgPSBudWxsOwogIGZvciAoY29uc3QgcyBvZiBzZW50ZW5jZXMpIHsKICAgIGNvbnN0IHsgdGV4dCwgYXQgfSA9IGZvbGQocy5ub3JtKTsKICAgIGNvbnN0IGhlYWQgPSBmb2xkKFN0cmluZyhzLmhlYWRpbmcgfHwgJycpLnRvTG93ZXJDYXNlKCkpLnRleHQ7CiAgICBjb25zdCBsYXN0ID0gcHJldjsKICAgIHByZXYgPSB7IHRleHQsIGhlYWQsIGJsb2NrOiBzLmJsb2NrLCB1cmw6IHMudXJsIH07CiAgICBpZiAoIXNwYW5pc2godGV4dCkgJiYgIShoZWFkICYmIHNwYW5pc2goaGVhZCArICcgJyArIHRleHQpKSkgY29udGludWU7CiAgICAvLyBBIGhlYWRpbmcgYWJvdXQgcGxhbnMgY2FuY2VscyBpdHMgb3duIGNvbnRleHQuCiAgICBjb25zdCB1bmRlciA9IChrKSA9PiBIRUFEU1trXS50ZXN0KGhlYWQpICYmICFQTEFOLnRlc3QoaGVhZCkgJiYgIS9bP1x1MDBiZl0vLnRlc3QoaGVhZCk7CiAgICBjb25zdCBzZWVuID0gbmV3IFNldCgpOwogICAgY29uc3QgYWRkID0gKHIsIG0pID0+IHsKICAgICAgc2Vlbi5hZGQoci5jb2RlKTsKICAgICAgb3V0LnB1c2goeyBkaW06IHIuZGltLCBjb2RlOiByLmNvZGUsIHBvbGFyaXR5OiByLnBvbGFyaXR5LCBzdHJlbmd0aDogci5zdHJlbmd0aCwKICAgICAgICBpOiBzLmksIHF1b3RlOiBzLnRleHQsIG1hdGNoOiBzLm5vcm0uc2xpY2UoYXRbbS5pbmRleF0sIGF0W20uaW5kZXggKyBtWzBdLmxlbmd0aF0pLCBsYW5nOiAnZXMnIH0pOwogICAgfTsKICAgIGZvciAoY29uc3QgciBvZiBSVUxFUykgewogICAgICBpZiAoc2Vlbi5oYXMoci5jb2RlKSB8fCAoci5oZWFkaW5nICYmICF1bmRlcihyLmhlYWRpbmcpKSkgY29udGludWU7CiAgICAgIGZvciAoY29uc3QgcCBvZiByLnJlcykgewogICAgICAgIGNvbnN0IG0gPSBwLmV4ZWModGV4dCk7CiAgICAgICAgaWYgKCFtIHx8IHNraXAocy5ub3JtLCB0ZXh0LCBtLmluZGV4KSB8fCAoci5zZWxmICYmICFvdXJzKHRleHQsIG0uaW5kZXgsIHNlbGYpKSkgY29udGludWU7CiAgICAgICAgYWRkKHIsIG0pOwogICAgICAgIGJyZWFrOwogICAgICB9CiAgICB9CiAgICBjb25zdCBiID0gQkFDSy5leGVjKHRleHQpOwogICAgaWYgKGIgJiYgbGFzdCAmJiBsYXN0LnVybCA9PT0gcy51cmwgJiYgKGxhc3QuYmxvY2sgPT09IHMuYmxvY2sgfHwgbGFzdC5oZWFkID09PSBoZWFkKSAmJiAhc2tpcChzLm5vcm0sIHRleHQsIGIuaW5kZXggKyBiWzBdLnNlYXJjaCgvXGIoPzpsYXxsbykgLykpKSB7CiAgICAgIGNvbnN0IGNvZGUgPSBuZXcgUmVnRXhwKCdcXGInICsgUEFDVCkudGVzdChsYXN0LnRleHQpID8gJ3dpbi1jb250cmFjdCcgOiBuZXcgUmVnRXhwKCdcXGInICsgTEFXICsgJ1xcYicpLnRlc3QobGFzdC50ZXh0KSA/ICd3aW4tbGF3JyA6IG51bGw7CiAgICAgIGlmIChjb2RlICYmICFzZWVuLmhhcyhjb2RlKSAmJiAhT1RIRVIudGVzdChsYXN0LnRleHQpKSBhZGQoeyBkaW06ICdyb290JywgY29kZSwgc3RyZW5ndGg6IDIsIHBvbGFyaXR5OiAxIH0sIGIpOwogICAgfQogIH0KICByZXR1cm4gb3V0Owp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgbmFtZTogJ3NwYW5pc2gnLCBkZXRlY3QgfTsKCn0sCidkZXRlY3QvZHVyYWJpbGl0eS5qcyc6ZnVuY3Rpb24obW9kdWxlLGV4cG9ydHMscmVxdWlyZSl7J3VzZSBzdHJpY3QnOwovLyBXaW5zIGNhbiBiZSB1bmRvbmUuIEEgbWlzc2VkIGNhc2UgaXMgYmV0dGVyIHRoYW4gY2FsbGluZyBhIHZpY3RvcnkgYSBsb3NzLgpjb25zdCB7IHNjb3BlIH0gPSByZXF1aXJlKCdjb3JlL3Njb3BlLmpzJyk7CmNvbnN0IHsgc3ViamVjdCB9ID0gcmVxdWlyZSgnY29yZS9zdWJqZWN0LmpzJyk7Cgpjb25zdCBOT1VOID0gJyg/Omxhd3M/fG9yZGluYW5jZXxwcm90ZWN0aW9ucz98cmVudCAoPzpjb250cm9sfGNhcHxmcmVlemV8c3RhYmlsaXphdGlvbnxsaW1pdCl8anVzdFstIF1jYXVzZXxyaWdodFstIF10b1stIF1jb3Vuc2VsfCg/Om1pbmltdW18bGl2aW5nKSB3YWdlfCg/OndhZ2V8cHJpY2UpICg/OmZsb29yfGNhcCl8cGFpZCAoPzpzaWNrICk/KD86bGVhdmV8dGltZXxkYXlzKXxtb3JhdG9yaXVtfHBvbGljKD86eXxpZXMpfHJ1bGVzP3xtZWFzdXJlfGJpbGx8YWN0fGNvbnRyYWN0fGFncmVlbWVudHxzZXR0bGVtZW50fHJlZm9ybXM/fGFtZW5kbWVudHxpbml0aWF0aXZlfHJlc29sdXRpb258Y2FwfGZyZWV6ZXxiYW58bGltaXRzP3xzdGFuZGFyZHM/fHJlcXVpcmVtZW50fHByb2dyYW18cmlnaHQgdG8gW2Etel0rfHZpY3Rvcnl8d2luKSc7CmNvbnN0IFJVTEUgPSBuZXcgUmVnRXhwKCdcXGInICsgTk9VTiArICdcXGInKTsKY29uc3QgV0hPID0gJyg/OndlfHRlbmFudHN8cmVudGVyc3x3b3JrZXJzfG1lbWJlcnN8cmVzaWRlbnRzfG5laWdoYm9yc3xwYXJlbnRzfGZhbWlsaWVzfGRyaXZlcnN8cmlkZXJzfHN0dWRlbnRzfHNlbmlvcnN8b3VyICg/Om1lbWJlcnN8bmVpZ2hib3JzfGNvYWxpdGlvbnx1bmlvbnxncm91cCkpJzsKLy8gIndlIC4uLiB3b24gWCI6IHByb29mIHRoZSBncm91cCB3YW50ZWQgdGhlIHJ1bGUKY29uc3QgV09OID0gJyg/OndvbnxwYXNzZWR8d3JvdGV8c2VjdXJlZHxmb3VnaHQgKD86aGFyZCApP2ZvcnxjYW1wYWlnbmVkIGZvcnxvcmdhbml6ZWQgZm9yfHB1c2hlZCAoPzp0aHJvdWdofGZvcil8aGVscGVkICg/OnBhc3N8d2lufHdyaXRlKXxnb3QgcGFzc2VkKSc7CmNvbnN0IE9VUlMgPSBuZXcgUmVnRXhwKAogICdcXGJvdXIgKD86KD8hKD86bGF3c3VpdHxtZWV0aW5nfGxlYXNlfGZ1bmRpbmcpXFxiKVthLXowLTlcJy1dKyApezAsNH0/JyArIE5PVU4gKyAnXFxiJyArCiAgJ3xcXGInICsgV0hPICsgJyAoPzpoZXJlICk/KD86aGFkIHxoYXZlIHxmaXJzdCB8YWxsIHxvbmNlICk/JyArIFdPTiArICdcXGInICsKICAnfFxcYig/OndvbnxwYXNzZWQpIGJ5ICg/Om91ciB8dGhlICk/KD86bWVtYmVyc3x0ZW5hbnRzfHdvcmtlcnN8bmVpZ2hib3JzfHJlc2lkZW50cylcXGJ8XFxiaGFyZFstIF0oPzp3b258Zm91Z2h0KSAnKTsKY29uc3QgV0lOX0hFQURJTkcgPSAvXGIoPzp3aGF0IHdlKD86J3ZlfCBoYXZlKT8gd29ufG91ciAoPzp3aW5zfHZpY3Rvcmllcyl8dmljdG9yaWVzfHdpbnN8d2Ugd29uKVxiLzsKLy8gVGhpbmdzIGEgZ3JvdXAgd291bGQgYmUgZ2xhZCB0byBzZWUgdW5kb25lCmNvbnN0IEJBRCA9IC9cYig/OmFudGktW2Etel0rfGhhcm1mdWx8dW5qdXN0fHJhY2lzdHxkaXNjcmltaW5hdG9yeXxyZXN0cmljdGl2ZXxwdW5pdGl2ZXxwcmVkYXRvcnl8cHJlZW1wdGlvbiAoPzpsYXd8YmlsbCl8cmlnaHRbLSBddG9bLSBdd29ya3x2b3RlciBpZHxnYWcgKD86bGF3fHJ1bGUpfCg/OnRoZWlyfHRoZSBjb21wYW55J3N8dGhlIGxhbmRsb3JkJ3MpICkvOwovLyBUaGUgZ3JvdXAgY2F1c2VkIHRoZSB1bmRvaW5nLCBvciBvcHBvc2VkIHRoZSBydWxlLCBzbyB0aGlzIGlzIHRoZWlyIHZpY3RvcnkKY29uc3QgT1VSX0RPSU5HID0gL1xiKD86KD86d2V8b3VyICg/Omxhd3N1aXR8Y2FzZXxzdWl0fGNhbXBhaWdufG1lbWJlcnN8b3JnYW5pemluZ3xjaGFsbGVuZ2V8Y29hbGl0aW9uKSlcYig/Oig/IVxiKD86aGFkIHdvbnx3ZSB3b258YnV0fHVudGlsKVxiKVteLiE/O10pezAsNjB9P1xiKD86Z290ICg/OnRoZXxhfHRoYXR8dGhpc3xpdCl8c3VlZHxjaGFsbGVuZ2VkfG9wcG9zZWR8Zm91Z2h0ICg/OmFnYWluc3R8dG8gKD86ZW5kfHJlcGVhbHxzdG9wfG92ZXJ0dXJuKSl8d29uICg/OmEgfGFuIHx0aGUgKT8oPzpydWxpbmd8bGF3c3VpdHxjYXNlfGFwcGVhbHxyZXBlYWx8ZW5kKXxmb3JjZWR8cGVyc3VhZGVkfGNvbnZpbmNlZHxzdWNjZXNzZnVsbHl8c3RydWNrIGRvd258b3ZlcnR1cm5lZHxyZXBlYWxlZHxibG9ja2VkfGVuZGVkKXxmb3VnaHQgKD86Zm9yICg/OnRoZSApPyg/OnJlcGVhbHxlbmR8cmVtb3ZhbCl8YWdhaW5zdCl8dGhhbmtzIHRvICg/Om91cnx1cyl8d2UgKD86Y2VsZWJyYXRlfGFwcGxhdWR8Y2hlZXIpfHByb3VkfGF0IGxhc3R8ZmluYWxseXxnb29kIG5ld3MpXGIvOwoKY29uc3QgQUNUT1IgPSAnKD86Y291cnR8Y291cnRzfGp1ZGdlfGp1ZGdlc3xnb3Zlcm5vcnxsZWdpc2xhdHVyZXxsZWdpc2xhdG9yc3xsYXdtYWtlcnN8c3RhdGUgaG91c2V8c3RhdGUgc2VuYXRlfHRoZSBzZW5hdGV8Z2VuZXJhbCBhc3NlbWJseXxhc3NlbWJseXxjaXR5IGNvdW5jaWx8dG93biBjb3VuY2lsfGNvdW5jaWx8Y291bnR5IGJvYXJkfGNvdW50eSBjb21taXNzaW9ufGJvYXJkIG9mIHN1cGVydmlzb3JzfG1heW9yfHRoZSBzdGF0ZXx2b3RlcnN8aW5kdXN0cnkgKD86bGF3c3VpdHxncm91cCl8bGFuZGxvcmQgKD86bGF3c3VpdHxsb2JieXxncm91cClzPyknOwpjb25zdCBIQVNfQUNUT1IgPSBuZXcgUmVnRXhwKCdcXGInICsgQUNUT1IgKyAnXFxiJyk7CmNvbnN0IFVORE9ORSA9ICcoPzpyZXBlYWxlZHxvdmVydHVybmVkfHZldG9lZHxzdHJ1Y2sgZG93bnx0aHJvd24gb3V0fHRvc3NlZCg/OiBvdXQpP3xwcmVlbXB0ZWR8cHJlLWVtcHRlZHxndXR0ZWR8bnVsbGlmaWVkfGludmFsaWRhdGVkfHZvaWRlZHxyZXZva2VkfHJlc2NpbmRlZHxzY3JhcHBlZHxheGVkfGtpbGxlZHxyb2xsZWQgYmFja3xyZXZlcnNlZHx1bmRvbmV8d2F0ZXJlZCBkb3dufHdlYWtlbmVkfHRha2VuIGF3YXl8d2lwZWQgb3V0KSc7CmNvbnN0IFVORE8gPSAnKD86cmVwZWFsKD86c3xlZCl8b3ZlcnR1cm4oPzpzfGVkKXx2ZXRvKD86ZXN8ZWQpfHN0cig/OnVja3xpa2VzPykgKD86KD86aXR8dGhlbSkgKT9kb3dufHRocig/OmV3fG93cz8pICg/Oig/Oml0fHRoZW0pICk/b3V0fHRvc3MoPzplc3xlZCl8cHJlZW1wdCg/OnN8ZWQpfHByZS1lbXB0ZWR8YmxvY2soPzpzfGVkKXxndXQoPzpzfHRlZCl8bnVsbGlmaWVbc2RdfGludmFsaWRhdGVbc2RdfHZvaWQoPzpzfGVkKXxyZXZva2Vbc2RdfHJlc2NpbmQoPzpzfGVkKXxzY3JhcCg/OnN8cGVkKXxheGVbc2RdfGtpbGwoPzpzfGVkKXxyKD86b2xsfG9sbHN8b2xsZWQpICg/Oig/Oml0fHRoZW0pICk/YmFja3xyZXZlcnNlW3NkXXx1bmRpZHx1bmRvZXN8c3VzcGVuZCg/OnN8ZWQpfHRvb2sgKD86aXR8dGhlbSkgYXdheXx3ZWFrZW4oPzpzfGVkKXx3YXRlcig/OnN8ZWQpICg/Oml0ICk/ZG93biknOwpjb25zdCBCRSA9ICcoPzp3YXN8d2VyZXxpc3xhcmV8aGFzIGJlZW58aGF2ZSBiZWVufGhhZCBiZWVufGdvdHxnZXRzKSc7CmNvbnN0IEFEViA9ICcoPzogKD86bGF0ZXJ8c2luY2V8dGhlbnxub3d8c29vbnxxdWlja2x5fGxhcmdlbHl8cGFydGx5fGVmZmVjdGl2ZWx5fGFsc28pKT8nOwpjb25zdCBSRVZFUlNFRCA9IFsKICBuZXcgUmVnRXhwKCdcXGInICsgQkUgKyBBRFYgKyAnICcgKyBVTkRPTkUgKyAnXFxiJyksCiAgbmV3IFJlZ0V4cCgnXFxiJyArIEJFICsgQURWICsgJyAoPzpibG9ja2VkfHN1c3BlbmRlZHxmcm96ZW58aGFsdGVkfHB1dCBvbiBob2xkKSg/OiBpbiBjb3VydFxcYnwgYnkgKD86YSB8YW4gfHRoZSApPyg/OlthLXpdKyApezAsMn0/JyArIEFDVE9SICsgJ1xcYiknKSwKICBuZXcgUmVnRXhwKCdcXGInICsgQUNUT1IgKyAnXFxiW14uIT87LF17MCw0MH0/XFxiJyArIFVORE8gKyAnXFxiJyksCiAgbmV3IFJlZ0V4cCgnXFxiJyArIEJFICsgQURWICsgJyAoPzpydWxlZHxtYWRlfHJlbmRlcmVkfGRlY2xhcmVkKSAoPzp1bmVuZm9yY2VhYmxlfHVuY29uc3RpdHV0aW9uYWx8aW52YWxpZClcXGJ8XFxiKD86aXN8YXJlKSAoPzpub3cgKT91bmVuZm9yY2VhYmxlXFxiJyksCiAgL1xiKD86aXN8YXJlKSBubyBsb25nZXIgKD86aW4gKD86Zm9yY2V8ZWZmZWN0fHBsYWNlKXxvbiB0aGUgYm9va3N8dGhlIGxhd3xlbmZvcmNlZHxlbmZvcmNlYWJsZSlcYi8sCiAgbmV3IFJlZ0V4cCgnXFxiKD86b3VyfHRoZSkgKD86W2EtejAtOVwnLV0rICl7MCwzfT8nICsgTk9VTiArICcgKD86aGFzIHxoYXZlICk/KD86c2luY2UgfHF1aWV0bHkgKT8oPzpleHBpcmVkfGxhcHNlZHxyYW4gb3V0fHN1bnNldCg/OnRlZCk/KVxcYicpLAogIG5ldyBSZWdFeHAoJ1xcYndlICg/OmhhdmUgfGxhdGVyIHx0aGVuICk/bG9zdCAoPzpvdXJ8dGhlfHRoYXQpICg/OlthLXowLTlcJy1dKyApezAsM30/JyArIE5PVU4gKyAnXFxiJyksCiAgLy8gaGVhZGxpbmUgc3R5bGU6ICJyZW50IGNhcDogc3RydWNrIGRvd24iCiAgbmV3IFJlZ0V4cCgnXFxiJyArIE5PVU4gKyAnKD86ICg/OndlfHRlbmFudHN8bWVtYmVyc3x3b3JrZXJzKSAoPzpoYWQgKT9bYS16IF17MCwyMH0/KT8gPyg/Ojp8LHwgLSkgPyg/Om5vdyApPycgKyBVTkRPTkUgKyAnXFxiJyksCl07CmNvbnN0IEJBQ0sgPSAnKD86ZGVmZW5kZWR8cHJvdGVjdGVkfHJlc3RvcmVkfHNhdmVkfHByZXNlcnZlZHx1cGhlbGR8cmVpbnN0YXRlZHx3b24gYmFja3xrZXB0fGhlbGQgb24gdG8pJzsKY29uc3QgVEhSRUFUID0gJyg/OnJlcGVhbHxvdmVydHVybnx3ZWFrZW58Z3V0fHJvbGwgYmFja3xwcmVlbXB0fHVuZG98c3RyaWtlIGRvd258a2lsbHxzY3JhcHx3YXRlciBkb3dufGVuZCknOwpjb25zdCBERUZFTkRFRCA9IFsKICBuZXcgUmVnRXhwKCdcXGInICsgV0hPICsgJyAoPzpoZXJlICk/KD86aGF2ZSB8aGFzIHxhbHNvIHx0aGVuIHxsYXRlciApPyg/OnN1Y2Nlc3NmdWxseSApPycgKyBCQUNLICsgJ1xcYlteLiE/O117MCw2MH0/XFxiJyArIE5PVU4gKyAnXFxiJyksCiAgbmV3IFJlZ0V4cCgnXFxiJyArIFdITyArICcgKD86aGVyZSApPyg/OmhhdmUgfHRoZW4gKT8oPzpzdWNjZXNzZnVsbHkgKT8oPzpkZWZlYXRlZHxiZWF0IGJhY2t8YmVhdHxzdG9wcGVkfGJsb2NrZWR8Zm91Z2h0IG9mZnx0dXJuZWQgYmFjaylcXGJbXi4hPztdezAsNDB9Pyg/OlxcYig/OnJlcGVhbHxyb2xsYmFjaylcXGJ8XFxiKD86YXR0ZW1wdHM/fGVmZm9ydHM/fGJpbGxzP3xtb3Zlcz98cHVzaHxsYXdzdWl0fGNhbXBhaWduKVxcYlteLiE/O117MCwyNX0/XFxiJyArIFRIUkVBVCArICdcXGIpJyksCiAgbmV3IFJlZ0V4cCgnXFxiKD86b3VyfHdlIGdvdCAoPzp0aGV8b3VyKSkgKD86W2EtejAtOVwnLV0rICl7MCw0fT8nICsgTk9VTiArICcgKD86d2FzIHx3ZXJlIHxpcyB8Z290ICk/KD86c3VjY2Vzc2Z1bGx5ICk/KD86dXBoZWxkfHJlc3RvcmVkfHJlaW5zdGF0ZWR8c3Vydml2ZWR8c3RpbGwgc3RhbmRzKVxcYicpLAogIG5ldyBSZWdFeHAoJ1xcYig/OmF0dGVtcHR8ZWZmb3J0fHB1c2h8YmlsbHxsYXdzdWl0KSB0byAnICsgVEhSRUFUICsgJyAoPzpvdXJ8dGhlKSAoPzpbYS16MC05XCctXSsgKXswLDR9PycgKyBOT1VOICsgJyAoPzpmYWlsZWR8d2FzIGRlZmVhdGVkfGRpZWR8d2FzIGRpc21pc3NlZHx3YXMgcmVqZWN0ZWQpXFxiJyksCiAgbmV3IFJlZ0V4cCgnXFxid2UgKD86c3VjY2Vzc2Z1bGx5ICk/JyArIEJBQ0sgKyAnICg/Oml0fHRoZW0pXFxifFxcYndlICg/OmdvdHx3b24pICg/Oml0fHRoZW0pICg/OmJhY2t8cmVzdG9yZWR8cmVpbnN0YXRlZClcXGInKSwKXTsKLy8gT25seSB0aHJlYXRlbmVkLCBub3QgZG9uZQpjb25zdCBBVFRFTVBUID0gL1xiKD86dHJpZWR8dHJ5aW5nfGF0dGVtcHRzP3xlZmZvcnRzP3x0aHJlYXQoPzpzfGVuc3xlbmVkKT98c2Vlayg/OnN8aW5nKT98bW92ZXM/fHB1c2goPzppbmcpP3xmaWdodCg/OmluZyk/fHJpc2t8YmlsbHx2b3RlfGFza2VkfHdhbnRzP3xwbGFucz8pICg/OnRvIHxvZiBiZWluZyApfFxiKD86Y291bGR8d291bGR8bWF5fG1pZ2h0fHdpbGwpICg/OmJlfGhhdmUpXGJ8XGIoPzpyZWZ1c2VkfGRlY2xpbmVkfGZhaWxlZCkgdG9cYnxcYmFza2VkIFteLiE/O117MCwzMH0/XGJ0b1xiLzsKY29uc3QgUFJPTk9VTiA9IC9cYig/Oml0fHRoZW18dGhhdCAoPzpsYXd8d2lufHJ1bGV8Y2FwfGJhbnxvcmRpbmFuY2UpfHRoZSAoPzpsYXd8b3JkaW5hbmNlfGNhcHxiYW58cnVsZXxtZWFzdXJlKSlcYi87CgpmdW5jdGlvbiBoaXQocGF0dGVybnMsIHQpIHsKICBmb3IgKGNvbnN0IHJlIG9mIHBhdHRlcm5zKSB7CiAgICBjb25zdCBtID0gcmUuZXhlYyh0KTsKICAgIGlmICghbSkgY29udGludWU7CiAgICBjb25zdCBzID0gc2NvcGUodCwgbS5pbmRleCwgbS5pbmRleCArIG1bMF0ubGVuZ3RoKTsKICAgIGlmICghKHMubmVnYXRlZCB8fCBzLnBsYW5uZWQgfHwgcy5oeXBvdGhldGljYWwgfHwgcy5hc2tlZCkpIHJldHVybiBtOwogIH0KICByZXR1cm4gbnVsbDsKfQoKZnVuY3Rpb24gc2lnbmFsKHMsIGNvZGUsIHN0cmVuZ3RoLCBtYXRjaCkgewogIHJldHVybiB7IGRpbTogJ3Jvb3QnLCBjb2RlLCBwb2xhcml0eTogY29kZSA9PT0gJ3dpbi1yZXZlcnNlZCcgPyAtMSA6IDEsIHN0cmVuZ3RoLCBpOiBzLmksIHF1b3RlOiBzLnRleHQsIG1hdGNoIH07Cn0KCi8vIFRoZSBzZW50ZW5jZSBiZWZvcmUsIG9ubHkgaWYgaXQgc2l0cyBpbiB0aGUgc2FtZSBibG9jayBvciB1bmRlciB0aGUgc2FtZSBoZWFkaW5nCmZ1bmN0aW9uIGJlZm9yZShzZW50ZW5jZXMsIG4pIHsKICBjb25zdCBzID0gc2VudGVuY2VzW25dLCBwID0gc2VudGVuY2VzW24gLSAxXTsKICBpZiAoIXAgfHwgcC51cmwgIT09IHMudXJsIHx8IHAubm9ybS5sZW5ndGggPiA2MDApIHJldHVybiAnJzsKICByZXR1cm4gcC5ibG9jayA9PT0gcy5ibG9jayB8fCAocy5oZWFkaW5nICYmIHAuaGVhZGluZyA9PT0gcy5oZWFkaW5nKSA/IHAubm9ybSA6ICcnOwp9CgpmdW5jdGlvbiBkZXRlY3Qoc2VudGVuY2VzLCBjdHgpIHsKICBjb25zdCBvdXQgPSBbXTsKICBjb25zdCBuYW1lID0gU3RyaW5nKChjdHggJiYgY3R4Lm5hbWUpIHx8ICcnKS50b0xvd2VyQ2FzZSgpOwogIHNlbnRlbmNlcy5mb3JFYWNoKChzLCBuKSA9PiB7CiAgICBjb25zdCB0ID0gcy5ub3JtOwogICAgLy8gY2hlYXAgZ2F0ZSBrZWVwcyBsb25nIHBhZ2VzIGZhc3QKICAgIGlmICh0Lmxlbmd0aCA+IDYwMCkgcmV0dXJuOwogICAgY29uc3QgcHJldiA9IFBST05PVU4udGVzdCh0KSA/IGJlZm9yZShzZW50ZW5jZXMsIG4pIDogJyc7CiAgICBpZiAoIVJVTEUudGVzdCh0KSAmJiAhL1xiKD86cmVwZWFsfHJvbGxiYWNrKVxiLy50ZXN0KHQpICYmICEocHJldiAmJiBSVUxFLnRlc3QocHJldikpKSByZXR1cm47CgogICAgY29uc3QgbmFtZWQgPSBuYW1lICYmIHQuaW5jbHVkZXMobmFtZSArICcgd29uICcpOwogICAgY29uc3QgaGVhZGVkID0gV0lOX0hFQURJTkcudGVzdChTdHJpbmcocy5oZWFkaW5nIHx8ICcnKS50b0xvd2VyQ2FzZSgpKTsKICAgIC8vICJpdCIgcG9pbnRzIGJhY2sgdG8gYSB3aW4gbmFtZWQganVzdCBiZWZvcmUKICAgIGNvbnN0IGNhcnJpZWQgPSAhIXByZXYgJiYgUlVMRS50ZXN0KHByZXYpICYmIChPVVJTLnRlc3QocHJldikgfHwgaGVhZGVkKSAmJiAhQkFELnRlc3QocHJldikgJiYgIU9VUl9ET0lORy50ZXN0KHByZXYpICYmICFBVFRFTVBULnRlc3QocHJldik7CiAgICBjb25zdCBvdXJzID0gbmFtZWQgfHwgT1VSUy50ZXN0KHQpIHx8IChoZWFkZWQgJiYgUlVMRS50ZXN0KHQpKSB8fCBjYXJyaWVkOwoKICAgIGNvbnN0IGQgPSBoaXQoREVGRU5ERUQsIHQpOwogICAgLy8gYSBiYXJlICJ3ZSBrZXB0IGl0IiBuZWVkcyBhIGtub3duIHdpbiB0byBwb2ludCBhdAogICAgaWYgKGQgJiYgKFJVTEUudGVzdCh0KSB8fCAvXGIoPzpyZXBlYWx8cm9sbGJhY2spLy50ZXN0KHQpIHx8IGNhcnJpZWQpICYmICFCQUQudGVzdChkWzBdKSAmJiBzdWJqZWN0KHMsIGN0eCkgIT09ICdvdGhlcicpIHsKICAgICAgb3V0LnB1c2goc2lnbmFsKHMsICd3aW4tZGVmZW5kZWQnLCAyLCBkWzBdKSk7CiAgICAgIHJldHVybjsKICAgIH0KICAgIGNvbnN0IHIgPSBoaXQoUkVWRVJTRUQsIHQpOwogICAgaWYgKCFyIHx8ICFvdXJzIHx8IEJBRC50ZXN0KHQpIHx8IE9VUl9ET0lORy50ZXN0KHQpIHx8IEFUVEVNUFQudGVzdCh0KSkgcmV0dXJuOwogICAgLy8gYW5vdGhlciBzdWJqZWN0IGlzIGZpbmUgb25seSB3aGVuIHNvbWVvbmUgd2l0aCBwb3dlciBkaWQgdGhlIHVuZG9pbmcKICAgIGlmIChzdWJqZWN0KHMsIGN0eCkgPT09ICdvdGhlcicgJiYgIUhBU19BQ1RPUi50ZXN0KHQpKSByZXR1cm47CiAgICBvdXQucHVzaChzaWduYWwocywgJ3dpbi1yZXZlcnNlZCcsIDIsIHJbMF0pKTsKICB9KTsKICByZXR1cm4gb3V0Owp9Cgptb2R1bGUuZXhwb3J0cyA9IHsgbmFtZTogJ2R1cmFiaWxpdHknLCBkZXRlY3QgfTsKCn0KfSxDPXt9O2Z1bmN0aW9uIHJlcShwKXtpZighQ1twXSl7Q1twXT17ZXhwb3J0czp7fX07TVtwXShDW3BdLENbcF0uZXhwb3J0cyxyZXEpfXJldHVybiBDW3BdLmV4cG9ydHN9cmV0dXJuIHJlcX0pKCk7Ci8qIFRoZSBzYW1lIHJ1bGUgZW5naW5lIHJ1bnMgaGVyZSBhbmQgaW4gdGhlIGNyYXdsZXIuIE5vIEFJLiAqLwpjb25zdCBZRUFSPW5ldyBEYXRlKCkuZ2V0RnVsbFllYXIoKTsKZnVuY3Rpb24gcGFjayh4KXtyZXR1cm57ZW5vdWdoOiEheC5lbm91Z2gsZmluZGluZ3M6eC5maW5kaW5ncy5tYXAoZj0+e2NvbnN0IGU9KGYuZXZpZGVuY2V8fFtdKS5tYXAocT0+KHt0OlN0cmluZyhxLnF1b3RlKSx1Oi9eaHR0cHM/OlwvXC8vLnRlc3QocS51cmx8fCcnKT9xLnVybDonJyxubzohIXEuYWdhaW5zdH0pKTtyZXR1cm57czpTdHJpbmcoZi5zdGF0dXMpLGE6U3RyaW5nKGYud2h5KSxiOlN0cmluZyhmLmNhdmVhdHx8JycpLGw6KGUuZmluZChxPT4hcS5ubyl8fHt9KS50fHwnJyxlfX0pLGFza3M6eC5xdWVzdGlvbnMubWFwKFN0cmluZyksYWJvdXQ6U3RyaW5nKHguYWJvdXR8fCcnKSxob21lOih4LnByb2ZpbGU/Lmlzc3Vlc3x8W10pLmluY2x1ZGVzKCdob3VzaW5nJyksdXJsOlN0cmluZyh4LnVybHx8eC5yZWFkPy5bMF0/LnVybHx8JycpLHJlYWQ6KHgucmVhZHx8W10pLmZpbHRlcihwPT4vXmh0dHBzPzovLnRlc3QocC51cmwpKS5tYXAocD0+KHt1OnAudXJsLHQ6U3RyaW5nKHAudGl0bGV8fHAudXJsKX0pKX19CmNvbnN0IGNoZWNrVGV4dD0odGV4dCxuYW1lLHJldik9PnBhY2soRU5HSU5FKCdpbmRleC5qcycpLmNoZWNrKHRleHQse25hbWUseWVhcjpZRUFSLHJldmVudWU6cmV2PytyZXY6bnVsbH0pKTsKLyogVGhlIHRocmVlIHF1ZXN0aW9ucyBjb21lIGZyb20gdGhlIGdpdmVyJ3Mgb3duIHByaW5jaXBsZXM7IGFzayA9IHdoYXQgdGhlIG90aGVyIHBlcnNvbiBtYXkgc2F5IGFib3V0IGl0ICovCmNvbnN0IEZJVD1be3E6J0RvZXMgaXQgd29yayBvbiByb290IGNhdXNlcz8nLGFzazonRG9lcyBpdCB3b3JrPyd9LHtxOidJcyBpdCBsZWQgYnkgdGhlIHBlb3BsZSBjbG9zZXN0IHRvIHRoZSBwcm9ibGVtPycsYXNrOidXaG8gcnVucyBpdD8nfSx7cTonSXMgaXQgaGFyZCB0byBmdW5kIGFueSBvdGhlciB3YXk/Jyxhc2s6J0RvIHRoZXkgbmVlZCB0aGUgbW9uZXk/J31dOwpjb25zdCBFRz17bmFtZTonUml2ZXJzaWRlIFJlbnRlcnMnLHRleHQ6IlJpdmVyc2lkZSBSZW50ZXJzIGlzIGEgdW5pb24gb2YgcmVudGVycyBhbmQgbmVpZ2hib3JzIG9uIHRoZSBlYXN0IHNpZGUuIFdlIGFyZSBvcmdhbml6aW5nIGluIHR3ZWx2ZSBidWlsZGluZ3MgYWNyb3NzIHRoZSBjaXR5LiBJbiAyMDIyIG91ciBtZW1iZXJzIHdvbiBhIG5ldyBjaXR5IGxhdyB0aGF0IGdpdmVzIGxhbmRsb3JkcyAxNCBkYXlzIHRvIG1ha2UgcmVwYWlycy4gV2UncmUgbGVkIGJ5IHRoZSByZW50ZXJzIHdobyBsaXZlIGluIHRoZXNlIGJ1aWxkaW5ncy4gV2UgcmVseSBvbiBtZW1iZXIgZHVlcyBhbmQgc21hbGwgZG9ub3JzLiJ9Owpjb25zdCBGSVRTPXt5ZXM6J1llcywgaXQgZml0cycsbWF5YmU6J05vdCBzdXJlIHlldCcsbm86Ik5vLCBpdCBkb2Vzbid0In07CmNvbnN0IEhPTUVRPSdXaGF0IGRpZCBoYXZpbmcgYSBob21lIG9mIHlvdXIgb3duIG1lYW4gdG8geW91PycsUVM9WyJXaGVuIGRpZCBzb21lb25lJ3MgaGVscCBjaGFuZ2UgdGhpbmdzIGZvciB5b3U/IiwiV2hhdCBoYXZlIHlvdSBnaXZlbiB0byB0aGF0IHlvdSdyZSBwcm91ZGVzdCBvZj8iLCdXaGF0IGRvIHlvdSB3YW50IHlvdXIgZ2l2aW5nIHRvIGRvPyddOwpjb25zdCBEUkFGVFM9WydUaGV5IGJ1aWxkIHBvd2VyIGluIGZyb250bGluZSBjb21tdW5pdGllcy4nLCdDaGFyaXR5IGp1c3QgdHJlYXRzIHN5bXB0b21zLicsJ1RoZXkgZG8gZ3JlYXQgd29yay4nXTsKY29uc3QgdWlkPWs9PmsrRGF0ZS5ub3coKS50b1N0cmluZygzNikrTWF0aC5yYW5kb20oKS50b1N0cmluZygzNikuc2xpY2UoMiw2KSxub3JtPW49PihufHwnJykudHJpbSgpLnRvTG93ZXJDYXNlKCksZ2Zvcj1uPT5TLmdyb3Vwcy5maW5kKGc9PmcuciYmbm9ybShnLm4pPT09bm9ybShuKSk7CmNvbnN0IGJsYW5rVD0oKT0+KHtpZDonJyx3aG86JycsZzonJyx3aHk6JycscTonJyxuOltdfSk7CmNvbnN0IGJsYW5rQz0oKT0+KHtuYW1lOicnLHVybDonJyx0ZXh0OicnLHJldjonJyxyOm51bGx9KSxmcmVzaD0oKT0+KHtzOidob21lJyxDOmJsYW5rQygpLGdyb3VwczpbXSxwbGFuczpbXSxwYWdlczpbXSxGOm51bGwsVDpibGFua1QoKSxjdXI6JycscmV0OicnLGV4OjB9KTsKbGV0IFM9ZnJlc2goKSxOPW51bGwscnVuPTAsYXBpPWxvY2F0aW9uLmhvc3RuYW1lPT09J2xvY2FsaG9zdCd8fGxvY2F0aW9uLmhvc3RuYW1lPT09JzEyNy4wLjAuMSd8fCEhd2luZG93LkJFQ0FVU0VfQVBJLGJ1c3k9ZmFsc2U7CmNvbnN0IFQ9KCk9PlMuVCxQPSgpPT5UKCkud2hvLnRyaW0oKXx8J3RoZW0nLEc9KCk9PlMuZ3JvdXBzLmZpbmQoZz0+Zy5pZD09PVMuY3VyKSxQRz0oKT0+Uy5wYWdlcy5maW5kKHA9PnAuaWQ9PT1TLmN1ciksRj0oKT0+Uy5GfHx7fSxQTD0oaWQ9Uy5jdXIpPT5TLnBsYW5zLmZpbmQocD0+cC5pZD09PWlkKSxob21leT0oKT0+Z2ZvcihUKCkuZyk/LnIuaG9tZXx8L1xiKHRlbmFudHxyZW50ZXJ8aG91c2luZ3xob21lKS9pLnRlc3QoVCgpLmcpOwovKiBzYXZpbmc6IG9uZSBwcml2YXRlIGRvY3VtZW50IHBlciBjYXJkLCBpbiB0aGUgdmlld2VyJ3Mgb3duIHNwYWNlICovCmxldCBkbHM9bnVsbCxjb2w9bnVsbCxyZWFkeT1mYWxzZSxzdXJlPScnLHNhaWQ9JycscT1Qcm9taXNlLnJlc29sdmUoKSxiYWQ9ZmFsc2U7CmZ1bmN0aW9uIHNhdmUoayx4KXtpZihjb2wpcT1xLnRoZW4oKCk9PmNvbC5kb2MoeC5pZCkuc2V0KHtrLC4uLnN0cnVjdHVyZWRDbG9uZSh4KX0pKS50aGVuKCgpPT57YmFkPWZhbHNlfSwoKT0+e2JhZD10cnVlO2lmKFMucz09PSdob21lJylkcmF3KGZhbHNlKX0pfQpmdW5jdGlvbiBkcm9wKHgpe2lmKGNvbClxPXEudGhlbigoKT0+Y29sLmRvYyh4LmlkKS5kZWxldGUoKSkuY2F0Y2goKCk9PntiYWQ9dHJ1ZX0pfQoKY29uc3QgUlVMRT10PT4vXnRoZXkgZG8gKGdyZWF0fGdvb2R8YW1hemluZykgd29ya3xedGhleSgncmV8IGFyZSkgKGdyZWF0fGdvb2R8YW1hemluZykvaS50ZXN0KHQpfHx0Lmxlbmd0aDwyMj8iV2hhdCdzIG9uZSB0aGluZyB5b3Ugc2F3IHRoZW0gZG8/IjovXGIoZnJvbnRsaW5lfG1hcmdpbmFsaXplZHxidWlsZChpbmcpPyBwb3dlcnxjYXBhY2l0eXxzeXN0ZW1pY3xncmFzc3Jvb3RzfG1vdmVtZW50fGludGVyc2VjdGlvbmFsfGxpYmVyYXRpb258b3JnYW5pemluZ3xzdGFrZWhvbGRlcnM/fGVxdWl0eSlcYi9pLnRlc3QodCk/YEhvdyB3b3VsZCB5b3Ugc2F5IHRoaXMgdG8gJHtQKCl9IGF0IGRpbm5lcj9gOi9cYihjaGFyaXR5fGNoYXJpdGllc3xvdGhlciBwZW9wbGV8bW9zdCBkb25vcnN8YmFuZC0/YWlkcz98c3ltcHRvbXMpXGIvaS50ZXN0KHQpP2Ake1AoKX0gbWF5IGhlYXIgdGhpcyBhcyBiZWluZyBhYm91dCB0aGVpciBvd24gZ2l2aW5nLiBXaGF0IGRvIHlvdSBsb3ZlIGFib3V0IHRoaXMgZ3JvdXA/YDovXGIobW9zdCBlZmZlY3RpdmV8dGhlIGJlc3R8b25seSAoZ3JvdXB8b25lcyl8c29sdmVkP3xlbmRlZD8pXGIvaS50ZXN0KHQpPydXaGF0IGhhdmUgeW91IHNlZW4gdGhhdCBtYWtlcyB5b3Ugc2F5IHRoYXQ/JzovXGQvLnRlc3QodCkmJiEvXGIoSXxteXxtZXx3ZSlcYi9pLnRlc3QodCk/J1doeSBkaWQgdGhhdCBtYXR0ZXIgdG8geW91Pyc6L1xiKEl8W01tXXl8bWV8W1d3XWUpXGIvLnRlc3QodCkmJnQubGVuZ3RoPjQ1PycnOidXaGVyZSBkbyB5b3UgY29tZSBpbnRvIHRoaXMgc3Rvcnk/JzsKLyogdGhlIGZpcnN0IHRocmVlIHF1ZXN0aW9ucyBhcmUgc2hhcmVkOiB0aGV5IGxlYWQgdG8gYSBwbGFuLCBvciB0byBhIGZvbGxvdy11cCBwYWdlICovCmZ1bmN0aW9uIGZpbigpe2lmKCFUKCkuZmxvdylyZXR1cm4gdG8oJ2FzaycpO2ZvbGxvdyhUKCkpO30KZnVuY3Rpb24gZm9sbG93KHApe1MuRj17aWQ6Jycsd2hvOnAud2hvLnRyaW0oKSxnOnAuZy50cmltKCksd2h5OnAud2h5LGFza2VkOltdLHNhaWQ6JycscmU6JycscmVGb3I6JycsbmV4dDonJ307dG8oJ2Fza2VkJyl9Ci8qIFN1Z2dlc3RzIGEgc2hvcnQgcmVwbHkgYnkgc29ydGluZyB3aGF0IHdhcyBzYWlkIGludG8gYSBraW5kIGFuZCBvZmZlcmluZyBzZXQgbGluZXMgZm9yIGl0LiBUaGUgZ2l2ZXIgZWRpdHMgaXQuICovCmNvbnN0IEhPTUVXPS9cYihob21lfGhvdXNlfGFwYXJ0bWVudHxrZXlzfHJlbnR8bGFuZGxvcmQpXGIvaSxLSU5EUz1bClsnaGFyZCcsL1xiKGxvc3R8ZGllZHxkZWF0aHxwYXNzZWQgYXdheXxzaWNrfGNhbmNlcnxldmljdGVkfGhvbWVsZXNzfGh1bmdyeXxkaXZvcmNlZD98c2NhcmVkfGFmcmFpZHxhc2hhbWVkfGFidXNlZD98Y291bGRuJ3QgYWZmb3JkfGxhaWQgb2ZmKVxiL2ksWyJUaGFuayB5b3UgZm9yIHRlbGxpbmcgbWUgdGhhdC4gSSBrbm93IGl0IGlzbid0IGVhc3kgdG8gdGFsayBhYm91dC4iLCJJJ20gcmVhbGx5IGdsYWQgeW91IHRvbGQgbWUuIEknZCBsaWtlIHRvIGhlYXIgbW9yZSwgd2hlbmV2ZXIgeW91IHdhbnQgdG8uIl1dLApbJ2RvdWJ0JywvXGIocmF0aGVyfHdhc3RlfHdvcnIoPzp5fGllZCl8c2NhbXxub3Qgc3VyZXxkb3VidHxkb24ndCAoPzp0aGlua3xzZWV8Z2V0fHVuZGVyc3RhbmR8dHJ1c3R8YmVsaWV2ZSl8ZG9lc24ndHx3b24ndHxpbnN0ZWFkfHRvbyBwb2xpdGljYWx8YnV0fHNob3VsZClcYi9pLFsiVGhhdCdzIGEgZmFpciBwb2ludCwgYW5kIEknbSBzdGlsbCB0aGlua2luZyBhYm91dCBpdC4iLCJJIGhlYXIgeW91LiBJIGRvbid0IGhhdmUgYSBwZXJmZWN0IGFuc3dlciwgYW5kIEknZCBsaWtlIHRvIGtlZXAgdGFsa2luZyBhYm91dCBpdC4iLCJZb3UgbWF5IGJlIHJpZ2h0IGFib3V0IHBhcnQgb2YgdGhhdC4gSXQgaGVscGVkIG1lIHRvIGhlYXIgaXQuIl1dLApbJ2FzaycsL1w/fFxiKHdvbmRlcig/OmVkfGluZyk/fGN1cmlvdXN8YXNrZWQgKD86aG93fHdoYXR8d2h5fGlmKSlcYi9pLFsiSSBsb3ZlIHRoYXQgeW91IGFza2VkLiBJJ2QgbGlrZSB0byBmaW5kIG91dCB3aXRoIHlvdS4iLCJUaGF0J3MgYSBnb29kIHF1ZXN0aW9uLCBhbmQgSSB3YW50IHRvIGdpdmUgeW91IGEgcmVhbCBhbnN3ZXIuIl1dLApbJ2dpdmVzJywvXGIoZ2l2ZXxnYXZlfGRvbmF0ZVtkc10/fHZvbHVudGVlcig/OmVkfHMpP3xjaHVyY2h8dGl0aGV8Zm9vZCBiYW5rKVxiL2ksWyJJIGxvdmUgdGhhdCBhYm91dCBob3cgeW91IGdpdmUuIEkgdGhpbmsgSSBsZWFybmVkIHNvbWUgb2YgaXQgZnJvbSB5b3UuIiwiSGVhcmluZyBob3cgeW91IGdpdmUgaGVscGVkIG1lIHNlZSBteSBvd24gZ2l2aW5nIGRpZmZlcmVudGx5LiJdXSwKWydzdG9yeScsLy4vLFsiVGhhbmsgeW91IGZvciB0ZWxsaW5nIG1lIHRoYXQuIEkndmUgYmVlbiB0aGlua2luZyBhYm91dCBpdCBzaW5jZS4iLCJJJ20gZ2xhZCB5b3Ugc2hhcmVkIHRoYXQgd2l0aCBtZS4gSSBkaWRuJ3Qgd2FudCB0byBmb3JnZXQgaXQuIl1dXTsKZnVuY3Rpb24gbGluZXModCl7Y29uc3QgeD10LnJlcGxhY2UoL1vigJjigJldL2csIiciKSxrPUtJTkRTLmZpbmQoaz0+a1sxXS50ZXN0KHgpKSxsPVsuLi5rWzJdXTtpZihrWzBdPT09J3N0b3J5JyYmSE9NRVcudGVzdCh4KSlsLnVuc2hpZnQoIkkga2VlcCB0aGlua2luZyBhYm91dCB0aGF0LiBIYXZpbmcgYSBob21lIGlzIGEgYmlnIHBhcnQgb2Ygd2h5IHRoaXMgbWF0dGVycyB0byBtZS4iKTtyZXR1cm4gbH0KZnVuY3Rpb24gcmVwbHkoKXtjb25zdCBmPVMuRixsPWxpbmVzKGYuc2FpZCksaT1sLmluZGV4T2YoZi5yZS50cmltKCkpO2YucmU9bFsoaSsxKSVsLmxlbmd0aF07Zi5yZUZvcj1mLnNhaWQudHJpbSgpO2RyYXcoZmFsc2UpfQphc3luYyBmdW5jdGlvbiBjcmF3bChyZXYpe2NvbnN0IGM9Uy5DO3RvKCdyZWFkaW5nJyk7Y29uc3QgbWU9KytydW47bGV0IHI9bnVsbCxlPScnO3RyeXtjb25zdCB4PWF3YWl0IGZldGNoKCcvYXBpL2NoZWNrJyx7bWV0aG9kOidQT1NUJyxoZWFkZXJzOnsnY29udGVudC10eXBlJzonYXBwbGljYXRpb24vanNvbid9LGJvZHk6SlNPTi5zdHJpbmdpZnkoe3VybDpjLnVybC50cmltKCksbmFtZTpjLm5hbWUudHJpbSgpLHJldmVudWU6cmV2fHxudWxsfSl9KSxqPWF3YWl0IHguanNvbigpO2lmKHgub2spcj1qO2Vsc2UgZT1qLmVycm9yfWNhdGNoe2U9IkNvdWxkbid0IHJlYWNoIHRoZSBhcHAuIElzIGl0IHN0aWxsIHJ1bm5pbmc/In0KaWYobWUhPT1ydW58fFMuQyE9PWN8fFMucyE9PSdyZWFkaW5nJylyZXR1cm47aWYoIXIpe049e2VycjplfHwiQ291bGRuJ3QgcmVhZCB0aGF0IHdlYnNpdGUuIn07cmV0dXJuIGRyYXcoZmFsc2UpfWMubmFtZT1jLm5hbWUudHJpbSgpfHxyLm5hbWU7Yy5yPXBhY2socik7dG8oJ2ZvdW5kJyl9CmZ1bmN0aW9uIGNoZWNrKCl7Y29uc3QgdD1UKCkud2h5LnRyaW0oKTtpZighdCl7Tj17ZXJyOidXcml0ZSBhIGZldyB3b3JkcyBmaXJzdC4nfTtyZXR1cm4gZHJhdyhmYWxzZSl9CmNvbnN0IGM9VCgpLm47aWYoYy5sZW5ndGg+PTJ8fGMuaW5jbHVkZXModCkpcmV0dXJuIGZpbigpO2NvbnN0IG1zZz1SVUxFKHQpO2MucHVzaCh0KTtpZighbXNnKXJldHVybiBmaW4oKTtOPXttc2d9O2RyYXcoZmFsc2UpOyQoJy5mb290Jykuc2Nyb2xsSW50b1ZpZXcoe2Jsb2NrOidlbmQnfSl9Cgpjb25zdCBoPSh0LHApPT5gPGgxIGlkPSJoIiB0YWJpbmRleD0iLTEiPiR7dH08L2gxPiR7cD9gPHA+JHtwfTwvcD5gOicnfWAsYj0oYSxsLGM9JycpPT5gPGJ1dHRvbiBjbGFzcz0iYnRuICR7Y30iIHR5cGU9ImJ1dHRvbiIgZGF0YS1hPSIke2F9Ij4ke2x9PC9idXR0b24+YCxmb290PXg9PmA8ZGl2IGNsYXNzPSJmb290Ij4ke3h9PC9kaXY+YCxlcnI9KCk9Pk4/LmVycj9gPHAgY2xhc3M9ImVyciIgcm9sZT0iYWxlcnQiPiR7Ti5lcnJ9PC9wPmA6Jyc7CmNvbnN0IGRlbD0oKT0+YDxwIHN0eWxlPSJtYXJnaW4tdG9wOjI4cHgiPjxidXR0b24gY2xhc3M9ImJ0biIgdHlwZT0iYnV0dG9uIiBkYXRhLWE9ImRlbCI+JHtzdXJlPT09Uy5jdXI/J1RhcCBhZ2FpbiB0byBkZWxldGUnOidEZWxldGUgdGhpcyd9PC9idXR0b24+PC9wPmA7Ci8qIHRoZSBtYWluIGJ1dHRvbiBmb2xsb3dzIHRoZSBkZWNpc2lvbjsgaWYgdGhlIGNoZWNrIHN0YXJ0ZWQgaW5zaWRlIGEgdGFsayBwbGFuLCBpdCBsZWFkcyBiYWNrIHRoZXJlICovCmZ1bmN0aW9uIHN0ZXBzKGcpe2lmKFBMKFMucmV0KSlyZXR1cm4gYignaG9tZScsJ0RvbmUnKStiKCdyZXQnLGBCYWNrIHRvIHlvdXIgdGFsayB3aXRoICR7ZXNjKFBMKFMucmV0KS53aG8pfWAsJ2dvJyk7cmV0dXJuIGcuZml0PT09J3llcyc/YignaG9tZScsJ0RvbmUnKStiKCd0YWxrJywnUGxhbiBhIHRhbGsgYWJvdXQgdGhlbScsJ2dvJyk6Zy5maXQ9PT0nbWF5YmUnJiZnLnI/YignaG9tZScsJ0RvbmUnKStiKCdjb3B5JywnQ29weSB0aGUgcXVlc3Rpb25zJywnZ28nKTpiKCdob21lJywnRG9uZScpK2IoJ25ld2MnLCdDaGVjayBhbm90aGVyIGdyb3VwJywnZ28nKX0KY29uc3QgZ2NhcmQ9Zz0+YCR7aChlc2MoZy5uKSxgWW91IHNhaWQ6ICR7RklUU1tnLmZpdF19YCl9PGRpdiBjbGFzcz0icm93Ij4ke2IoJ2dvLWZpdCcsJ0NoYW5nZSB5b3VyIGFuc3dlcicpfTwvZGl2PjxkaXYgY2xhc3M9ImJveCI+PGgyPldoYXQgd2UgZm91bmQ8L2gyPiR7Zy5yP2cuci5maW5kaW5ncy5tYXAoKGYsaSk9PmA8cD4ke0ZJVFtpXS5xfSA8Yj4ke2Yuc308L2I+PC9wPmApLmpvaW4oJycpOmA8cD5UaGlzIHdhcyBzYXZlZCBiZWZvcmUgdGhlIGNoZWNrZXIgY2hhbmdlZC48L3A+JHtiKCdyZWNoZWNrJywnQ2hlY2sgYWdhaW4nKX1gfTwvZGl2PiR7Zy5maXQ9PT0nbm8nfHwhZy5yPycnOmA8ZGl2IGNsYXNzPSJib3giPjxoMj4ke2cuZml0PT09J21heWJlJz8nQXNrIHRoZW0gYmVmb3JlIHlvdSBkZWNpZGUnOidXaGF0IHRvIGFzayB0aGVtJ308L2gyPjx1bD4ke2cuci5hc2tzLm1hcCh4PT5gPGxpPiR7eH08L2xpPmApLmpvaW4oJycpfTwvdWw+PC9kaXY+YH1gOwovKiBXaGF0IHRoZXkgYXNrZWQgZGVjaWRlcyB3aGF0IHRoZSBwYWdlIGFuc3dlcnMuIEZhY3RzIGFwcGVhciBvbmx5IGZvciBhIGNoZWNrZWQgZ3JvdXAuICovCmNvbnN0IEFTS0VEPVsuLi5GSVQubWFwKGY9PmYuYXNrKSwnSG93IGlzIGl0IGRpZmZlcmVudCBmcm9tIGhlbHBpbmcgb25lIGZhbWlseT8nXTsKY29uc3QgRElGRj0nSGVscGluZyBvbmUgZmFtaWx5IG1lZXRzIGEgbmVlZCByaWdodCBhd2F5LiBPcmdhbml6aW5nIHRyaWVzIHRvIGNoYW5nZSB3aHkgdGhlIG5lZWQgaXMgdGhlcmUuIFRoYXQgY2FuIHRha2UgeWVhcnMsIGFuZCB3aW5zIGNhbiBiZSB1bmRvbmUuIEJvdGggaGVscC4nOwpjb25zdCBORVhUPXtub25lOlsnTm90aGluZywganVzdCBzaGFyZSBpdCcsJyddLHRhbGs6WydUYWxrIG1vcmUgYWJvdXQgaXQnLCJJJ2QgbG92ZSB0byBrZWVwIHRhbGtpbmcgYWJvdXQgdGhpcy4iXSxtZWV0OlsnTGVhcm4gbW9yZSB0b2dldGhlcicsJ1dhbnQgdG8gZmluZCBvdXQgbW9yZSBhYm91dCB0aGVtIHdpdGggbWU/J10sZ2l2ZTpbJ0dpdmUgdG9nZXRoZXInLCJXb3VsZCB5b3Ugd2FudCB0byBnaXZlIHRvIHRoZW0gd2l0aCBtZT8gTm8gaXMgYSBmaW5lIGFuc3dlci4iXX07CmNvbnN0IGtub3duPWc9PiEhZ2ZvcihnKSxzYXk9Zj0+YCR7Zi5hfSR7Zi5sP2AgVGhleSBzYXk6IOKAnCR7Zi5sfeKAnWA6Jyd9JHtmLmI/JyAnK2YuYjonJ31gOwpjb25zdCBhbnN3ZXI9KHAsaSk9Pmk9PTM/RElGRjoha25vd24ocC5nKXx8L15Eb24ndCBrbm93Ly50ZXN0KGdmb3IocC5nKS5yLmZpbmRpbmdzW2ldLnMpPyJJIGRvbid0IGtub3cgeWV0LiBJJ2xsIGZpbmQgb3V0IGFuZCB0ZWxsIHlvdS4iOnNheShnZm9yKHAuZykuci5maW5kaW5nc1tpXSk7CmZ1bmN0aW9uIHBhcnRzKHApe3JldHVybntoaTpgJHtwLndob30sIHRoYW5rcyBmb3IgdGFsa2luZyB3aXRoIG1lYCxzYWlkOnAuc2FpZC50cmltKCkscmU6cC5zYWlkLnRyaW0oKSYmKHAucmV8fCcnKS50cmltKCksd2hhdDpnZm9yKHAuZyk/LnIuYWJvdXQ/YEluIHRoZWlyIHdvcmRzOiDigJwke2dmb3IocC5nKS5yLmFib3V0feKAnWA6Jycsd2h5OnAud2h5LnRyaW0oKSxxYTpwLmFza2VkLm1hcChpPT5bQVNLRURbaV0sYW5zd2VyKHAsaSldKSxuZXh0Ok5FWFRbcC5uZXh0XT8uWzFdfHwnJyx1cmw6L15odHRwczpcL1wvLy50ZXN0KGdmb3IocC5nKT8uci51cmx8fCcnKT9nZm9yKHAuZykuci51cmw6Jyd9fQpmdW5jdGlvbiBzaGVldChwKXtjb25zdCB4PXBhcnRzKHApO3JldHVybmA8aDI+JHtlc2MoeC5oaSl9PC9oMj4ke3guc2FpZD9gPGRpdj48aDM+U29tZXRoaW5nIHlvdSBzYWlkIHN0dWNrIHdpdGggbWU8L2gzPjxwPiR7ZXNjKHguc2FpZCl9PC9wPiR7eC5yZT9gPHAgc3R5bGU9Im1hcmdpbi10b3A6OHB4Ij4ke2VzYyh4LnJlKX08L3A+YDonJ308L2Rpdj5gOicnfTxkaXY+PGgzPlRoZSBncm91cCBJIHRvbGQgeW91IGFib3V0OiAke2VzYyhwLmcpfTwvaDM+JHt4LndoYXQ/YDxwPiR7ZXNjKHgud2hhdCl9PC9wPmA6Jyd9PC9kaXY+PGRpdj48aDM+SSBnaXZlIHRvIHRoZW0gYmVjYXVzZeKApjwvaDM+PHA+JHtlc2MoeC53aHkpfTwvcD48L2Rpdj4ke3gucWEubWFwKChbcSxhXSk9PmA8ZGl2PjxoMz5Zb3UgYXNrZWQ6ICR7cX08L2gzPjxwPiR7ZXNjKGEpfTwvcD48L2Rpdj5gKS5qb2luKCcnKX0ke3gubmV4dD9gPHA+PGI+JHt4Lm5leHR9PC9iPjwvcD5gOicnfSR7eC51cmw/YDxwPjxhIGhyZWY9IiR7ZXNjKHgudXJsKX0iIHRhcmdldD0iX2JsYW5rIiByZWw9Im5vb3BlbmVyIj5TZWUgdGhlaXIgd2Vic2l0ZTwvYT48L3A+YDonJ31gfQpmdW5jdGlvbiBwbGFpbihwKXtjb25zdCB4PXBhcnRzKHApO3JldHVyblt4LmhpKycuJyx4LnNhaWQmJidTb21ldGhpbmcgeW91IHNhaWQgc3R1Y2sgd2l0aCBtZTogJyt4LnNhaWQseC5yZSxgVGhlIGdyb3VwIEkgdG9sZCB5b3UgYWJvdXQgaXMgJHtwLmd9LiAke3gud2hhdH1gLnRyaW0oKSwnSSBnaXZlIHRvIHRoZW0gYmVjYXVzZeKApiAnK3gud2h5LC4uLngucWEubWFwKChbcSxhXSk9PmBZb3UgYXNrZWQ6ICR7cX1cbiR7YX1gKSx4Lm5leHQseC51cmxdLmZpbHRlcihCb29sZWFuKS5qb2luKCdcblxuJyl9CmNvbnN0IFY9ewpob21lOigpPT5gJHtoKCdZb3VyIGdpdmluZyB0b29sa2l0JywnVXNlIGFueSBvbmUgb24gaXRzIG93bi4nKX08ZGl2IGNsYXNzPSJsaXN0Ij48YnV0dG9uIGNsYXNzPSJidG4iIHR5cGU9ImJ1dHRvbiIgZGF0YS1hPSJuZXdjIj48Yj5DaGVjayBhIGdyb3VwPC9iPjxzcGFuPlNlZSBpZiBpdCBmaXRzIGhvdyB5b3Ugd2FudCB0byBnaXZlLjwvc3Bhbj48L2J1dHRvbj48YnV0dG9uIGNsYXNzPSJidG4iIHR5cGU9ImJ1dHRvbiIgZGF0YS1hPSJuZXd0Ij48Yj5QbGFuIGEgdGFsazwvYj48c3Bhbj5HZXQgcmVhZHkgdG8gdGVsbCBzb21lb25lIHdoeSB5b3UgZ2l2ZS48L3NwYW4+PC9idXR0b24+PGJ1dHRvbiBjbGFzcz0iYnRuIiB0eXBlPSJidXR0b24iIGRhdGEtYT0ibmV3ZiI+PGI+Rm9sbG93IHVwPC9iPjxzcGFuPkFmdGVyIHlvdSB0YWxrLCBtYWtlIGEgcGFnZSB0byBzaGFyZSB3aXRoIHRoZW0uPC9zcGFuPjwvYnV0dG9uPjwvZGl2PiR7Uy5ncm91cHMubGVuZ3RofHxTLnBsYW5zLmxlbmd0aHx8Uy5wYWdlcy5sZW5ndGg/YDxkaXYgY2xhc3M9InNlYyI+PGgyPlNhdmVkPC9oMj48ZGl2IGNsYXNzPSJsaXN0IiBzdHlsZT0ibWFyZ2luLXRvcDoxNHB4Ij4ke1MuZ3JvdXBzLm1hcChnPT5gPGJ1dHRvbiBjbGFzcz0iYnRuIiB0eXBlPSJidXR0b24iIGRhdGEtZz0iJHtlc2MoZy5pZCl9Ij48Yj4ke2VzYyhnLm4pfTwvYj48c3Bhbj5Hcm91cC4gJHtGSVRTW2cuZml0XX08L3NwYW4+PC9idXR0b24+YCkuam9pbignJyl9JHtTLnBsYW5zLm1hcChwPT5gPGJ1dHRvbiBjbGFzcz0iYnRuIiB0eXBlPSJidXR0b24iIGRhdGEtcD0iJHtlc2MocC5pZCl9Ij48Yj4ke2VzYyhwLndobyl9PC9iPjxzcGFuPlRhbGsgYWJvdXQgJHtlc2MocC5nKX08L3NwYW4+PC9idXR0b24+YCkuam9pbignJyl9JHtTLnBhZ2VzLm1hcChwPT5gPGJ1dHRvbiBjbGFzcz0iYnRuIiB0eXBlPSJidXR0b24iIGRhdGEtcGc9IiR7ZXNjKHAuaWQpfSI+PGI+JHtlc2MocC53aG8pfTwvYj48c3Bhbj5QYWdlIGFib3V0ICR7ZXNjKHAuZyl9PC9zcGFuPjwvYnV0dG9uPmApLmpvaW4oJycpfTwvZGl2PjwvZGl2PmA6Jyd9JHtiYWR8fChyZWFkeSYmIWNvbCYmKFMuZ3JvdXBzLmxlbmd0aHx8Uy5wbGFucy5sZW5ndGh8fFMucGFnZXMubGVuZ3RoKSk/JzxwIGNsYXNzPSJzbWFsbCIgc3R5bGU9Im1hcmdpbi10b3A6MjBweCI+WW91ciBjYXJkcyBhcmVuXCd0IGJlaW5nIHNhdmVkIHJpZ2h0IG5vdy4gVGhleVwnbGwgbGFzdCB1bnRpbCB5b3UgY2xvc2UgdGhpcyBwYWdlLjwvcD4nOicnfWAsCi8qIHRvb2wgMSAqLwpncm91cDooKT0+YCR7aChTLkMubmFtZT9gV2hhdCBpcyB0aGUgd2Vic2l0ZSBmb3IgJHtlc2MoUy5DLm5hbWUpfT9gOidXaGljaCBncm91cCBkbyB5b3Ugd2FudCB0byBjaGVjaz8nLFMuQy5uYW1lPycnOidUeXBlIHRoZWlyIHdlYnNpdGUuJyl9PGlucHV0IGlkPSJ0IiBkYXRhLWs9InVybCIgdmFsdWU9IiR7ZXNjKFMuQy51cmwpfSIgbWF4bGVuZ3RoPSIzMDAiIGF1dG9jb21wbGV0ZT0ib2ZmIiBhdXRvY2FwaXRhbGl6ZT0ib2ZmIiBzcGVsbGNoZWNrPSJmYWxzZSIgaW5wdXRtb2RlPSJ1cmwiIGFyaWEtbGFiZWxsZWRieT0iaCIgcGxhY2Vob2xkZXI9ImV4YW1wbGUub3JnIj4ke2VycigpfTxwIGNsYXNzPSJzbWFsbCIgc3R5bGU9Im1hcmdpbi10b3A6MTJweCI+QSBzY3JpcHQgcmVhZHMgdGhlaXIgcHVibGljIHBhZ2VzIGFuZCBsb29rcyBmb3Igc2V0IHdvcmRzIGFuZCBwaHJhc2VzLiBObyBBSS48L3A+JHtmb290KGIoJ3NpdGUnLCdDb250aW51ZScsJ2dvJykpfSR7YXBpPycnOmA8ZGl2IGNsYXNzPSJib3ggZmlsbCIgc3R5bGU9Im1hcmdpbi10b3A6MjhweCI+PHA+PGI+VGhpcyBwcmV2aWV3IGNhbid0IG9wZW4gb3RoZXIgd2Vic2l0ZXMuPC9iPiBUaGUgYXBwIG9uIHlvdXIgY29tcHV0ZXIgY2FuLjwvcD48ZGl2IGNsYXNzPSJyb3ciPiR7YignZWcnLCdTZWUgYSBtYWRlLXVwIGV4YW1wbGUnKX0ke2IoJ3Bhc3RlJywnUGFzdGUgdGhlaXIgd29yZHMnKX08L2Rpdj48L2Rpdj5gfWAsCnNpdGU6KCk9PmAke2goJ1Bhc3RlIHRoZSB3b3JkcyBmcm9tIHRoZWlyIHdlYnNpdGUnLCdUaGVpciBBYm91dCBwYWdlIHdvcmtzIGJlc3QuJyl9PHRleHRhcmVhIGlkPSJ0IiBkYXRhLWs9InRleHQiIG1heGxlbmd0aD0iNjAwMDAiIGFyaWEtbGFiZWxsZWRieT0iaCIgc3R5bGU9Im1heC1oZWlnaHQ6MzAwcHg7b3ZlcmZsb3c6YXV0byI+JHtlc2MoUy5DLnRleHQpfTwvdGV4dGFyZWE+JHtlcnIoKX0ke2Zvb3QoYigncmVhZCcsJ0NvbnRpbnVlJywnZ28nKSl9YCwKbW9uZXk6KCk9PmAke2goJ1doYXQgaXMgdGhlaXIgeWVhcmx5IHJldmVudWU/JywiSXQncyBvbiB0aGVpciBwdWJsaWMgdGF4IGZpbGluZy4gU2tpcCB0aGlzIGlmIHlvdSBjYW4ndCBmaW5kIGl0LiIpfTxpbnB1dCBpZD0idCIgZGF0YS1rPSJyZXYiIHZhbHVlPSIke2VzYyhTLkMucmV2KX0iIG1heGxlbmd0aD0iMTYiIGF1dG9jb21wbGV0ZT0ib2ZmIiBpbnB1dG1vZGU9Im51bWVyaWMiIGFyaWEtbGFiZWxsZWRieT0iaCIgcGxhY2Vob2xkZXI9IiQiPiR7ZXJyKCl9PHAgc3R5bGU9Im1hcmdpbi10b3A6MTRweCI+PGEgaHJlZj0iaHR0cHM6Ly9wcm9qZWN0cy5wcm9wdWJsaWNhLm9yZy9ub25wcm9maXRzLyIgdGFyZ2V0PSJfYmxhbmsiIHJlbD0ibm9vcGVuZXIiPkxvb2sgdGhlbSB1cCBpbiBOb25wcm9maXQgRXhwbG9yZXI8L2E+PC9wPiR7Zm9vdChiKCdtb25leScsUy5DLnJldi50cmltKCk/J0NoZWNrIHRoZW0nOidTa2lwJywnZ28nKSl9YCwKcmVhZGluZzooKT0+YCR7aCgnUmVhZGluZyB0aGVpciB3ZWJzaXRlJywnVGhpcyBjYW4gdGFrZSB1cCB0byBhIG1pbnV0ZS4gSXQgZ29lcyBvbmUgcGFnZSBhdCBhIHRpbWUgdG8gYmUgcG9saXRlLicpfTxkaXYgY2xhc3M9ImJveCBmaWxsIiByb2xlPSJzdGF0dXMiPiR7Tj8uZXJyP2A8cD48Yj4ke2VzYyhOLmVycil9PC9iPjwvcD5gOic8cD5SZWFkaW5n4oCmPC9wPid9PC9kaXY+JHtOPy5lcnI/Zm9vdChiKCduZXd1cmwnLCdDaGFuZ2UgdGhlIGFkZHJlc3MnKStiKCdtb25leScsJ1RyeSBhZ2FpbicsJ2dvJykpOicnfWAsCmZvdW5kOigpPT5gJHtoKCdXaGF0IHRoZSBzY3JpcHQgZm91bmQnLCJUaHJlZSBxdWVzdGlvbnMsIGFuc3dlcmVkIHNlcGFyYXRlbHkuIFRoZXJlJ3Mgbm8gb3ZlcmFsbCBzY29yZS4iKX08bGFiZWwgc3R5bGU9ImRpc3BsYXk6YmxvY2s7bWFyZ2luLXRvcDoyMHB4Ij48c3BhbiBjbGFzcz0ic21hbGwiPkdyb3VwIG5hbWU8L3NwYW4+PGlucHV0IGlkPSJ0IiBkYXRhLWs9Im5hbWUiIHZhbHVlPSIke2VzYyhTLkMubmFtZSl9IiBtYXhsZW5ndGg9IjgwIiBhdXRvY29tcGxldGU9Im9mZiIgc3R5bGU9Im1hcmdpbi10b3A6NHB4Ij48L2xhYmVsPiR7ZXJyKCl9JHtTLkMuci5lbm91Z2g/Jyc6JzxwIHN0eWxlPSJtYXJnaW4tdG9wOjE0cHgiPjxiPlRoZXJlIHdhcyB2ZXJ5IGxpdHRsZSB0ZXh0IHRvIHJlYWQsPC9iPiBzbyBtb3N0IGFuc3dlcnMgd2lsbCBiZSAiRG9uXCd0IGtub3cgeWV0LiI8L3A+J30ke1MuQy5yLmZpbmRpbmdzLm1hcCgoZixpKT0+YDxkaXYgY2xhc3M9ImJveCI+PGRpdiBjbGFzcz0iaGVhZCI+PGgyPiR7RklUW2ldLnF9PC9oMj48c3BhbiBjbGFzcz0idGFnIj4ke2VzYyhmLnMpfTwvc3Bhbj48L2Rpdj48cD4ke2VzYyhmLmEpfTwvcD4ke2YuZS5tYXAocT0+YDxkaXYgY2xhc3M9ImJveCBmaWxsIj48cCBjbGFzcz0ic21hbGwiPiR7cS5ubz8nQWxzbyB3b3J0aCBrbm93aW5nJzonVGhlaXIgd29yZHMnfSR7cS51P2AsIDxhIGhyZWY9IiR7ZXNjKHEudSl9IiB0YXJnZXQ9Il9ibGFuayIgcmVsPSJub29wZW5lciI+ZnJvbSB0aGlzIHBhZ2U8L2E+YDonJ308L3A+PHA+JHtlc2MocS50KX08L3A+PC9kaXY+YCkuam9pbignJyl9JHtmLmI/YDxwPjxiPkdvb2QgdG8ga25vdzo8L2I+ICR7ZXNjKGYuYil9PC9wPmA6Jyd9PC9kaXY+YCkuam9pbignJyl9JHtTLkMuci5yZWFkLmxlbmd0aD9gPGRldGFpbHMgY2xhc3M9ImJveCI+PHN1bW1hcnk+UGFnZXMgaXQgcmVhZCAoJHtTLkMuci5yZWFkLmxlbmd0aH0pPC9zdW1tYXJ5Pjx1bD4ke1MuQy5yLnJlYWQubWFwKHA9PmA8bGkgc3R5bGU9Im92ZXJmbG93LXdyYXA6YW55d2hlcmUiPjxhIGhyZWY9IiR7ZXNjKHAudSl9IiB0YXJnZXQ9Il9ibGFuayIgcmVsPSJub29wZW5lciI+JHtlc2MocC50KX08L2E+PC9saT5gKS5qb2luKCcnKX08L3VsPjwvZGV0YWlscz5gOicnfTxwIGNsYXNzPSJzbWFsbCIgc3R5bGU9Im1hcmdpbi10b3A6MTZweCI+VGhlIHNjcmlwdCBvbmx5IG1hdGNoZXMgd29yZHMsIGFuZCBpdCBtaXNzZXMgdGhpbmdzLiAiRG9uJ3Qga25vdyB5ZXQiIG1lYW5zIGl0IGRpZG4ndCBmaW5kIGl0LCBub3QgdGhhdCBpdCBpc24ndCB0cnVlLjwvcD4ke2Zvb3QoYignZ28tZml0JywnQ29udGludWUnLCdnbycpKX1gLApmaXQ6KCk9PmAke2goJ0RvZXMgaXQgZml0IGhvdyB5b3Ugd2FudCB0byBnaXZlPycsJ1lvdSBkZWNpZGUuIFlvdSBjYW4gY2hhbmdlIHRoaXMgbGF0ZXIuJyl9PGRpdiBjbGFzcz0ibGlzdCI+JHtPYmplY3QuZW50cmllcyhGSVRTKS5tYXAoKFtrLGxdKT0+YDxidXR0b24gY2xhc3M9ImJ0biIgdHlwZT0iYnV0dG9uIiBkYXRhLWY9IiR7a30iPiR7bH08L2J1dHRvbj5gKS5qb2luKCcnKX08L2Rpdj5gLApjYXJkOigpPT5gJHtnY2FyZChHKCkpfSR7Zm9vdChzdGVwcyhHKCkpKX08cCBjbGFzcz0ic21hbGwiIHJvbGU9InN0YXR1cyIgc3R5bGU9Im1hcmdpbi10b3A6MTJweCI+JHtzYWlkfTwvcD4ke2RlbCgpfWAsCi8qIHRvb2wgMiAqLwp3aG86KCk9PmAke2goVCgpLmZsb3c/J1dobyBkaWQgeW91IHRhbGsgdG8/JzonV2hvIGRvIHlvdSB3YW50IHRvIHRhbGsgdG8/Jyl9PGlucHV0IGlkPSJ0IiBkYXRhLWs9IndobyIgdmFsdWU9IiR7ZXNjKFQoKS53aG8pfSIgbWF4bGVuZ3RoPSIzMCIgYXV0b2NvbXBsZXRlPSJvZmYiIGFyaWEtbGFiZWxsZWRieT0iaCI+JHtlcnIoKX08ZGl2IGNsYXNzPSJyb3ciPiR7WydNb20nLCdEYWQnLCdNeSBzaXN0ZXInXS5tYXAoeD0+YDxidXR0b24gY2xhc3M9ImJ0biIgdHlwZT0iYnV0dG9uIiBkYXRhLXc9IiR7eH0iPiR7eH08L2J1dHRvbj5gKS5qb2luKCcnKX08L2Rpdj4ke2Zvb3QoYignd2hvJywnQ29udGludWUnLCdnbycpKX1gLAphYm91dDooKT0+YCR7aChUKCkuZmxvdz8nV2hpY2ggZ3JvdXAgZGlkIHlvdSB0YWxrIGFib3V0Pyc6YFdoYXQgZG8geW91IHdhbnQgdG8gdGVsbCAke2VzYyhQKCkpfSBhYm91dD9gLCdBIGdyb3VwIHlvdSBnaXZlIHRvLicpfSR7Uy5ncm91cHMubGVuZ3RoP2A8ZGl2IGNsYXNzPSJsaXN0Ij4ke1MuZ3JvdXBzLm1hcChnPT5gPGJ1dHRvbiBjbGFzcz0iYnRuIiB0eXBlPSJidXR0b24iIGRhdGEtbj0iJHtlc2MoZy5uKX0iPjxiPiR7ZXNjKGcubil9PC9iPjxzcGFuPllvdSBjaGVja2VkIHRoaXMgb25lPC9zcGFuPjwvYnV0dG9uPmApLmpvaW4oJycpfTwvZGl2PjxwIGNsYXNzPSJzbWFsbCIgc3R5bGU9Im1hcmdpbi10b3A6MjJweCI+T3IgdHlwZSBhbm90aGVyIG5hbWU8L3A+YDonJ308aW5wdXQgaWQ9InQiIGRhdGEtaz0iZyIgdmFsdWU9IiR7ZXNjKFQoKS5nKX0iIG1heGxlbmd0aD0iODAiIGF1dG9jb21wbGV0ZT0ib2ZmIiBhcmlhLWxhYmVsbGVkYnk9ImgiIHN0eWxlPSIke1MuZ3JvdXBzLmxlbmd0aD8nbWFyZ2luLXRvcDo4cHgnOicnfSI+JHtlcnIoKX0ke2Zvb3QoYignYWJvdXQnLCdDb250aW51ZScsJ2dvJykpfWAsCndoeTooKT0+YCR7aCgnSSBnaXZlIHRvIHRoZW0gYmVjYXVzZeKApicsJ09uZSB0cnVlIHRoaW5nIGlzIGVub3VnaC4nKX08dGV4dGFyZWEgaWQ9InQiIGRhdGEtaz0id2h5IiBtYXhsZW5ndGg9IjUwMCIgYXJpYS1sYWJlbGxlZGJ5PSJoIj4ke2VzYyhUKCkud2h5KX08L3RleHRhcmVhPiR7ZXJyKCl9PGRpdiBhcmlhLWxpdmU9InBvbGl0ZSI+JHtOPy5tc2c/YDxkaXYgY2xhc3M9ImJveCBmaWxsIj48cCBjbGFzcz0ic21hbGwiPk51ZGdlPC9wPjxwIGNsYXNzPSJiaWciPiR7ZXNjKE4ubXNnKX08L3A+JHtiKCdrZWVwJywnS2VlcCBpdCBhcyBpdCBpcycpfTwvZGl2PmA6Jyd9PC9kaXY+JHtUKCkud2h5LnRyaW0oKT8nJzpgPGRpdiBjbGFzcz0icm93Ij4ke2IoJ2V4dycsJ1RyeSBhIHJvdWdoIGV4YW1wbGUnKX08L2Rpdj5gfSR7Zm9vdChiKCdjaGVjaycsJ0NvbnRpbnVlJywnZ28nKSl9YCwKYXNrOigpPT5gJHtoKGBXaGF0IHdpbGwgeW91IGFzayAke2VzYyhQKCkpfT9gLCdTbyBpdCBiZWNvbWVzIGEgY29udmVyc2F0aW9uLicpfTxkaXYgY2xhc3M9Imxpc3QiPiR7Wy4uLihob21leSgpP1tIT01FUV06W10pLC4uLlFTXS5zbGljZSgwLDMpLm1hcChxPT5gPGJ1dHRvbiBjbGFzcz0iYnRuIiB0eXBlPSJidXR0b24iIGRhdGEtcT0iJHtlc2MocSl9IiBhcmlhLXByZXNzZWQ9IiR7cT09PVQoKS5xfSI+JHtxfTwvYnV0dG9uPmApLmpvaW4oJycpfTwvZGl2PmAsCnBsYW46KCk9Pntjb25zdCBwPVBMKCksYz1nZm9yKHAuZyk7cmV0dXJuYCR7aChgWW91ciB0YWxrIHdpdGggJHtlc2MocC53aG8pfWApfTxkaXYgY2xhc3M9ImJveCI+PGgyPlN0YXJ0IHdpdGg8L2gyPjxwIGNsYXNzPSJiaWciPkkgd2FudCB0byB0ZWxsIHlvdSBhYm91dCAke2VzYyhwLmcpfS4gSSBnaXZlIHRvIHRoZW0gYmVjYXVzZeKApiAke2VzYyhwLndoeSl9PC9wPjwvZGl2PjxkaXYgY2xhc3M9ImJveCI+PGgyPlRoZW4gYXNrPC9oMj48cCBjbGFzcz0iYmlnIj4ke2VzYyhwLnEpfTwvcD48L2Rpdj48ZGl2IGNsYXNzPSJib3giPjxoMj5JZiAke2VzYyhwLndobyl9IGFza3M8L2gyPiR7Yz9jLnIuZmluZGluZ3MubWFwKChmLGkpPT5gPHA+PGI+JHtGSVRbaV0uYXNrfTwvYj48YnI+JHtlc2Moc2F5KGYpKX08L3A+YCkuam9pbignJyk6YDxwPllvdSBoYXZlbid0IGNoZWNrZWQgJHtlc2MocC5nKX0uIENoZWNraW5nIGEgZ3JvdXAgc2hvd3Mgd2hhdCBwZW9wbGUgbWF5IGFzayBhYm91dCBpdC48L3A+JHtiKCdjaGsnLGBDaGVjayAke2VzYyhwLmcpfWApfWB9PC9kaXY+JHtmb290KGIoJ2hvbWUnLCdEb25lJykrYigndGFsa2VkJywnV2UgdGFsa2VkJywnZ28nKSl9PGRpdiBjbGFzcz0icm93IiBzdHlsZT0ibWFyZ2luLXRvcDoyOHB4Ij4ke2IoJ3JlZG8nLCdDaGFuZ2UgdGhpcyBwbGFuJyl9JHtiKCdkZWwnLHN1cmU9PT1TLmN1cj8nVGFwIGFnYWluIHRvIGRlbGV0ZSc6J0RlbGV0ZSB0aGlzJyl9PC9kaXY+YH0sCi8qIHRvb2wgMyAqLwp3aGljaDooKT0+YCR7aCgnV2hpY2ggdGFsayBhcmUgeW91IGZvbGxvd2luZyB1cCBvbj8nKX08ZGl2IGNsYXNzPSJsaXN0Ij4ke1MucGxhbnMubWFwKHA9PmA8YnV0dG9uIGNsYXNzPSJidG4iIHR5cGU9ImJ1dHRvbiIgZGF0YS1mcD0iJHtlc2MocC5pZCl9Ij48Yj4ke2VzYyhwLndobyl9PC9iPjxzcGFuPkFib3V0ICR7ZXNjKHAuZyl9PC9zcGFuPjwvYnV0dG9uPmApLmpvaW4oJycpfTxidXR0b24gY2xhc3M9ImJ0biIgdHlwZT0iYnV0dG9uIiBkYXRhLWE9Im5ld3QyIj48Yj5Bbm90aGVyIHRhbGs8L2I+PHNwYW4+T25lIHlvdSBkaWRuJ3QgcGxhbiBoZXJlPC9zcGFuPjwvYnV0dG9uPjwvZGl2PmAsCmFza2VkOigpPT5gJHtoKGBXaGF0IGRpZCAke2VzYyhGKCkud2hvKX0gYXNrIGFib3V0P2AsJ1RoZSBwYWdlIHdpbGwgYW5zd2VyIHRoZXNlLiBQaWNrIGFueSB0aGF0IGNhbWUgdXAuJyl9PGRpdiBjbGFzcz0ibGlzdCI+JHtBU0tFRC5tYXAoKHEsaSk9PnRydWU/YDxidXR0b24gY2xhc3M9ImJ0biIgdHlwZT0iYnV0dG9uIiBkYXRhLWFzPSIke2l9IiBhcmlhLXByZXNzZWQ9IiR7RigpLmFza2VkLmluY2x1ZGVzKGkpfSI+JHtxfTwvYnV0dG9uPmA6JycpLmpvaW4oJycpfTwvZGl2PiR7RigpLmFza2VkLmxlbmd0aCYmIWtub3duKEYoKS5nKT9gPHAgY2xhc3M9InNtYWxsIiBzdHlsZT0ibWFyZ2luLXRvcDoxNnB4Ij5Zb3UgaGF2ZW4ndCBjaGVja2VkICR7ZXNjKEYoKS5nKX0sIHNvIHRoZSBwYWdlIHdpbGwgc2F5IHlvdSdsbCBmaW5kIG91dC48L3A+YDonJ30ke2Zvb3QoYignYXNrZWQnLEYoKS5hc2tlZC5sZW5ndGg/J0NvbnRpbnVlJzonTm90aGluZyBjYW1lIHVwJywnZ28nKSl9YCwKc2FpZDooKT0+YCR7aChgV2hhdCBkaWQgJHtlc2MoRigpLndobyl9IHNheSB0aGF0IHN0dWNrIHdpdGggeW91P2AsYCR7ZXNjKEYoKS53aG8pfSB3aWxsIHJlYWQgdGhpcywgc28gbGVhdmUgb3V0IGFueXRoaW5nIHByaXZhdGUuYCl9PHRleHRhcmVhIGlkPSJ0IiBkYXRhLWs9InNhaWQiIG1heGxlbmd0aD0iNDAwIiBhcmlhLWxhYmVsbGVkYnk9ImgiIHBsYWNlaG9sZGVyPSJZb3UgdG9sZCBtZSBhYm91dOKApiI+JHtlc2MoRigpLnNhaWQpfTwvdGV4dGFyZWE+JHtmb290KGIoJ3NhaWQnLEYoKS5zYWlkLnRyaW0oKT8nQ29udGludWUnOidTa2lwJywnZ28nKSl9YCwKcmU6KCk9PmAke2goYFlvdXIgcmVwbHkgdG8gJHtlc2MoRigpLndobyl9YCwnSGVyZSBpcyBhIHBsYWNlIHRvIHN0YXJ0LiBDaGFuZ2UgaXQgc28gaXQgc291bmRzIGxpa2UgeW91LicpfTxkaXYgY2xhc3M9ImJveCI+PHAgY2xhc3M9InNtYWxsIj4ke2VzYyhGKCkud2hvKX0gc2FpZDwvcD48cD4ke2VzYyhGKCkuc2FpZCl9PC9wPjwvZGl2Pjx0ZXh0YXJlYSBpZD0idCIgZGF0YS1rPSJyZSIgbWF4bGVuZ3RoPSI1MDAiIGFyaWEtbGFiZWxsZWRieT0iaCI+JHtlc2MoRigpLnJlKX08L3RleHRhcmVhPjxkaXYgY2xhc3M9InJvdyI+JHtiKCdyZWRyYWZ0JywnVHJ5IGFub3RoZXInKX08L2Rpdj4ke2Zvb3QoYigncmUnLEYoKS5yZS50cmltKCk/J0NvbnRpbnVlJzonU2tpcCcsJ2dvJykpfWAsCm5leHQ6KCk9PmAke2goJ1doYXQgd291bGQgeW91IGxpa2UgdG8gaGFwcGVuIG5leHQ/JywnVGhpcyBiZWNvbWVzIHRoZSBsYXN0IGxpbmUgb2YgdGhlIHBhZ2UuJyl9PGRpdiBjbGFzcz0ibGlzdCI+JHtPYmplY3QuZW50cmllcyhORVhUKS5tYXAoKFtrLHZdKT0+YDxidXR0b24gY2xhc3M9ImJ0biIgdHlwZT0iYnV0dG9uIiBkYXRhLW54PSIke2t9IiBhcmlhLXByZXNzZWQ9IiR7RigpLm5leHQ9PT1rfSI+JHt2WzBdfTwvYnV0dG9uPmApLmpvaW4oJycpfTwvZGl2PmAsCnBhZ2U6KCk9PmAke2goYEEgcGFnZSBmb3IgJHtlc2MoUEcoKS53aG8pfWAsJ1RoaXMgaXMgd2hhdCB0aGV5IHdpbGwgc2VlLicpfTxkaXYgY2xhc3M9ImJveCBwYWdlIj4ke3NoZWV0KFBHKCkpfTwvZGl2PiR7Zm9vdChiKCdob21lJywnRG9uZScpK2IoJ2NvcHlwZycsJ0NvcHkgYXMgYSBtZXNzYWdlJywnZ28nKSl9PHAgY2xhc3M9InNtYWxsIiByb2xlPSJzdGF0dXMiIHN0eWxlPSJtYXJnaW4tdG9wOjEycHgiPiR7c2FpZH08L3A+PGRpdiBjbGFzcz0icm93IiBzdHlsZT0ibWFyZ2luLXRvcDoyOHB4Ij4ke2Rscz9iKCdmaWxlJywnU2F2ZSBhcyBhIGZpbGUnKTonJ30ke2IoJ3JlZG9wZycsJ0NoYW5nZSB0aGlzIHBhZ2UnKX0ke2IoJ2RlbCcsc3VyZT09PVMuY3VyPydUYXAgYWdhaW4gdG8gZGVsZXRlJzonRGVsZXRlIHRoaXMnKX08L2Rpdj5gfTsKY29uc3QgTEFCPXtncm91cDpbJ0NoZWNrIGEgZ3JvdXAnLDEsNF0sc2l0ZTpbJ0NoZWNrIGEgZ3JvdXAnLDEsNF0sbW9uZXk6WydDaGVjayBhIGdyb3VwJywyLDRdLHJlYWRpbmc6WydDaGVjayBhIGdyb3VwJywyLDRdLGZvdW5kOlsnQ2hlY2sgYSBncm91cCcsMyw0XSxmaXQ6WydDaGVjayBhIGdyb3VwJyw0LDRdLGNhcmQ6WydDaGVjayBhIGdyb3VwJ10sd2hvOlsnUGxhbiBhIHRhbGsnLDEsNF0sYWJvdXQ6WydQbGFuIGEgdGFsaycsMiw0XSx3aHk6WydQbGFuIGEgdGFsaycsMyw0XSxhc2s6WydQbGFuIGEgdGFsaycsNCw0XSxwbGFuOlsnUGxhbiBhIHRhbGsnXSx3aGljaDpbJ0ZvbGxvdyB1cCddLGFza2VkOlsnRm9sbG93IHVwJywxLDRdLHNhaWQ6WydGb2xsb3cgdXAnLDIsNF0scmU6WydGb2xsb3cgdXAnLDMsNF0sbmV4dDpbJ0ZvbGxvdyB1cCcsNCw0XSxwYWdlOlsnRm9sbG93IHVwJ119Owpjb25zdCBQUkVWPXtncm91cDonaG9tZScsc2l0ZTonZ3JvdXAnLG1vbmV5Oidncm91cCcscmVhZGluZzonbW9uZXknLGZvdW5kOidtb25leScsZml0Oidmb3VuZCcsY2FyZDonaG9tZScsd2hvOidob21lJyxhYm91dDond2hvJyx3aHk6J2Fib3V0Jyxhc2s6J3doeScscGxhbjonaG9tZScsd2hpY2g6J2hvbWUnLGFza2VkOidob21lJyxzYWlkOidhc2tlZCcscmU6J3NhaWQnLG5leHQ6J3JlJyxwYWdlOidob21lJ307CmZ1bmN0aW9uIG9rKHMpe3JldHVybiBzPT09J2hvbWUnfHxzPT09J2dyb3VwJ3x8cz09PSd3aG8nfHxzPT09J3NpdGUnfHwoKHM9PT0nbW9uZXknfHxzPT09J3JlYWRpbmcnKSYmKFMuQy50ZXh0LnRyaW0oKXx8Uy5DLnVybC50cmltKCkpKXx8KHM9PT0nZm91bmQnJiZTLkMucil8fChzPT09J2ZpdCcmJihTLkMucnx8RygpKSl8fChzPT09J2NhcmQnJiZHKCkpfHwocz09PSdwbGFuJyYmUEwoKSl8fHM9PT0nd2hpY2gnfHwoWydhc2tlZCcsJ3NhaWQnLCdyZScsJ25leHQnXS5pbmNsdWRlcyhzKSYmUy5GKXx8KHM9PT0ncGFnZScmJlBHKCkpfHwocz09PSdhYm91dCcmJlQoKS53aG8udHJpbSgpKXx8KHM9PT0nd2h5JyYmVCgpLmcudHJpbSgpKXx8KHM9PT0nYXNrJyYmVCgpLndoeS50cmltKCkpfQpmdW5jdGlvbiBkcmF3KGY9dHJ1ZSl7Y29uc3QgbD1UKCkuZmxvdyYmWyd3aG8nLCdhYm91dCcsJ3doeSddLmluY2x1ZGVzKFMucyk/WydGb2xsb3cgdXAnXTpMQUJbUy5zXTskKCcjdG9wJykuaW5uZXJIVE1MPWw/YDxidXR0b24gdHlwZT0iYnV0dG9uIiBkYXRhLWE9ImJhY2siPiR7UFJFVltTLnNdPT09J2hvbWUnPydUb29sa2l0JzonQmFjayd9PC9idXR0b24+PHNwYW4+JHtsWzBdfSR7bFsxXT9gLCAke2xbMV19IG9mICR7bFsyXX1gOicnfTwvc3Bhbj5gOic8c3Bhbj5CZWNhdXNlPC9zcGFuPjxzcGFuPldpcmVmcmFtZTwvc3Bhbj4nOyQoJyNtYWluJykuaW5uZXJIVE1MPVZbUy5zXSgpO2lmKGYpe3Njcm9sbFRvKDAsMCk7JCgnI2gnKS5mb2N1cyh7cHJldmVudFNjcm9sbDp0cnVlfSl9fQpmdW5jdGlvbiBjYXJldCgpe2NvbnN0IHQ9JCgnI3QnKTt0LmZvY3VzKCk7dC5zZXRTZWxlY3Rpb25SYW5nZSh0LnZhbHVlLmxlbmd0aCx0LnZhbHVlLmxlbmd0aCl9CmZ1bmN0aW9uIHRvKHMpe3J1bisrO049bnVsbDtzdXJlPXNhaWQ9Jyc7aWYocz09PSdob21lJylTLnJldD0nJztTLnM9cztpZihsb2NhdGlvbi5oYXNoIT09JyMnK3MpbG9jYXRpb24uaGFzaD1zO2RyYXcoKX0KYWRkRXZlbnRMaXN0ZW5lcignaGFzaGNoYW5nZScsKCk9Pntjb25zdCBzPWxvY2F0aW9uLmhhc2guc2xpY2UoMSl8fCdob21lJztpZighVltzXXx8cz09PVMucylyZXR1cm47aWYoIW9rKHMpKXJldHVybiB0bygnaG9tZScpO1Mucz1zO049bnVsbDtydW4rKztzdXJlPXNhaWQ9Jyc7aWYocz09PSdob21lJylTLnJldD0nJztkcmF3KCl9KTsKZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignaW5wdXQnLGU9Pntjb25zdCBrPWUudGFyZ2V0LmRhdGFzZXQuaztpZighaylyZXR1cm47Y29uc3Qgbz1rPT09J25hbWUnfHxrPT09J3VybCd8fGs9PT0ndGV4dCd8fGs9PT0ncmV2Jz9TLkM6az09PSdzYWlkJ3x8az09PSdyZSc/Uy5GOlQoKSx3YXM9b1trXS50cmltKCk7b1trXT1lLnRhcmdldC52YWx1ZTtpZihOfHwoKGs9PT0nd2h5J3x8az09PSdzYWlkJ3x8az09PSdyZSd8fGs9PT0ncmV2JykmJiF3YXMhPT0hb1trXS50cmltKCkpKXtOPW51bGw7cnVuKys7ZHJhdyhmYWxzZSk7Y2FyZXQoKX19KTsKZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsZT0+e2lmKGUua2V5PT09J0VudGVyJyYmIWUuaXNDb21wb3NpbmcmJmUudGFyZ2V0LnRhZ05hbWU9PT0nSU5QVVQnKSQoJy5mb290IC5nbycpPy5jbGljaygpfSk7CmNvbnN0IEE9e2hvbWU6KCk9PnRvKCdob21lJyksYmFjazooKT0+dG8oUy5zPT09J2ZpdCcmJiFTLkMucj8nY2FyZCc6Uy5zPT09J25leHQnJiYhRigpLnNhaWQudHJpbSgpPydzYWlkJzpQUkVWW1Muc10pLGNoazooKT0+e2NvbnN0IHA9Uy5jdXI7Uy5yZXQ9cDtTLkM9ey4uLmJsYW5rQygpLG5hbWU6UEwoKS5nfTt0bygnZ3JvdXAnKX0scmV0OigpPT57Y29uc3QgcD1TLnJldDtTLnJldD0nJztTLmN1cj1wO3RvKCdwbGFuJyl9LHJlZG86KCk9PntTLlQ9c3RydWN0dXJlZENsb25lKFBMKCkpO3RvKCd3aG8nKX0sY29weTphc3luYygpPT57dHJ5e2F3YWl0IG5hdmlnYXRvci5jbGlwYm9hcmQud3JpdGVUZXh0KEcoKS5yLmFza3Muam9pbignXG4nKSk7c2FpZD0nQ29waWVkLiBTZW5kIHRoZW0gdG8gdGhlIGdyb3VwLCB0aGVuIGNvbWUgYmFjayBhbmQgZGVjaWRlLid9Y2F0Y2h7c2FpZD0iSXQgd291bGRuJ3QgY29weS4gWW91IGNhbiBzZWxlY3QgdGhlIHF1ZXN0aW9ucyBhYm92ZS4ifWRyYXcoZmFsc2UpfSwKZGVsOigpPT57aWYoc3VyZSE9PVMuY3VyKXtzdXJlPVMuY3VyO3JldHVybiBkcmF3KGZhbHNlKX1jb25zdCB4PUcoKXx8UEwoKXx8UEcoKTtmb3IoY29uc3QgayBvZlsnZ3JvdXBzJywncGxhbnMnLCdwYWdlcyddKVNba109U1trXS5maWx0ZXIoeT0+eSE9PXgpO2Ryb3AoeCk7dG8oJ2hvbWUnKX0sCm5ld2Y6KCk9PntpZihTLnBsYW5zLmxlbmd0aCl0bygnd2hpY2gnKTtlbHNlIEEubmV3dDIoKX0sbmV3dDI6KCk9PntTLlQ9ey4uLmJsYW5rVCgpLGZsb3c6J3BhZ2UnfTt0bygnd2hvJyl9LHRhbGtlZDooKT0+Zm9sbG93KFBMKCkpLGFza2VkOigpPT50bygnc2FpZCcpLHNhaWQ6KCk9Pntjb25zdCBmPVMuRjtpZighZi5zYWlkLnRyaW0oKSl7Zi5yZT1mLnJlRm9yPScnO3JldHVybiB0bygnbmV4dCcpfXRvKCdyZScpO2lmKGYucmVGb3IhPT1mLnNhaWQudHJpbSgpKXJlcGx5KCl9LHJlOigpPT50bygnbmV4dCcpLHJlZHJhZnQ6KCk9PnJlcGx5KCkscmVkb3BnOigpPT57Uy5GPXtyZTonJyxyZUZvcjonJywuLi5zdHJ1Y3R1cmVkQ2xvbmUoUEcoKSl9O3RvKCdhc2tlZCcpfSwKY29weXBnOmFzeW5jKCk9Pnt0cnl7YXdhaXQgbmF2aWdhdG9yLmNsaXBib2FyZC53cml0ZVRleHQocGxhaW4oUEcoKSkpO3NhaWQ9J0NvcGllZC4gUGFzdGUgaXQgaW50byBhIHRleHQgb3IgYW4gZW1haWwuJ31jYXRjaHtzYWlkPSJJdCB3b3VsZG4ndCBjb3B5LiBZb3UgY2FuIHNlbGVjdCB0aGUgcGFnZSBhYm92ZS4ifWRyYXcoZmFsc2UpfSwKZmlsZTphc3luYygpPT57dHJ5e2F3YWl0IGRscy5zYXZlKHtmaWxlbmFtZTondGhhbmtzLWZvci10YWxraW5nLmh0bWwnLGRhdGE6YDwhRE9DVFlQRSBodG1sPjxodG1sIGxhbmc9ImVuIj48aGVhZD48bWV0YSBjaGFyc2V0PSJ1dGYtOCI+PG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCxpbml0aWFsLXNjYWxlPTEiPjx0aXRsZT5UaGFua3MgZm9yIHRhbGtpbmcgd2l0aCBtZTwvdGl0bGU+PHN0eWxlPmJvZHl7bWF4LXdpZHRoOjYyMHB4O21hcmdpbjphdXRvO3BhZGRpbmc6MzJweCAyMnB4O2ZvbnQ6MThweC8xLjUgc3lzdGVtLXVpLHNhbnMtc2VyaWY7Y29sb3I6IzFhMWExYTtiYWNrZ3JvdW5kOiNmZmZ9aDJ7Zm9udC1zaXplOjMwcHg7bGluZS1oZWlnaHQ6MS4xNTttYXJnaW46MH1oM3tmb250LXNpemU6MThweDttYXJnaW46MjJweCAwIDJweH1we21hcmdpbjowfWJvZHk+cHttYXJnaW4tdG9wOjIycHh9YXtjb2xvcjppbmhlcml0fTwvc3R5bGU+PC9oZWFkPjxib2R5PiR7c2hlZXQoUEcoKSl9PC9ib2R5PjwvaHRtbD5gfSk7c2FpZD0nU2F2ZWQuJ31jYXRjaHtzYWlkPSJJdCB3YXNuJ3Qgc2F2ZWQuIFlvdSBjYW4gY29weSBpdCBpbnN0ZWFkLiJ9ZHJhdyhmYWxzZSl9LApuZXdjOigpPT57Uy5DPWJsYW5rQygpO1MucmV0PScnO3RvKCdncm91cCcpfSxuZXd0OigpPT57Uy5UPWJsYW5rVCgpO3RvKCd3aG8nKX0sCmVnOigpPT57Uy5DPXsuLi5ibGFua0MoKSwuLi5FRyxyZXY6JzMyMDAwMCd9O3RvKCdtb25leScpfSxwYXN0ZTooKT0+dG8oJ3NpdGUnKSxuZXd1cmw6KCk9PnRvKCdncm91cCcpLApzaXRlOigpPT57Y29uc3QgdT1TLkMudXJsLnRyaW0oKTtpZighL14oaHR0cHM/OlwvXC8pP1teXHNcL10rXC5bXlxzXXsyLH0kL2kudGVzdCh1KSYmIS9eKGh0dHBzPzpcL1wvKT9sb2NhbGhvc3QvaS50ZXN0KHUpKXtOPXtlcnI6J1R5cGUgYSB3ZWJzaXRlLCBzdWNoIGFzIGV4YW1wbGUub3JnLid9O3JldHVybiBkcmF3KGZhbHNlKX1pZighYXBpKXtOPXtlcnI6IlRoaXMgcHJldmlldyBjYW4ndCBvcGVuIHdlYnNpdGVzLiBVc2UgdGhlIGFwcCBvbiB5b3VyIGNvbXB1dGVyLCBvciBhIGNob2ljZSBiZWxvdy4ifTtyZXR1cm4gZHJhdyhmYWxzZSl9Uy5DLnRleHQ9Jyc7dG8oJ21vbmV5Jyl9LApyZWFkOigpPT57aWYoIVMuQy50ZXh0LnRyaW0oKSl7Tj17ZXJyOidQYXN0ZSBzb21lIHdvcmRzIGZyb20gdGhlaXIgd2Vic2l0ZS4nfTtyZXR1cm4gZHJhdyhmYWxzZSl9Uy5DLnVybD0nJzt0bygnbW9uZXknKX0sCm1vbmV5OigpPT57Y29uc3Qgdj1TLkMucmV2LnJlcGxhY2UoL1skLFxzXS9nLCcnKTtpZih2JiYhL15cZCsoXC5cZCspPyQvLnRlc3Qodikpe049e2VycjonVXNlIG51bWJlcnMgb25seSwgc3VjaCBhcyAzMjAwMDAuJ307cmV0dXJuIGRyYXcoZmFsc2UpfWlmKFMuQy50ZXh0LnRyaW0oKSl7Uy5DLnI9Y2hlY2tUZXh0KFMuQy50ZXh0LFMuQy5uYW1lLHYpO3JldHVybiB0bygnZm91bmQnKX1jcmF3bCh2KX0sCnJlY2hlY2s6KCk9PntTLkM9ey4uLmJsYW5rQygpLG5hbWU6RygpLm59O1MucmV0PScnO3RvKCdncm91cCcpfSwKJ2dvLWZpdCc6KCk9PntpZihTLnM9PT0nY2FyZCcpUy5DPWJsYW5rQygpO2Vsc2UgaWYoIVMuQy5uYW1lLnRyaW0oKSl7Tj17ZXJyOidUeXBlIHRoZSBuYW1lIG9mIHRoZSBncm91cC4nfTtyZXR1cm4gZHJhdyhmYWxzZSl9dG8oJ2ZpdCcpfSwKdGFsazooKT0+e1MuVD17Li4uYmxhbmtUKCksZzpHKCkubn07dG8oJ3dobycpfSx3aG86KCk9PntpZighVCgpLndoby50cmltKCkpe049e2VycjonVHlwZSBhIG5hbWUuJ307cmV0dXJuIGRyYXcoZmFsc2UpfXRvKFQoKS5nJiYhVCgpLmlkPyd3aHknOidhYm91dCcpfSxhYm91dDooKT0+e2lmKCFUKCkuZy50cmltKCkpe049e2VycjonVHlwZSB0aGUgbmFtZSBvZiBhIGdyb3VwLid9O3JldHVybiBkcmF3KGZhbHNlKX10bygnd2h5Jyl9LApjaGVjayxrZWVwOigpPT5maW4oKSxleHc6KCk9PntUKCkud2h5PURSQUZUU1tTLmV4KyslRFJBRlRTLmxlbmd0aF07VCgpLm49W107Y2hlY2soKX19Owpkb2N1bWVudC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsZT0+e2NvbnN0IHg9ZS50YXJnZXQuY2xvc2VzdCgnYnV0dG9uJyk7aWYoIXgpcmV0dXJuO2NvbnN0IGQ9eC5kYXRhc2V0OwppZihkLmEpQVtkLmFdKCk7ZWxzZSBpZihkLmYpe2xldCBnPVMuQy5yP1MuZ3JvdXBzLmZpbmQoeT0+bm9ybSh5Lm4pPT09bm9ybShTLkMubmFtZSkpOkcoKTtpZighZylTLmdyb3Vwcy5wdXNoKGc9e2lkOnVpZCgnZycpLG46Uy5DLm5hbWUudHJpbSgpfSk7Zy5maXQ9ZC5mO2lmKFMuQy5yKWcucj1zdHJ1Y3R1cmVkQ2xvbmUoUy5DLnIpO1MuY3VyPWcuaWQ7c2F2ZSgnZ3JvdXAnLGcpO3RvKCdjYXJkJyl9CmVsc2UgaWYoZC5mcClmb2xsb3coUEwoZC5mcCkpO2Vsc2UgaWYoZC5hcyl7Y29uc3QgaT0rZC5hcyxhPVMuRi5hc2tlZDthLmluY2x1ZGVzKGkpP2Euc3BsaWNlKGEuaW5kZXhPZihpKSwxKTphLnB1c2goaSk7YS5zb3J0KCk7ZHJhdyhmYWxzZSk7JChgW2RhdGEtYXM9IiR7aX0iXWApLmZvY3VzKHtwcmV2ZW50U2Nyb2xsOnRydWV9KX0KZWxzZSBpZihkLm54KXtTLkYubmV4dD1kLm54O2NvbnN0IHA9ey4uLlMuRixpZDpTLkYuaWR8fHVpZCgnZicpfSxpPVMucGFnZXMuZmluZEluZGV4KHk9PnkuaWQ9PT1wLmlkKTtpZihpPDApUy5wYWdlcy5wdXNoKHApO2Vsc2UgUy5wYWdlc1tpXT1wO1MuY3VyPXAuaWQ7c2F2ZSgncGFnZScscCk7dG8oJ3BhZ2UnKX0KZWxzZSBpZihkLnBnKXtTLmN1cj1kLnBnO3RvKCdwYWdlJyl9ZWxzZSBpZihkLncpe1QoKS53aG89ZC53O0Eud2hvKCl9ZWxzZSBpZihkLm4pe1QoKS5nPWQubjt0bygnd2h5Jyl9ZWxzZSBpZihkLnEpe1QoKS5xPWQucTtjb25zdCBwPXsuLi5UKCksaWQ6VCgpLmlkfHx1aWQoJ3AnKX0saT1TLnBsYW5zLmZpbmRJbmRleCh5PT55LmlkPT09cC5pZCk7aWYoaTwwKVMucGxhbnMucHVzaChwKTtlbHNlIFMucGxhbnNbaV09cDtTLmN1cj1wLmlkO3NhdmUoJ3BsYW4nLHApO3RvKCdwbGFuJyl9ZWxzZSBpZihkLmcpe1MuY3VyPWQuZzt0bygnY2FyZCcpfWVsc2UgaWYoZC5wKXtTLmN1cj1kLnA7dG8oJ3BsYW4nKX19KTsKY29uc3QgaG90PXdpbmRvdy5jbGF1ZGU/LmhvdDtob3Q/LnNuYXBzaG90Py4oKCk9Pih7U30pKTsKZnVuY3Rpb24gYm9vdChkKXtpZihkPy5TPy5ncm91cHMpUz17Li4uZnJlc2goKSwuLi5kLlN9O2lmKCFWW1Muc118fCFvayhTLnMpKVMucz0naG9tZSc7ZHJhdyhmYWxzZSk7d2luZG93LmNsYXVkZT8udXNlPy4oJ2Rvd25sb2FkcycpLnRoZW4oeD0+e2Rscz14O2lmKFMucz09PSdwYWdlJylkcmF3KGZhbHNlKX0pLmNhdGNoKCgpPT57fSk7bG9hZCgpfQphc3luYyBmdW5jdGlvbiBsb2FkKCl7Y29uc3QgYz13aW5kb3cuY2xhdWRlO3RyeXtpZihhcGkmJiFjPy51c2Upe2NvbnN0IEs9J2JlY2F1c2UtY2FyZHMnLGFsbD0oKT0+SlNPTi5wYXJzZShsb2NhbFN0b3JhZ2UuZ2V0SXRlbShLKXx8J3t9Jyksdz14PT5sb2NhbFN0b3JhZ2Uuc2V0SXRlbShLLEpTT04uc3RyaW5naWZ5KHgpKTtmb3IoY29uc3RbaWQseF1vZiBPYmplY3QuZW50cmllcyhhbGwoKSkpe2lmKHguaz09PSdncm91cCcmJkZJVFNbeC5maXRdKVMuZ3JvdXBzLnB1c2goe2lkLG46U3RyaW5nKHgubiksZml0OnguZml0LHI6eC5yfHxudWxsfSk7ZWxzZSBpZih4Lms9PT0ncGxhbicpUy5wbGFucy5wdXNoKHsuLi5ibGFua1QoKSwuLi54LGlkfSk7ZWxzZSBpZih4Lms9PT0ncGFnZScpUy5wYWdlcy5wdXNoKHtzYWlkOicnLHJlOicnLHJlRm9yOicnLHdoeTonJyxuZXh0Oidub25lJywuLi54LGlkfSl9Y29sPXtkb2M6aWQ9Pih7c2V0OmFzeW5jIHg9Pntjb25zdCBhPWFsbCgpO2FbaWRdPXg7dyhhKX0sZGVsZXRlOmFzeW5jKCk9Pntjb25zdCBhPWFsbCgpO2RlbGV0ZSBhW2lkXTt3KGEpfX0pfX1lbHNlIGlmKGM/LnVzZSl7Y29uc3RbZGIsdXNlcl09YXdhaXQgUHJvbWlzZS5hbGwoW2MudXNlKCdkYicpLGMudXNlKCd1c2VyJyldKSxpZD11c2VyJiZhd2FpdCB1c2VyLmlkKCk7aWYoZGImJmlkKXtjb25zdCBrPWRiLmNvbGxlY3Rpb24oJ2RhdGEvdXNlcnMvJytpZCkscmVzPWF3YWl0IGsuZ2V0KCksZ290PXJlcy5kb2NzLm1hcChkPT4oey4uLnN0cnVjdHVyZWRDbG9uZShkLmRhdGEoKSksaWQ6ZC5pZH0pKSxtaW5lPVsuLi5TLmdyb3Vwcy5tYXAoeD0+Wydncm91cCcseF0pLC4uLlMucGxhbnMubWFwKHg9PlsncGxhbicseF0pLC4uLlMucGFnZXMubWFwKHg9PlsncGFnZScseF0pXTtjb25zdCBoYXM9eD0+bWluZS5zb21lKG09Pm1bMV0uaWQ9PT14LmlkKTsKZm9yKGNvbnN0IHggb2YgZ290KWlmKCFoYXMoeCkpe2lmKHguaz09PSdncm91cCcmJkZJVFNbeC5maXRdKXtpZighUy5ncm91cHMuc29tZShnPT5nLm49PT14Lm4pKVMuZ3JvdXBzLnVuc2hpZnQoe2lkOnguaWQsbjpTdHJpbmcoeC5uKSxmaXQ6eC5maXQscjp4LnJ8fG51bGx9KX1lbHNlIGlmKHguaz09PSdwbGFuJylTLnBsYW5zLnVuc2hpZnQoey4uLmJsYW5rVCgpLC4uLnh9KTtlbHNlIGlmKHguaz09PSdwYWdlJyYmQXJyYXkuaXNBcnJheSh4LmFza2VkKSlTLnBhZ2VzLnVuc2hpZnQoe3NhaWQ6JycscmU6JycscmVGb3I6Jycsd2h5OicnLG5leHQ6J25vbmUnLC4uLnh9KX0KY29sPWs7bWluZS5mb3JFYWNoKG09PnNhdmUoLi4ubSkpfX19Y2F0Y2h7fXJlYWR5PXRydWU7aWYoUy5zPT09J2hvbWUnKWRyYXcoZmFsc2UpfQpob3Q/LnJlYWR5P2hvdC5yZWFkeShib290KTpib290KGhvdD8uZGF0YSk7Cn0KPC9zY3JpcHQ+CjwvYm9keT4KPC9odG1sPgo=';
const http=require('http'),{check}=MOD('index.js'),{crawl}=MOD('node/crawl.js'),{fetchPage}=MOD('node/fetch.js'),report=MOD('node/report.js');
const PAGE=Buffer.from(HTML64,'base64'),YEAR=new Date().getFullYear(),TEST=process.env.BECAUSE_TEST==='1';
const fix=u=>/^https?:\/\//i.test(u)?u:'https://'+u;
/* The site's own title, minus the "Home" or slogan part */
function nameOf(pages){const t=String(pages[0]?.title||''),parts=t.split(/\s+[|\u2013\u2014\u00b7\u2022-]\s+|:\s+/).map(x=>x.trim()).filter(x=>x&&!/^(home|homepage|welcome|about( us)?|official (web)?site)$/i.test(x));const all=pages.slice(1).map(p=>String(p.title||'')).join(' ');return(parts.find(x=>all.includes(x))||parts[0]||'').replace(/^welcome to /i,'').slice(0,80)}
async function run(o){const why=[];const pages=await crawl(fix(String(o.url||'').trim()),{max:10,log:m=>why.push(String(m)),delay:TEST?0:500,fetchPage:u=>fetchPage(u,{allowPrivate:TEST})});if(!pages.length){const w=why.join(' ');throw Error(/could not read robots/.test(w)?"It didn't answer. Check the address and your connection.":/asks automated/.test(w)?'That site asks scripts not to read it.':/status (401|403|429)|too fast/.test(w)?'That site blocked the script.':/status 404/.test(w)?'There is no page at that address.':'Check the address and your connection.')}const name=String(o.name||'').trim().slice(0,80)||nameOf(pages);const n=o.revenue==null||o.revenue===''?null:Number(o.revenue);return{...check(pages,{name,year:YEAR,revenue:Number.isFinite(n)&&n>=0?n:null}),url:pages[0].url}}
const cache=new Map(),hits=new Map();let active=0;
async function api(req,res){const send=(c,x)=>{res.writeHead(c,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(x))};
 if(!/^application\/json/.test(req.headers['content-type']||''))return send(415,{error:'Send JSON.'});
 let b='';for await(const c of req){b+=c;if(b.length>5000)return send(413,{error:'That is too long.'})}
 let o;try{o=JSON.parse(b)}catch{return send(400,{error:'That was not readable.'})}if(!o||typeof o.url!=='string'||!o.url.trim())return send(400,{error:'Type a website.'});
 const key=JSON.stringify([o.url,o.name,o.revenue]),old=cache.get(key);if(old&&Date.now()-old.t<36e5)return send(200,old.r);
 const ip=req.socket.remoteAddress,h=(hits.get(ip)||[]).filter(t=>Date.now()-t<36e5);if(h.length>=40)return send(429,{error:'That is a lot of checks. Try again in an hour.'});if(active>=3)return send(503,{error:'Busy right now. Try again in a minute.'});h.push(Date.now());hits.set(ip,h);
 active++;try{const r=await run(o);if(cache.size>200)cache.delete(cache.keys().next().value);cache.set(key,{t:Date.now(),r});send(200,r)}catch(e){send(502,{error:"Couldn't read that website. "+String(e.message||'').slice(0,160)})}finally{active--}}
function serve(){const hosted=!!process.env.PORT,port=+process.env.PORT||8080;const s=http.createServer((q,r)=>{const host=(q.headers.host||'').replace(/:\d+$/,'');if(!hosted&&!/^(localhost|127\.0\.0\.1)$/.test(host)){r.writeHead(403);return r.end()}
 if(q.method==='POST'&&q.url==='/api/check')return api(q,r).catch(()=>{try{r.writeHead(500);r.end('{}')}catch{}});if(q.method==='GET'&&q.url.split('?')[0]==='/'){r.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",'referrer-policy':'no-referrer','x-content-type-options':'nosniff'});return r.end(PAGE)}r.writeHead(404);r.end('Not found')});
 s.on('error',e=>{console.error(e.code==='EADDRINUSE'?`Port ${port} is in use. Close the other copy first.`:e.message);process.exitCode=1});
 s.listen(port,hosted?'0.0.0.0':'127.0.0.1',()=>console.log(hosted?`Running on port ${port}`:`Because is running. Open http://localhost:${port} in your browser.\nPress Control-C to stop.`))}
async function cli(a){const opt=k=>{const i=a.indexOf('--'+k);return i<0?'':a[i+1]||''};const r=await run({url:a[1],name:opt('name'),revenue:opt('revenue').replace(/[$,]/g,'')});console.log(a.includes('--json')?report.toJson(r):report.toText(r))}
const a=process.argv.slice(2);if(a[0]==='check'&&a[1])cli(a).catch(e=>{console.error("Couldn't read that website. "+e.message);process.exitCode=1});else serve();
