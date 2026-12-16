import { buildGraph, buildView, searchPeople } from '../src/graph.js';
import { P, R } from './fixture.mjs';
const g=buildGraph(P,R),v=buildView(g,'David_1');
const ok=(c,m)=>{if(!c){console.error('FAIL',m);process.exit(1)}};
ok(v.chain.map(c=>c.name).join()==='Terah,Abraham,Isaac,Jacob,Judah,Perez,Obed,Jesse,David','chain '+v.chain.map(c=>c.name));
ok(v.chain[2].sib.length===1&&v.chain[2].sib[0].name==='Esau','Isaac sib');
ok(v.parents.length===1&&v.parents[0].name==='Jesse','parents');
ok(v.siblings.some(s=>s.name==='Eliab'&&s.sub==='Brother'),'bro');
ok(v.siblings.some(s=>s.name==='Zeruiah'&&s.sub==='Sister'),'sis');
ok(v.spouses.length===4,'spouses '+v.spouses.length);
const bs=v.spouses.find(s=>s.name==='Bathsheba');ok(bs.kids.map(k=>k.name).join()==='Solomon,Nathan','bathsheba kids '+bs.kids.map(k=>k.name));
ok(v.unplaced.map(k=>k.name).sort().join()==='Ibhar,Tamar','unplaced '+v.unplaced.map(k=>k.name));
ok(v.stats.children===6,'children '+v.stats.children);
const s=buildView(g,'Solomon_1');ok(s.parents.length===2&&s.parents[1].name==='Bathsheba','solomon parents');
ok(s.siblings.some(x=>x.name==='Amnon'&&x.sub==='Half-brother'),'half '+JSON.stringify(s.siblings.map(x=>x.sub)));
ok(searchPeople(g,'dav')[0].name==='David','search');
console.log('all ok',JSON.stringify(v.stats),JSON.stringify(s.siblings.map(x=>x.name+':'+x.sub)));
{
  const { buildLineageGraph } = await import('../src/graph.js');
  const lg=buildLineageGraph(g,'David_1',2,1),byId=Object.fromEntries(lg.nodes.map(n=>[n.id,n]));
  ok(byId.David_1.depth===0,'focus depth');
  ok(Object.values(byId).some(n=>n.name==='Jesse'&&n.depth===-1),'father at -1');
  ok(Object.values(byId).some(n=>n.name==='Obed'&&n.depth===-2),'grandfather at -2');
  ok(lg.nodes.filter(n=>n.depth===1).length===6,'children at +1 '+lg.nodes.filter(n=>n.depth===1).length);
  ok(lg.edges.every(e=>byId[e.from]&&byId[e.to]&&byId[e.from].depth<byId[e.to].depth),'edges parent->child');
  const s2=buildLineageGraph(g,'Solomon_1',1,0);ok(s2.nodes.filter(n=>n.depth===-1).map(n=>n.name).sort().join()==='Bathsheba,David','both parents '+s2.nodes.map(n=>n.name));
  console.log('graph ok',lg.nodes.length,'nodes',lg.edges.length,'edges');
}
{
  const { buildLineageGraph } = await import('../src/graph.js');
  const g2=buildGraph([{person_id:'Mary_1',person_name:'Mary',sex:'female'},{person_id:'YHVH_1',person_name:'YHVH',unique_attribute:'Holy',sex:'male'},{person_id:'James_3',person_name:'James',sex:'male'}],
    [{person_id_1:'Mary_1',relationship_type:'bearer',person_id_2:'YHVH_1',relationship_category:'explicit',book:'Mat',chapter_n:1,verse_n:16},
     {person_id_1:'Mary_1',relationship_type:'mother',person_id_2:'James_3',relationship_category:'explicit',book:'Mat',chapter_n:13,verse_n:55}]);
  const kids=buildLineageGraph(g2,'Mary_1',0,1).nodes.filter(n=>n.depth===1).map(n=>n.name).sort().join();
  ok(kids==='James,Jesus','Mary children '+kids);
  ok(searchPeople(g2,'jesus')[0].id==='YHVH_1','search jesus');
  console.log('jesus ok');
}
