import { readPassage, summarize, splitWord, SQL } from '../src/reader.js';
import { parsePassage } from '../src/wordstudy.js';
import { run } from './reader-fixture.mjs';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1) } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a));

eq(splitWord({ original: 'הָ/אָֽרֶץ\\׃', translation: 'the/ earth', strongs: 'H9009/{H0776G}\\H9016', grammar: 'HTd/Ncfsa' }), { o: 'הָאָֽרֶץ', t: 'the earth', g: 'HNcfsa', pre: ['HTd'], s: 'H0776G', lang: 'H' }, 'hebrew word');
eq(splitWord({ original: 'κόσμον,', translation: 'world,', strongs: 'G2889', grammar: 'N-ASM' }).g, 'N-ASM', 'greek word');
ok(SQL.verses(parsePassage('John 3:16'), 'WEB').includes("book_id = 'JHN'"), 'manuscript book code');

(async () => {
  const p = await readPassage(run, 'Luke 10:38-42');
  eq([p.ref, p.translation, p.lang, p.testament, p.verses.length], ['Luke 10:38-42', 'WEB', 'en', 'NT', 5], 'luke');
  eq(p.verses[0].orig.length, 17, 'greek words of v38');
  ok(summarize(p).startsWith('Luke 10:38-42 (WEB), 5 verses'), summarize(p));
  const a = await readPassage(run, 'Luke 10:38', 'AMH1962');
  eq([a.lang, a.verses[0].text.slice(0, 4)], ['am', 'ሲሄዱም'], 'amharic');
  const g = await readPassage(run, 'Gen 1:1-3', 'KJV');
  eq([g.testament, g.verses[2].orig[0].pre, g.verses[2].orig[0].g], ['OT', ['Hc'], 'HVqw3ms'], 'hebrew prefixes');
  let err = '';
  try { await readPassage(run, 'Gen 1:1', 'AMH1962') } catch (e) { err = e.message }
  ok(/New Testament only/.test(err), err);
  try { await readPassage(run, 'Romans') } catch (e) { err = e.message }
  ok(/Could not read/.test(err), err);
  console.log('reader ok');
})().catch(e => { console.error(e); process.exit(1) });
