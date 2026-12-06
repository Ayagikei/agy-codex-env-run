import test from 'node:test';
import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRunnerSidecarServer } from '../sidecars/runner/main.mjs';
import { readLiveBridgeInfo, writeBridgeInfo, removeBridgeInfo } from '../lib/bridge.mjs';
import { renderActionBlock, writeEnvironmentFile } from '../lib/parser.mjs';
const win=process.platform==='win32', slow=win?'ping -n 30 127.0.0.1 >nul':'sleep 30';
const temp=()=>realpathSync(mkdtempSync(join(tmpdir(),'agy-test-')));
const remove=p=>rmSync(p,{recursive:true,force:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function fixture(t,options={}) {
  const cwd=temp(),stateDir=join(cwd,'state'),token='ui-fixture';
  const env={...process.env,AGY_CODEX_ENV_RUN_STATE_DIR:stateDir};
  const app=await createRunnerSidecarServer({stateDir,token,...options});
  t.after(async()=>{await app.close(); remove(cwd);});
  const url=`http://127.0.0.1:${app.port}`;
  const post=async(path,data)=>{
    const res=await fetch(url+path,{method:'POST',headers:{'X-Sidecar-Token':token},body:JSON.stringify(data)});
    return {status:res.status,body:await res.json()};
  };
  return {cwd,stateDir,env,app,token,url,post};
}
test('loopback auth, UI assets, SSE run lifecycle, agent argv and bridge ownership',{timeout:12000},async t=>{
  const calls=[];
  const {cwd,app,env,url,token,post,stateDir}=await fixture(t,{agentApiExec:async(...args)=>{calls.push(args); return '{"ok":true}';}});
  assert.equal(app.server.address().address,'127.0.0.1');
  for(const headers of [{},{'X-Sidecar-Token':'invalid'}]) assert.equal((await fetch(url+'/api/health',{headers})).status,401);
  assert.equal((await (await fetch(url+'/api/health',{headers:{'X-Sidecar-Token':token}})).json()).pid,process.pid);
  for(const [path,type,pattern] of [['/','text/html',/<html/i],['/preload.js','text/javascript',/window.sidecar/]]) {
    const get=await fetch(url+path), head=await fetch(url+path,{method:'HEAD'});
    assert.equal(get.status,200); assert.equal(head.status,200);
    const body=await get.text(); assert.match(body,pattern);
    if(path==='/') assert.doesNotMatch(body,/new EventSource/);
    for(const response of [get,head]) {
      assert.equal(response.headers.get('content-length'),String(Buffer.byteLength(body)));
      assert.equal(response.headers.get('content-type'),type+'; charset=utf-8');
      assert.equal(response.headers.get('cache-control'),'no-store');
    }
    assert.equal(await head.text(),'');
  }
  const info=await readLiveBridgeInfo(env); assert.equal(info.port,app.port); assert.notEqual(info.token,token);
  if(!win) assert.equal(statSync(join(stateDir,'bridge.json')).mode & 0o777,0o600);
  removeBridgeInfo(process.pid+1,env); assert.ok(await readLiveBridgeInfo(env));
  const file=join(cwd,'.codex/environments/test.toml'); writeEnvironmentFile(file,renderActionBlock({name:'Long',command:slow}));
  const {body:state}=await post('/api/sync',{workspaceUris:[cwd]}); const [action]=state.actions;
  const stale=await post('/api/run',{...action,command:'different',verifyCommand:false}); assert.equal(stale.status,400); assert.equal(stale.body.state.actions.length,1);
  assert.equal((await post('/api/run',{name:'Long',cwd})).status,400);
  const controller=new AbortController(); t.after(()=>controller.abort());
  const stream=await fetch(url+'/api/events?token='+token,{signal:controller.signal}); assert.match(stream.headers.get('content-type'),/event-stream/);
  const reader=stream.body.getReader(); await reader.read();
  const run=(await post('/api/run',action)).body.run;
  const change=JSON.parse(Buffer.from((await reader.read()).value).toString().split('\n').find(l=>l.startsWith('data:')).slice(5));
  assert.equal(change.type,'change'); assert.equal(change.run.runId,run.runId);
  assert.equal((await post('/api/run',action)).status,409);
  assert.equal((await post('/api/stop',{cwd,runId:run.runId})).body.run.status,'stopping'); controller.abort();
  for(const [method,body,expected] of [
    ['send-message',{conversationId:'conv',message:'hello; echo x',title:'t',projectId:'p'},['send-message','--title','t','conv','hello; echo x']],
    ['new-conversation',{message:'m'},['new-conversation','--model','flash','m']],
    ['get-conversation-metadata',{conversationId:'c'},['get-conversation-metadata','c']]
  ]) {
    assert.equal((await post('/_sidecar/'+method,body)).body.ok,true);
    assert.deepEqual(calls.at(-1)[1].slice(-expected.length),expected);
  }
  assert.equal(calls[0][2].env.ANTIGRAVITY_PROJECT_ID,'p');
  await app.close(); assert.equal(await readLiveBridgeInfo(env),null); assert.equal(existsSync(join(stateDir,'bridge.json')),false);
  writeBridgeInfo(info,env); assert.equal(await readLiveBridgeInfo(env),null);
});
function mcp(t,env) {
  const proc=spawn(process.execPath,['bin/mcp-server.mjs'],{env,stdio:['pipe','pipe','inherit']});
  const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
  const closed=new Promise(r=>proc.once('close',r)); t.after(async()=>{proc.stdin.end(); await closed;});
  let id=0;
  async function rpc(method,params={}) {
    proc.stdin.write(JSON.stringify({jsonrpc:'2.0',method,params,id:++id})+'\n');
    const line=await lines.next(); assert.ok(!line.done); const msg=JSON.parse(line.value); assert.equal(msg.id,id); assert.ok(!msg.error); return msg.result;
  }
  return {rpc,proc,call:(name,args)=>rpc('tools/call',{name,arguments:args})};
}
test('stdio management, bridge and standalone run/status/stop, foreground failure and timeout',{timeout:20000},async t=>{
  const {cwd,app,env,post}=await fixture(t); const {rpc,call,proc}=mcp(t,env);
  const init=await rpc('initialize',{protocolVersion:'2024-11-05'}); assert.equal(init.protocolVersion,'2024-11-05'); assert.deepEqual(init.capabilities,{tools:{}});
  proc.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  assert.deepEqual(await rpc('ping'),{}); assert.equal((await rpc('tools/list')).tools.length,4);
  const manage=(operation,extra={})=>call('manage_env_action',{operation,cwd,name:'测 #1',...extra});
  const add=await manage('add',{command:slow}); assert.equal(add.isError,false); assert.match(readFileSync(add.structuredContent.file,'utf8'),/^version = 1\nname = /);
  assert.equal((await manage('validate')).isError,false); assert.equal((await manage('update',{icon:'test'})).isError,false);
  assert.equal((await manage('list')).structuredContent.actions[0].command,slow);
  const run=(extra={})=>call('run_env_action',{cwd,action:'测 #1',...extra});
  const status=()=>call('status_env_action',{cwd});
  async function stopAndVerify(id) {
    assert.equal((await call('stop_env_action',{cwd,runId:id})).structuredContent.status,'stopping');
    let s; for(let i=0;i<50;i++) {s=await status(); if(s.structuredContent.status==='stopped')break; await wait(30);}
    assert.equal(s.structuredContent.status,'stopped');
  }
  const bridged=await run({background:true}); assert.equal(bridged.isError,false);
  assert.equal((await post('/api/status',{cwd})).body.run.runId,bridged.structuredContent.runId);
  await stopAndVerify(bridged.structuredContent.runId);
  await manage('update',{command:'echo bridge-output'});
  assert.match((await run()).structuredContent.output,/bridge-output/);
  await app.close(); await manage('update',{command:slow});
  const timed=await run({timeoutSeconds:.05}); assert.match(timed.content[0].text,/background/); assert.equal((await status()).structuredContent.runId,timed.structuredContent.runId);
  await stopAndVerify(timed.structuredContent.runId);
  const bg=await run({background:true}); await stopAndVerify(bg.structuredContent.runId);
  await manage('update',{command:win?'echo bad & exit /b 3':'echo bad; exit 3'});
  const failed=await run(); assert.equal(failed.isError,true); assert.equal(failed.structuredContent.code,3); assert.match(failed.structuredContent.output,/bad/);
  assert.equal((await manage('remove')).isError,false); assert.deepEqual((await manage('list')).structuredContent.actions,[]);
});
test('framed stdio uses byte length including Unicode payloads',()=>{
  const dir=temp();
  try {
    const json=JSON.stringify({jsonrpc:'2.0',id:'询问',method:'ping'});
    const out=spawnSync(process.execPath,['bin/mcp-server.mjs'],{env:{...process.env,AGY_CODEX_ENV_RUN_STATE_DIR:dir},input:`Content-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`,encoding:'utf8',timeout:3000});
    assert.equal(out.status,0); const [header,data]=out.stdout.split('\r\n\r\n'); assert.equal(header,`Content-Length: ${Buffer.byteLength(data)}`); assert.deepEqual(JSON.parse(data),{jsonrpc:'2.0',id:'询问',result:{}});
  } finally {remove(dir);}
});
test('isolated installer: copy, replace with dev link, purge state, reject unrelated target',t=>{
  const dir=temp(),target=join(dir,'plugin'),state=join(dir,'state'); t.after(()=>remove(dir));
  const invoke=(op,...args)=>spawnSync(win?process.execPath:'/bin/sh',[win?`scripts/${op}.mjs`:`${op}.sh`,'--target',target,...args],{encoding:'utf8',env:{...process.env,AGY_CODEX_ENV_RUN_STATE_DIR:state}});
  const installed=invoke('install'); assert.equal(installed.status,0,installed.stderr); assert.match(installed.stdout,/customization:\/\/agy-codex-env-run/);
  for(const path of ['plugin.json','lib/parser.mjs','sidecars/runner/main.mjs','bin/mcp-server.mjs']) assert.ok(existsSync(join(target,path)));
  if(!win) assert.ok(statSync(join(target,'bin/mcp-server.mjs')).mode & 0o100);
  assert.equal(invoke('install','--link').status,0); assert.ok(lstatSync(target).isSymbolicLink());
  mkdirSync(state); writeFileSync(join(state,'bridge.json'),'{}');
  assert.equal(invoke('uninstall','--purge-state').status,0); assert.ok(!existsSync(target)); assert.ok(!existsSync(join(state,'bridge.json'))); assert.ok(existsSync('lib/parser.mjs'));
  mkdirSync(target); writeFileSync(join(target,'private'),'untouched'); assert.notEqual(invoke('uninstall').status,0); assert.equal(readFileSync(join(target,'private'),'utf8'),'untouched');
});

test('conversationId metadata fallback resolves workspaces and caches lookup',async t=>{
  let metaCalls=0;
  const {cwd,post}=await fixture(t,{agentApiExec:async(_exe,args)=>{
    if(args.includes('get-conversation-metadata')) {
      metaCalls++;
      return JSON.stringify({response:{conversationMetadata:{metadata:{workspaceUris:['file://'+cwd]}}}});
    }
    return '{}';
  }});
  writeEnvironmentFile(join(cwd,'.codex/environments/environment.toml'),renderActionBlock({name:'Sim',command:'echo sim'}));
  const first=await post('/api/sync',{conversationId:'b156b01b-dd48-40ed-9b03-c32d731f5fb7',workspaceUris:[]});
  assert.equal(first.status,200);
  assert.equal(first.body.actions.length,1);
  assert.equal(first.body.actions[0].name,'Sim');
  const second=await post('/api/status',{conversationId:'b156b01b-dd48-40ed-9b03-c32d731f5fb7',workspaceUris:[]});
  assert.equal(second.status,200);
  assert.equal(metaCalls,1,'second call within TTL should hit cache');
});

test('refresh finds a new worktree; HTTP and MCP run there without modifying inherited config', async t => {
  let lookups = 0;
  const { cwd, env, url, token, post, stateDir } = await fixture(t, {agentApiExec:async () => {
    lookups++;
    return {response:{conversationMetadata:{metadata:{workspaceUris:[cwd]}}}};
  }});
  const git = (...args) => execFileSync('git',['-C',cwd,...args],{stdio:'pipe'});
  git('init','-b','main');
  git('-c','user.name=Fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','--allow-empty','-m','fixture');
  const linked = join(cwd,'.worktrees','feat'), name = '工作目录';
  const source = renderActionBlock({name,command:win?'cd':'pwd -P'});
  const mainFile = join(cwd,'.codex','environments','environment.toml');
  writeEnvironmentFile(mainFile,source);
  const sync = () => post('/api/sync',{conversationId:'test-conversation'});
  assert.equal((await sync()).body.workspaces[0].worktrees.length,1);
  git('worktree','add','-b','feat',linked);
  const refreshed = (await sync()).body;
  assert.equal(lookups,2);
  assert.deepEqual(refreshed.workspaces[0].worktrees.map(w=>w.cwd),[cwd,linked]);
  const selection = {workspaceUris:[cwd],selectedCwd:linked};
  const state = (await post('/api/status',selection)).body;
  const started = await post('/api/run',{...state.actions[0],...selection});
  assert.equal(started.body.run.cwd,linked);
  let last = started.body.run;
  for(let i=0;i<100 && last.status==='running';i++) {
    await wait(25); last=(await post('/api/status',selection)).body.run;
  }
  assert.equal(last.output.trim(),linked);
  const {call} = mcp(t,env);
  const manage=(operation,extra={})=>call('manage_env_action',{cwd:linked,operation,...extra});
  assert.deepEqual((await manage('list_worktrees')).structuredContent.worktrees.map(w=>w.path),[linked,cwd]);
  for (const operation of ['list','validate']) assert.match((await manage(operation)).content[0].text,/Inherited from/);
  const ran=await call('run_env_action',{cwd:linked,action:name});
  assert.equal(ran.structuredContent.output.trim(),linked);
  for(const operation of ['update','remove']) assert.ok((await manage(operation,{name,command:'echo wrong'})).isError);
  const getSettings=()=>fetch(url+'/api/settings',{headers:{'X-Sidecar-Token':token}}).then(r=>r.json());
  assert.equal((await fetch(url+'/api/settings')).status,401);
  assert.equal((await fetch(url+'/api/settings/reset',{method:'POST'})).status,401);
  const initial=await getSettings();
  assert.equal(initial.settings.language,'auto'); assert.equal(initial.meta.settingsFile,join(stateDir,'settings.json'));
  assert.ok(initial.meta.terminals.options.includes('auto'));
  const changed=await post('/api/settings',{language:'zh',inheritMainEnvConfig:false});
  assert.equal(changed.body.settings.language,'zh');
  assert.deepEqual((await getSettings()).settings,changed.body.settings);
  assert.deepEqual((await manage('list')).structuredContent.actions,[]);
  assert.deepEqual((await post('/api/status',selection)).body.actions,[]);
  assert.deepEqual((await post('/api/settings/reset',{})).body.settings,initial.defaults);
  assert.equal((await manage('add',{name:'local',command:'echo own'})).structuredContent.file,join(linked,'.codex','environments','environment.toml'));
  assert.equal(readFileSync(mainFile,'utf8'),source+'\n');
});

test('direct sidecar entrypoint advertises its real port and removes bridge on SIGTERM',{skip:win,timeout:6000},async()=>{
  const stateDir=temp(), env={...process.env,AGY_CODEX_ENV_RUN_STATE_DIR:stateDir,ANTIGRAVITY_SIDECAR_WEB_PORT:'0',ANTIGRAVITY_SIDECAR_UI_TOKEN:'test-entrypoint'};
  const proc=spawn(process.execPath,['sidecars/runner/main.mjs'],{env,stdio:'ignore'});
  const closed=new Promise(resolve=>proc.once('close',resolve));
  try {
    let info;
    for(let i=0;i<100 && !info;i++){info=await readLiveBridgeInfo(env); if(!info) await wait(25);}
    assert.equal(info?.pid,proc.pid); assert.ok(info.port>0);
    proc.kill('SIGTERM'); assert.equal(await closed,0); assert.equal(existsSync(join(stateDir,'bridge.json')),false);
  } finally {if(proc.exitCode===null && proc.signalCode===null) proc.kill(); await closed; remove(stateDir);}
});
