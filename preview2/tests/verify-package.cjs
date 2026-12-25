#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const walk = d => fs.readdirSync(d, {withFileTypes:true}).flatMap(e => e.isDirectory() ? walk(path.join(d,e.name)) : [path.join(d,e.name)]);
const files = walk(root).filter(p => fs.statSync(p).isFile());
const rel = p => path.relative(root,p).split(path.sep).join('/');
const results = [];
function check(name, ok, detail) { results.push({name, status: ok ? 'PASS':'FAIL', detail}); }
const html = read('index.html');
const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)].map(m=>m[1]);
const localRefs = refs.filter(x => !/^(?:https?:|data:|\/\/|#)/i.test(x));
const missing = localRefs.filter(x => !fs.existsSync(path.join(root, x.split(/[?#]/)[0])));
check('local-html-dependencies', missing.length===0, `${localRefs.length-missing.length}/${localRefs.length} present; missing: ${missing.join(', ')||'none'}`);
const manifestPath = path.join(root,'FINAL_SHA256SUMS.txt');
const manifest = fs.readFileSync(manifestPath,'utf8').split(/\r?\n/).filter(Boolean);
const bad=[];
for (const line of manifest) {
  const m=line.match(/^([a-f0-9]{64})\s+\*?(.+)$/i); if(!m) continue;
  const p=path.join(root,m[2].trim());
  if(!fs.existsSync(p)){bad.push(`missing:${m[2]}`);continue;}
  const actual=crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  if(actual.toLowerCase()!==m[1].toLowerCase()) bad.push(`mismatch:${m[2]}`);
}
check('sha256-manifest',bad.length===0,`${manifest.length} lines; ${bad.length} errors: ${bad.join(', ')||'none'}`);
const js=files.filter(p=>p.endsWith('.js')&&!rel(p).startsWith('vendor/'));
const syntaxBad=[];
for(const p of js){const r=spawnSync(process.execPath,['--check',p],{encoding:'utf8'});if(r.status!==0)syntaxBad.push(`${rel(p)}: ${(r.stderr||r.stdout).slice(0,180)}`)}
check('javascript-syntax',syntaxBad.length===0,`${js.length-syntaxBad.length}/${js.length} non-vendor JS files pass`);
const source=js.map(p=>fs.readFileSync(p,'utf8')).join('\n');
const unsafe=[['eval()',/\beval\s*\(/],['new Function()',/\bnew\s+Function\s*\(/],['embedded Gemini key',/AIza[0-9A-Za-z_-]{20,}/],['embedded GitHub token',/gh[pousr]_[A-Za-z0-9]{20,}/]].filter(([,rx])=>rx.test(source)).map(([n])=>n);
check('basic-secret-and-dynamic-code-scan',unsafe.length===0,unsafe.length?`hits: ${unsafe.join(', ')}`:'no matches in non-vendor JS (static scan only)');
const out={generatedAt:new Date().toISOString(),root,checks:results,overall:results.every(x=>x.status==='PASS')?'PASS':'FAIL'};
console.log(JSON.stringify(out,null,2));
if(out.overall!=='PASS')process.exitCode=1;
