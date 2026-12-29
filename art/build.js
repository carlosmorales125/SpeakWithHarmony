import fs from 'node:fs';
import { chromium } from '@playwright/test';
const __dirname = import.meta.dirname;

(async()=>{const b=await chromium.launch();const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+__dirname+'/art.html');const o={};
for(const [k,t,q] of [['bg','image/jpeg',.86],['back','image/webp',.88],['face','image/webp',.92],['front','image/webp',.88]])o[k]=await p.evaluate(a=>out(...a),[k,t,q]);
fs.writeFileSync(__dirname+'/../prototype/art.js','// Harmony\'s painted layers (1200x1200 each): sky, veil and dress, face, hair and roses.\nwindow.ART='+JSON.stringify(o,null,1)+';\n');
for(const k in o)console.log(k,o[k].length);
const u=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=1200;const x=c.getContext('2d');for(const k of['bg','back','face','front'])x.drawImage(L[k].canvas,0,0);return c.toDataURL('image/jpeg',.9)});
fs.writeFileSync(__dirname+'/flat.jpg',Buffer.from(u.split(',')[1],'base64'));await b.close()})()
