'use strict';const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');const C=require('../../source/assets/rubik/cube'),R=require('../../source/assets/rubik/rings');let checks=0;const check=(v,msg)=>{assert.ok(v,msg);checks++;};const eq=(a,b,msg)=>{assert.deepEqual(a,b,msg);checks++;};const id=C.identity();
for(const f of C.faces){eq([...C.moves[f]].sort((a,b)=>a-b),id,'move bijection');eq(C.sequence([f,f,f,f]),id,'four turns identity');eq(C.sequence([f,f+"'"]),id,'inverse');eq(C.sequence([f,f]),C.apply(id,f+'2'),'half turn');eq(C.cycles(C.moves[f]).map(x=>x.length),[4,4,4,4,4],'cycle structure');check(C.moves[f].filter((x,i)=>x!==i).length===20,'20 stickers');for(let j=4;j<54;j+=9)check(C.moves[f][j]===j,'fixed center');}
for(const [a,b]of [['R','L'],['U','D'],['F','B']])eq(C.sequence([a,b]),C.sequence([b,a]),'opposites commute');check(JSON.stringify(C.sequence(['R','U']))!==JSON.stringify(C.sequence(['U','R'])),'adjacent noncommute');
let seed=92851,random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/2**32;},st=id;let moves=Object.keys(C.moves),seq=[];
for(let k=0;k<10000;k++){let t=moves[Math.floor(random()*moves.length)];st=C.apply(st,t);seq.push(t);let c=C.cubies(st);eq(c.twist,0,'corner orientation invariant');eq(c.flip,0,'edge orientation invariant');eq(c.cornerParity,c.edgeParity,'permutation parity invariant');for(const ps of [...C.cornerSlots,...C.edgeSlots]){let sources=ps.map(i=>C.slots[st[i]].p.join(','));check(new Set(sources).size===1,'rigid cubies');}}
eq(C.sequence(C.inverse(seq),st),id,'random long inverse');
let comm=C.parse("R U R' U'");eq(C.cycles(C.toPerm(C.sequence(comm))).map(c=>c.length).sort(),[3,3,6,6],'commutator cycle lengths');for(let k=1;k<=6;k++)check((JSON.stringify(C.sequence(Array(k).fill(comm).flat()))===JSON.stringify(id))===(k===6),'commutator order6');eq(C.cycles(C.toPerm(C.sequence(C.parse("F R U R' U' F'")))).map(c=>c.length).sort(),[3,3,6,6],'conjugation cycle type');
// Every intersection lies on exactly its two coordinate rings.
let min=Infinity;for(const s of C.slots){let p=R.points[s.id];for(let a=0;a<3;a++)if(!s.n[a])check(Math.abs(Math.hypot(p[0]-R.centers[a][0],p[1]-R.centers[a][1])-R.radii[s.p[a]*R.signs[a]+1])<1e-8,'ring membership');for(let j=s.id+1;j<54;j++)min=Math.min(min,Math.hypot(p[0]-R.points[j][0],p[1]-R.points[j][1]));}
check(min>.13,'nodes do not overlap at nominal radius .066');
for(let axis=0;axis<3;axis++)for(let layer of [-1,1]){let belt=C.slots.filter(s=>s.p[axis]===layer&&!s.n[axis]);let c=R.centers[axis];belt.sort((s,t)=>Math.atan2(R.points[s.id][1]-c[1],R.points[s.id][0]-c[0])-Math.atan2(R.points[t.id][1]-c[1],R.points[t.id][0]-c[0]));let f=C.faces.find(f=>C.basis[f][0][axis]===layer),steps=belt.map((s,i)=>(belt.findIndex(t=>t.id===C.moves[f][s.id])-i+12)%12);eq(new Set(steps).size,1,'consistent ring direction');check([3,9].includes(steps[0]),'ring jump3');}

const Search=require('../../source/assets/rubik/search-model');
for(const metric of ['QTM','HTM'])for(let start=0;start<16;start++){
 const r=Search.search(start,metric),a=Math.floor(start/4),b=start%4;
 eq(r.dist[0],metric==='QTM'?Math.min(a,4-a)+Math.min(b,4-b):Number(a!==0)+Number(b!==0),'BFS exact distance');
 eq(C.sequence(r.moves,C.sequence([...Array(a).fill('U'),...Array(b).fill('D')])),id,'BFS solves actual cube');
 eq(new Set(r.levels.flat()).size,16,'all states reached once');
}
// Exercise the actual C4 controller against its timeline interface.
const nodes=new Map();const el=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',children:[],classList:{toggle(){}}});return nodes.get(id);};
let timeline;class Timeline{constructor(total,draw,changed){this.total=total;this.index=0;this.t=0;this.changed=changed;timeline=this;}reset(){this.index=0;this.t=0;this.playing=false;this.changed();}play(){this.playing=true;this.changed();}finish(){this.index=1;this.t=0;this.playing=false;this.changed();}pause(){this.playing=false;this.changed();}}
const sandbox={RK:{$:el,t:s=>s,Timeline,mount(){}},Math};vm.runInNewContext(fs.readFileSync(require.resolve('../../source/assets/rubik/c4.js'),'utf8'),sandbox);
for(const expected of ['r','r²','r³','e']){el('forward').onclick();timeline.finish();eq(el('status').textContent,expected,'C4 forward state');}
el('inverse').onclick();timeline.finish();eq(el('status').textContent,'r³','C4 inverse');el('reset').onclick();eq(el('status').textContent,'e','C4 reset');
const {toPlain}=require('../../themes/kz/scripts/lib/text');
eq(toPlain('<style>.math { color: red }</style><p>群与魔方</p><script>secretCode()</script>'),'群与魔方','exclude non-content from word counts');

const Locale=require('../../source/assets/rubik/locale');
eq(Locale.translate('第 2 层 · 已发现 11 / 16 个状态','en'),'Layer 2 · 11 / 16 states found','English BFS status');
eq(Locale.translate('播放 BFS','en'),'Play BFS','long labels translated before short ones');
eq(Locale.translate('回放最短解','zh-CN'),'回放最短解','Chinese labels unchanged');
console.log(JSON.stringify({passed:true,checks,randomLegalMoves:10000,ringMinimumSeparation:min}));
