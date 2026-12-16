import { parsePassage, fmtPassage, parseStrong, cleanGloss, bookCode, studyWord, summarize, SQL } from '../src/wordstudy.js';
import { run } from './wordstudy-fixture.mjs';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1) } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a));

// references and numbers
eq(parsePassage('1 John 4:7-8'), { book: '1Jn', c1: 4, v1: 7, c2: 4, v2: 8 }, '1 john');
eq(parsePassage('Song of Solomon 2:4').book, 'Sng', 'song');
eq(parsePassage('1 Cor 13').book + fmtPassage(parsePassage('1 Cor 13')), '1Co1 Corinthians 13', '1 cor');
eq(parsePassage('Romans'), { book: 'Rom', c1: 0, v1: 0, c2: 0, v2: 0, whole: true }, 'whole book');
eq([bookCode('Phil'), bookCode('Philemon'), bookCode('Jude'), bookCode('Judges'), bookCode('II Kings'), bookCode('Jn')], ['Php', 'Phm', 'Jud', 'Jdg', '2Ki', 'Jhn'], 'book names');
ok(parsePassage('Hezekiah 1:1') === null, 'unknown book');
eq(parseStrong('G26'), { base: 'G0026', next: 'G0027', lang: 'greek' }, 'G26');
eq(parseStrong('H0430G').base, 'H0430', 'hebrew detail');
ok(parseStrong("G26'; drop table x") === null && parseStrong('X1') === null, 'rejects');
eq(cleanGloss('the/ earth', 'H9009/{H0776G}\\H9016'), 'earth', 'hebrew prefix');
eq(cleanGloss('love [is].', 'G0026'), 'love', 'brackets');
eq(cleanGloss('<the>', 'G3588'), 'the', 'angle');
ok(SQL.findWord("o'neil", 'greek').includes("'o''neil'"), 'quotes escaped');

(async () => {
  // a word in a passage: the English word is matched in the passage itself
  const s = await studyWord(run, { word: 'love', passage: '1 John 4:7-8' });
  eq([s.word.strong, s.word.lemma, s.word.gloss], ['G0026', 'ἀγάπη', 'love'], 'word');
  ok(!s.word.def.includes('@AS'), 'definition cleaned: ' + s.word.def);
  eq([s.passage.label, s.passage.n], ['1 John 4:7-8', 2], 'center');
  ok(s.passage.verses[1].words.find(w => w.hit).o === 'ἀγάπη', 'highlighted in verse');
  eq([s.book.code, s.book.n, s.book.chapters], ['1Jn', 18, [0, 2, 3, 12, 1]], 'book ring');
  eq(s.book.occ.filter(o => o.p).map(o => o.v), [7, 8], 'passage occurrences marked');
  eq([s.author.name, s.author.n, s.author.books.map(b => b.n)], ['John', 30, [7, 18, 2, 1, 2]], 'author ring');
  eq([s.testament.code, s.testament.n, s.total], ['NT', 116, 116], 'testament ring');
  eq(s.testament.glosses[0][0], 'love', 'top gloss');
  ok(s.book.rate > s.testament.rate * 5, '1 John uses it far more than average');
  const text = summarize(s);
  ok(text.includes("John's writings: 30") && text.includes('1 John: 18 times'), text);

  // by Strong's number only: the book with the most uses becomes the focus
  const t = await studyWord(run, { strong: 'G26' });
  eq([t.passage, t.book.code, t.author.name], [null, '1Jn', 'John'], 'focus = busiest book');
  // refocus on a book with one author
  const u = await studyWord(run, { strong: 'G0026', book: 'Mat' });
  ok(u.author === null && /Matthew wrote no other book/.test(u.authorNote), 'single-author book');
  const h = await studyWord(run, { strong: 'G0026', book: 'Heb' });
  ok(/not known/.test(h.authorNote), 'unknown author');

  // English word with no passage: lexicon lookup, alternatives offered
  const v = await studyWord(run, { word: 'love' });
  eq([v.word.strong, v.alternatives.map(a => a.strong)], ['G0026', ['G0025']], 'lexicon lookup');

  // a passage with no word: choose from its words
  const w = await studyWord(run, { passage: '1 John 4:7-8' });
  ok(w.choose && w.choose.some(c => c.strong === 'G0026') && !w.choose.some(c => c.strong === 'G3588'), 'choices');
  ok(summarize(w).includes('G0025'), 'choices summary');

  let err = '';
  try { await studyWord(run, { passage: 'Nowhere 1:1', word: 'x' }) } catch (e) { err = e.message }
  ok(/Could not read/.test(err), 'bad ref');
  console.log('wordstudy ok');
})().catch(e => { console.error(e); process.exit(1) });
import { mainForm } from '../src/wordstudy.js';
eq([mainForm('חַסְדּֽ/וֹ\\׃', '{H2617A}/H9023\\H9016'), mainForm('לַ/יהוָ֣ה', 'H9005/{H3068G}'), mainForm('κόσμον,', 'G2889')], ['חַסְדּֽ', 'יהוָ֣ה', 'κόσμον'], 'main form');
eq(cleanGloss('covenant loyalty/ his', '{H2617A}/H9023\\H9016'), 'covenant loyalty', 'hebrew suffix');
