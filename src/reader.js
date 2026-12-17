// Mobile study reader: a passage in an English or Amharic translation, plus the Hebrew or Greek
// words of each verse (with grammar codes) for the grammar diagram.
// Data (Neon): manuscript.verses (WEB, KJV, AMH1962), bible_words.
import { BOOKS } from './graph.js';
import { parsePassage, fmtPassage } from './wordstudy.js';

export const TRANSLATIONS = { WEB: 'World English Bible', KJV: 'King James Version', AMH1962: 'አማርኛ 1962' };
const MAX_VERSES = 120;
const key = (c, v) => c * 1000 + v;
// bible_words uses "Jhn", manuscript.verses uses "JHN".
export const msBook = code => code.toUpperCase();

export const SQL = {
  verses: (r, tr) => `select chapter, verse_start v, verse_end ve, text from manuscript.verses where translation_id = '${tr}' and book_id = '${msBook(r.book)}' and chapter between ${r.c1} and ${r.c2} and (chapter * 1000 + verse_start) between ${key(r.c1, r.v1)} and ${key(r.c2, Math.min(r.v2, 999))} order by chapter, verse_start limit ${MAX_VERSES + 1}`,
  words: r => `select chapter, verse, word_num, original, translation, strongs, grammar, conjoin from bible_words where book = '${r.book}' and in_main_text and chapter between ${r.c1} and ${r.c2} and (chapter * 1000 + verse) between ${key(r.c1, r.v1)} and ${key(r.c2, Math.min(r.v2, 999))} order by chapter, verse, word_num limit 4000`
};

// Hebrew rows hold prefixes: "the/ earth" with strongs "H9009/{H0776G}" and grammar "HTd/Ncfsa".
// g is the grammar of the main word (Greek "N-NSM", Hebrew "HNcfsa"); pre lists the prefixes' grammar.
export function splitWord(r) {
  const o = String(r.original || '').replace(/\\.*$/, '').replace(/[\/׃]/g, '');
  const parts = String(r.strongs || '').split('\\')[0].split('/');
  const gs = String(r.grammar || '').split('/');
  const lang = /^H/.test(parts[0]) ? 'H' : 'G';
  let g = gs[0] || '', pre = [];
  if (lang === 'H') {
    const L = (gs[0] || 'H')[0]; // H Hebrew, A Aramaic
    const all = gs.map((x, i) => i ? L + x : x);
    const i = Math.max(0, parts.findIndex(p => p.includes('{')));
    g = all[i] || all[0] || '';
    pre = all.filter((_, k) => k !== i && parts[k] && !parts[k].includes('{') && /^H9/.test(parts[k]) && k < i);
  }
  return { o, t: clean(r.translation), g, pre, s: (parts.find(p => p.includes('{')) || parts[0] || '').replace(/[{}]/g, ''), lang };
}
const clean = t => String(t || '').replace(/[<>]/g, '').replace(/\//g, ' ').replace(/\s+/g, ' ').trim();

export async function readPassage(run, passage, translation = 'WEB') {
  const r = parsePassage(passage);
  if (!r || r.whole) throw new Error('Could not read "' + passage + '". Try a reference like "Luke 10:38-42" or "John 3".');
  const tr = TRANSLATIONS[translation] ? translation : 'WEB';
  const [verses, words] = await Promise.all([run(SQL.verses(r, tr)), run(SQL.words(r)).catch(() => [])]);
  if (!verses.length) throw new Error(tr === 'AMH1962' && BOOKS[r.book] && Object.keys(BOOKS).indexOf(r.book) < 39 ? 'The Amharic text here covers the New Testament only.' : 'No verses found for ' + fmtPassage(r) + '.');
  if (verses.length > MAX_VERSES) throw new Error('That passage is too long. Choose up to ' + MAX_VERSES + ' verses.');
  const orig = new Map();
  for (const w of words) {
    const k = w.chapter + ':' + w.verse;
    if (!orig.has(k)) orig.set(k, []);
    orig.get(k).push({ n: w.word_num, ...splitWord(w), j: w.conjoin || '' });
  }
  return {
    ref: fmtPassage(r), book: r.book, translation: tr, translations: TRANSLATIONS,
    lang: tr === 'AMH1962' ? 'am' : 'en',
    testament: Object.keys(BOOKS).indexOf(r.book) < 39 ? 'OT' : 'NT',
    verses: verses.map(v => ({ c: v.chapter, v: v.v, ve: v.ve, text: v.text, orig: orig.get(v.chapter + ':' + v.v) || [] }))
  };
}

export function summarize(p) {
  return `${p.ref} (${p.translation}), ${p.verses.length} verses, open in the study reader: ` + p.verses.map(v => `${v.v} ${v.text}`).join(' ');
}
