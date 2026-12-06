import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { discoverWorkspaces, normalizeWorkspacePath } from './parser.mjs';
import { execStreaming } from './exec-streaming.mjs';
import { detectAvailableTerminals, loadSettings } from './settings.mjs';

function canonicalPath(input) {
  const path = normalizeWorkspacePath(input);
  try { return path && realpathSync(path); } catch { return null; }
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
const quoted = s => "'"+s.replaceAll("'", "'\\''")+"'";
async function launch({scriptPath, cwd, externalTerminal = 'auto'}) {
  let file, args;
  if (process.platform === 'darwin') {
    file='open';
    const { options } = detectAvailableTerminals();
    const terminal = externalTerminal === 'auto' ? options[1] : externalTerminal;
    if (!options.includes(terminal)) throw new Error(`${terminal === 'ghostty' ? 'Ghostty.app' : 'iTerm.app'} is not installed.`);
    args = terminal === 'ghostty' ? ['-na','Ghostty','--args',`--working-directory=${cwd}`,'-e','/bin/bash',scriptPath]
      : ['-a', terminal === 'iterm' ? 'iTerm' : 'Terminal', scriptPath];
  } else if (process.platform === 'win32') {
    file=process.env.ComSpec || 'cmd.exe'; args=['/d','/c','start','""','"%AGY_RUN_SCRIPT%"'];
  } else { file='x-terminal-emulator'; args=['-e','bash',scriptPath]; }
  await new Promise((resolve,reject)=>{
    const child=spawn(file,args,{cwd,stdio:'ignore',detached:true,windowsVerbatimArguments:process.platform==='win32',env:{...process.env,AGY_RUN_SCRIPT:scriptPath}});
    child.once('error',reject);
    if (process.platform === 'linux') {
      // Some emulators stay attached until the terminal window closes.
      child.once('spawn',()=>{child.unref(); resolve();});
    } else {
      child.once('exit',code=>code===0 ? resolve() : reject(new Error(`${file} could not open terminal (exit ${code}).`)));
    }
  });
}
export class RunnerManager extends EventEmitter {
  #active=new Map(); #last=new Map(); #timer;
  constructor({stateDir=tmpdir(),terminalLauncher=launch,killGraceMs,
    getSettings=()=>loadSettings({AGY_CODEX_ENV_RUN_STATE_DIR:stateDir})}={}) {
    super(); Object.assign(this,{stateDir,terminalLauncher,killGraceMs,getSettings});
  }
  getState({workspaceUris=[],selectedCwd=null}={}) {
    const settings = this.getSettings();
    const {workspaces,actionsByCwd,issuesByCwd,worktreeMetaByCwd} = discoverWorkspaces(workspaceUris, settings);
    const selected = canonicalPath(selectedCwd);
    const cwd = worktreeMetaByCwd.has(selected) ? selected : [...worktreeMetaByCwd.keys()].find(c => this.#active.has(c))
      ?? workspaces.find(w => w.actionCount)?.cwd ?? workspaces[0]?.cwd ?? null;
    for (const group of workspaces) group.worktrees = group.worktrees.map(w => ({...w, isRunning:this.#active.has(w.cwd)}));
    const activeRuns=Array.from(this.#active.values(),({run})=>{
      const {runId,cwd,workspaceName,name,status,startedAt}=run;
      return {runId,cwd,workspaceName,name,status,elapsedMs:Date.now()-startedAt};
    });
    const live=this.#active.get(cwd)?.run;
    const run=live ? {...live,elapsedMs:Date.now()-live.startedAt} : this.#last.get(cwd);
    return freeze({version:1,workspaces,settings:{...settings},selectedWorkspace:worktreeMetaByCwd.get(cwd) ?? null,selectedCwd:cwd,actions:actionsByCwd.get(cwd) ?? [],run:run ? {...run}:null,activeRuns,issues:issuesByCwd.get(cwd) ?? [],error:null});
  }
  #resolve({id,name,command,cwd,workspaceUris=[],selectedCwd,verifyCommand=true}, settings) {
    const inputs=id != null ? (workspaceUris.length ? workspaceUris : [cwd ?? selectedCwd]) : [cwd];
    const {actionsByCwd, workspaces} = discoverWorkspaces(inputs, settings);
    if (id != null) {
      const action = [...actionsByCwd.values()].flat().find(a => a.id === id);
      if (!action) throw new Error('Action no longer exists. Refresh the action list.');
      if (cwd !== undefined && action.cwd !== canonicalPath(cwd)) throw new Error('Action workspace does not match cwd.');
      if (verifyCommand!==false && action.command!==command) throw new Error('Action command changed on disk. Refresh and review before running.');
      return action;
    }
    const actions = actionsByCwd.get(workspaces[0]?.cwd) ?? [];
    const action=actions.find(a=>a.name.toLowerCase()===name?.toLowerCase());
    if (!action) throw new Error(`Unknown action "${name}". Available actions: ${actions.map(a=>a.name).join(', ') || '(none)'}`);
    return action;
  }
  #stateFor(options,cwd) {
    return this.getState({workspaceUris:options.workspaceUris?.length ? options.workspaceUris : [cwd],selectedCwd:options.selectedCwd ?? cwd});
  }
  startRun(options) {
    const settings = this.getSettings();
    const action=this.#resolve(options, settings), {cwd,name,command,workspaceName}=action;
    const existing=this.#active.get(cwd);
    if (existing) throw new Error(`Action "${existing.run.name}" is already running in ${workspaceName}. Stop it first.`);
    const runId=randomUUID(), controller=new AbortController();
    const run={runId,actionId:action.id,name,command,cwd,workspaceName,status:'running',startedAt:Date.now(),elapsedMs:0,output:'',code:null};
    const entry={run,controller}; this.#active.set(cwd,entry);
    const change=()=>this.emit('change',{cwd,run:{...run}});
    if (!this.#timer) this.#timer=setInterval(()=>{
      for (const {run} of this.#active.values()) run.elapsedMs=Date.now()-run.startedAt;
      this.emit('state');
    },1000).unref();
    entry.completion=execStreaming(command,cwd,{tailLimit:settings.outputTailLimit,signal:controller.signal,killGraceMs:this.killGraceMs,onUpdate:(output,elapsedMs)=>{Object.assign(run,{output,elapsedMs}); change();}})
      .catch(e=>({output:e.message,code:1,killed:controller.signal.aborted})).then(({output,code,killed})=>{
        Object.assign(run,{output,code,elapsedMs:Date.now()-run.startedAt,status:killed?'stopped':code===0?'done':'failed'});
        this.#last.set(cwd,run); this.#active.delete(cwd);
        if (!this.#active.size) {clearInterval(this.#timer); this.#timer=undefined;}
        change(); return {...run};
      });
    change(); return {runId,run:{...run},state:this.#stateFor({...options, selectedCwd:cwd},cwd),completion:entry.completion};
  }
  stopRun(options={}) {
    const {runId,cwd,selectedCwd}=options;
    const root=discoverWorkspaces([cwd ?? selectedCwd]).workspaces[0]?.cwd;
    const entry=runId ? [...this.#active.values()].find(e=>e.run.runId===runId) : this.#active.get(root);
    if (!entry) throw new Error('No matching active run.');
    entry.run.status='stopping'; entry.controller.abort();
    this.emit('change',{cwd:entry.run.cwd,run:{...entry.run}});
    return this.#stateFor(options,entry.run.cwd);
  }
  async openInTerminal(options) {
    const settings = this.getSettings();
    const action=this.#resolve(options, settings), {cwd,name,command}=action;
    mkdirSync(this.stateDir,{recursive:true});
    const dir=mkdtempSync(join(this.stateDir,'terminal-')), windows=process.platform==='win32';
    const scriptPath=join(dir,windows?'run.cmd':'run.command');
    try {
      if (windows) {
        writeFileSync(join(dir,'header.txt'),`▶ ${name}\r\n$ ${command}\r\n`);
        writeFileSync(scriptPath,`@echo off\r\nsetlocal DisableDelayedExpansion\r\ncd /d "${cwd.replaceAll('%','%%')}" || exit /b 1\r\ntype "%~dp0header.txt"\r\n${command}\r\npause\r\n`);
      } else {
        writeFileSync(scriptPath,`#!/bin/bash\nrm -f -- "$0"; rmdir -- ${quoted(dir)}\ncd -- ${quoted(cwd)} || exit 1\nprintf '%s\\n' ${quoted('▶ '+name)} ${quoted('$ '+command)}\n${command}\n`,{mode:0o700});
      }
      await this.terminalLauncher({scriptPath,action,cwd,name,command,externalTerminal:settings.externalTerminal});
      return {cwd,name,command,scriptPath};
    } catch(e) { rmSync(dir,{force:true,recursive:true}); throw e; }
  }
  async shutdown() {
    clearInterval(this.#timer); this.#timer=undefined;
    const entries=[...this.#active.values()];
    for (const e of entries) e.controller.abort();
    await Promise.all(entries.map(e=>e.completion));
  }
}
