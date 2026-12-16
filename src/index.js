// Bible lineage MCP Worker: serves /mcp, /api/* and the page.
import { neon } from '@neondatabase/serverless';
import { buildGraph, buildView, searchPeople, KIN_TYPES } from './graph.js';
import uiHtml from './ui.html';

const RES_URI = 'ui://bible-lineage/person.html';
const MIME = 'text/html;profile=mcp-app';
const PROTOCOL = '2025-06-18';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, mcp-session-id, mcp-protocol-version, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' };

let cache = null; // { at, graph }
async function graph(env) {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) return cache.graph;
  const sql = neon(env.DATABASE_URL);
  const run = t => (typeof sql.query === 'function' ? sql.query(t) : sql(t)); // works on old and new driver versions
  const kin = KIN_TYPES.map(t => `'${t}'`).join(',');
  const [people, rels] = await Promise.all([
    run('select person_id, person_name, unique_attribute, tribe, sex from bd_people'),
    run(`select person_id_1, relationship_type, person_id_2, relationship_category, book, chapter_n, verse_n from bd_person_relationships where relationship_type in (${kin})`)
  ]);
  const g = buildGraph(people, rels);
  cache = { at: Date.now(), graph: g };
  return g;
}

const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...CORS, ...extra } });
const page = mode => new Response(uiHtml.replace('__MODE__', mode), { headers: { 'content-type': 'text/html; charset=utf-8', ...CORS } });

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
  const g = await graph(env);
  if (name === 'search_people') {
    const results = searchPeople(g, String(a.query || ''));
    return { content: [{ type: 'text', text: results.length ? results.map(r => `${r.id}: ${r.name}${r.description ? ' - ' + r.description : ''}`).join('\n') : 'No one found.' }], structuredContent: { results } };
  }
  if (name === 'show_person') {
    let id = a.person_id;
    if (!id || !g.people.has(id)) {
      const q = String(a.name || id || '');
      const found = searchPeople(g, q, 8);
      const exact = found.filter(r => r.name.toLowerCase() === q.toLowerCase());
      if (found.length === 1) id = found[0].id;
      else if (exact.length === 1) id = exact[0].id;
      else if (found.length) return { content: [{ type: 'text', text: 'Several people match. Ask which one, then call show_person with person_id:\n' + found.map(r => `${r.id}: ${r.name}${r.description ? ' - ' + r.description : ''}`).join('\n') }], structuredContent: { results: found } };
      else return { isError: true, content: [{ type: 'text', text: 'No person found for that input.' }] };
    }
    const view = buildView(g, id);
    return { content: [{ type: 'text', text: summary(view) }], structuredContent: { view } };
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
    case 'resources/list': return ok({ resources: [{ uri: RES_URI, name: 'Bible lineage view', mimeType: MIME }] });
    case 'resources/templates/list': return ok({ resourceTemplates: [] });
    case 'prompts/list': return ok({ prompts: [] });
    case 'resources/read':
      if (m.params?.uri !== RES_URI) return bad(-32002, 'Unknown resource');
      return ok({ contents: [{ uri: RES_URI, mimeType: MIME, text: uiHtml.replace('__MODE__', 'mcp'), _meta: { ui: { prefersBorder: false, csp: { resourceDomains: ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'] } } } }] });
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
      if (url.pathname === '/api/search') return json({ results: searchPeople(await graph(env), url.searchParams.get('q') || '') });
      if (url.pathname === '/api/person') {
        const v = buildView(await graph(env), url.searchParams.get('id') || '');
        return v ? json({ view: v }) : json({ error: 'not found' }, 404);
      }
    } catch (e) { return json({ error: String(e.message || e) }, 500) }
    return page('web');
  }
};
