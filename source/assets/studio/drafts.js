// Keep binary inputs separate. Moving a key only writes a small document.
let database;
function openStore(){
  if(!database) database=new Promise((resolve,reject)=>{
    const req=indexedDB.open('robotvis-studio',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('drafts',{keyPath:'id'});
      req.result.createObjectStore('inputs');
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error('Database busy'));
  });
  return database;
}
function read(request){
  return new Promise((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
function committed(transaction){
  return new Promise((resolve,reject)=>{
    transaction.oncomplete=()=>resolve();
    transaction.onabort=()=>reject(transaction.error);
  });
}
export async function listDrafts(){
  const db=await openStore();
  const rows=await read(db.transaction('drafts').objectStore('drafts').getAll());
  return rows.sort((a,b)=>b.modified-a.modified);
}
export async function deleteDraft(id){
  const db=await openStore(),tx=db.transaction(['inputs','drafts'],'readwrite');
  tx.objectStore('inputs').delete(IDBKeyRange.bound([id],[id,[]]));
  tx.objectStore('drafts').delete(id);
  await committed(tx);
}
export async function storeDraft(entry,inputs){
  const db=await openStore();
  const tx=db.transaction(['inputs','drafts'],'readwrite');
  for(const [key,file] of inputs)tx.objectStore('inputs').put(file,[entry.id,key]);
  tx.objectStore('drafts').put(entry);
  await committed(tx);
}
export async function readDraft(id){
  const db=await openStore();
  const entry=await read(db.transaction('drafts').objectStore('drafts').get(id));
  if(!entry)throw Error('Draft unavailable');
  const files=db.transaction('inputs').objectStore('inputs');
  const inputs=await Promise.all(entry.inputKeys.map(key=>read(files.get([id,key]))));
  return {entry,inputs:new Map(entry.inputKeys.map((key,i)=>[key,inputs[i]]))};
}
