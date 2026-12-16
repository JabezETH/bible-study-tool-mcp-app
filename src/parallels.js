// Gospel parallels: find the same story in the other gospels and compare the accounts word by word.
// Data (Neon, STEP Bible): theo_events (verse-level event lists), timeline_events (broad ministry
// sections), bible_words (Greek words with Strong's numbers and English glosses), bd_person_verses.

export const GOSPELS = ['Matt', 'Mark', 'Luke', 'John'];
export const GOSPEL_NAMES = { Matt: 'Matthew', Mark: 'Mark', Luke: 'Luke', John: 'John' };
const WORD_BOOK = { Matt: 'Mat', Mark: 'Mrk', Luke: 'Luk', John: 'Jhn' }; // bible_words / bd_person_verses codes
const FROM_WORD_BOOK = { Mat: 'Matt', Mrk: 'Mark', Luk: 'Luke', Jhn: 'John' };
const ALIASES = {
  matt: 'Matt', matthew: 'Matt', mt: 'Matt', mat: 'Matt', mathew: 'Matt',
  mark: 'Mark', mk: 'Mark', mrk: 'Mark', mar: 'Mark', mr: 'Mark',
  luke: 'Luke', lk: 'Luke', luk: 'Luke', lu: 'Luke',
  john: 'John', jn: 'John', jhn: 'John', joh: 'John', jo: 'John'
};
const MAX_VERSES = 160; // across all accounts, to keep the page and the response small
const WHOLE = 999;      // "to the end of the chapter"

// "Luke 10:38-42", "Lk 10.38-42", "Luke.10.38-11.2", "Mark 6", "John 3:16" -> { book, c1, v1, c2, v2 }
export function parseRef(s) {
  const m = String(s || '').trim().replace(/\s+/g, ' ')
    .match(/^([1-3]?\s?[A-Za-z]+)\.?\s?(\d+)(?:[:.](\d+))?(?:\s?[-–]\s?(\d+)(?:[:.](\d+))?)?$/);
  if (!m) return null;
  const book = ALIASES[m[1].toLowerCase().replace(/\s/g, '')];
  if (!book) return null;
  const c1 = +m[2];
  let v1 = m[3] ? +m[3] : 1, c2 = c1, v2 = m[3] ? v1 : WHOLE;
  if (m[4] && m[5]) { c2 = +m[4]; v2 = +m[5]; }          // 10:38-11:2
  else if (m[4] && m[3]) v2 = +m[4];                      // 10:38-42
  else if (m[4]) { c2 = +m[4]; v2 = WHOLE; }               // 5-7 (chapters)
  if (!c1 || c2 < c1 || (c2 === c1 && v2 < v1)) return null;
  return { book, c1, v1, c2, v2 };
}
export function fmtRef(r) {
  const n = r.book;
  if (r.v1 === 1 && r.v2 === WHOLE) return r.c1 === r.c2 ? `${n} ${r.c1}` : `${n} ${r.c1}-${r.c2}`;
  if (r.c1 === r.c2) return r.v1 === r.v2 ? `${n} ${r.c1}:${r.v1}` : `${n} ${r.c1}:${r.v1}-${r.v2}`;
  return `${n} ${r.c1}:${r.v1}-${r.c2}:${r.v2}`;
}
const key = (c, v) => c * 1000 + v;
const overlaps = (a, b) => a.book === b.book && key(a.c1, a.v1) <= key(b.c2, b.v2) && key(a.c2, a.v2) >= key(b.c1, b.v1);
const size = r => r.c1 === r.c2 ? (r.v2 === WHOLE ? 30 : r.v2 - r.v1 + 1) : (r.c2 - r.c1 + 1) * 30;

// theo_events rows -> events with one or more ranges per gospel (consecutive verses merged).
export function eventsFromTheo(rows) {
  const out = [];
  for (const r of rows) {
    const byBook = {};
    for (const ref of String(r.verses || '').split(',')) {
      const [b, c, v] = ref.trim().split('.');
      if (!GOSPELS.includes(b) || !+c || !+v) continue;
      (byBook[b] ||= []).push([+c, +v]);
    }
    const ranges = [];
    for (const b of GOSPELS) {
      const vs = (byBook[b] || []).sort((x, y) => key(...x) - key(...y));
      let cur = null;
      for (const [c, v] of vs) {
        if (cur && ((c === cur.c2 && v === cur.v2 + 1) || (c === cur.c2 + 1 && v === 1))) { cur.c2 = c; cur.v2 = v; continue; }
        if (cur && c === cur.c2 && v === cur.v2) continue;
        cur = { book: b, c1: c, v1: v, c2: c, v2: v }; ranges.push(cur);
      }
    }
    if (ranges.length) out.push({ id: 'theo:' + r.event_id, title: r.title, date: r.start_date || null, level: 'verse', ranges });
  }
  return out;
}

// Known slips in the STEP timeline refs, fixed before use.
const TIMELINE_FIXES = {
  'E_JES44': { 'Matt.26.4-13': 'Matt.26.6-13', 'Mark.14.1-9': 'Mark.14.3-9' },
  'E_JES51': { 'Luke.22.26-49': 'Luke.23.26-49' },
  'E_JES52': { 'Luke.22.50-56': 'Luke.23.50-56' },
  'E_JES42': { 'Luke.19.47-21:4': 'Luke.19.47-21.4' }
};
export function eventsFromTimeline(rows) {
  const out = [];
  for (const r of rows) {
    const fix = TIMELINE_FIXES[r.id] || {};
    const ranges = [];
    for (let s of String(r.refs || '').split(';')) {
      s = s.trim(); s = fix[s] || s;
      const m = s.match(/^(\w+)\.(\d+)\.(\d+)(?:-(?:(\d+)[.:])?(\d+))?$/);
      if (!m || !GOSPELS.includes(m[1])) continue;
      ranges.push({ book: m[1], c1: +m[2], v1: +m[3], c2: +(m[4] || m[2]), v2: +(m[5] || m[3]) });
    }
    if (ranges.length) out.push({ id: 'step:' + r.id, title: r.name, date: null, level: 'section', ranges });
  }
  return out;
}
const books = e => [...new Set(e.ranges.map(r => r.book))];

// Pick the event that best matches the passage. Verse-level events win; broad sections are the fallback.
export function matchEvents(ref, theo, timeline) {
  const score = e => {
    const hit = e.ranges.filter(r => overlaps(r, ref));
    if (!hit.length) return null;
    const own = hit.reduce((n, r) => n + Math.max(0, Math.min(key(r.c2, r.v2), key(ref.c2, ref.v2)) - Math.max(key(r.c1, r.v1), key(ref.c1, ref.v1)) + 1), 0);
    return { e, own, gospels: books(e).length };
  };
  const rank = (a, b) => (b.gospels > 1) - (a.gospels > 1) || b.own - a.own || a.e.ranges.length - b.e.ranges.length;
  const v = theo.map(score).filter(Boolean).sort(rank);
  const s = timeline.map(score).filter(Boolean).sort(rank);
  const section = s[0] ? s[0].e : null;
  let primary = v[0] ? v[0].e : null;
  // No verse-level parallel: use the section when each gospel's share of it is short enough to compare.
  if ((!primary || books(primary).length < 2) && section && books(section).length > 1 && section.ranges.every(r => size(r) <= 40)) primary = section;
  return { primary, others: v.slice(1).map(x => x.e).filter(e => e !== primary), section: section !== primary ? section : null };
}

// Which accounts to show: the event's ranges, with the reader's own book trimmed to their passage when it is inside it.
export function accountsFor(ref, primary, extra = []) {
  let ranges = primary ? primary.ranges.map(r => ({ ...r })) : [];
  if (!ranges.some(r => overlaps(r, ref))) ranges.unshift({ ...ref });
  for (const x of extra) if (!ranges.some(r => overlaps(r, x))) ranges.push({ ...x });
  const byBook = {};
  for (const r of ranges) (byBook[r.book] ||= []).push(r);
  return GOSPELS.filter(b => byBook[b]).map(b => ({ book: b, name: GOSPEL_NAMES[b], ranges: byBook[b], focus: b === ref.book, label: byBook[b].map(fmtRef).join('; ').replace(new RegExp('; ' + b + ' ', 'g'), '; ') }));
}
export const verseCount = accounts => accounts.reduce((n, a) => n + a.ranges.reduce((m, r) => m + size(r), 0), 0);

/* ---------- SQL (values are whitelisted book codes and integers only) ---------- */
const int = n => { n = Number(n); if (!Number.isInteger(n) || n < 0 || n > 9999) throw new Error('bad number'); return n; };
const rangeSql = r => `(book='${WORD_BOOK[r.book]}' and (chapter,verse) between (${int(r.c1)},${int(r.v1)}) and (${int(r.c2)},${int(r.v2)}))`;
export const SQL = {
  theo: "select event_id, title, start_date, verses from theo_events where verses ~ '(Matt|Mark|Luke|John)\\.'",
  timeline: "select id, name, refs from timeline_events where refs ~ '(Matt|Mark|Luke|John)\\.[0-9]'",
  words: ranges => `select book, chapter, verse, word_num, original, translit, translation, main_strong, grammar, dictionary_gloss from bible_words where in_main_text and (${ranges.map(rangeSql).join(' or ')}) order by book, chapter, verse, word_num`,
  // People named in the passage (skipping very frequent ones such as Jesus or "Lord"), and gospel events where they appear.
  related: ref => `with ppl as (select distinct person_id, person_label from bd_person_verses where ${rangeSql(ref).replace('(chapter,verse)', '(chapter_n,verse_n)')}),
    freq as (select p.person_id, p.person_label, count(*) n from ppl p join bd_person_verses v using (person_id) group by 1,2),
    pv as (select f.person_label, case v.book when 'Mat' then 'Matt' when 'Mrk' then 'Mark' when 'Luk' then 'Luke' else 'John' end || '.' || v.chapter_n || '.' || v.verse_n osis
           from freq f join bd_person_verses v using (person_id) where f.n < 200 and v.book in ('Mat','Mrk','Luk','Jhn'))
    select e.event_id, string_agg(distinct pv.person_label, ', ') people from theo_events e join pv on (',' || e.verses || ',') like '%,' || pv.osis || ',%' group by e.event_id`
};

/* ---------- compare ---------- */
// Function words (article, pronouns, conjunctions, prepositions, particles) are shown but not compared.
const CONTENT = /^(N|V|A|ADV)(-|$)/;
const STOP = new Set(['G1510', 'G1096', 'G3004', 'G2036', 'G5346', 'G2400', 'G2396', 'G3756', 'G3361']); // be, become, say, behold, not
const lemmaOf = w => { const m = String(w.main_strong || '').match(/^G0*(\d+)/); return m ? 'G' + m[1] : null; };
const lexOf = w => { const g = String(w.dictionary_gloss || ''); const i = g.indexOf('='); return (i >= 0 ? g.slice(i + 1) : g).split(/[/;,]/)[0].trim(); };
// The English of this occurrence ("healed", "boy"), falling back to the dictionary sense.
const glossOf = w => {
  let t = clean(w.translation).replace(/^(of|a|an|the)\s+/i, '').replace(/[\s—–-]+$/, '');
  if (!kind(w.grammar || '') && t && !/^(I|God|Lord|Jesus|Christ|Son of Man)\b/.test(t)) t = t.charAt(0).toLowerCase() + t.slice(1);
  return t || lexOf(w);
};
const headOf = w => { const g = String(w.dictionary_gloss || ''); const i = g.indexOf('='); return (i > 0 ? g.slice(0, i) : clean(w.original)).normalize('NFC'); };
const clean = s => String(s || '').replace(/<[^>]*>|¶/g, '').replace(/[.,;:·?!"“”‘’()[\]]/g, '').replace(/\s+/g, ' ').trim();
// Proper nouns carry a last grammar part: N-NSM-P person, -L place, -T title, -PG/-LG people group.
const kind = g => { const p = String(g).split('-'); if (p.length < 3 || !/^(N|A)$/.test(p[0])) return null; const t = p[p.length - 1]; return t === 'P' ? 'person' : t === 'L' ? 'place' : t === 'T' ? 'title' : /^[PL]G$/.test(t) ? 'group' : null; };

export function compare(accounts, words) {
  const by = Object.fromEntries(accounts.map(a => [a.book, { verses: new Map(), lemmas: new Map() }]));
  const ranges = Object.fromEntries(accounts.map(a => [a.book, a.ranges]));
  const lexicon = {}; // lemma -> { hd: Greek headword, lex: dictionary sense }
  for (const w of words) {
    const b = FROM_WORD_BOOK[w.book]; const A = by[b]; if (!A) continue;
    if (!ranges[b].some(r => key(r.c1, r.v1) <= key(w.chapter, w.verse) && key(w.chapter, w.verse) <= key(r.c2, r.v2))) continue;
    const vk = w.chapter + ':' + w.verse;
    if (!A.verses.has(vk)) A.verses.set(vk, { c: w.chapter, v: w.verse, words: [] });
    const lem = lemmaOf(w), content = lem && CONTENT.test(w.grammar || '') && !STOP.has(lem);
    const k = kind(w.grammar || '');
    const word = { g: String(w.original || '').replace(/¶/g, '').normalize('NFC'), tr: w.translit, en: String(w.translation || '').replace(/<[^>]*>|¶/g, '').trim() };
    if (lem) { word.lem = lem; if (!lexicon[lem]) lexicon[lem] = { hd: headOf(w), lex: lexOf(w) }; }
    const gl = glossOf(w), hd = headOf(w);
    A.verses.get(vk).words.push(word);
    if (content) { word.c = 1; const L = A.lemmas.get(lem) || { lem, gl, hd, n: 0, first: vk, kind: k }; L.n++; A.lemmas.set(lem, L); }
  }
  const bs = accounts.map(a => a.book), multi = bs.length > 1;
  const inBooks = lem => bs.filter(b => by[b].lemmas.has(lem));
  const out = accounts.map(a => {
    const A = by[a.book], others = bs.filter(b => b !== a.book);
    const verses = [...A.verses.values()];
    let nWords = 0, nContent = 0, nShared = 0;
    for (const v of verses) for (const w of v.words) {
      nWords++;
      if (!w.c) { w.st = 'fn'; continue; }
      delete w.c;
      nContent++;
      if (!multi) { w.st = 'one'; continue; }
      const k = others.filter(b => by[b].lemmas.has(w.lem)).length;
      w.st = k === others.length ? 'all' : k ? 'some' : 'only';
      if (k) nShared++;
      if (k && k < others.length) w.with = others.filter(b => by[b].lemmas.has(w.lem));
    }
    const pick = L => ({ lem: L.lem, gl: L.gl, hd: L.hd, ref: a.book + ' ' + L.first, ...(L.kind ? { kind: L.kind } : {}) });
    const only = multi ? [...A.lemmas.values()].filter(L => inBooks(L.lem).length === 1).map(pick) : [];
    // "Leaves out": words that most of the other accounts share but this one lacks.
    const need = Math.max(1, Math.ceil(others.length / 2));
    const omits = [];
    if (multi) {
      const seen = new Set();
      for (const b of others) for (const L of by[b].lemmas.values()) {
        if (seen.has(L.lem) || A.lemmas.has(L.lem)) continue; seen.add(L.lem);
        const has = others.filter(o => by[o].lemmas.has(L.lem));
        if (has.length >= need) omits.push({ lem: L.lem, gl: L.gl, hd: L.hd, books: has, ...(L.kind ? { kind: L.kind } : {}) });
      }
    }
    const names = [...new Map([...A.lemmas.values()].filter(L => L.kind).map(L => [L.lem, { name: L.gl, kind: L.kind }])).values()];
    return { ...a, verses, stats: { verses: verses.length, words: nWords, content: nContent, shared: multi && nContent ? Math.round(100 * nShared / nContent) : null }, only, omits, names };
  });
  // Verse alignment: for each verse, the verse in each other account that shares the most content words,
  // with words that recur through that account counting for less.
  if (multi) {
    const sets = new Map(out.map(o => [o, o.verses.map(v => new Set(v.words.filter(w => w.st !== 'fn').map(w => w.lem)))]));
    const df = new Map(out.map(o => { const d = new Map(); for (const st of sets.get(o)) for (const l of st) d.set(l, (d.get(l) || 0) + 1); return [o, d]; }));
    for (const a of out) a.verses.forEach((v, i) => {
      const mine = sets.get(a)[i];
      v.match = {};
      for (const o of out) {
        if (o === a) continue;
        let best = null, bestW = 0;
        sets.get(o).forEach((st, j) => {
          let n = 0, wt = 0;
          for (const l of st) if (mine.has(l)) { n++; wt += 1 / df.get(o).get(l); }
          if (n >= 2 && wt > bestW) { bestW = wt; best = o.verses[j].c + ':' + o.verses[j].v; }
        });
        if (best) v.match[o.book] = best;
      }
    });
  }
  const core = multi ? [...by[bs[0]].lemmas.values()].filter(L => inBooks(L.lem).length === bs.length).map(L => ({ lem: L.lem, gl: L.gl, hd: L.hd })) : [];
  const pairs = [];
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const x = by[bs[i]].lemmas, y = by[bs[j]].lemmas; let n = 0;
    for (const l of x.keys()) if (y.has(l)) n++;
    const u = x.size + y.size - n;
    pairs.push({ a: bs[i], b: bs[j], shared: n, pct: u ? Math.round(100 * n / u) : 0 });
  }
  return { accounts: out, core, pairs, lexicon };
}

/* ---------- the whole lookup ---------- */
let evCache = null;
async function events(run) {
  if (evCache && Date.now() - evCache.at < 60 * 60 * 1000) return evCache;
  const [t, s] = await Promise.all([run(SQL.theo), run(SQL.timeline)]);
  evCache = { at: Date.now(), theo: eventsFromTheo(t), timeline: eventsFromTimeline(s) };
  return evCache;
}
const brief = e => e && { id: e.id, title: e.title, level: e.level, date: e.date, refs: e.ranges.map(fmtRef), books: books(e) };

// passage: "Luke 10:38-42". compareWith: optional "John 12:1-8; Mark 14:3-9" to compare those passages instead of the found ones.
export async function findParallels(run, passage, compareWith) {
  const ref = parseRef(passage);
  if (!ref) throw new Error('Give a gospel reference such as "Luke 10:38-42".');
  const extra = String(compareWith || '').split(/[;|]/).map(s => s.trim()).filter(Boolean).map(s => { const r = parseRef(s); if (!r) throw new Error('Could not read "' + s + '".'); return r; });
  const ev = await events(run);
  const m = matchEvents(ref, ev.theo, ev.timeline);
  const primary = extra.length ? null : m.primary;
  const accounts = accountsFor(ref, primary, extra);
  if (verseCount(accounts) > MAX_VERSES) throw new Error(`That is too long to compare (${verseCount(accounts)} verses). Try a shorter passage.`);
  const [words, rel] = await Promise.all([run(SQL.words(accounts.flatMap(a => a.ranges))), run(SQL.related(ref)).catch(() => [])]);
  const cmp = compare(accounts, words);
  const shown = new Set([primary && primary.id].filter(Boolean));
  const theoById = new Map(ev.theo.map(e => [e.id, e]));
  const related = rel.map(r => ({ e: theoById.get('theo:' + r.event_id), people: r.people }))
    .filter(x => x.e && !shown.has(x.e.id) && !x.e.ranges.some(r => overlaps(r, ref)))
    .map(x => ({ ...brief(x.e), people: x.people })).slice(0, 8);
  const eventTitle = primary ? primary.title : (m.primary && books(m.primary).length === 1 && m.primary.level === 'verse' && !extra.length ? m.primary.title : null);
  return {
    passage: fmtRef(ref), focus: ref.book, title: eventTitle, event: brief(primary),
    match: extra.length ? 'manual' : cmp.accounts.length === 1 ? 'none' : primary.level,
    unique: !extra.length && cmp.accounts.length === 1 ? ref.book : null,
    ...cmp,
    others: m.others.filter(e => books(e).length > 1).slice(0, 4).map(brief),
    section: brief(m.section), related
  };
}

// Plain-text summary for the model, so it can write the compare-and-contrast in its reply.
export function summarize(p) {
  const L = [];
  const names = p.accounts.map(a => a.name + ' ' + a.label.replace(/^\w+ /, ''));
  if (p.unique) L.push(`${p.passage}${p.title ? ' (' + p.title + ')' : ''} appears only in ${GOSPEL_NAMES[p.unique]}. No parallel account in the other gospels in the database.`);
  else L.push(`${p.title || p.passage}: ${names.join(', ')}. Match: ${p.match === 'verse' ? 'verse-level event' : p.match === 'section' ? 'broad section of the ministry (rough match)' : 'passages chosen by the user'}.`);
  if (p.core.length) L.push('Words in every account: ' + p.core.map(c => c.gl).join(', ') + '.');
  for (const a of p.accounts) {
    if (p.accounts.length < 2) break;
    const s = [`${a.name} (${a.stats.verses} verses, ${a.stats.words} words, ${a.stats.shared}% of its content words shared).`];
    if (a.only.length) s.push('Only here: ' + a.only.slice(0, 18).map(o => `${o.gl} (${o.ref.replace(/^\w+ /, '')})`).join(', ') + '.');
    if (a.omits.length) s.push('Leaves out: ' + a.omits.slice(0, 12).map(o => o.gl).join(', ') + '.');
    L.push(s.join(' '));
  }
  if (p.pairs.length) L.push('Overlap of content words: ' + p.pairs.map(x => `${x.a}-${x.b} ${x.pct}%`).join(', ') + '.');
  if (p.related.length) L.push('Related passages (same people): ' + p.related.map(r => `${r.title} (${r.refs.join('; ')}; ${r.people})`).join('; ') + '.');
  if (p.section) L.push(`Broader section: ${p.section.title} (${p.section.refs.join('; ')}).`);
  L.push('Word comparison is by Greek lemma (Strong\'s number), so synonyms count as different words. The page shows the accounts side by side; use these notes to explain the differences in your reply.');
  return L.join('\n');
}
