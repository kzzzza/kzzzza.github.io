(() => {
  const $=RK.$;
  const choices={
    compare:{label:'RU 与 UR',left:'R U',right:'U R'},
    comm:{label:'[R,U]',left:'',right:"R U R' U'"},
    commute:{label:'[R,L]',left:'',right:"R L R' L'"},
    conjugate:{label:'F[R,U]F′',left:'',right:"F R U R' U' F'"},
    repeat:{label:'[R,U] × 6',left:'',right:Array(6).fill("R U R' U'").join(' ')}
  };
  let choice='compare',seqs=[],states=[];
  for(const [key,item] of Object.entries(choices))$('choice').add(new Option(item.label,key));
  const player=new RK.Timeline(2,draw,update,1000);
  function load(){
    choice=$('choice').value;
    seqs=[Cube.parse(choices[choice].left),Cube.parse(choices[choice].right)];
    states=seqs.map(seq=>{let s=[Cube.identity()];for(const m of seq)s.push(Cube.apply(s.at(-1),m));return s;});
    $('stages').dataset.compare='true';
    player.reset(Math.max(...seqs.map(s=>s.length)));
  }
  function draw(i,t){
    for(let side=0;side<2;side++){
      const k=Math.min(i,seqs[side].length),st=states[side][k];
      const affected=new Set(st.filter((id,pos)=>id!==pos));
      cubeDraw($(side?'right':'left'),st,i<seqs[side].length&&t>0?seqs[side][i]:null,t,affected,$('labels').checked);
    }
  }
  function update(){
    RK.playerStatus(player);
    for(let side=0;side<2;side++){
      const seq=seqs[side]||[];
      $(side?'rightLabel':'leftLabel').textContent=RK.t(seq.length?(choice==='repeat'?'[R,U] × 6':seq.join(' ')):'起点 e');
    }
    const i=player.index,st=states[1]?.[Math.min(i,seqs[1]?.length||0)];
    const same=st&&st.every((id,p)=>id===p);
    const word=choice==='compare'?(i===2?'两种顺序的结果不同':'同步比较操作顺序'):(i===player.total?(same?'全部归位':'高亮处仍有变化'):'高亮未归位贴纸');
    $('status').textContent=RK.t(`${i} / ${player.total} 步 · ${word}`);
  }
  $('choice').onchange=load;$('labels').onchange=()=>player.paint();
  RK.bindPlayer(player);load();RK.mount(()=>player.paint());
})();
