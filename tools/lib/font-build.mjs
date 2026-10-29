/** Reusable font build I/O: validated licence cache, bounded downloads and staged output. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
export const hash = value => crypto.createHash('sha256').update(value).digest('hex');
export const hashFile = file => hash(fs.readFileSync(file));
export function validLicense(text, font) {
  return /SIL OPEN FONT LICENSE/i.test(text) && /Version 1\.1/i.test(text) &&
    String(text).toLowerCase().includes(String(font.licenseName || font.family).toLowerCase());
}
export function download(url, dest, {seconds=20, validate=()=>true, run=execFileSync}={}) {
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  const temporary=dest+'.download-'+crypto.randomBytes(6).toString('hex');
  try {
    run('curl',['--fail','--location','--silent','--show-error','--connect-timeout','8','--max-time',String(seconds),'-o',temporary,url],{stdio:'inherit',timeout:(seconds+5)*1000});
    if(!fs.existsSync(temporary)||!validate(fs.readFileSync(temporary)))throw Error('Downloaded content failed validation.');
    fs.renameSync(temporary,dest);
  } catch(error) {
    throw new Error('Download failed within '+seconds+'s: '+url+'; existing files were kept.',{cause:error});
  } finally {if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
}
export function resolveLicense({font,cacheDir,outputDir,sourceHash,fetch=download,log=console.log}) {
  const key=hash(JSON.stringify([font.url,font.licenseUrl,font.family,sourceHash])),dir=path.join(cacheDir,'licenses',key),file=path.join(dir,'OFL.txt'),record=path.join(dir,'record.json');
  try {const entry=JSON.parse(fs.readFileSync(record,'utf8')),text=fs.readFileSync(file,'utf8');if(entry.sourceHash===sourceHash&&entry.licenseHash===hash(text)&&validLicense(text,font)){log('Licence: verified cache');return {file,text,sha256:hash(text)};}}catch{}
  // One-time migration only from an output manifest that identifies this face.
  let text;
  try {const manifest=JSON.parse(fs.readFileSync(path.join(outputDir,'verse.json'),'utf8')),existing=fs.readFileSync(path.join(outputDir,'OFL.txt'),'utf8');if(manifest.font===font.family&&manifest.source===font.url&&(!manifest.source_font_sha256||manifest.source_font_sha256===sourceHash)&&(!manifest.license_sha256||manifest.license_sha256===hash(existing))&&validLicense(existing,font)){text=existing;log('Licence: reuse matching local OFL');}}catch{}
  fs.mkdirSync(dir,{recursive:true});
  if(!text){log('Licence: downloading (20s limit)');fetch(font.licenseUrl,file,{seconds:20,validate:bytes=>validLicense(bytes.toString('utf8'),font)});text=fs.readFileSync(file,'utf8');if(!validLicense(text,font))throw Error('The licence does not match the selected font.');}
  else fs.writeFileSync(file,text);
  fs.writeFileSync(record,JSON.stringify({sourceHash,licenseHash:hash(text),source:font.url,licenseSource:font.licenseUrl},null,2)+'\n');
  return {file,text,sha256:hash(text)};
}
export function publishOutputs(staged,output,{rename=fs.renameSync}={}) {
  const names=['verse.woff2','OFL.txt','verse.json'];
  for(const name of names)if(!fs.existsSync(path.join(staged,name))||!fs.statSync(path.join(staged,name)).size)throw Error('Incomplete font build: '+name);
  fs.mkdirSync(output,{recursive:true});const previous=new Map(),changed=[];
  for(const name of names){const file=path.join(output,name);if(fs.existsSync(file)&&fs.lstatSync(file).isSymbolicLink())throw Error('Font output cannot be a symlink.');previous.set(name,fs.existsSync(file)?fs.readFileSync(file):null);}
  try {for(const name of names){rename(path.join(staged,name),path.join(output,name));changed.push(name);}}
  catch(error){for(const name of changed.reverse()){const file=path.join(output,name),old=previous.get(name);if(old===null)fs.rmSync(file,{force:true});else{const rollback=file+'.rollback';fs.writeFileSync(rollback,old);fs.renameSync(rollback,file);}}throw error;}
}
