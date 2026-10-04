(() => {
  const $=RK.$;let start=10,metric='QTM',result,layer=0,selected=10,mode='layers',pathIndex=0;
  const ns='http://www.w3.org/2000/svg',nodes=[];
  const stateOf=n=>Cube.sequence([...Array(Math.floor(n/4)).fill('U'),...Array(n%4).fill('D')]);
  for(let i=0;i<16;i++){
    $('start').add(new Option(`(${Math.floor(i/4)}, ${i%4})`,i));
    const b=document.createElement('button');b.type='button';b.className='rk-node'+(i===0?' goal':'');b.textContent=RK.t(`${Math.floor(i/4)},${i%4}`);
    b.setAttribute('aria-label',`观察状态 (${Math.floor(i/4)}, ${i%4})${i===0?'，复原状态':''}`);
    b.onclick=()=>{player.pause();selected=i;paint();};nodes.push(b);$('nodes').append(b);
  }
  $('start').value=start;
  const player=new RK.Timeline(4,advance,changed,800);
  function advance(i){
    if(mode==='layers')layer=Math.min(i,result.levels.length-1);
    else {pathIndex=Math.min(i,result.path.length-1);selected=result.path[pathIndex];}
    paint();
  }
  function changed(){
    $('play').textContent=RK.t(player.playing?'暂停':mode==='path'?'继续解路径':'播放 BFS');
    $('step').disabled=player.index>=player.total;
  }
  function load(){
    start=Number($('start').value);metric=$('metric').value;result=RubikSearch.search(start,metric);
    layer=0;selected=start;pathIndex=0;mode='layers';player.reset(result.levels.length-1);
  }
  function pathD(a,b){
    const ar=nodes[a].getBoundingClientRect(),br=nodes[b].getBoundingClientRect(),rr=$('nodes').getBoundingClientRect();
    const x=ar.left-rr.left+ar.width/2,y=ar.top-rr.top+ar.height/2,u=br.left-rr.left+br.width/2,v=br.top-rr.top+br.height/2;
    const horizontal=Math.floor(a/4)===Math.floor(b/4),gap=horizontal?Math.abs(a%4-b%4):Math.abs(Math.floor(a/4)-Math.floor(b/4));
    if(gap===1)return `M${x},${y} L${u},${v}`;
    const bend=gap===3?36:-32;
    return horizontal?`M${x},${y} C${x},${y+bend} ${u},${v+bend} ${u},${v}`:`M${x},${y} C${x+bend},${y} ${u+bend},${v} ${u},${v}`;
  }
  function drawEdges(){
    const svg=$('edges'),rr=$('nodes').getBoundingClientRect();svg.setAttribute('viewBox',`0 0 ${rr.width} ${rr.height}`);
    const all=[],seen=new Set();
    const path=(a,b,color,width)=>{const p=document.createElementNS(ns,'path');p.setAttribute('d',pathD(a,b));p.setAttribute('fill','none');p.setAttribute('stroke',color);p.setAttribute('stroke-width',width);all.push(p);};
    for(let v=0;v<16;v++)for(const [,da,db]of RubikSearch.generators(metric)){
      const w=RubikSearch.id(Math.floor(v/4)+da,v%4+db),key=[v,w].sort((a,b)=>a-b).join(',');
      if(seen.has(key))continue;seen.add(key);path(v,w,RK.colors.muted,1);
    }
    if(mode==='path')for(let i=1;i<result.path.length;i++)path(result.path[i-1],result.path[i],RK.colors.active,2.5);
    svg.replaceChildren(...all);
  }
  function paint(){
    if(!result)return;
    nodes.forEach((b,i)=>{
      b.classList.toggle('discovered',result.dist[i]<=layer);
      b.classList.toggle('frontier',result.dist[i]===layer);
      b.classList.toggle('selected',i===selected);
      b.setAttribute('aria-pressed',String(i===selected));
    });
    drawEdges();cubeDraw($('cube'),stateOf(selected));
    $('selected').textContent=RK.t(`U^${Math.floor(selected/4)} D^${selected%4}`);
    const count=result.dist.filter(d=>d<=layer).length;
    $('status').textContent=RK.t(mode==='layers'?`第 ${layer} 层 · 已发现 ${count} / 16 个状态`:`解路径 ${pathIndex} / ${result.moves.length} 步`);
    $('solution').textContent=RK.t(`最短 ${result.dist[0]} 步：${result.moves.join(' ')||'e'}`);
    $('path').disabled=result.moves.length===0;
  }
  $('start').onchange=load;$('metric').onchange=load;
  $('play').onclick=()=>player.playing?player.pause():player.play();
  $('step').onclick=()=>player.play(true);
  $('reset').onclick=load;
  $('path').onclick=()=>{player.pause();mode='path';layer=result.levels.length-1;selected=start;player.reset(result.moves.length);player.play();};
  load();RK.mount(paint);
})();
