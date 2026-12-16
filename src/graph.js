// Pure graph logic. Input rows come from the STEP Bible tables in Neon.
// Relationship rows read "person_id_1 is the <type> of person_id_2".

export const BOOKS = {
  Gen:'Genesis',Exo:'Exodus',Lev:'Leviticus',Num:'Numbers',Deu:'Deuteronomy',Jos:'Joshua',Jdg:'Judges',Rut:'Ruth',
  '1Sa':'1 Samuel','2Sa':'2 Samuel','1Ki':'1 Kings','2Ki':'2 Kings','1Ch':'1 Chronicles','2Ch':'2 Chronicles',
  Ezr:'Ezra',Neh:'Nehemiah',Est:'Esther',Job:'Job',Psa:'Psalms',Pro:'Proverbs',Ecc:'Ecclesiastes',Sng:'Song of Solomon',
  Isa:'Isaiah',Jer:'Jeremiah',Lam:'Lamentations',Ezk:'Ezekiel',Dan:'Daniel',Hos:'Hosea',Jol:'Joel',Amo:'Amos',Oba:'Obadiah',
  Jon:'Jonah',Mic:'Micah',Nam:'Nahum',Hab:'Habakkuk',Zep:'Zephaniah',Hag:'Haggai',Zec:'Zechariah',Mal:'Malachi',
  Mat:'Matthew',Mrk:'Mark',Luk:'Luke',Jhn:'John',Act:'Acts',Rom:'Romans','1Co':'1 Corinthians','2Co':'2 Corinthians',
  Gal:'Galatians',Eph:'Ephesians',Php:'Philippians',Col:'Colossians','1Th':'1 Thessalonians','2Th':'2 Thessalonians',
  '1Ti':'1 Timothy','2Ti':'2 Timothy',Tit:'Titus',Phm:'Philemon',Heb:'Hebrews',Jas:'James','1Pe':'1 Peter','2Pe':'2 Peter',
  '1Jn':'1 John','2Jn':'2 John','3Jn':'3 John',Jud:'Jude',Rev:'Revelation'
};
const ORDER = Object.keys(BOOKS);
const CAT = { explicit: 0, implicit: 1, inferred: 2 };

export const KIN_TYPES = ['father','mother','son','daughter','wife','husband','concubine','brother','sister','half-brother','half-sister','bearer'];

// Fixes for how STEP records a few people. STEP files Jesus under YHVH_1 (with God),
// and links Mary to him as "bearer" (Mat 1:16) rather than "mother".
export const PEOPLE_FIX = {
  YHVH_1: { name: 'Jesus', attr: 'the Messiah, son of Mary (MAT 1:16); STEP lists him under YHVH', sex: 'male' }
};

function ref(r){ return r.book ? (BOOKS[r.book] || r.book) + ' ' + r.chapter_n + ':' + r.verse_n : null }
function pos(r){ const i = ORDER.indexOf(r.book); return (i < 0 ? 999 : i) * 1e6 + (r.chapter_n || 0) * 1e3 + (r.verse_n || 0) }

export function buildGraph(peopleRows, relRows){
  const people = new Map();
  for (const p of peopleRows) people.set(p.person_id, { id: p.person_id, name: p.person_name, attr: p.unique_attribute, tribe: p.tribe, sex: p.sex, ...(PEOPLE_FIX[p.person_id] || {}) });
  const parent = new Map();   // child -> Map(parent -> edge)
  const spouse = new Map();   // person -> Map(other -> edge)
  const kids = new Map();     // parent -> Set(child)
  const sexHint = new Map();
  const sibs = new Map();     // person -> Map(sibling -> edge)
  const put = (m, k, k2, e) => {
    if (!m.has(k)) m.set(k, new Map());
    const cur = m.get(k).get(k2);
    if (!cur || CAT[e.cat] < CAT[cur.cat] || (CAT[e.cat] === CAT[cur.cat] && e.role !== 'parent' && cur.role === 'parent')) m.get(k).set(k2, e);
  };
  for (const r of relRows) {
    const a = r.person_id_1, b = r.person_id_2, t = r.relationship_type;
    const e = { cat: r.relationship_category || 'inferred', ref: ref(r), pos: pos(r) };
    if (t === 'father') put(parent, b, a, { ...e, role: 'father' });
    else if (t === 'mother' || t === 'bearer') put(parent, b, a, { ...e, role: 'mother' });
    else if (t === 'son' || t === 'daughter') { put(parent, a, b, { ...e, role: 'parent' }); sexHint.set(a, t === 'son' ? 'male' : 'female') }
    else if (t === 'brother' || t === 'sister' || t === 'half-brother' || t === 'half-sister') {
      const half = t.startsWith('half');
      sexHint.set(a, t.endsWith('sister') ? 'female' : 'male');
      put(sibs, b, a, { ...e, half });
      put(sibs, a, b, { ...e, half });
    }
    else if (t === 'wife' || t === 'husband' || t === 'concubine') {
      const kind = t === 'concubine' ? 'Concubine' : (t === 'wife' ? 'Wife' : 'Husband');
      put(spouse, b, a, { ...e, kind }); // a is the <t> of b
      put(spouse, a, b, { ...e, kind: t === 'concubine' ? 'Partner' : (t === 'wife' ? 'Husband' : 'Wife') });
    }
  }
  for (const [c, m] of parent) for (const [p, e] of m) {
    const sx = (people.get(p) || {}).sex || sexHint.get(p);
    if (e.role === 'parent') e.role = sx === 'female' ? 'mother' : sx === 'male' ? 'father' : 'parent';
    if (!kids.has(p)) kids.set(p, new Set());
    kids.get(p).add(c);
  }
  return { people, parent, spouse, kids, sexHint, sibs };
}

function sexOf(g, id){ const p = g.people.get(id); return (p && p.sex) || g.sexHint.get(id) || null }
function nm(g, id){ const p = g.people.get(id); return p ? p.name : id }

function fatherOf(g, id){
  const m = g.parent.get(id); if (!m) return null;
  let best = null;
  for (const [p, e] of m) if (e.role === 'father' && (!best || CAT[e.cat] < CAT[best.e.cat])) best = { p, e };
  return best;
}
function motherOf(g, id){
  const m = g.parent.get(id); if (!m) return null;
  let best = null;
  for (const [p, e] of m) if (e.role === 'mother' && (!best || CAT[e.cat] < CAT[best.e.cat])) best = { p, e };
  return best;
}
function childrenOf(g, id){
  const out = [];
  for (const c of (g.kids.get(id) || [])) { const e = g.parent.get(c).get(id); out.push({ id: c, e }) }
  out.sort((x, y) => x.e.pos - y.e.pos);
  return out;
}
const kidSub = (g, id) => (sexOf(g, id) === 'female' ? 'Daughter' : sexOf(g, id) === 'male' ? 'Son' : 'Child');

export function searchPeople(g, q, limit = 15){
  const s = q.trim().toLowerCase(); if (!s) return [];
  const out = [];
  for (const p of g.people.values()) {
    const n = p.name.toLowerCase();
    const score = n === s ? 0 : n.startsWith(s) ? 1 : n.includes(s) ? 2 : (p.attr || '').toLowerCase().includes(s) ? 3 : 9;
    if (score < 9) out.push({ p, score, rel: (g.kids.get(p.id) || new Set()).size + (g.parent.has(p.id) ? 1 : 0) });
  }
  out.sort((a, b) => a.score - b.score || b.rel - a.rel || a.p.name.localeCompare(b.p.name));
  return out.slice(0, limit).map(x => ({ id: x.p.id, name: x.p.name, description: x.p.attr || '', tribe: x.p.tribe || null }));
}

export function buildView(g, id){
  const me = g.people.get(id); if (!me) return null;
  // father line, root first
  const line = [id], seen = new Set([id]);
  for (let cur = id; line.length < 120;) {
    const f = fatherOf(g, cur); if (!f || seen.has(f.p)) break;
    seen.add(f.p); line.unshift(f.p); cur = f.p;
  }
  const chain = line.map((pid, i) => {
    const next = line[i + 1];
    const f = i > 0 ? fatherOf(g, pid) : null;
    const sib = next ? childrenOf(g, pid).filter(c => c.id !== next && (g.parent.get(c.id).get(pid).role === 'father'))
      .map(c => ({ id: c.id, name: nm(g, c.id), ref: c.e.ref })) : [];
    return { id: pid, name: nm(g, pid), ref: f ? f.e.ref : null, sib };
  });
  // family of the selected person
  const fa = fatherOf(g, id), mo = motherOf(g, id);
  const parents = [];
  if (fa) parents.push({ id: fa.p, name: nm(g, fa.p), sub: 'Father', ref: fa.e.ref });
  if (mo) parents.push({ id: mo.p, name: nm(g, mo.p), sub: 'Mother', ref: mo.e.ref });
  const sibMap = new Map();
  const sibLabel = (cid, half) => {
    const sx = sexOf(g, cid);
    const base = sx === 'female' ? 'sister' : sx === 'male' ? 'brother' : 'sibling';
    const l = half ? 'Half-' + base : base;
    return l[0].toUpperCase() + l.slice(1);
  };
  for (const pr of parents) for (const c of childrenOf(g, pr.id)) if (c.id !== id && !sibMap.has(c.id)) {
    const half = !!(fa && mo) && !(g.parent.get(c.id).has(fa.p) && g.parent.get(c.id).has(mo.p));
    sibMap.set(c.id, { id: c.id, name: nm(g, c.id), sub: sibLabel(c.id, half), ref: c.e.ref, pos: c.e.pos });
  }
  for (const [sid, e] of (g.sibs.get(id) || [])) if (sid !== id && !sibMap.has(sid))
    sibMap.set(sid, { id: sid, name: nm(g, sid), sub: sibLabel(sid, e.half), ref: e.ref, pos: e.pos });
  const siblings = [...sibMap.values()].sort((a, b) => a.pos - b.pos);
  const spouses = [];
  for (const [oid, e] of (g.spouse.get(id) || [])) spouses.push({ id: oid, name: nm(g, oid), sub: e.kind, ref: e.ref, pos: e.pos, kids: [] });
  spouses.sort((a, b) => a.pos - b.pos);
  const bySpouse = new Map(spouses.map(s => [s.id, s]));
  const unplaced = [];
  const myKids = childrenOf(g, id);
  for (const c of myKids) {
    const other = [...g.parent.get(c.id).entries()].find(([pid]) => pid !== id);
    const item = { id: c.id, name: nm(g, c.id), sub: kidSub(g, c.id), ref: c.e.ref, pos: c.e.pos };
    const sp = other && (bySpouse.get(other[0]) || null);
    if (sp) { item.mother = sp.name; sp.kids.push(item) }
    else if (other) { // other parent known but not a recorded spouse: add as a partner so nobody is lost
      const oid = other[0];
      let s = bySpouse.get(oid);
      if (!s) { s = { id: oid, name: nm(g, oid), sub: sexOf(g, oid) === 'female' ? 'Mother' : 'Other parent', ref: other[1].ref, pos: other[1].pos, kids: [] }; bySpouse.set(oid, s); spouses.push(s) }
      item.mother = s.name; s.kids.push(item);
    } else unplaced.push(item);
  }
  const allKids = [...bySpouse.values()].flatMap(s => s.kids).concat(unplaced).sort((a, b) => a.pos - b.pos);
  const brothers = siblings.filter(s => /brother/i.test(s.sub)).length, sisters = siblings.filter(s => /sister/i.test(s.sub)).length;
  const meSex = sexOf(g, id);
  return {
    person: { id, name: me.name, description: me.attr || '', tribe: me.tribe || null, sex: meSex, pos: Math.min(...[fa, mo].filter(Boolean).map(x => x.e.pos), 1e12) },
    chain, parents, siblings, spouses, unplaced, children: allKids,
    stats: {
      generations: chain.length, branches: chain.reduce((n, c) => n + c.sib.length, 0),
      spouses: spouses.length, children: allKids.length, brothers, sisters
    }
  };
}

// Layered lineage graph around one person, like a dbt lineage view:
// `up` generations of parents (father and mother) and `down` generations of children.
// Nodes carry depth (negative = ancestors, 0 = focus, positive = descendants).
// Edges always run parent -> child.
export const GRAPH_MAX_NODES = 400;
export function buildLineageGraph(g, id, up = 2, down = 2){
  if (!g.people.has(id)) return null;
  up = Math.max(0, Math.min(60, up | 0)); down = Math.max(0, Math.min(12, down | 0));
  const nodes = new Map(), edges = new Map();
  let truncated = false;
  const node = (pid, depth) => {
    if (nodes.has(pid)) return false;
    if (nodes.size >= GRAPH_MAX_NODES) { truncated = true; return false }
    const p = g.people.get(pid);
    nodes.set(pid, { id: pid, name: nm(g, pid), sex: sexOf(g, pid), depth, description: (p && p.attr) || '', tribe: (p && p.tribe) || null });
    return true;
  };
  const edge = (pa, ch, e) => { const k = pa + '>' + ch; if (!edges.has(k)) edges.set(k, { from: pa, to: ch, role: e.role, ref: e.ref }) };
  node(id, 0);
  let front = [id];
  for (let d = 1; d <= up && front.length; d++) {
    const next = [];
    for (const c of front) {
      const f = fatherOf(g, c), m = motherOf(g, c);
      for (const x of [f, m]) if (x) { if (node(x.p, -d)) next.push(x.p); if (nodes.has(x.p)) edge(x.p, c, x.e) }
    }
    front = next;
  }
  front = [id];
  for (let d = 1; d <= down && front.length; d++) {
    const next = [];
    for (const p of front) for (const c of childrenOf(g, p)) { if (node(c.id, d)) next.push(c.id); if (nodes.has(c.id)) edge(p, c.id, c.e) }
    front = next;
  }
  // how many parents / children each node has beyond what is shown, so the view can offer to expand
  for (const n of nodes.values()) {
    const ps = [fatherOf(g, n.id), motherOf(g, n.id)].filter(Boolean);
    n.moreUp = ps.filter(x => !nodes.has(x.p)).length;
    n.moreDown = childrenOf(g, n.id).filter(c => !nodes.has(c.id)).length;
  }
  return { focus: id, up, down, truncated, nodes: [...nodes.values()], edges: [...edges.values()] };
}
