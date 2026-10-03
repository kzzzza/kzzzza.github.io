'use strict';
const Cube=(()=>{
 const faces=['U','R','F','D','L','B'];
 const basis={U:[[0,1,0],[1,0,0],[0,0,1]],R:[[1,0,0],[0,0,-1],[0,-1,0]],F:[[0,0,1],[1,0,0],[0,-1,0]],D:[[0,-1,0],[1,0,0],[0,0,-1]],L:[[-1,0,0],[0,0,1],[0,-1,0]],B:[[0,0,-1],[-1,0,0],[0,-1,0]]};
 const slots=[];for(const f of faces)for(let r=0;r<3;r++)for(let c=0;c<3;c++){let [n,u,v]=basis[f];slots.push({id:slots.length,f,r,c,n:[...n],p:n.map((x,i)=>x+(c-1)*u[i]+(r-1)*v[i]),name:f+(r*3+c+1)});}
 const key=(p,n)=>p.join(',')+';'+n.join(',');const lookup=new Map(slots.map(s=>[key(s.p,s.n),s.id]));
 const identity=()=>slots.map(s=>s.id);
 const rotate=(v,a,angle)=>{let c=Math.cos(angle),s=Math.sin(angle),w=[...v],b=(a+1)%3,d=(a+2)%3;w[b]=c*v[b]-s*v[d];w[d]=s*v[b]+c*v[d];return w;};
 function spec(t){if(!/^[URFDLB](2|')?$/.test(t))throw Error('仅支持 U R F D L B、撇号和 2，动作之间用空格分隔。');let n=basis[t[0]][0],a=n.findIndex(x=>x!==0),sg=n[a];return {axis:a,layer:sg,angle:-sg*Math.PI/2*(t.endsWith('2')?2:t.endsWith("'")?-1:1)};}
 function permutation(t){let {axis,layer,angle}=spec(t);return slots.map(s=>s.p[axis]!==layer?s.id:lookup.get(key(rotate(s.p,axis,angle).map(Math.round),rotate(s.n,axis,angle).map(Math.round))));}
 const moves={};for(const f of faces)for(const suffix of ['',"'",'2'])moves[f+suffix]=permutation(f+suffix);
 function apply(st,t){let out=[];moves[t].forEach((j,i)=>out[j]=st[i]);return out;}
 const parse=s=>{let ts=s.trim()?s.trim().split(/\s+/):[];ts.forEach(spec);if(ts.length>200)throw Error('一次最多播放 200 步。');return ts;};
 const inverse=ts=>[...ts].reverse().map(t=>t.endsWith('2')?t:t.endsWith("'")?t[0]:t+"'");
 const sequence=(ts,st=identity())=>ts.reduce(apply,st);
 const cycles=p=>{let seen=new Set(),out=[];for(let i=0;i<p.length;i++){if(seen.has(i)||p[i]===i)continue;let cy=[],j=i;do{seen.add(j);cy.push(j);j=p[j];}while(j!==i);out.push(cy);}return out;};
 const toPerm=st=>{let p=[];st.forEach((s,i)=>p[s]=i);return p;};
 const cornerNames=['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
 const edgeNames=['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
 function positions(names){return names.map(name=>{let p=[0,0,0];for(let f of name)basis[f][0].forEach((x,i)=>p[i]+=x);return [...name].map(f=>lookup.get(key(p,basis[f][0])));});}
 const cornerSlots=positions(cornerNames),edgeSlots=positions(edgeNames);
 const parity=p=>{let n=0;for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)if(p[i]>p[j])n++;return n%2;};
 function cubies(st){let cp=[],co=[],ep=[],eo=[];for(const ids of cornerSlots){let actual=ids.map(i=>slots[st[i]].f);cp.push(cornerNames.findIndex(n=>[...n].every(f=>actual.includes(f))));co.push(actual.findIndex(f=>f==='U'||f==='D'));}for(const ids of edgeSlots){let actual=ids.map(i=>slots[st[i]].f),idx=edgeNames.findIndex(n=>[...n].every(f=>actual.includes(f)));ep.push(idx);eo.push(actual[0]===edgeNames[idx][0]?0:1);}return{cp,co,ep,eo,cornerParity:parity(cp),edgeParity:parity(ep),twist:co.reduce((a,b)=>a+b,0)%3,flip:eo.reduce((a,b)=>a+b,0)%2};}
 return {faces,basis,slots,identity,rotate,spec,moves,apply,parse,inverse,sequence,cycles,toPerm,cornerSlots,edgeSlots,cornerNames,edgeNames,cubies};
})();
if(typeof module!=='undefined')module.exports=Cube;
