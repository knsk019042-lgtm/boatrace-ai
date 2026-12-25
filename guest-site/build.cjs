'use strict';
// Build only the guest-facing assets, never the original app or research files.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(__dirname,'public');
fs.mkdirSync(out,{recursive:true});
const allow=['guest.html','guest-odds-screen.js','guest-admin.html','guest-admin.js'];
for(const name of fs.readdirSync(out)){if(!allow.includes(name)&&name!=='index.html')throw Error('Unexpected public asset: '+name)}
for(const name of allow)fs.copyFileSync(path.join(root,name),path.join(out,name));
fs.writeFileSync(path.join(out,'index.html'),'<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>SOL BOAT AI 招待版</title><h1>SOL BOAT AI 招待版</h1><p>発行された招待URLから開いてください。</p></html>');
console.log('Guest-only static assets:',fs.readdirSync(out).sort().join(', '));
