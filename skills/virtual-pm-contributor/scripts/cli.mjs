#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { collect, loadConfig, makeModel, render } from './core.mjs';
import { connectHostedProject } from './hosted.mjs';

const [command, configArg] = process.argv.slice(2);
function git(cwd, ...args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function init() {
  const cwd = process.cwd();
  const repo = git(cwd, 'rev-parse', '--show-toplevel');
  const target = resolve(configArg ?? join(repo, '.virtual-pm-contributor', 'project.json'));
  if (existsSync(target)) {
    process.stdout.write(`Existing contributor configuration preserved: ${target}\n`);
    return;
  }
  const name = git(repo, 'config', 'user.name');
  const email = git(repo, 'config', 'user.email');
  if (!name || !email) throw new Error('Git name and email are required to identify local code activity');
  let url = null;
  try {
    const remote = git(repo, 'remote', 'get-url', 'origin');
    const match = remote.match(/^(?:https:\/\/github\.com\/|git@github\.com:)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/);
    if (match) url = `https://github.com/${match[1]}`;
  } catch { /* A local repository can still be inspected without a remote. */ }
  const projectName = basename(repo).replace(/[-_]/g, ' ');
  const id = basename(repo).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'local-project';
  const config = { version: 1, project: { id, name: projectName }, person: { name, email }, sources: { repositories: [{ path: '..', ...(url ? { url } : {}), maxCommits: 30, taskMap: [] }], documents: [] }, output: './output' };
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(config, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(`Created local contributor configuration: ${target}\nProject and identity came from Git. No pod membership or task mapping was inferred.\n`);
}

if (!['connect', 'init', 'build', 'inspect'].includes(command)) {
  process.stderr.write('Usage: node cli.mjs connect|init|build|inspect [project.json]\n');
  process.exitCode = 2;
} else if (command === 'connect') {
  try {
    const result = await connectHostedProject();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (result.status !== 'matched') process.exitCode = 3;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
} else {
  try {
    if (command === 'init') {
      init();
      process.exit(0);
    }
    const config = loadConfig(resolve(configArg ?? '.virtual-pm-contributor/project.json'));
    const events = collect(config);
    const priorPath = join(config.output, 'model.json');
    let previous = null;
    if (existsSync(priorPath)) {
      try { previous = JSON.parse(readFileSync(priorPath, 'utf8')); } catch { /* A damaged prior build is replaced. */ }
    }
    const model = makeModel(config, events, previous);
    if (command === 'build') {
      render(config, model);
      process.stdout.write(`Built ${config.project.name}: ${model.accepted.length} source-linked, ${model.held.length} held.\n`);
    } else {
      process.stdout.write(`${JSON.stringify({ project: config.project.name, accepted: model.accepted.map(x => ({ id: x.id, title: x.title, state: x.state })), held: model.held.map(x => ({ id: x.id, title: x.title, reason: x.reason })) }, null, 2)}\n`);
    }
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
