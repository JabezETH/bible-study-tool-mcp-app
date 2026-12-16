// Word study: how one Hebrew or Greek word is used, ring by ring, from a passage out to its
// book, the author's other writings, and the whole testament.
// Data (Neon, STEP Bible): bible_words (every word with its Strong's number and gloss), lexicon.
import { BOOKS } from './graph.js';
import WORDS_PER_BOOK from './data/book-words.js';

const CODES = Object.keys(BOOKS);
export const TESTAMENT = Object.fromEntries(CODES.map((c, i) => [c, i < 39 ? 'OT' : 'NT']));
const TESTAMENT_NAMES = { OT: 'Old Testament', NT: 'New Testament' };

// Traditional authorship. Books with one known author and no other book get no author ring.
export const AUTHORS = [
  { name: 'Moses', books: ['Gen', 'Exo', 'Lev', 'Num', 'Deu'], note: 'The Torah is traditionally credited to Moses.' },
  { name: 'Samuel', books: ['Jdg', 'Rut', '1Sa', '2Sa'], note: 'Jewish tradition (Bava Batra 14b) credits Samuel with Judges, Ruth and Samuel, finished by Gad and Nathan.' },
  { name: 'Jeremiah', books: ['1Ki', '2Ki', 'Jer', 'Lam'], note: 'Jewish tradition credits Jeremiah with Kings and Lamentations.' },
  { name: 'Ezra', books: ['1Ch', '2Ch', 'Ezr', 'Neh'], note: 'Jewish tradition credits Ezra with Chronicles and Ezra–Nehemiah (one book in the Hebrew canon).' },
  { name: 'David', books: ['Psa'], note: 'About half of the psalms are headed "of David"; others are by Asaph, the sons of Korah, Moses and Solomon.' },
  { name: 'Solomon', books: ['Pro', 'Ecc', 'Sng'], note: 'Traditionally credited to Solomon.' },
  { name: 'Luke', books: ['Luk', 'Act'], note: 'Luke and Acts are two volumes addressed to Theophilus.' },
  { name: 'John', books: ['Jhn', '1Jn', '2Jn', '3Jn', 'Rev'], note: 'Traditionally credited to the apostle John.' },
  { name: 'Paul', books: ['Rom', '1Co', '2Co', 'Gal', 'Eph', 'Php', 'Col', '1Th', '2Th', '1Ti', '2Ti', 'Tit', 'Phm'], note: 'The thirteen letters that name Paul as their author.' },
  { name: 'Peter', books: ['1Pe', '2Pe'], note: 'The two letters that name Peter as their author.' },
  { name: 'Joshua', books: ['Jos'] }, { name: 'Isaiah', books: ['Isa'] }, { name: 'Ezekiel', books: ['Ezk'] }, { name: 'Daniel', books: ['Dan'] },
  { name: 'Hosea', books: ['Hos'] }, { name: 'Joel', books: ['Jol'] }, { name: 'Amos', books: ['Amo'] }, { name: 'Obadiah', books: ['Oba'] },
  { name: 'Jonah', books: ['Jon'] }, { name: 'Micah', books: ['Mic'] }, { name: 'Nahum', books: ['Nam'] }, { name: 'Habakkuk', books: ['Hab'] },
  { name: 'Zephaniah', books: ['Zep'] }, { name: 'Haggai', books: ['Hag'] }, { name: 'Zechariah', books: ['Zec'] }, { name: 'Malachi', books: ['Mal'] },
  { name: 'Matthew', books: ['Mat'] }, { name: 'Mark', books: ['Mrk'] }, { name: 'James', books: ['Jas'] }, { name: 'Jude', books: ['Jud'] }
];
const AUTHOR_OF = Object.fromEntries(AUTHORS.flatMap(a => a.books.map(b => [b, a])));

/* ---------- references ---------- */
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const EXTRA = { mt: 'Mat', mk: 'Mrk', mr: 'Mrk', lk: 'Luk', jn: 'Jhn', jhn: 'Jhn', ps: 'Psa', psalm: 'Psa', pss: 'Psa', song: 'Sng', songofsongs: 'Sng', canticles: 'Sng', phil: 'Php', judg: 'Jdg', jud: 'Jud', jude: 'Jud', ezek: 'Ezk', eze: 'Ezk', joel: 'Jol', nah: 'Nam', zeph: 'Zep', prov: 'Pro', qoh: 'Ecc', rev: 'Rev', revelations: 'Rev', phm: 'Phm', philem: 'Phm' };
export function bookCode(name) {
  const k = norm(name).replace(/^(i{1,3})(?=[a-z])/, m => String(m.length)).replace(/^(first|second|third)/, m => ({ first: 1, second: 2, third: 3 })[m]);
  if (!k) return null;
  if (EXTRA[k]) return EXTRA[k];
  for (const c of CODES) if (norm(c) === k || norm(BOOKS[c]) === k) return c;
  const hit = CODES.filter(c => norm(BOOKS[c]).startsWith(k));
  return hit.length ? hit[0] : null; // canonical order breaks ties ("jo" -> Joshua)
}
// "John 3:16", "1 Cor 13", "Song of Solomon 2:4-7", "Gen 1:1-2:3", "Romans" -> { book, c1, v1, c2, v2 }
const END = 999;
export function parsePassage(s) {
  const m = String(s || '').trim().replace(/\s+/g, ' ')
    .match(/^((?:[1-3]|i{1,3})?\s?[A-Za-z]+(?: (?:of )?[A-Za-z]+)*?)\.?\s?(?:(\d+)(?:[:.](\d+))?(?:\s?[-–]\s?(\d+)(?:[:.](\d+))?)?)?$/i);
  if (!m) return null;
  const book = bookCode(m[1]);
  if (!book) return null;
  if (!m[2]) return { book, c1: 0, v1: 0, c2: 0, v2: 0, whole: true };
  const c1 = +m[2];
  let v1 = m[3] ? +m[3] : 1, c2 = c1, v2 = m[3] ? v1 : END;
  if (m[4] && m[5]) { c2 = +m[4]; v2 = +m[5]; }
  else if (m[4] && m[3]) v2 = +m[4];
  else if (m[4]) { c2 = +m[4]; v2 = END; }
  if (!c1 || c2 < c1 || (c2 === c1 && v2 < v1)) return null;
  return { book, c1, v1, c2, v2 };
}
export function fmtPassage(r) {
  const n = BOOKS[r.book];
  if (r.whole) return n;
  if (r.v1 === 1 && r.v2 === END) return r.c1 === r.c2 ? `${n} ${r.c1}` : `${n} ${r.c1}-${r.c2}`;
  if (r.c1 === r.c2) return r.v1 === r.v2 ? `${n} ${r.c1}:${r.v1}` : `${n} ${r.c1}:${r.v1}-${r.v2}`;
  return `${n} ${r.c1}:${r.v1}-${r.c2}:${r.v2}`;
}
const key = (c, v) => c * 1000 + v;
const inPassage = (r, c, v) => !r.whole && key(c, v) >= key(r.c1, r.v1) && key(c, v) <= key(r.c2, r.v2);

/* ---------- Strong's numbers ---------- */
// "G26", "g0026", "H430", "H0430G" -> { base: 'G0026', next: 'G0027', lang }
export function parseStrong(s) {
  const m = String(s || '').trim().match(/^([GHgh])0*(\d{1,4})[A-Za-z]?$/);
  if (!m || +m[2] === 0) return null;
  const L = m[1].toUpperCase(), n = +m[2], pad = x => L + String(x).padStart(4, '0');
  return { base: pad(n), next: pad(n + 1), lang: L === 'G' ? 'greek' : 'hebrew' };
}
const strongWhere = s => `main_strong >= '${s.base}' and main_strong < '${s.next}' and in_main_text`;

/* ---------- SQL (values are validated Strong's numbers, whitelisted book codes, integers, or escaped words) ---------- */
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
export const SQL = {
  byChapter: s => `select book, chapter, count(*)::int n from bible_words where ${strongWhere(s)} group by book, chapter`,
  glosses: s => `select book, strongs, translation, count(*)::int n from bible_words where ${strongWhere(s)} group by book, strongs, translation`,
  occurrences: (s, book) => `select chapter, verse, word_num, original, translation, strongs, grammar from bible_words where ${strongWhere(s)} and book = '${book}' order by chapter, verse, word_num limit 2000`,
  lexicon: s => `select strong_detail, lemma, translit, gloss, frequency, short_def, brief_def, left(definition, 1500) definition from lexicon where strong = '${s.base}' order by frequency desc nulls last`,
  passageWords: r => `select chapter, verse, word_num, original, translation, strongs, main_strong, grammar from bible_words where book = '${r.book}' and chapter between ${r.c1} and ${r.c2} and in_main_text and (chapter * 1000 + verse) between ${key(r.c1, r.v1)} and ${key(r.c2, Math.min(r.v2, 999))} order by chapter, verse, word_num limit 900`,
  findWord: (w, lang) => {
    const v = q(w.toLowerCase()), raw = q(w);
    const l = lang ? ` and language = '${lang}'` : '';
    return `select strong, strong_detail, lemma, translit, gloss, frequency, language from lexicon where (lower(gloss) = ${v} or lower(gloss) = ${q('to ' + w.toLowerCase())} or lower(gloss) like ${q('%: ' + w.toLowerCase())} or lemma = ${raw} or lower(translit) = ${v})${l} order by (lower(gloss) = ${v} or lemma = ${raw}) desc, frequency desc nulls last limit 12`;
  }
};

/* ---------- helpers ---------- */
// The English for the word itself: Hebrew rows carry prefixes ("the/ earth" for H9009/{H0776G}).
export function cleanGloss(translation, strongs) {
  let t = String(translation || '');
  const parts = String(strongs || '').split('\\')[0].split('/');
  const i = parts.findIndex(p => p.includes('{'));
  const tp = t.split('/');
  if (i >= 0 && tp.length === parts.length) t = tp[i];
  return t.replace(/\[[^\]]*\]/g, ' ').replace(/[<>{}]/g, '').replace(/\s+/g, ' ').replace(/[.,;:!?·]+$/g, '').replace(/^[“"'‘(]+|[”"'’)]+$/g, '').trim().toLowerCase().replace(/^(the|a|an) (?=\S)/, '');
}
const strip = s => String(s || '').split(/\n@/)[0].replace(/<ref=[^>]*>.*?<\/ref>/g, '').replace(/<br\s*\/?>/gi, '; ').replace(/<[^>]+>/g, '').replace(/\s*;\s*(;\s*)+/g, '; ').replace(/\s+/g, ' ').replace(/\s+([;,])/g, '$1').replace(/;,/g, ';').replace(/^[\s;:]+|[\s;]+$/g, '').trim();
const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f\u0591-\u05c7]/g, '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
const rate = (n, words) => words ? Math.round(n / words * 100000) / 10 : 0; // per 10,000 words
function topGlosses(rows, books) {
  const set = books ? new Set(books) : null, m = new Map();
  for (const r of rows) if (!set || set.has(r.book)) { const g = cleanGloss(r.translation, r.strongs); if (g) m.set(g, (m.get(g) || 0) + r.n); }
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8);
}
function scope(books, perBook, glossRows) {
  const list = books.map(c => ({ code: c, name: BOOKS[c], n: perBook[c] || 0, words: WORDS_PER_BOOK[c] || 0 }));
  const n = list.reduce((s, b) => s + b.n, 0), words = list.reduce((s, b) => s + b.words, 0);
  return { books: list, n, words, rate: rate(n, words), glosses: topGlosses(glossRows, books) };
}

/* ---------- main ---------- */
// a: { word, strong, passage, book }. Returns the rings, or { choose: [...] } when the word is not clear.
export async function studyWord(run, a = {}) {
  let ref = a.passage ? parsePassage(a.passage) : null;
  if (a.passage && !ref) throw new Error(`Could not read the reference "${a.passage}". Try a form like "John 3:16" or "1 Corinthians 13".`);
  if (ref && !ref.whole) {
    const span = (ref.c2 - ref.c1) * 40 + (ref.v2 === END ? 40 : ref.v2) - ref.v1;
    if (span > 60) ref = { ...ref, wide: true };
  }
  let strong = a.strong ? parseStrong(a.strong) : null;
  if (a.strong && !strong) throw new Error(`"${a.strong}" is not a Strong's number. Use a form like G26 or H2617.`);

  // Words of the passage: used to find the word, to highlight it, and to offer other words to study.
  let pw = [];
  if (ref && !ref.whole && !ref.wide) pw = await run(SQL.passageWords(ref));

  let alternatives = [];
  const word = String(a.word || '').trim();
  if (!strong && word) {
    if (!/^[\p{L}\p{M}' -]{1,40}$/u.test(word)) throw new Error('Give a single word, e.g. "love" or "ἀγάπη".');
    if (pw.length) { // the word as it appears in the passage
      const w = plain(word);
      const real = pw.filter(r => /^[GH][0-8]/.test(r.main_strong || ''));
      const hit = real.find(r => plain(cleanGloss(r.translation, r.strongs)) === w || plain(r.original) === w)
        || real.find(r => cleanGloss(r.translation, r.strongs).split(/\s+/).includes(w));
      if (hit) strong = parseStrong(hit.main_strong);
    }
    if (!strong) {
      const lang = ref ? (TESTAMENT[ref.book] === 'NT' ? 'greek' : 'hebrew') : null;
      const found = await run(SQL.findWord(word, lang));
      const seen = new Set();
      alternatives = found.filter(r => !seen.has(r.strong) && seen.add(r.strong)).map(r => ({ strong: r.strong, lemma: r.lemma, translit: r.translit, gloss: r.gloss, frequency: r.frequency, lang: r.language }));
      if (!alternatives.length) {
        if (pw.length) return { choose: passageWordChoices(pw), passage: passageInfo(ref, pw, null), message: `"${word}" is not in ${fmtPassage(ref)}. Pick a word from the passage.` };
        throw new Error(`No Hebrew or Greek word found for "${word}". Try another English word, the original word, or a Strong's number.`);
      }
      strong = parseStrong(alternatives[0].strong);
    }
  }
  if (!strong) {
    if (pw.length) return { choose: passageWordChoices(pw), passage: passageInfo(ref, pw, null), message: `Pick a word from ${fmtPassage(ref)} to study.` };
    throw new Error('Give a word (English, Greek or Hebrew), a Strong\'s number, or a passage to pick a word from.');
  }
  const lang = strong.lang, T = lang === 'greek' ? 'NT' : 'OT';
  if (ref && TESTAMENT[ref.book] !== T) { // e.g. a Hebrew word with a New Testament passage
    ref = null; pw = [];
  }

  const [chapters, glossRows, lex] = await Promise.all([run(SQL.byChapter(strong)), run(SQL.glosses(strong)), run(SQL.lexicon(strong)).catch(() => [])]);
  const perBook = {}, perChapter = {};
  for (const r of chapters) { perBook[r.book] = (perBook[r.book] || 0) + r.n; (perChapter[r.book] ||= {})[r.chapter] = r.n; }
  const total = Object.values(perBook).reduce((s, n) => s + n, 0);
  if (!total) throw new Error(`${strong.base} does not occur in the main text.`);

  const pick = a.book && BOOKS[a.book] && TESTAMENT[a.book] === T ? a.book : null;
  const focus = ref ? ref.book : pick || Object.entries(perBook).sort((x, y) => y[1] - x[1])[0][0];
  if (ref && pick && pick !== ref.book) { ref = null; pw = []; }
  const occRows = perBook[focus] ? await run(SQL.occurrences(strong, focus)) : [];

  const asked = String(a.strong || '').trim().toUpperCase();
  const det = lex.find(x => x.strong_detail === asked) || lex[0] || {};
  const word_ = {
    strong: strong.base, lang, lemma: det.lemma || (occRows[0] && occRows[0].original) || strong.base, translit: det.translit || '', gloss: det.gloss || '',
    def: strip(det.short_def || det.brief_def || '') || strip(det.definition || '').slice(0, 420),
    senses: lex.length > 1 ? lex.map(x => ({ id: x.strong_detail, gloss: x.gloss, frequency: x.frequency })) : []
  };

  const nCh = Math.max(0, ...Object.keys(perChapter[focus] || {}).map(Number), ...occRows.map(r => r.chapter));
  const bookScope = scope([focus], perBook, glossRows);
  const book = {
    code: focus, name: BOOKS[focus], n: bookScope.n, words: bookScope.words, rate: bookScope.rate, glosses: bookScope.glosses,
    chapters: Array.from({ length: Math.max(nCh, CHAPTERS[focus] || 0) }, (_, i) => (perChapter[focus] || {})[i + 1] || 0),
    occ: occRows.map(r => ({ c: r.chapter, v: r.verse, w: r.word_num, o: r.original, t: cleanGloss(r.translation, r.strongs), g: r.grammar, p: ref ? inPassage(ref, r.chapter, r.verse) : false }))
  };
  const au = AUTHOR_OF[focus];
  const author = au && au.books.length > 1 ? { name: au.name, note: au.note || '', ...scope(au.books, perBook, glossRows) } : null;
  const testament = { code: T, name: TESTAMENT_NAMES[T], ...scope(CODES.filter(c => TESTAMENT[c] === T), perBook, glossRows) };

  return {
    word: word_, alternatives: alternatives.filter(x => x.strong !== strong.base).slice(0, 6),
    passage: ref ? passageInfo(ref, pw, strong, book.occ) : null,
    book, author, authorNote: author ? null : au ? `${au.name} wrote no other book in the canon, so the author ring is the book itself.` : `The author of ${BOOKS[focus]} is not known, so there is no author ring.`,
    testament, total
  };
}
const CHAPTERS = { Gen: 50, Exo: 40, Lev: 27, Num: 36, Deu: 34, Jos: 24, Jdg: 21, Rut: 4, '1Sa': 31, '2Sa': 24, '1Ki': 22, '2Ki': 25, '1Ch': 29, '2Ch': 36, Ezr: 10, Neh: 13, Est: 10, Job: 42, Psa: 150, Pro: 31, Ecc: 12, Sng: 8, Isa: 66, Jer: 52, Lam: 5, Ezk: 48, Dan: 12, Hos: 14, Jol: 3, Amo: 9, Oba: 1, Jon: 4, Mic: 7, Nam: 3, Hab: 3, Zep: 3, Hag: 2, Zec: 14, Mal: 4, Mat: 28, Mrk: 16, Luk: 24, Jhn: 21, Act: 28, Rom: 16, '1Co': 16, '2Co': 13, Gal: 6, Eph: 6, Php: 4, Col: 4, '1Th': 5, '2Th': 3, '1Ti': 6, '2Ti': 4, Tit: 3, Phm: 1, Heb: 13, Jas: 5, '1Pe': 5, '2Pe': 3, '1Jn': 5, '2Jn': 1, '3Jn': 1, Jud: 1, Rev: 22 };

function passageInfo(ref, pw, strong, occ) {
  const label = fmtPassage(ref);
  const hit = r => strong && parseStrong(r.main_strong || '') && parseStrong(r.main_strong).base === strong.base;
  const verses = [];
  for (const r of pw) {
    let v = verses[verses.length - 1];
    if (!v || v.c !== r.chapter || v.v !== r.verse) verses.push(v = { c: r.chapter, v: r.verse, words: [] });
    v.words.push({ o: r.original, t: cleanGloss(r.translation, r.strongs), s: r.main_strong, hit: !!hit(r) });
  }
  const n = occ ? occ.filter(o => o.p).length : pw.filter(hit).length;
  return { label, book: ref.book, whole: !!ref.whole, wide: !!ref.wide, n, verses };
}
// The written form of the word itself, without Hebrew prefixes and suffixes ("חַסְדּֽ/וֹ" -> "חַסְדּֽ").
export function mainForm(original, strongs) {
  const o = String(original || '').split('\\')[0], parts = String(strongs || '').split('\\')[0].split('/'), op = o.split('/');
  const i = parts.findIndex(p => p.includes('{'));
  return (i >= 0 && op.length === parts.length ? op[i] : o.replace(/\//g, '')).replace(/[.,;:·׃־]+$/g, '');
}
// Content words of a passage, once each, for "pick a word".
const SKIP = new Set(['G3588', 'G2532', 'G1161', 'G1063', 'G0846', 'G1722', 'G1519', 'G3756', 'G3361', 'G2443', 'G3754', 'G1537', 'G1909', 'G4314', 'G1223', 'G3739', 'G0235', 'G1473', 'G4771', 'G1510', 'H0853', 'H0834', 'H3588', 'H0413', 'H5921', 'H3808', 'H1961']);
function passageWordChoices(pw) {
  const seen = new Set(), out = [];
  for (const r of pw) {
    const s = parseStrong(r.main_strong || ''); if (!s || SKIP.has(s.base) || seen.has(s.base) || +s.base.slice(1) >= 9000) continue;
    seen.add(s.base); out.push({ strong: s.base, o: mainForm(r.original, r.strongs), t: cleanGloss(r.translation, r.strongs) });
  }
  return out.slice(0, 40);
}

/* ---------- text for the model ---------- */
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
export function summarize(s) {
  if (s.choose) return `${s.message} Words: ${s.choose.map(c => `${c.t} (${c.o}, ${c.strong})`).join(', ')}. Call show_word_study again with strong set to one of these.`;
  const w = s.word, b = s.book, T = s.testament;
  const lines = [`${w.lemma}${w.translit ? ' (' + w.translit + ')' : ''}, ${w.strong}, "${w.gloss}"${w.def ? ': ' + w.def.slice(0, 220) : ''}.`];
  if (s.passage) lines.push(`${s.passage.label}: ${s.passage.n} time${s.passage.n === 1 ? '' : 's'}.`);
  const ratio = T.rate ? Math.round(b.rate / T.rate * 10) / 10 : 0;
  lines.push(`${b.name}: ${b.n} times (${b.rate} per 10,000 words; ${ratio}x the ${T.name} average). Most in chapter${topChapters(b).length > 1 ? 's' : ''} ${topChapters(b).join(', ')}.`);
  if (s.author) lines.push(`${s.author.name}'s writings: ${s.author.n} times (${s.author.rate} per 10,000) — ${s.author.books.filter(x => x.n).map(x => x.name + ' ' + x.n).join(', ')}. ${pct(b.n, s.author.n)}% of ${s.author.name}'s uses are in ${b.name}.`);
  else if (s.authorNote) lines.push(s.authorNote);
  const top = [...T.books].sort((x, y) => y.n - x.n).filter(x => x.n).slice(0, 6);
  lines.push(`${T.name}: ${T.n} times in ${T.books.filter(x => x.n).length} books (${T.rate} per 10,000). Most: ${top.map(x => x.name + ' ' + x.n).join(', ')}.`);
  lines.push(`Translated as: ${T.glosses.map(g => `"${g[0]}" ${g[1]}`).join(', ')}.`);
  if (s.alternatives.length) lines.push(`Other words with a similar gloss: ${s.alternatives.map(x => `${x.lemma} ${x.strong} "${x.gloss}"`).join('; ')}.`);
  return lines.join('\n');
}
function topChapters(b) {
  return b.chapters.map((n, i) => [i + 1, n]).filter(x => x[1]).sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => `${x[0]} (${x[1]})`);
}

// One verse, word by word, with the studied word marked (for the occurrence list in the page).
export async function readVerse(run, book, chapter, verse, strong) {
  const c = parseInt(chapter, 10), v = parseInt(verse, 10);
  if (!BOOKS[book] || !(c > 0) || !(v > 0)) throw new Error('Unknown verse.');
  const s = parseStrong(strong || '');
  const rows = await run(SQL.passageWords({ book, c1: c, v1: v, c2: c, v2: v }));
  return { ref: `${BOOKS[book]} ${c}:${v}`, book, c, v, words: rows.map(r => ({ o: r.original, t: cleanGloss(r.translation, r.strongs), s: r.main_strong, hit: !!(s && (parseStrong(r.main_strong || '') || {}).base === s.base) })) };
}
