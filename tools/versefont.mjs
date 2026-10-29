#!/usr/bin/env node
/** Build verse-only WOFF2: npm run versefont; verify offline: npm run versefont:check. */
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {hash,hashFile,download,resolveLicense,publishOutputs,validLicense} from './lib/font-build.mjs';
const ROOT=path.resolve(import.meta.dirname,'..');
export const FONT={
  id:'mashanzheng',family:'Ma Shan Zheng',cn:'马善政楷书',designer:'Ma ShanZheng',license:'OFL-1.1',
  file:'MaShanZheng-Regular.ttf',
  url:'https://raw.githubusercontent.com/google/fonts/main/ofl/mashanzheng/MaShanZheng-Regular.ttf',
  licenseUrl:'https://raw.githubusercontent.com/google/fonts/main/ofl/mashanzheng/OFL.txt'
};
export function verseCharacters(root){
  const chars=new Set(),files=[];
  const walk=dir=>{if(!fs.existsSync(dir))return;for(const entry of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const file=path.join(dir,entry.name);if(entry.isSymbolicLink())continue;if(entry.isDirectory())walk(file);else if(entry.name.endsWith('.md')){const text=fs.readFileSync(file,'utf8');let blocks=0;for(const match of text.matchAll(/\{%\s*verse\b[^%]*%\}([\s\S]*?)\{%\s*endverse\s*%\}/g)){blocks++;for(const ch of match[1])if(!/\s/.test(ch))chars.add(ch);}if(blocks)files.push(path.relative(root,file)+' ('+blocks+')');}}};
  for(const folder of ['source/_posts','i18n/en'])walk(path.join(root,folder));return {chars:[...chars].sort(),files};
}
function manifestAt(output){try{return JSON.parse(fs.readFileSync(path.join(output,'verse.json'),'utf8'));}catch{return null;}}
export function check(root=ROOT){const {chars}=verseCharacters(root),output=path.join(root,'source/fonts'),manifest=manifestAt(output);if(!chars.length){console.log('No verse blocks; no font update needed.');return;}if(!manifest||!fs.existsSync(path.join(output,'verse.woff2')))throw Error('Font or manifest missing; run npm run versefont.');if(!fs.existsSync(path.join(output,'OFL.txt'))||!validLicense(fs.readFileSync(path.join(output,'OFL.txt'),'utf8'),{family:manifest.font}))throw Error('Font licence missing or does not match; rebuild the font.');const known=new Set([...(manifest.characters||[]),...(manifest.unavailable||[])]),missing=chars.filter(c=>!known.has(c));if(missing.length)throw Error(missing.length+' verse character(s) missing; run npm run versefont.');if(manifest.woff2_sha256&&hashFile(path.join(output,'verse.woff2'))!==manifest.woff2_sha256)throw Error('Font and manifest differ; rebuild the font.');if(manifest.license_sha256&&(!fs.existsSync(path.join(output,'OFL.txt'))||hashFile(path.join(output,'OFL.txt'))!==manifest.license_sha256))throw Error('Font licence and manifest differ; rebuild the font.');console.log('Verse font covers all '+chars.length+' characters.');}
export function build({root=ROOT,font=FONT,run=execFileSync,fetch=download,log=console.log}={}){
  const {chars,files}=verseCharacters(root);if(!chars.length){log('No verse blocks; no font update needed.');return;}
  const output=path.join(root,'source/fonts'),cache=path.join(root,'.cache/fonts'),source=path.join(cache,font.file);fs.mkdirSync(cache,{recursive:true});
  log('Verse characters: '+chars.length+' across '+files.length+' document(s)');
  if(!fs.existsSync(source)){log('Source font: downloading (60s limit)');fetch(font.url,source,{seconds:60,validate:bytes=>bytes.length>1024&&(bytes.readUInt32BE(0)===0x00010000||bytes.subarray(0,4).toString()==='OTTO')});}
  const sourceHash=hashFile(source),licence=resolveLicense({font,cacheDir:cache,outputDir:output,sourceHash,fetch,log}),inputHash=hash(chars.join('')),old=manifestAt(output);
  if(old?.input_sha256===inputHash&&old.source_font_sha256===sourceHash&&old.font===font.family&&old.source===font.url&&old.license_sha256===licence.sha256&&fs.existsSync(path.join(output,'verse.woff2'))&&hashFile(path.join(output,'verse.woff2'))===old.woff2_sha256&&fs.existsSync(path.join(output,'OFL.txt'))&&hashFile(path.join(output,'OFL.txt'))===licence.sha256){log('Font unchanged: verified local subset, no download or generation needed.');return;}
  const staged=fs.mkdtempSync(path.join(cache,'build-'));try{
    log('1/3 Inspecting source font (fonttools; 120s limit)');
    const cmap=run('uvx',['--from','fonttools','--with','brotli','python','-c','import sys;from fontTools.ttLib import TTFont;f=TTFont(sys.argv[1],lazy=True);print("".join(chr(c) for t in f["cmap"].tables for c in t.cmap))',source],{encoding:'utf8',maxBuffer:1<<26,timeout:120000});
    const drawable=new Set(cmap),wanted=chars.filter(c=>drawable.has(c)),unavailable=chars.filter(c=>!drawable.has(c));if(!wanted.length)throw Error('Selected font contains none of the requested characters.');
    const list=path.join(staged,'characters.txt');fs.writeFileSync(list,wanted.join(''));
    log('2/3 Generating WOFF2 ('+wanted.length+' glyphs; 120s limit)');
    run('uvx',['--from','fonttools','--with','brotli','pyftsubset',source,'--text-file='+list,'--flavor=woff2','--output-file='+path.join(staged,'verse.woff2'),'--layout-features=*','--no-hinting'],{stdio:'inherit',timeout:120000});
    fs.writeFileSync(path.join(staged,'OFL.txt'),licence.text);
    fs.writeFileSync(path.join(staged,'verse.json'),JSON.stringify({font:font.family,cn:font.cn,designer:font.designer,license:font.license,source:font.url,generated_by:'npm run versefont',characters:wanted,unavailable,build_version:2,input_sha256:inputHash,source_font_sha256:sourceHash,license_sha256:licence.sha256,woff2_sha256:hashFile(path.join(staged,'verse.woff2'))},null,2)+'\n');
    log('3/3 Publishing complete font, licence and manifest');publishOutputs(staged,output);
    log('Font ready: '+(fs.statSync(path.join(output,'verse.woff2')).size/1024).toFixed(1)+' KB; '+wanted.length+' glyphs'+(unavailable.length?'; '+unavailable.length+' use fallback fonts':''));
  }finally{fs.rmSync(staged,{recursive:true,force:true});}
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){try{if(process.argv[2]==='--check')check();else build();}catch(error){console.error('Font update failed: '+error.message);if(error.cause?.message)console.error(error.cause.message);process.exitCode=1;}}
