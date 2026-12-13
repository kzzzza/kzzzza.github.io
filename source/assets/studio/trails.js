// Trail frame bounds are inclusive. A local window can straddle a seam.
// A transition view stays on the nearest transition during loop playback.
export function trailRange(layout,segment,frame,rate,mode,seconds){
  let transition=null;
  if(mode==='transition'){
    let nearest=Infinity;
    for(const s of layout.segments){
      if(s.kind!=='transition')continue;
      const distance=Math.max(s.start-frame,frame-(s.start+s.count-1),0);
      if(distance<nearest){nearest=distance;transition=s}
    }
  }else if(mode==='clip'&&segment.kind==='transition')transition=segment;
  if(transition){
    const first=Math.max(0,transition.start-rate);
    const last=Math.min(layout.total-1,transition.start+transition.count-1+rate);
    return {first,last,transition,adaptive:false,local:false};
  }
  if(mode==='clip')return {first:segment.start,last:segment.start+segment.count-1,adaptive:true,local:false};
  const radius=Math.max(1,Math.round(seconds*rate));
  return {first:Math.max(0,frame-radius),last:Math.min(layout.total-1,frame+radius),radius,local:true,adaptive:false};
}

// Follow the same joint anchors, limits and hierarchy as the visible rig.
// Only transform the requested point, never the displayed meshes or gizmo.
export function pointSampler(THREE,model,link,offset){
  if(!link)return pose=>new THREE.Vector3().fromArray(pose.pos);
  const parents=new Map(model.edges.map(edge=>[edge.child,edge]));
  const steps=[],q=new THREE.Quaternion();
  function joints(list){
    for(const joint of [...list].reverse()){
      const index=model.joints.findIndex(j=>j.name===joint.name);
      const axis=new THREE.Vector3(...joint.axis),anchor=new THREE.Vector3(...joint.anchor);
      steps.push((point,dof)=>{
        const v=joint.limited?Math.max(joint.lower,Math.min(joint.upper,dof[index])):dof[index];
        if(joint.type==='slide')point.addScaledVector(axis,v);
        else point.sub(anchor).applyQuaternion(q.setFromAxisAngle(axis,v)).add(anchor);
      });
    }
  }
  for(let edge=parents.get(link);edge;edge=parents.get(edge.parent)){
    joints(edge.joints);
    const bind=new THREE.Quaternion().fromArray(edge.quat),pos=new THREE.Vector3(...edge.pos);
    steps.push(point=>point.applyQuaternion(bind).add(pos));
  }
  joints(model.rootJoints||[]);
  const position=new THREE.Vector3();
  return pose=>{
    const point=offset.clone();
    for(const step of steps)step(point,pose.dof);
    return point.applyQuaternion(q.fromArray(pose.quat).normalize()).add(position.fromArray(pose.pos));
  };
}

// Split where the straight path has the largest error at the original time.
// Comparing at equal times also retains reversals on a straight line.
export function simplify(points,tolerance=.005){
  const n=points.length;
  if(n<=2)return points;
  const keep=new Uint8Array(n),stack=[0,n-1];
  keep[0]=keep[n-1]=1;
  while(stack.length){
    const hi=stack.pop(),lo=stack.pop(),a=points[lo],b=points[hi];
    let largest=tolerance*tolerance,split=-1;
    for(let i=lo+1;i<hi;i++){
      const p=points[i],t=(p.frame-a.frame)/(b.frame-a.frame);
      const dx=p.x-a.x-(b.x-a.x)*t,dy=p.y-a.y-(b.y-a.y)*t,dz=p.z-a.z-(b.z-a.z)*t;
      const error=dx*dx+dy*dy+dz*dz;
      if(error>largest){largest=error;split=i}
    }
    if(split!==-1){keep[split]=1;stack.push(lo,split,split,hi)}
  }
  return points.filter((_,i)=>keep[i]);
}

function appendRun(THREE,buffer,run,color,smooth,adaptive){
  if(run.length<2)return;
  const points=adaptive?simplify(run):run;
  const curve=smooth&&points.length>2?new THREE.CatmullRomCurve3(points,false,'centripetal'):null;
  let distance=0;
  function vertex(p,time){
    buffer.positions.push(p.x,p.y,p.z);
    buffer.samples.push(time,distance);
  }
  const temp=new THREE.Vector3(),prev=points[0].clone();
  let prevTime=points[0].frame;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],parts=curve?4:1;
    for(let j=1;j<=parts;j++){
      const next=j===parts?b:curve.getPoint((i-1+j/parts)/(points.length-1),temp);
      const time=a.frame+(b.frame-a.frame)*j/parts;
      buffer.colors.push(color.r,color.g,color.b);
      vertex(prev,prevTime);
      distance+=prev.distanceTo(next);
      vertex(next,time);
      prev.copy(next);prevTime=time;
    }
  }
}

// Detect discontinuities before simplifying or smoothing. All selected
// tracks break together when the root teleports, including at clip cuts.
export function sampleChunk(THREE,tracks,poseAt,first,last,rate,smooth,adaptive){
  const buffer={positions:[],colors:[],samples:[],gaps:[]};
  const runs=tracks.map(()=>[]);
  const flush=()=>runs.forEach((run,i)=>{
    appendRun(THREE,buffer,run,tracks[i].color,smooth,adaptive);
    run.length=0;
  });
  let previous=null;
  for(let f=first;f<=last;f++){
    const pose=poseAt(f);
    const next=tracks.map(t=>{const p=t.sample(pose);p.frame=f;return p});
    if(previous){
      const d=Math.hypot(...pose.pos.map((x,i)=>x-previous[i]));
      if(d>Math.max(.5,8/rate)){
        // One pair of marks per jump avoids a cloud of warnings when every limb is on.
        buffer.gaps.push({frame:f,meters:d,ends:[runs[0].at(-1),next[0]]});
        flush();
      }
    }
    next.forEach((p,i)=>runs[i].push(p));
    previous=pose.pos;
  }
  flush();
  return buffer;
}

// WebGL line widths are commonly limited to one physical pixel. Instance
// a small, camera-facing strip per interval to keep the same CSS width on
// high-DPI screens. Use the sampled positions for frustum culling.
function trailGeometry(THREE,data){
  const geometry=new THREE.InstancedBufferGeometry();
  const coords=new Float32Array(data.positions);
  const ends=new THREE.InstancedInterleavedBuffer(coords,6);
  geometry.setAttribute('pointA',new THREE.InterleavedBufferAttribute(ends,3,0));
  geometry.setAttribute('pointB',new THREE.InterleavedBufferAttribute(ends,3,3));
  geometry.setAttribute('sampleInfo',new THREE.InstancedBufferAttribute(new Float32Array(data.samples),4));
  geometry.setAttribute('color',new THREE.InstancedBufferAttribute(new Float32Array(data.colors),3));
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([0,-1,0, 1,-1,0, 1,1,0, 0,1,0],3));
  geometry.setIndex([0,1,2,0,2,3]);
  geometry.instanceCount=coords.length/6;
  geometry.boundingSphere=new THREE.Box3().setFromArray(coords).getBoundingSphere(new THREE.Sphere());
  return geometry;
}

function trailMaterial(THREE){
  // The playhead is a uniform. Only newly visible chunks need new geometry.
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,vertexColors:true,
    uniforms:{windowFrames:{value:new THREE.Vector4()},viewport:{value:new THREE.Vector2()},fadePower:{value:1}},
    vertexShader:`
      uniform vec2 viewport;
      attribute vec3 pointA,pointB;
      attribute vec4 sampleInfo;
      varying vec2 trail;
      varying vec3 tint;
      void main(){
        trail=mix(sampleInfo.xy,sampleInfo.zw,position.x);
        tint=color;
        vec4 a=projectionMatrix*modelViewMatrix*vec4(pointA,1.);
        vec4 b=projectionMatrix*modelViewMatrix*vec4(pointB,1.);
        vec2 delta=(b.xy/max(.0001,b.w)-a.xy/max(.0001,a.w))*viewport;
        vec2 dir=delta/max(.0001,length(delta));
        vec2 offset=vec2(-dir.y,dir.x)*position.y*.95+dir*(position.x-.5)*.45;
        gl_Position=mix(a,b,position.x);
        gl_Position.xy+=offset*2.*gl_Position.w/viewport;
      }`,
    fragmentShader:`
      uniform vec4 windowFrames;
      uniform float fadePower;
      varying vec2 trail;
      varying vec3 tint;
      void main(){
        if(trail.x<windowFrames.x || trail.x>windowFrames.y)discard;
        float dt=trail.x-windowFrames.z;
        if(dt>0. && mod(trail.y,.09)>.055)discard;
        float fade=clamp(abs(dt)/windowFrames.w,0.,1.);
        gl_FragColor=vec4(tint,mix(.16,1.,pow(1.-fade,fadePower)));
        #include <colorspace_fragment>
      }`
  });
}

const CHUNK=192;
export function createTrails(THREE,host,parts,onStatus){
  const material=trailMaterial(THREE),chunks=new Map();
  const dots=new THREE.Points(new THREE.BufferGeometry(),new THREE.ShaderMaterial({
    uniforms:{size:{value:7}},transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`
      uniform float size;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=size;
      }`,
    fragmentShader:`
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.94,.3,.27,1.-smoothstep(.37,.5,r));
      }`
  }));
  dots.onBeforeRender=renderer=>dots.material.uniforms.size.value=8*renderer.getPixelRatio();
  dots.visible=false;dots.renderOrder=6;host.add(dots);
  let source=null,key='',needed=[],windowRange,build,visibleGaps=[],scheduled=0;
  function remove(start){
    const {lines}=chunks.get(start);
    host.remove(lines);lines.geometry.dispose();chunks.delete(start);
  }
  function status(){
    const {first,last}=windowRange;
    const gaps=[];
    for(const {breaks} of chunks.values()){
      for(const gap of breaks)if(gap.frame>first&&gap.frame<=last)gaps.push(gap);
    }
    gaps.sort((a,b)=>a.frame-b.frame);
    if(gaps.length!==visibleGaps.length||gaps.some((gap,i)=>visibleGaps[i]!==gap)){
      dots.geometry.dispose();
      const ends=[...new Set(gaps.flatMap(g=>g.ends))];
      dots.geometry=new THREE.BufferGeometry().setFromPoints(ends);
      dots.visible=!!gaps.length;
      visibleGaps=gaps;
    }
    onStatus(gaps,needed.length>0,windowRange);
  }
  function clear(){
    if(scheduled)cancelAnimationFrame(scheduled);
    scheduled=0;needed=[];source=null;build=null;
    for(const start of chunks.keys())remove(start);
    visibleGaps=[];dots.visible=false;
    onStatus([],false,null);
  }
  function pump(){
    scheduled=0;
    const deadline=performance.now()+5;
    while(needed.length){
      const start=needed.pop(),data=build(start);
      const lines=new THREE.Mesh(trailGeometry(THREE,data),material);
      lines.onBeforeRender=renderer=>renderer.getSize(material.uniforms.viewport.value);
      lines.renderOrder=2;host.add(lines);
      chunks.set(start,{lines,breaks:data.gaps});
      if(performance.now()>=deadline)break;
    }
    status();
    if(needed.length)scheduled=requestAnimationFrame(pump);
  }
  function update({layout,segment,frame,rate,poseAt,options}){
    const {mode,seconds,enabled,smooth}=options;
    if(!enabled.length){if(source)clear();return}
    const range=trailRange(layout,segment,frame,rate,mode,seconds);
    const lo=range.local?0:range.first,hi=range.local?layout.total-1:range.last;
    const nextKey=[mode,smooth,lo,hi,...enabled].join('|');
    const changed=layout!==source||key!==nextKey;
    if(changed){
      clear();source=layout;key=nextKey;
      const selected=parts.filter(part=>enabled.includes(part.id));
      build=start=>sampleChunk(THREE,selected,poseAt,start,Math.min(hi,start+CHUNK),rate,smooth,range.adaptive);
    }
    const {first,last}=range;
    material.uniforms.fadePower.value=range.adaptive?3:1;
    material.uniforms.windowFrames.value.set(first,last,frame,range.radius||Math.max(1,frame-first,last-frame));
    if(!changed&&windowRange.first===first&&windowRange.last===last){
      if(range.transition)onStatus(visibleGaps,needed.length>0,range);
      return;
    }
    windowRange=range;
    // Chunk endpoints overlap by one sample, so each interval is drawn once.
    const left=lo+Math.floor((first-lo)/CHUNK)*CHUNK;
    for(const start of chunks.keys())if(start<left||start>=last)remove(start);
    needed=[];
    for(let start=left;start<last;start+=CHUNK)if(!chunks.has(start))needed.push(start);
    needed.sort((a,b)=>Math.abs(b+CHUNK/2-frame)-Math.abs(a+CHUNK/2-frame));
    if(!scheduled&&needed.length)pump();
    else status();
  }
  function dispose(){
    clear();host.remove(dots);dots.geometry.dispose();dots.material.dispose();material.dispose();
  }
  return {update,clear,dispose};
}
