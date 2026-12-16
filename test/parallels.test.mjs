import { parseRef, fmtRef, eventsFromTheo, eventsFromTimeline, matchEvents, accountsFor, compare, findParallels, summarize, SQL } from '../src/parallels.js';
import { THEO, TIMELINE } from './parallels-fixture.mjs';
import { WORDS, WORD_COLS } from './parallels-words.mjs';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1) } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a));

// references
eq(parseRef('Luke 10:38-42'), { book: 'Luke', c1: 10, v1: 38, c2: 10, v2: 42 }, 'luke');
eq(parseRef('lk 10.38'), { book: 'Luke', c1: 10, v1: 38, c2: 10, v2: 38 }, 'lk');
eq(parseRef('Matthew 5-7'), { book: 'Matt', c1: 5, v1: 1, c2: 7, v2: 999 }, 'chapters');
eq(parseRef('Luke.1.80-2.7'), { book: 'Luke', c1: 1, v1: 80, c2: 2, v2: 7 }, 'osis');
ok(parseRef('Genesis 1:1') === null && parseRef('Luke 10:42-38') === null, 'rejects');
eq(fmtRef(parseRef('Mark 6')), 'Mark 6', 'fmt chapter');

const theo = eventsFromTheo(THEO), tl = eventsFromTimeline(TIMELINE);
eq(theo.find(e => e.title.startsWith('Feeding')).ranges.map(fmtRef), ['Matt 14:13-21', 'Mark 6:30-44', 'Luke 9:10-17', 'John 6:1-14'], 'theo ranges');
eq(tl.find(e => e.id === 'step:E_JES51').ranges.map(fmtRef)[2], 'Luke 23:26-49', 'timeline fix luke 23');
eq(tl.find(e => e.id === 'step:E_JES42').ranges.map(fmtRef)[2], 'Luke 19:47-21:4', 'timeline colon');

// matching
let m = matchEvents(parseRef('Luke 9:12'), theo, tl);
eq(m.primary.title, 'Feeding of Five Thousand', 'feeding match');
m = matchEvents(parseRef('Matt 26:6-13'), theo, tl);
eq([m.primary.level, m.primary.ranges.map(fmtRef)], ['section', ['Matt 26:6-13', 'Mark 14:3-9']], 'anointing section');
m = matchEvents(parseRef('Luke 10:38-42'), theo, tl);
eq([m.primary.title, m.section.title], ['Jesus meets Martha and Mary', 'Private lessons on loving service and prayer'], 'martha');
m = matchEvents(parseRef('Matt 5:3'), theo, tl);
ok(m.primary === null && m.section.title.startsWith('Appointment'), 'sermon too long to compare: section only');
eq(accountsFor(parseRef('Luke 10:38-42'), m.primary).map(a => a.label), ['Luke 10:38-42'], 'accounts fallback to passage');

// compare
const words = WORDS.map(r => Object.fromEntries(WORD_COLS.map((c, i) => [c, r[i]])));
const feed = theo.find(e => e.title.startsWith('Feeding'));
const c = compare(accountsFor(parseRef('Luke 9:10-17'), feed), words);
eq(c.accounts.map(a => a.book), ['Matt', 'Mark', 'Luke', 'John'], 'order');
const gl = xs => xs.map(x => x.gl);
ok(c.core.some(x => x.hd === 'ἄρτος') && gl(c.core).includes('five thousand'), 'core: ' + gl(c.core));
ok(c.accounts[3].only.some(o => o.hd === 'ὀψάριον') && c.accounts[3].omits.some(o => o.hd === 'ἰχθύς'), 'John uses a different word for fish');
const john = c.accounts[3];
ok(john.only.some(o => o.hd === 'παιδάριον'), 'John alone has the boy: ' + john.only.map(o => o.hd));
ok(john.names.some(n => n.name === 'Philip'), 'John names Philip');
const luke = c.accounts[2];
ok(luke.only.some(o => o.hd === 'Βηθσαϊδά'), 'Luke alone names Bethsaida: ' + luke.only.map(o => o.hd));
ok(c.accounts.every(a => a.stats.shared > 20 && a.stats.shared <= 100), 'shared pct');
const mk = c.accounts[1], v41 = mk.verses.find(v => v.c === 6 && v.v === 41);
eq([v41.match.Matt, v41.match.Luke], ['14:19', '9:16'], 'verse alignment Mark 6:41');
ok(mk.verses.flatMap(v => v.words).every(w => ['all', 'some', 'only', 'fn'].includes(w.st)), 'statuses');

// whole lookup with a stub database
const run = async q => q.startsWith('select event_id, title') ? THEO : q.startsWith('select id, name') ? TIMELINE
  : q.includes('from bible_words') ? words : q.includes('bd_person_verses') ? [{ event_id: '424', people: 'Martha, Mary' }, { event_id: '433', people: 'Martha, Mary' }, { event_id: '441', people: 'Martha, Mary' }] : [];
const p = await findParallels(run, 'Luke 10:38-42');
eq([p.unique, p.title, p.accounts.length, p.related.map(r => r.refs[0])], ['Luke', 'Jesus meets Martha and Mary', 1, ['John 11:1-46', 'John 12:1-11']], 'martha lookup');
ok(summarize(p).includes('only in Luke'), 'summary');
const q = await findParallels(run, 'John 6:9');
eq([q.match, q.accounts.length], ['verse', 4], 'feeding lookup');
const r = await findParallels(run, 'Luke 10:38-42', 'John 12:1-8');
eq([r.match, r.accounts.map(a => a.label)], ['manual', ['Luke 10:38-42', 'John 12:1-8']], 'manual compare');
ok(!SQL.words([{ book: 'Luke', c1: 1, v1: 1, c2: 1, v2: 2 }]).includes('undefined'), 'sql');
let threw = false; try { await findParallels(run, 'Matthew 1-6', 'Luke 6') } catch (e) { threw = /too long/.test(e.message) } ok(threw, 'too long');
console.log('parallels ok', gl(c.core).join(','), '|', c.pairs.map(x => x.a + x.b + ':' + x.pct).join(' '));
console.log(summarize(q).slice(0, 900));
