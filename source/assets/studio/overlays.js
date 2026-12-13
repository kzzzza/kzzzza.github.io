import {createTrails,pointSampler} from './trails.js';

// All helpers live outside the robot group. They cannot affect export, camera
// bounds or picking. Ghosts share mesh geometry, but own their materials.
export function createOverlays(THREE,scene,rig,onStatus){
  const {model,rootGroup,linkGroups}=rig;
  const markers=new THREE.Group();
  scene.add(markers);
  const parts=[];
  function part(id,color,link,offset=new THREE.Vector3()){
    parts.push({id,color:new THREE.Color(color),sample:pointSampler(THREE,model,link,offset)});
  }
  part('root',0xe6a125);
  const ghosts=[],feet=[];
  const vector=()=>new THREE.Vector3();
  const links=[...linkGroups.keys()];
  for(const side of ['left','right','FL','FR','RL','RR']){
    const foot=links.find(name=>name===side+'_ankle_roll_link')||
      links.find(name=>new RegExp('^'+side+'_(foot|toe)(_link)?$','i').test(name));
    const hand=links.find(name=>name===side+'_wrist_yaw_link'||name===side+'_hand_link');
    if(hand)part(side+'Hand',side==='left'?0x3994ec:0x9872d5,hand);
    if(!foot)continue;
    const group=linkGroups.get(foot);
    // Use the sole of the visual bounds in link coordinates. The estimate
    // describes distance to z = 0, not a physics or force sensor reading.
    group.updateWorldMatrix(true,true);
    const inverse=group.matrixWorld.clone().invert(),bounds=new THREE.Box3();
    group.traverse(node=>{
      if(!node.isMesh)return;
      if(!node.geometry.boundingBox)node.geometry.computeBoundingBox();
      bounds.union(node.geometry.boundingBox.clone().applyMatrix4(inverse.clone().multiply(node.matrixWorld)));
    });
    const center=bounds.isEmpty()?vector():bounds.getCenter(vector());
    if(!bounds.isEmpty())center.z=bounds.min.z;
    const dot=new THREE.Mesh(new THREE.SphereGeometry(.025,12,8),new THREE.MeshBasicMaterial({depthTest:false}));
    dot.renderOrder=5;dot.visible=false;markers.add(dot);
    feet.push({side,group,center,dot});
    const color={left:0x13aea7,right:0xe45d6b,FL:0x13aea7,FR:0xe45d6b,RL:0x3994ec,RR:0x9872d5};
    part(side+'Foot',color[side],foot,center);
  }
  function set(pose){
    rig.setRoot(pose.pos,pose.quat);
    model.joints.forEach((j,i)=>rig.setJoint(j.name,pose.dof[i]));
    rootGroup.updateMatrixWorld(true);
  }
  function ghost(index,pose){
    if(!ghosts[index]){
      const group=rootGroup.clone(true),pairs=[];
      const material=new THREE.MeshBasicMaterial({color:index?0x39aab1:0xe4933a,transparent:true,opacity:.17,depthWrite:false});
      function connect(source,copy){
        if(copy.isMesh)copy.material=material;
        if(copy.isGroup)pairs.push([source,copy]);
        source.children.forEach((child,i)=>connect(child,copy.children[i]));
      }
      connect(rootGroup,group);markers.add(group);ghosts[index]={group,pairs,material};
    }
    set(pose);
    const {group,pairs}=ghosts[index];group.visible=true;
    for(const [source,copy] of pairs){copy.position.copy(source.position);copy.quaternion.copy(source.quaternion)}
  }
  const trails=createTrails(THREE,markers,parts,onStatus);
  const point=foot=>foot.center.clone().applyMatrix4(foot.group.matrixWorld);
  function draw(params){
    const {range,poseAt,frame,pose,rate,ghostsOn,contact}=params;
    markers.visible=!!pose;
    if(!pose){trails.clear();return []}
    trails.update(params);
    ghosts.forEach(g=>g.group.visible=false);
    if(ghostsOn){
      const delta=Math.max(1,Math.round(rate*.15));
      if(frame-delta>=range.start)ghost(0,poseAt(frame-delta));
      if(frame+delta<range.end)ghost(1,poseAt(frame+delta));
    }
    let previous=[];
    if(contact&&frame>0){set(poseAt(frame-1));previous=feet.map(point)}
    if(ghostsOn||previous.length)set(pose);
    const records=[];
    for(const [i,foot] of feet.entries()){
      foot.dot.visible=contact;
      if(!contact)continue;
      const v=point(foot),p=previous[i],speed=p?Math.hypot(v.x-p.x,v.y-p.y)*rate:0;
      const state=v.z<-.015?'below':v.z>.03?'air':p&&p.z<=.03&&speed>.15?'slip':'ground';
      foot.dot.position.copy(v);foot.dot.material.color.setHex({below:0xf45454,slip:0xf2a019,air:0x8c9098,ground:0x25b878}[state]);
      records.push({side:foot.side,state});
    }
    return records;
  }
  function dispose(){
    trails.dispose();scene.remove(markers);
    for(const g of ghosts)g.material.dispose();
    for(const {dot} of feet){dot.geometry.dispose();dot.material.dispose()}
  }
  return {draw,dispose,parts,feet:feet.length};
}
