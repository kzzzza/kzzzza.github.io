(() => {
  const $=RK.$;let base=0,target=0,k=0;
  const player=new RK.Timeline(1,draw,update,650);
  function update(){
    const busy=player.playing||player.t>0;
    if(player.index===1)k=((Math.round(target/(Math.PI/2))%4)+4)%4;
    $('forward').disabled=busy;$('inverse').disabled=busy;
    $('pause').disabled=player.index===1||(player.t===0&&!player.playing);
    $('pause').textContent=RK.t(player.playing?'暂停':'继续');
    $('status').textContent=RK.t(['e','r','r²','r³'][k]+(busy?' → '+['e','r','r²','r³'][((Math.round(target/(Math.PI/2))%4)+4)%4]:''));
    for(const el of $('powers').children)el.classList.toggle('current',Number(el.dataset.k)===k);
  }
  function turn(delta){base=k*Math.PI/2;target=base+delta*Math.PI/2;player.reset();player.play(true);}
  function draw(index,t){
    const {ctx,w,h}=RK.context($('square')),c=[w/2,h/2],r=Math.min(w,h)*.29;
    const angle=index===1?target:base+(target-base)*t;
    const raw=[[-r,-r],[r,-r],[r,r],[-r,r]],pts=raw.map(([x,y])=>[c[0]+x*Math.cos(angle)-y*Math.sin(angle),c[1]+x*Math.sin(angle)+y*Math.cos(angle)]);
    ctx.strokeStyle=RK.colors.line;ctx.lineWidth=1;ctx.setLineDash([4,5]);ctx.strokeRect(c[0]-r,c[1]-r,2*r,2*r);ctx.setLineDash([]);
    poly(ctx,pts,RK.colors.code,RK.colors.ink,1.8);
    for(let i=0;i<4;i++){
      const [x,y]=pts[i];ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fillStyle=i===0?RK.colors.active:RK.colors.ink;ctx.fill();
      const dx=x-c[0],dy=y-c[1],norm=Math.hypot(dx,dy);ctx.fillStyle=RK.colors.ink;ctx.font='15px ui-monospace,monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('ABCD'[i],x+18*dx/norm,y+18*dy/norm);
    }
    ctx.fillStyle=RK.colors.muted;ctx.font='15px ui-monospace,monospace';ctx.textAlign='center';ctx.fillText(index===1?['e','r','r²','r³'][k]:'C₄',...c);
  }
  $('forward').onclick=()=>turn(1);$('inverse').onclick=()=>turn(-1);
  $('pause').onclick=()=>player.playing?player.pause():player.play(true);
  $('reset').onclick=()=>{base=target=0;k=0;player.reset();};
  RK.mount(()=>player.paint());update();
})();
