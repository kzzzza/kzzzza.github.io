// Finite differences at the actual output sample rate. Use one-sided
// differences at the ends, and zero velocity for a single sample.
export function derivative(values,stride,rate){
  const result=new Float32Array(values.length);
  for(let i=0;i<values.length;i++){
    const a=i<stride?i:i-stride,b=i+stride>=values.length?i:i+stride;
    if(a!==b)result[i]=(values[b]-values[a])*rate*stride/(b-a);
  }
  return result;
}
export function angularVelocity(wxyz,bodies,rate){
  const stride=bodies*4,frames=wxyz.length/stride;
  const result=new Float32Array(frames*bodies*3);
  // q(next) * inverse(q(previous)) is a rotation in world coordinates.
  // Average adjacent logarithms instead of wrapping a two-frame difference.
  for(let f=1;f<frames;f++)for(let j=0;j<bodies;j++){
    const i=f*stride+j*4,k=i-stride;
    const w=wxyz[i],x=wxyz[i+1],y=wxyz[i+2],z=wxyz[i+3];
    const a=wxyz[k],b=wxyz[k+1],c=wxyz[k+2],d=wxyz[k+3];
    const real=w*a+x*b+y*c+z*d;
    const vx=x*a-w*b-y*d+z*c,vy=y*a-w*c-z*b+x*d,vz=z*a-w*d-x*c+y*b;
    const norm=Math.hypot(vx,vy,vz);
    if(norm<1e-12)continue;
    const scale=2*Math.atan2(norm,Math.abs(real))*rate*(real<0?-1:1)/norm;
    for(const t of [f-1,f]){
      const dst=(t*bodies+j)*3,weight=scale*(t===0||t===frames-1?1:.5);
      result[dst]+=vx*weight;result[dst+1]+=vy*weight;result[dst+2]+=vz*weight;
    }
  }
  return result;
}
export function transitionMetrics(first,last,poseAt,joints,rate){
  let previous=poseAt(first),peak=0,path=0,speed=0,angle=0,violations=0;
  const origin=previous.pos;
  for(let i=first;i<=last;i++){
    const pose=i===first?previous:poseAt(i);
    const ds=Math.hypot(pose.pos[0]-previous.pos[0],pose.pos[1]-previous.pos[1]);
    peak=Math.max(peak,Math.hypot(pose.pos[0]-origin[0],pose.pos[1]-origin[1]));
    path+=ds;speed=Math.max(speed,ds*rate);
    let outside=false;
    for(let k=0;k<joints.length;k++){
      const j=joints[k],value=pose.dof[k];
      if(j.type==='hinge')angle=Math.max(angle,Math.abs(value-previous.dof[k]));
      if(j.limited&&(value<j.lower-1e-5||value>j.upper+1e-5))outside=true;
    }
    if(outside)violations++;
    previous=pose;
  }
  return {peak,path,speed,angle,violations};
}
