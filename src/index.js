// Bible lineage MCP Worker: serves /mcp, /api/* and the page.
import { neon } from '@neondatabase/serverless';
import { buildGraph, buildView, buildLineageGraph, searchPeople, KIN_TYPES } from './graph.js';
import uiHtml from './ui.html';
import parHtml from './parallels.html';
import { findParallels, summarize } from './parallels.js';
import wordHtml from './wordstudy.html';
import { studyWord, readVerse, summarize as summarizeWord } from './wordstudy.js';
import AM_NAMES from './data/amharic-names.json';
import AM_BOOKS from './data/amharic-books.json';
import AM_BY_EN from './data/amharic-by-english.json';
import { BOOKS } from './graph.js';
import readerHtml from './reader.html';
import { readPassage, summarize as summarizeReading } from './reader.js';

const RES_URI = 'ui://bible-lineage/person.html';
const PAR_URI = 'ui://bible-lineage/parallels.html';
const WORD_URI = 'ui://bible-lineage/word-study.html';
const READ_URI = 'ui://bible-lineage/reader.html';
const MIME = 'text/html;profile=mcp-app';
const PROTOCOL = '2025-06-18';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, mcp-session-id, mcp-protocol-version, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' };

let cache = null; // { at, graph }
function db(env) {
  const sql = neon(env.DATABASE_URL);
  return t => (typeof sql.query === 'function' ? sql.query(t) : sql(t)); // works on old and new driver versions
}
async function graph(env) {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) return cache.graph;
  const run = db(env);
  const kin = KIN_TYPES.map(t => `'${t}'`).join(',');
  const [people, rels, names] = await Promise.all([
    run('select person_id, person_name, unique_attribute, tribe, sex from bd_people'),
    run(`select person_id_1, relationship_type, person_id_2, relationship_category, book, chapter_n, verse_n from bd_person_relationships where relationship_type in (${kin})`),
    run('select unique_name, ustrong, all_names from proper_names order by ref_count desc nulls last').catch(() => [])
  ]);
  const g = buildGraph(people, rels);
  g.am = amharicLookup(names);
  cache = { at: Date.now(), graph: g };
  return g;
}

// English name -> Amharic name. proper_names links each name to a Strong's number; the Amharic
// form for each number was extracted from an open Amharic Bible text (see README).
const normName = n => String(n).toLowerCase().replace(/[^a-z0-9]/g, '');
// Search accepts English or Amharic: an Amharic query is mapped back to the English names it matches.
function findPeople(g, q, limit = 15) {
  if (!/[\u1200-\u137F]/.test(q)) return searchPeople(g, q, limit);
  const seen = new Set(), out = [];
  for (const [en, am] of g.am) {
    if (!am.includes(q.trim())) continue;
    for (const r of searchPeople(g, en, 8)) if (normName(r.name) === en && !seen.has(r.id)) { seen.add(r.id); out.push(r); }
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}
function amharicLookup(rows) {
  // Hand-corrected spellings where the automatic match was cut short or missed.
  const m = new Map(Object.entries({ enoch: 'ሄኖክ', jesse: 'እሴይ', obed: 'ኢዮቤድ', hezron: 'ኤስሮም', jesus: 'ኢየሱስ' }));
  const strongAm = r => { const d = String(r.ustrong || '').match(/^([HG])0*(\d+)/); return d && AM_NAMES[d[1] + d[2]]; };
  // Pass 1: the entry's own name. Pass 3: alternative names ("Jacob or Israel"), which never override pass 1.
  for (const r of rows) { const am = strongAm(r), k = normName(String(r.unique_name || '').split('@')[0]); if (am && k && !m.has(k)) m.set(k, am); }
  // Pass 2: the name as the KJV spells it (the patriarch's own row is "Israel", with "Jacob" only as an alias).
  for (const [k, am] of Object.entries(AM_BY_EN)) if (!m.has(k)) m.set(k, am);
  for (const r of rows) {
    const am = strongAm(r); if (!am) continue;
    for (const n of String(r.all_names || '').split(/\s+or\s+/)) { const k = normName(n); if (k && !m.has(k)) m.set(k, am); }
  }
  return m;
}
const BOOKS_AM = Object.fromEntries(Object.entries(BOOKS).map(([c, en]) => [en, AM_BOOKS[c]]).filter(x => x[1]));
// Attach Amharic forms for every name in a result so the page can switch language without another call.
function withAm(g, sc) {
  const am = {};
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if ((k === 'name' || k === 'mother' || k === 'tribe') && typeof v === 'string') { const a = g.am && g.am.get(normName(v)); if (a) am[v] = a; }
      else walk(v);
    }
  })(sc);
  return { ...sc, am, books: BOOKS_AM };
}

const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...CORS, ...extra } });
const page = (mode, html = uiHtml) => new Response(html.replace('__MODE__', mode), { headers: { 'content-type': 'text/html; charset=utf-8', ...CORS } });

const TOOLS = [
  {
    name: 'search_people',
    description: 'Search the STEP Bible database for people by name. Returns ids to pass to show_person. Several people can share a name, so check the description.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Part of a name, e.g. "Solomon"' } }, required: ['query'] },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: RES_URI, visibility: ['model', 'app'] } }
  },
  {
    name: 'show_person',
    description: 'Show the lineage (father line back to the earliest ancestor, with brothers and sisters of each ancestor) and the family (parents, siblings, spouses, children) of one person from the Bible, as an interactive cartoon-style page. Pass person_id from search_people, or a name.',
    inputSchema: { type: 'object', properties: { person_id: { type: 'string', description: 'Database id such as David_1' }, name: { type: 'string', description: 'Name to look up when no id is known' } } },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: RES_URI, visibility: ['model', 'app'] } }
  },
  {
    name: 'lineage_graph',
    description: 'Ancestors (fathers and mothers) and descendants of one person, layer by layer, for the lineage graph in the page.',
    inputSchema: { type: 'object', properties: { person_id: { type: 'string' }, up: { type: 'integer', minimum: 0, maximum: 60 }, down: { type: 'integer', minimum: 0, maximum: 12 } }, required: ['person_id'] },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: RES_URI, visibility: ['app'] } }
  },
  {
    name: 'show_parallels',
    description: 'Find the parallel accounts of a gospel passage in Matthew, Mark, Luke and John, and compare them side by side: words shared by every account, details only one gospel has, and what each one leaves out (compared by Greek lemma). Shows an interactive page. If the passage has no parallel, lists related passages about the same people. Use the returned notes to explain the differences in your reply.',
    inputSchema: { type: 'object', properties: {
      passage: { type: 'string', description: 'A gospel reference, e.g. "Luke 10:38-42" or "Mark 6:30-44"' },
      compare_with: { type: 'string', description: 'Optional. Compare against these passages instead of the ones found, separated by ";", e.g. "John 12:1-8; Mark 14:3-9"' }
    }, required: ['passage'] },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: PAR_URI, visibility: ['model', 'app'] } }
  },
  {
    name: 'show_word_study',
    description: 'Word study of one Hebrew or Greek word, drawn as rings: the passage in the center, then how often and how the word is used in that book, in all the books by the same author, and in the whole testament (counts, usage per 10,000 words, chapter spread, and how it is translated). Shows an interactive page. Give a word with a passage (e.g. word "love", passage "1 John 4:7-12"), a Strong\'s number (e.g. G26, H2617), or just a word. With only a passage, returns the passage\'s words to choose from. Authorship follows tradition (e.g. Paul\'s 13 letters, John\'s gospel, letters and Revelation). Use the returned numbers to explain the word in your reply.',
    inputSchema: { type: 'object', properties: {
      word: { type: 'string', description: 'An English, Greek or Hebrew word, e.g. "love", "ἀγάπη", "hesed"' },
      passage: { type: 'string', description: 'Optional. The passage being studied, e.g. "1 John 4:7-12". Its book is the book ring.' },
      strong: { type: 'string', description: 'Optional. Strong\'s number, e.g. "G26" or "H2617". Wins over word.' },
      book: { type: 'string', description: 'Optional. Book code to center on when there is no passage, e.g. "Rom", "Jhn", "Psa".' }
    } },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: WORD_URI, visibility: ['model', 'app'] } }
  },
  {
    name: 'word_verse',
    description: 'One verse word by word, with a studied word marked, for the word study page.',
    inputSchema: { type: 'object', properties: { book: { type: 'string' }, chapter: { type: 'integer' }, verse: { type: 'integer' }, strong: { type: 'string' } }, required: ['book', 'chapter', 'verse'] },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: WORD_URI, visibility: ['app'] } }
  },
  {
    name: 'show_reader',
    description: 'Open a passage in the study reader, made for phones: big text with every word in its own box. The reader taps a word to tag it (repeated, person, place, action, contrast, time, connector, key word) and builds a grammar diagram of any verse, which can be suggested from the Greek or Hebrew. Tags and diagrams stay on the reader\'s device. Translations: WEB (default), KJV, AMH1962 (Amharic, New Testament).',
    inputSchema: { type: 'object', properties: {
      passage: { type: 'string', description: 'A reference, e.g. "Luke 10:38-42" or "Psalm 23"' },
      translation: { type: 'string', enum: ['WEB', 'KJV', 'AMH1962'], description: 'Optional. Default WEB.' }
    }, required: ['passage'] },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: READ_URI, visibility: ['model', 'app'] } }
  },
  {
    name: 'read_passage',
    description: 'A passage with its Greek or Hebrew words, for the study reader.',
    inputSchema: { type: 'object', properties: { passage: { type: 'string' }, translation: { type: 'string' } }, required: ['passage'] },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: READ_URI, visibility: ['app'] } }
  }
];

function summary(v) {
  const s = v.stats, P = v.person;
  const line = v.chain.map(c => c.name).join(' > ');
  return `${P.name}${P.description ? ' (' + P.description + ')' : ''}. Father line, ${s.generations} generations: ${line}. ` +
    `Parents: ${v.parents.map(p => p.sub + ' ' + p.name).join(', ') || 'none recorded'}. ` +
    `Siblings: ${s.brothers} brothers, ${s.sisters} sisters. Spouses: ${v.spouses.map(x => x.name).join(', ') || 'none recorded'}. ` +
    `Children (${s.children}): ${v.children.map(c => c.name).join(', ') || 'none recorded'}.`;
}

async function callTool(env, name, a = {}) {
  if (name === 'show_parallels') {
    try {
      const p = await findParallels(db(env), a.passage, a.compare_with);
      return { content: [{ type: 'text', text: summarize(p) }], structuredContent: { parallels: p } };
    } catch (e) { return { isError: true, content: [{ type: 'text', text: e.message || String(e) }] }; }
  }
  if (name === 'show_word_study' || name === 'word_verse') {
    try {
      if (name === 'word_verse') { const v = await readVerse(db(env), String(a.book || ''), a.chapter, a.verse, a.strong); return { content: [{ type: 'text', text: v.ref + ': ' + v.words.map(w => w.t).join(' ') }], structuredContent: { verse: v } }; }
      const w = await studyWord(db(env), a);
      return { content: [{ type: 'text', text: summarizeWord(w) }], structuredContent: { study: w } };
    } catch (e) { return { isError: true, content: [{ type: 'text', text: e.message || String(e) }] }; }
  }
  if (name === 'show_reader' || name === 'read_passage') {
    try {
      const p = await readPassage(db(env), String(a.passage || ''), a.translation || 'WEB');
      return { content: [{ type: 'text', text: summarizeReading(p) }], structuredContent: { passage: p } };
    } catch (e) { return { isError: true, content: [{ type: 'text', text: e.message || String(e) }] }; }
  }
  const g = await graph(env);
  if (name === 'search_people') {
    const results = findPeople(g, String(a.query || ''));
    return { content: [{ type: 'text', text: results.length ? results.map(r => `${r.id}: ${r.name}${r.description ? ' - ' + r.description : ''}`).join('\n') : 'No one found.' }], structuredContent: withAm(g, { results }) };
  }
  if (name === 'show_person') {
    let id = a.person_id;
    if (!id || !g.people.has(id)) {
      const q = String(a.name || id || '');
      const found = findPeople(g, q, 8);
      const exact = found.filter(r => r.name.toLowerCase() === q.toLowerCase());
      if (found.length === 1) id = found[0].id;
      else if (exact.length === 1) id = exact[0].id;
      else if (found.length) return { content: [{ type: 'text', text: 'Several people match. Ask which one, then call show_person with person_id:\n' + found.map(r => `${r.id}: ${r.name}${r.description ? ' - ' + r.description : ''}`).join('\n') }], structuredContent: withAm(g, { results: found }) };
      else return { isError: true, content: [{ type: 'text', text: 'No person found for that input.' }] };
    }
    const view = buildView(g, id);
    view.graph = buildLineageGraph(g, id, 2, 2);
    return { content: [{ type: 'text', text: summary(view) }], structuredContent: withAm(g, { view }) };
  }
  if (name === 'lineage_graph') {
    const gr = buildLineageGraph(g, String(a.person_id || ''), a.up ?? 2, a.down ?? 2);
    if (!gr) return { isError: true, content: [{ type: 'text', text: 'No person found for that id.' }] };
    return { content: [{ type: 'text', text: `${gr.nodes.length} people, ${gr.up} generations up and ${gr.down} down.` }], structuredContent: withAm(g, { graph: gr }) };
  }
  return { isError: true, content: [{ type: 'text', text: 'Unknown tool ' + name }] };
}

async function rpc(env, m) {
  const ok = result => ({ jsonrpc: '2.0', id: m.id, result });
  const bad = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
  switch (m.method) {
    case 'initialize':
      return ok({ protocolVersion: PROTOCOL, capabilities: { tools: {}, resources: {}, extensions: { 'io.modelcontextprotocol/ui': {} } }, serverInfo: { name: 'bible-lineage', version: '1.0.0' } });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'tools/call':
      try { return ok(await callTool(env, m.params?.name, m.params?.arguments)); }
      catch (e) { return ok({ isError: true, content: [{ type: 'text', text: 'Lookup failed: ' + (e.message || e) }] }); }
    case 'resources/list': return ok({ resources: [{ uri: RES_URI, name: 'Bible lineage view', mimeType: MIME }, { uri: PAR_URI, name: 'Gospel parallels view', mimeType: MIME }, { uri: WORD_URI, name: 'Word study view', mimeType: MIME }, { uri: READ_URI, name: 'Study reader view', mimeType: MIME }] });
    case 'resources/templates/list': return ok({ resourceTemplates: [] });
    case 'prompts/list': return ok({ prompts: [] });
    case 'resources/read':
      if (![RES_URI, PAR_URI, WORD_URI, READ_URI].includes(m.params?.uri)) return bad(-32002, 'Unknown resource');
      return ok({ contents: [{ uri: m.params.uri, mimeType: MIME, text: ({ [RES_URI]: uiHtml, [PAR_URI]: parHtml, [WORD_URI]: wordHtml, [READ_URI]: readerHtml })[m.params.uri].replace('__MODE__', 'mcp'), _meta: { ui: { prefersBorder: false, csp: { resourceDomains: ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'] } } } }] });
    default: return bad(-32601, 'Method not found: ' + m.method);
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === '/mcp') {
      if (req.method !== 'POST') return new Response('POST JSON-RPC here', { status: 405, headers: CORS });
      let body; try { body = await req.json() } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400) }
      const batch = Array.isArray(body);
      const out = [];
      for (const m of batch ? body : [body]) { if (m.id === undefined) continue; out.push(await rpc(env, m)); }
      if (!out.length) return new Response(null, { status: 202, headers: CORS });
      return json(batch ? out : out[0]);
    }
    try {
      if (url.pathname === '/api/search') { const g = await graph(env); return json(withAm(g, { results: findPeople(g, url.searchParams.get('q') || '') })); }
      if (url.pathname === '/api/person') {
        const g = await graph(env);
        const v = buildView(g, url.searchParams.get('id') || '');
        if (v) v.graph = buildLineageGraph(g, v.person.id, 2, 2);
        return v ? json(withAm(g, { view: v })) : json({ error: 'not found' }, 404);
      }
      if (url.pathname === '/api/graph') {
        const g = await graph(env), q = url.searchParams;
        const gr = buildLineageGraph(g, q.get('id') || '', +(q.get('up') ?? 2), +(q.get('down') ?? 2));
        return gr ? json(withAm(g, { graph: gr })) : json({ error: 'not found' }, 404);
      }
      if (url.pathname === '/api/parallels') {
        try { return json({ parallels: await findParallels(db(env), url.searchParams.get('ref'), url.searchParams.get('with')) }); }
        catch (e) { return json({ error: String(e.message || e) }, /reference|read|too long/.test(e.message) ? 400 : 500); }
      }
      if (url.pathname === '/api/read') {
        try { return json({ passage: await readPassage(db(env), url.searchParams.get('ref') || '', url.searchParams.get('tr') || 'WEB') }); }
        catch (e) { return json({ error: String(e.message || e) }, /^(Could not|No |That|The Amharic)/.test(e.message || '') ? 400 : 500); }
      }
      if (url.pathname === '/api/word') {
        const p = url.searchParams;
        try {
          if (p.get('verse')) { const [b, c, v] = p.get('verse').split('.'); return json({ verse: await readVerse(db(env), b, c, v, p.get('strong')) }); }
          return json({ study: await studyWord(db(env), { word: p.get('word') || undefined, passage: p.get('passage') || undefined, strong: p.get('strong') || undefined, book: p.get('book') || undefined }) });
        } catch (e) { return json({ error: String(e.message || e) }, /^(Could not|No |Give|Unknown|".*" is not)/.test(e.message || '') ? 400 : 500); }
      }
    } catch (e) { return json({ error: String(e.message || e) }, 500) }
    if (url.pathname === '/word' || url.pathname === '/word/') return page('web', wordHtml);
    if (url.pathname === '/read' || url.pathname === '/read/') return page('web', readerHtml);
    if (url.pathname === '/parallels' || url.pathname === '/parallels/') return page('web', parHtml);
    return page('web');
  }
};
