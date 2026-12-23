#!/usr/bin/env node
/* Claudemotion SessionStart hook.
 * In a folder set up with /claudemotion:setup (it has claudemotion.json),
 * load the video-session rules into context. Elsewhere it prints nothing.
 * Fails open: any error means no output and exit 0. */
'use strict';
const fs = require('fs');
const path = require('path');

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { input += d; });
process.stdin.on('end', () => {
  try {
    let cwd = process.cwd();
    try { const j = JSON.parse(input || '{}'); if (j.cwd) cwd = j.cwd; } catch (_) { /* keep process cwd */ }
    const file = path.join(cwd, 'claudemotion.json');
    if (!fs.existsSync(file)) return;
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
    const out = cfg.output || path.join(require('os').homedir(), 'Downloads');
    const fmt = cfg.format === 'edit'
      ? 'edit mode: real footage cut and finished with motion graphics, 16:9 1920x1080 60 fps (scripts/footage.py, engine/edit.js, references/workflow-edit.md)'
      : cfg.format === 'long' ? 'long format 16:9 1920x1080 60 fps (beat sync optional)' : 'short beat-synced loop 1440x1440 60 fps';
    const ctx = [
      'CLAUDEMOTION VIDEO SESSION (this folder has claudemotion.json).',
      `Defaults: ${fmt}, deliver finished MP4s to ${out}. Style: ${cfg.style && cfg.style !== 'standard' ? `the user likes "${cfg.style}", offer it first, but` : 'not decided,'} ask it for every film as a question of its own.`,
      'For any video request use the claudemotion skill and its workflow: setup check, then ask the open questions with AskUserQuestion in two to three rounds (references/questions.md; always also: footage or not - none, clips Claude researches, own clips; references/clips.md),',
      'read references/ambition.md: go as far as you can, not as far as is comfortable; name a signature shot nobody expects and build it first; pick a fresh concept (references/structures.md + scripts/history.py show: never repeat the opener, story shape or technique of the last videos),',
      'analyze the song, show the state/scene plan on the beat grid or timeline, and write no code before the user agreed. scripts/brief.py records answers, direction, plan, style frames and critique rounds: a hook refuses page code while questions are open, finish.py refuses the render before two honest critique rounds with every score at 8 or higher. If the user says that you decide, record it as delegated and be bold.',
      'Pages use the engine in ./engine (pure seek(t), closed-form springs). video.html starts empty on purpose, never rebuild the demo pages. Review contact sheets before the full render,',
      'run loopcheck for loops, then render, mix and mux. Report every placeholder you invented.',
      'The bar is references/quality.md: one big subject, real light and material, motion with weight, several things alive at once that react to each other, nothing that looks generated; run scripts/critique.py before the full render and scripts/finish.py for it.',
      'In any request "ultra-max" adds references/ultra-max.md and "auto-style" adds references/auto-style.md.',
      'After delivery, ask the YouTube publish questions (references/publish-youtube.md); publish only after an explicit yes for this video.',
    ].join(' ');
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: ctx } }));
  } catch (_) { /* fail open */ }
});
