#!/usr/bin/env node

import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

function isUnixRootDelete(command) {
  for (const segment of command.split(/[;&|\n]+/)) {
    const match = segment.match(/^\s*(?:sudo\s+)?rm\s+(.+)$/i);
    if (!match) continue;
    const tokens = match[1].trim().split(/\s+/);
    let hasRecursive = false;
    let hasForce = false;
    let endOfFlags = false;
    const targets = [];
    for (const token of tokens) {
      if (!endOfFlags && token === '--') {
        endOfFlags = true;
      } else if (!endOfFlags && token.startsWith('--')) {
        if (token === '--recursive') hasRecursive = true;
        else if (token === '--force') hasForce = true;
      } else if (!endOfFlags && token.startsWith('-') && token.length > 1) {
        if (/[rR]/.test(token)) hasRecursive = true;
        if (/f/.test(token)) hasForce = true;
      } else {
        targets.push(token.replace(/^['"]|['"]$/g, ''));
      }
    }
    if (hasRecursive && hasForce && targets.some(t => /^\/(?:\*)?$/.test(t))) {
      return true;
    }
  }
  return false;
}

const BLOCK_RULES = [
  {
    id: 'unix-root-delete',
    test: isUnixRootDelete,
    message: 'recursive deletion of the filesystem root'
  },
  {
    id: 'filesystem-format',
    pattern: /(?:^|[;&|]\s*)(?:sudo\s+)?mkfs(?:\.[A-Za-z0-9_-]+)?\b/i,
    message: 'filesystem formatting command'
  },
  {
    id: 'raw-disk-overwrite',
    pattern: /\bdd\b[^\n]*\bof=\/dev\/(?:sd|nvme|vd|xvd)[A-Za-z0-9_-]*/i,
    message: 'raw disk overwrite'
  },
  {
    id: 'windows-drive-format',
    pattern: /(?:^|[;&|]\s*)format(?:\.com)?\s+[A-Za-z]:/i,
    message: 'Windows drive format'
  },
  {
    id: 'windows-root-delete',
    pattern: /remove-item\b[^\n]*-(?:recurse|r)\b[^\n]*-(?:force|fo)\b[^\n]*(?:[A-Za-z]:\\(?:\s|$)|[A-Za-z]:\\\*)/i,
    message: 'recursive deletion of a Windows drive root'
  }
];

function readStdin() {
  return new Promise((resolve, reject) => {
    let input = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => {
      input += chunk;
      if (input.length > 1024 * 1024) {
        reject(new Error('hook payload exceeds 1 MiB'));
      }
    });
    process.stdin.on('end', () => resolve(input));
    process.stdin.on('error', reject);
  });
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export function extractCommand(payload) {
  const args = payload?.tool_args ?? payload?.toolArgs ?? payload?.arguments ?? {};
  return firstString(
    args.CommandLine,
    args.commandLine,
    args.command,
    args.cmd,
    payload?.command,
    payload?.cmd
  );
}

export function evaluateCommand(command) {
  for (const rule of BLOCK_RULES) {
    const matched = typeof rule.test === 'function' ? rule.test(command) : rule.pattern.test(command);
    if (matched) {
      return {allowed: false, rule: rule.id, reason: rule.message};
    }
  }
  return {allowed: true, rule: null, reason: 'no destructive command pattern matched'};
}

async function main() {
  let raw;
  try {
    raw = await readStdin();
  } catch (error) {
    console.error(`AG Kit hook warning: ${error.message}`);
    return 0;
  }

  let payload;
  try {
    payload = JSON.parse(raw || '{}');
  } catch {
    console.error('AG Kit hook warning: Antigravity sent invalid JSON; allowing the call to avoid a runtime-wide lockout.');
    return 0;
  }

  const command = extractCommand(payload);
  if (!command) {
    console.log('AG Kit hook: no command payload detected; allowed.');
    return 0;
  }

  const result = evaluateCommand(command);
  if (!result.allowed) {
    console.error(`BLOCKED by AG Kit (${result.rule}): ${result.reason}.`);
    return 1;
  }

  console.log('APPROVED by AG Kit: command passed the destructive-operation gate.');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await main();
}
