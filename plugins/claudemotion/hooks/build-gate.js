#!/usr/bin/env node
/* Claudemotion PreToolUse hook: no page code while the brief is open.
 * Acts only on film code (.html, .js, .py) inside a project that has both claudemotion.json and brief.json, and only
 * while brief.json lists open points. Everything else passes. Fails open: any error lets the tool run. */
'use strict';
const fs = require('fs'), path = require('path');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { input += d; });
process.stdin.on('end', () => {
  try {
    const j = JSON.parse(input || '{}'), f = j.tool_input && j.tool_input.file_path;
    if (!f || !/\.(html|js|py)$/i.test(f)) return;
    let dir = path.dirname(path.resolve(j.cwd || '.', f)), root = null;
    for (let i = 0; i < 5; i++) { if (fs.existsSync(path.join(dir, 'claudemotion.json'))) { root = dir; break; } const up = path.dirname(dir); if (up === dir) break; dir = up; }
    if (!root || !fs.existsSync(path.join(root, 'brief.json'))) return;
    const open = JSON.parse(fs.readFileSync(path.join(root, 'brief.json'), 'utf8')).open || [];
    if (!open.length) return;
    const reason = `Claudemotion: the brief of this film is still open, so no page code yet.\n- ${open.join('\n- ')}\nAsk the open questions with AskUserQuestion (three or four per round, style as its own question), record the answers with scripts/brief.py set ... --from user, set the direction, show the plan. If the user said that you decide, record your choices with --from delegated and list them once.`;
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
  } catch (_) { /* fail open */ }
});
