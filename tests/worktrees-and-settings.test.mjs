import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoverWorkspaces, findEnvironmentsDir, renderActionBlock, writeEnvironmentFile } from '../lib/parser.mjs';
import { RunnerManager } from '../lib/runner-manager.mjs';
import { DEFAULT_SETTINGS, detectAvailableTerminals, loadSettings, resetSettings, saveSettings } from '../lib/settings.mjs';
import { findGitWorktreeRoot, listGitWorktrees, parseWorktreePorcelain } from '../lib/worktrees.mjs';

function temp(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'worktree-test-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('settings replace the file atomically, ignore invalid fields and reset to Auto', t => {
  const dir = join(temp(t), 'state'), env = { AGY_CODEX_ENV_RUN_STATE_DIR: dir }, file = join(dir, 'settings.json');
  assert.equal(loadSettings(env).language, 'auto');
  const saved = saveSettings({ language: 'zh', externalTerminal: 'terminal', extra: 3 }, env);
  assert.deepEqual(saved, { ...DEFAULT_SETTINGS, language: 'zh', externalTerminal: 'terminal' });
  const forcedEn = saveSettings({ language: 'en' }, env);
  assert.equal(forcedEn.language, 'en');
  const restored = saveSettings({ language: 'zh' }, env);
  const before = statSync(file);
  assert.deepEqual(saveSettings({ language: 'jp', outputTailLimit: -1, autoScrollOutput: 'no' }, env), restored);
  assert.deepEqual(loadSettings(env), restored);
  if (process.platform !== 'win32') {
    assert.notEqual(statSync(file).ino, before.ino);
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.equal(statSync(dir).mode & 0o777, 0o700);
  }
  assert.deepEqual(readdirSync(dir), ['settings.json']);
  writeFileSync(file, '{'); assert.deepEqual(loadSettings(env), DEFAULT_SETTINGS);
  assert.deepEqual(resetSettings(env), DEFAULT_SETTINGS);
  assert.deepEqual(JSON.parse(readFileSync(file)), DEFAULT_SETTINGS);
  assert.deepEqual(detectAvailableTerminals('linux').options, ['auto']);
  assert.equal(detectAvailableTerminals('darwin').options.at(-1), 'terminal');
});
test('porcelain distinguishes bare, main, detached and prunable records', () => {
  const [bare, main, gone] = parseWorktreePorcelain('worktree /bare\nbare\n\nworktree /main tree\nHEAD 0123456789\nbranch refs/heads/feat/server\n\nworktree /gone\ndetached\nprunable missing gitdir\n');
  assert.ok(bare.bare && !bare.isMain);
  assert.deepEqual(main, { path:'/main tree', head:'0123456', branch:'feat/server', isMain:true, bare:false, detached:false, prunable:false });
  assert.ok(gone.detached && gone.prunable && !gone.isMain);
});
test('nested and sibling worktrees: selection, inheritance, own config and actual execution cwd', async t => {
  const dir = temp(t), repo = join(dir, 'repo'), nested = join(repo, '.worktrees', 'feat-a'), sibling = join(dir, '其他 tree');
  const stateDir = join(dir, 'state'), env = { AGY_CODEX_ENV_RUN_STATE_DIR:stateDir };
  mkdirSync(repo);
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], {stdio:'pipe'});
  git('init', '-b', 'main'); git('-c','user.name=Fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','--allow-empty','-m','fixture');
  git('worktree','add','-b','feat/a',nested); git('worktree','add','-b','feat/b',sibling);
  const sub = join(nested,'sub'); mkdirSync(sub);
  const envFile = cwd => join(cwd,'.codex','environments','environment.toml');
  const pwd = process.platform === 'win32' ? 'cd' : 'pwd -P';
  const add = (cwd, name) => writeEnvironmentFile(envFile(cwd),renderActionBlock({name,command:pwd}));
  add(repo, '位置'); utimesSync(nested, 100000, 100000); utimesSync(sibling, 200000, 200000);
  assert.equal(findGitWorktreeRoot(sub), nested); assert.equal(listGitWorktrees(dir), null);
  assert.equal(findEnvironmentsDir(sub, {stopAtGitRoot:true}), undefined);
  const scan = discoverWorkspaces([repo, sub]);
  assert.equal(scan.workspaces.length,1);
  assert.deepEqual(scan.workspaces[0].worktrees.map(w => [w.cwd,w.branch,w.isMain]), [[repo,'main',true],[sibling,'feat/b',false],[nested,'feat/a',false]]);
  const [own] = scan.actionsByCwd.get(repo), [inherited] = scan.actionsByCwd.get(nested);
  assert.equal(inherited.inheritedFrom,repo); assert.equal(inherited.configSource,'inherited');
  assert.notEqual(inherited.id,own.id); assert.notEqual(inherited.id,scan.actionsByCwd.get(sibling)[0].id);
  let terminal;
  const m = new RunnerManager({stateDir,terminalLauncher:async info => {terminal=info;}}); t.after(()=>m.shutdown());
  const options = {workspaceUris:[repo],selectedCwd:nested};
  assert.equal(m.getState(options).selectedWorkspace.branch,'feat/a');
  assert.throws(()=>m.startRun({...inherited,cwd:repo}),/workspace/);
  const run = m.startRun({...inherited,workspaceUris:[repo],selectedCwd:repo});
  assert.equal(run.state.selectedCwd,nested);
  assert.equal(m.getState({workspaceUris:[repo]}).selectedCwd,nested);
  assert.ok(run.state.workspaces[0].worktrees.find(w=>w.cwd===nested).isRunning);
  assert.equal((await run.completion).output.trim(),nested);
  saveSettings({inheritMainEnvConfig:false,discoverWorktrees:false,externalTerminal:'iterm',outputTailLimit:32768},env);
  assert.deepEqual(m.getState({workspaceUris:[sub]}).actions,[]);
  assert.equal(m.getState({workspaceUris:[sub]}).workspaces[0].worktrees.length,1);
  assert.throws(()=>m.startRun({cwd:sub,name:'位置'}),/Unknown action/);
  add(nested,'自己的');
  const alias = join(dir,'alias'); symlinkSync(nested,alias,process.platform==='win32'?'junction':'dir');
  const state = m.getState({workspaceUris:[alias]}); assert.equal(state.selectedWorkspace.configSource,'own');
  assert.equal((await m.startRun({cwd:sub,name:'自己的'}).completion).output.trim(),nested);
  await m.openInTerminal({...state.actions[0],cwd:alias}); assert.equal(terminal.cwd,nested); assert.equal(terminal.externalTerminal,'iterm');
  writeEnvironmentFile(envFile(nested),renderActionBlock({name:'tail',command:`node -e "process.stdout.write('x'.repeat(40000))"`}));
  assert.equal((await m.startRun({cwd:nested,name:'tail'}).completion).output.length,32768);
});
