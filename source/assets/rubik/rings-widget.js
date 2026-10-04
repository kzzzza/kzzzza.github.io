(() => {
  const $=RK.$;let face='U',selected=9,states=[];
  for(const f of Cube.faces)$('face').add(new Option(f,f));$('face').value=face;
  for(const s of Cube.slots)$('track').add(new Option(s.name,s.id));$('track').value=selected;
  function makeStates(){states=[Cube.identity()];for(let i=0;i<4;i++)states.push(Cube.apply(states.at(-1),face));}
  makeStates();
  const player=new RK.Timeline(4,draw,update,1250);
  function draw(i,t){
    const move=i<4&&t>0?face:null;
    cubeDraw($('cube'),states[i],move,t,selected,$('labels').checked);
    ringDraw($('rings'),states[i],move,t,selected,false,face);
  }
  function update(){
    RK.playerStatus(player);const st=states[player.index],loc=st.indexOf(selected);
    $('status').textContent=RK.t(`${face} × ${player.index} / 4 · ${Cube.slots[selected].name} → ${Cube.slots[loc].name}${player.index===4?' · 全部归位':''}`);
  }
  $('face').onchange=()=>{face=$('face').value;makeStates();player.reset();};
  $('track').onchange=()=>{selected=Number($('track').value);update();player.paint();};
  $('labels').onchange=()=>player.paint();
  RK.bindPlayer(player);RK.mount(()=>player.paint());update();
})();
