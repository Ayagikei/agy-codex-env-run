import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { execStreaming, formatDuration } from '../lib/exec-streaming.mjs';
import { RunnerManager } from '../lib/runner-manager.mjs';
import { renderActionBlock, writeEnvironmentFile } from '../lib/parser.mjs';
const win=process.platform==='win32', wait=ms=>new Promise(r=>setTimeout(r,ms));
function root(t) {const path=realpathSync(mkdtempSync(join(tmpdir(),'runner-'))); t.after(()=>rmSync(path,{recursive:true,force:true})); return path;}
function action(cwd,command,name='Test') {writeEnvironmentFile(join(cwd,'.codex/environments/a.toml'),renderActionBlock({name,command}));}
test('stream progress, exit status, environment, NUL/CR normalization and bounded tail',{skip:win},async()=>{
  const updates=[];
  const r=await execStreaming(`printf '000000\\0000\\rprogress\\r'; sleep .1; printf '\\n%s' "$MARK" >&2; exit 7`,tmpdir(),{env:{MARK:'done'},throttleMs:5,tailLimit:10,onUpdate:s=>updates.push(s)});
  assert.ok(updates.length>=2); assert.equal(updates[0],'progress'); assert.deepEqual(r,{output:'gress\ndone',code:7,killed:false}); assert.equal(formatDuration(72000),'1m 12s');
});
test('exit releases inherited silent pipes, without cutting off active late output',{skip:win},async()=>{
  const r=await execStreaming(`(echo first; sleep .08; echo second; sleep .5; echo late) &`,tmpdir(),{exitStdioGraceMs:250});
  assert.equal(r.output,'first\nsecond\n');
});
test('fresh resolution prevents tampered UI runs and terminal launches; names are display data',async t=>{
  const cwd=root(t), stateDir=root(t), name="🚀 $(echo not-executed) '";
  action(cwd,'echo old',name);
  let launched;
  const m=new RunnerManager({stateDir,terminalLauncher:async info=>{launched=info;}}); t.after(()=>m.shutdown());
  const [old]=m.getState({workspaceUris:[cwd]}).actions;
  action(cwd,'echo reviewed',name);
  assert.throws(()=>m.startRun(old),/command changed on disk/);
  await assert.rejects(m.openInTerminal(old),/command changed on disk/); assert.equal(launched,undefined);
  const result=await m.openInTerminal({name,cwd}); assert.equal(result.command,'echo reviewed');
  assert.ok(readFileSync(launched.scriptPath,'utf8').includes('echo reviewed'));
  if(!win) {
    assert.equal(statSync(launched.scriptPath).mode & 0o777,0o700);
    assert.equal(spawnSync('bash',[launched.scriptPath],{encoding:'utf8'}).stdout,`▶ ${name}\n$ echo reviewed\nreviewed\n`);
  }
  action(cwd,'echo next','Other'); assert.throws(()=>m.startRun(old),/no longer exists/); assert.throws(()=>m.startRun({cwd,name}),/Available actions: Other/);
});
test('same project serializes, independent projects run; stop kills actual descendant PID',{skip:win,timeout:10000},async t=>{
  const a=root(t), b=root(t), m=new RunnerManager({killGraceMs:100}); t.after(()=>m.shutdown());
  action(a,`bash -lc 'sleep 30 & echo $!; wait'`); action(b,'echo B');
  const first=m.startRun({cwd:a,name:'test'});
  const both=m.getState({workspaceUris:[b,a]}); assert.equal(both.selectedCwd,a); assert.ok(Object.isFrozen(both.run));
  assert.equal(both.activeRuns[0].runId,first.runId); assert.throws(()=>m.startRun({cwd:a,name:'Test'}),/already running/);
  assert.equal((await m.startRun({cwd:b,name:'test'}).completion).output,'B\n');
  let pid;
  for(let i=0;i<100 && !pid;i++){await wait(30);pid=Number(m.getState({workspaceUris:[a]}).run.output.trim());}
  assert.ok(pid>0); process.kill(pid,0);
  assert.equal(m.stopRun({runId:first.runId}).run.status,'stopping'); assert.throws(()=>m.startRun({cwd:a,name:'test'}),/already running/);
  assert.equal((await first.completion).status,'stopped');
  let alive=true;
  for(let i=0;i<40 && alive;i++) {
    try {process.kill(pid,0); alive=!spawnSync('ps',['-o','stat=','-p',String(pid)],{encoding:'utf8'}).stdout.trim().startsWith('Z');} catch(e){assert.equal(e.code,'ESRCH');alive=false;}
    if(alive) await wait(25);
  }
  assert.equal(alive,false,'descendant must not survive group stop'); assert.deepEqual(m.getState().activeRuns,[]);
});

test('abort escalates against a shell ignoring TERM; heartbeat stops after completion',{skip:win,timeout:6000},async t=>{
  const cwd=root(t), m=new RunnerManager({killGraceMs:60}); t.after(()=>m.shutdown());
  action(cwd,`trap '' TERM; echo ready; while :; do sleep .2; done`);
  const beat=new Promise(r=>m.once('state',r));
  const run=m.startRun({cwd,name:'Test'}); await beat;
  const state=m.getState({workspaceUris:[cwd]}); assert.match(state.run.output,/ready/); assert.ok(state.run.elapsedMs>=900);
  m.stopRun({cwd}); assert.equal((await run.completion).status,'stopped');
  let beats=0; m.on('state',()=>beats++); await wait(1050); assert.equal(beats,0);
});
