#!/usr/bin/env node
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { RunnerManager } from '../lib/runner-manager.mjs';
import { formatDuration } from '../lib/exec-streaming.mjs';
import { callSidecarBridge, getSharedStateDir, readLiveBridgeInfo } from '../lib/bridge.mjs';
import { addActionToToml, collectActions, discoverWorkspaces, escapeTomlString, findEnvironmentsDir, normalizeWorkspacePath, removeActionFromToml, resolveEnvFile, updateActionInToml, validateEnvironmentToml, writeEnvironmentFile } from '../lib/parser.mjs';
import { loadSettings } from '../lib/settings.mjs';
import { findGitWorktreeRoot } from '../lib/worktrees.mjs';

// Copy installs ship plugin.json rather than the npm manifest.
const pkg = new URL('../package.json', import.meta.url);
const { version } = JSON.parse(readFileSync(existsSync(pkg) ? pkg : new URL('../plugin.json', import.meta.url), 'utf8'));
const local=new RunnerManager({stateDir:getSharedStateDir()}), requests=new Map();
const string={type:'string'}, bool={type:'boolean'};
function tool(name,description,properties,required) {
  return {name,description,inputSchema:{type:'object',properties:{cwd:{type:'string',description:'Workspace or subdirectory path'},...properties},required:['cwd',...required]}};
}
const tools=[
  tool('run_env_action','Run a named workspace action; optionally return immediately or launch a terminal.',{action:string,background:{...bool,default:false},openInTerminal:{...bool,default:false},timeoutSeconds:{type:'number',minimum:0,default:600}},['action']),
  tool('status_env_action','Inspect live or last output for the workspace.',{},[]),
  tool('stop_env_action','Stop an active action and its child processes.',{runId:string},[]),
  tool('manage_env_action','List, validate or edit Codex environment actions.',{operation:{enum:['list_worktrees','list','validate','add','update','remove']},name:string,command:string,icon:string,file:string},['operation'])
];
function result(text,structuredContent={},isError=false) {
  return {content:[{type:'text',text}],structuredContent,isError};
}
function manage({cwd,operation,name,command,icon,file}) {
  if (['list_worktrees', 'list', 'validate'].includes(operation)) {
    const scan = discoverWorkspaces([cwd], { ...loadSettings(), discoverWorktrees: operation === 'list_worktrees' });
    const group = scan.workspaces[0];
    if (operation === 'list_worktrees') {
      const worktrees = findGitWorktreeRoot(cwd) ? group.worktrees.map(w => ({ ...w, path: w.cwd })) : [];
      return result(worktrees.map(w => `${w.path} [${w.branch ?? 'detached'}${w.isMain ? ', main' : ''}] ${w.configSource}, ${w.actionCount} actions`).join('\n') || 'No Git worktrees.', { worktrees });
    }
    const meta = scan.worktreeMetaByCwd.get(group.cwd);
    const source = { configSource: meta.configSource, inheritedFrom: meta.inheritedFrom };
    const prefix = meta.inheritedFrom ? `Inherited from ${meta.inheritedFrom}\n` : '';
    if (operation === 'list') {
      const actions = scan.actionsByCwd.get(meta.cwd);
      return result(prefix + (actions.map(a => `${a.name}: ${a.command}`).join('\n') || 'No actions.'), { actions, ...source });
    }
    const issues = scan.issuesByCwd.get(meta.cwd);
    return result(prefix + (issues.map(i=>`${i.file}:${i.line ?? ''} ${i.level}: ${i.message}`).join('\n') || 'No validation issues.'),{issues,...source},issues.some(i=>i.level==='error'));
  }
  const root = findGitWorktreeRoot(cwd);
  const dir = findEnvironmentsDir(cwd, { stopAtGitRoot: Boolean(root) }) ?? join(root ?? cwd, '.codex', 'environments');
  const actions = collectActions(dir);
  if(!name?.trim()) throw new Error('Action name is required.');
  const match=actions.find(a=>a.name.toLowerCase()===name.toLowerCase());
  const adding=operation==='add';
  if(adding && match) throw new Error(`Action "${name}" already exists.`);
  const target=resolveEnvFile(dir,file ?? (adding?'environment.toml':basename(match?.file ?? '')),{mustExist:!adding});
  if(!target) throw new Error('Action or environment .toml file not found, or invalid filename.');
  const toml=existsSync(target)?readFileSync(target,'utf8'):`version = 1\nname = "${escapeTomlString(basename(cwd))}"\n`;
  let next;
  if(adding) {
    if(!command?.trim()) throw new Error('Command is required.');
    next=addActionToToml(toml,{name,command,icon});
  } else if(operation==='update') next=updateActionInToml(toml,name,{command,icon});
  else if(operation==='remove') next=removeActionFromToml(toml,name);
  else throw new Error('Unknown operation.');
  if(next===null) throw new Error(`Action "${name}" not found in ${target}.`);
  const issues=validateEnvironmentToml(next,target),errors=issues.filter(i=>i.level==='error');
  if(errors.length) return result(errors.map(e=>e.message).join('\n'),{issues},true);
  writeEnvironmentFile(target,next);
  return result(`${operation}: ${name} (${target})`,{file:target,name,issues});
}
const active=run=>['running','stopping'].includes(run?.status);
function describe(run,hint='') {
  if(!run) return result('No recorded run.',{run:null});
  return result(`${run.name}: ${run.status} (${formatDuration(run.elapsedMs)})${run.code!=null?', exit '+run.code:''}\n${run.cwd}\n$ ${run.command}\nRun ID: ${run.runId}\n${hint}${run.output}`,{...run,run},!active(run) && run.code!==0);
}
async function call(name,args,signal) {
  const cwd=normalizeWorkspacePath(args.cwd);
  if(!cwd || !statSync(cwd,{throwIfNoEntry:false})?.isDirectory()) throw new Error('cwd must be an existing directory.');
  if(name==='manage_env_action') return manage({...args,cwd});
  const bridge=await readLiveBridgeInfo(), options={cwd,selectedCwd:findGitWorktreeRoot(cwd) ?? cwd,workspaceUris:[cwd],name:args.action};
  signal.throwIfAborted();
  const remote=(path,data=options)=>callSidecarBridge('/api/'+path,data,undefined,bridge);
  const status=async()=>bridge?(await remote('status')).run:local.getState(options).run;
  const stop=runId=>bridge?remote('stop',{...options,runId}):local.stopRun({...options,runId});
  if(name==='status_env_action') return describe(await status());
  if(name==='stop_env_action') return describe((await stop(args.runId)).run);
  if(name!=='run_env_action') throw new Error(`Unknown tool: ${name}`);
  if(args.openInTerminal) {
    const info=bridge?await remote('open-terminal'):await local.openInTerminal(options);
    return result(`Opened ${info.name} in terminal at ${info.cwd}.`,info);
  }
  const seconds=args.timeoutSeconds ?? 600;
  if(!Number.isFinite(seconds) || seconds<0) throw new Error('timeoutSeconds must be a non-negative number.');
  const started=bridge?await remote('run'):local.startRun(options);
  let run=started.run;
  const runId=run.runId, deadline=Date.now()+seconds*1000;
  if (!bridge) {
    if (signal.aborted) { await stop(runId); throw new Error('Request cancelled.'); }
    if (!args.background && seconds > 0) {
      // Wait on the local completion directly; no repeated scans or accumulating
      // promise handlers on long-running local actions.
      let timer;
      const cancel=()=>{ if(active(local.getState(options).run)) local.stopRun({...options,runId}); };
      signal.addEventListener('abort',cancel,{once:true});
      try {
        const timeout=new Promise(resolve=>{
          const schedule=()=>{
            const left=deadline-Date.now();
            if(left<=0) resolve(local.getState(options).run);
            else timer=setTimeout(schedule,Math.min(left,2147483647));
          };
          schedule();
        });
        run=await Promise.race([started.completion,timeout]);
      } finally { clearTimeout(timer); signal.removeEventListener('abort',cancel); }
    }
  } else {
    while(active(run)) {
      if(signal.aborted) {await stop(runId); throw new Error('Request cancelled.');}
      if(args.background || Date.now()>=deadline) break;
      await new Promise(r=>setTimeout(r,Math.min(400,deadline-Date.now())));
      run=await status();
      if(run?.runId!==runId) throw new Error(`Run ${runId} is no longer in workspace history.`);
    }
  }
  return describe(run,active(run)?`Still running in background. ${bridge?'See Project Run panel or ':''}use status_env_action.\n`:'');
}
function send(obj,framed) {
  const json=JSON.stringify({jsonrpc:'2.0',...obj});
  process.stdout.write(framed?`Content-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`:json+'\n');
}
async function dispatch(text,framed) {
  let msg;
  try {msg=JSON.parse(text);} catch {return send({id:null,error:{code:-32700,message:'Parse error'}},framed);}
  if(msg?.jsonrpc!=='2.0' || typeof msg.method!=='string') return send({id:msg?.id ?? null,error:{code:-32600,message:'Invalid Request'}},framed);
  const {id,method,params={}}=msg;
  if(id===undefined) {
    if(method==='notifications/cancelled') requests.get(params.requestId)?.abort();
    return;
  }
  const controller=new AbortController(); requests.set(id,controller);
  try {
    let value;
    switch(method) {
      case 'initialize': value={protocolVersion:['2024-11-05','2025-03-26'].includes(params.protocolVersion)?params.protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'agy-codex-env-run',version}}; break;
      case 'ping': value={}; break;
      case 'tools/list': value={tools}; break;
      case 'tools/call':
        try {value=await call(params.name,params.arguments ?? {},controller.signal);} catch(e) {value=result(e.message,{},true);}
        break;
      default: return send({id,error:{code:-32601,message:'Method not found'}},framed);
    }
    send({id,result:value},framed);
  } finally { requests.delete(id); }
}
let buffer=Buffer.alloc(0);
process.stdin.on('data',chunk=>{
  buffer=Buffer.concat([buffer,chunk]);
  for(;;) {
    const nl=buffer.indexOf(10); if(nl<0) return;
    let data, framed=false;
    const first=buffer.subarray(0,nl).toString().trim();
    const length=/^Content-Length:\s*(\d+)$/i.exec(first);
    if(length) {
      const end=/\r?\n\r?\n/.exec(buffer.toString('latin1')); if(!end) return;
      const start=end.index+end[0].length, next=start+Number(length[1]);
      if(buffer.length<next) return;
      data=buffer.subarray(start,next); buffer=buffer.subarray(next); framed=true;
    } else {data=buffer.subarray(0,nl); buffer=buffer.subarray(nl+1); if(!first) continue;}
    dispatch(data.toString(),framed).catch(e=>console.error(e.message));
  }
});
async function shutdown() {
  for(const c of requests.values()) c.abort();
  await local.shutdown(); process.stdin.destroy();
}
for(const sig of ['SIGTERM','SIGINT']) process.once(sig,shutdown);
process.stdin.once('end',shutdown);
