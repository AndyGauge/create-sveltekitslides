#!/usr/bin/env node
// create-sveltekitslides — walk the user through a project setup AND a
// presenter interview, then scaffold a SvelteKit slide deck along with a
// PROMPT.md that an LLM can read to finish drafting the outline.

import prompts from 'prompts';
import path from 'node:path';
import fs from 'node:fs';
import { scaffold } from './scaffold.js';
import { interview } from './interview.js';

const c = {
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`
};

const PALETTES = {
  parchment: { bg: '#ece8df', ink: '#14110d', accent: '#7a1e26', label: 'parchment + wine' },
  midnight:  { bg: '#0f1218', ink: '#f1ede1', accent: '#e7a83a', label: 'midnight + amber' },
  cream:     { bg: '#f4f1ea', ink: '#1a2018', accent: '#3b6b3b', label: 'cream + forest' },
  paper:     { bg: '#f7f5f0', ink: '#101010', accent: '#1f4ed8', label: 'paper + cobalt' },
  bone:      { bg: '#ebe6dc', ink: '#1c1614', accent: '#a23217', label: 'bone + rust' }
};

function onCancel() {
  console.log(c.dim('\n  cancelled.'));
  process.exit(0);
}

async function main() {
  const argv = process.argv.slice(2);
  const dirArg = argv.find((a) => !a.startsWith('--'));

  console.log();
  console.log(c.bold('  create-sveltekitslides'));
  console.log(c.dim('  Slides on top, rehearsal notes a scroll away.'));
  console.log();

  // ── Phase 1: project setup ──────────────────────────────────────────────
  const setup = await prompts(
    [
      {
        type: dirArg ? null : 'text',
        name: 'dir',
        message: 'Directory',
        initial: 'my-talk',
        validate: (v) => (v && v.trim() ? true : 'Required')
      },
      { type: 'text', name: 'title', message: 'Talk title', initial: 'Untitled Talk' },
      { type: 'text', name: 'kicker', message: 'Subtitle / kicker (optional)', initial: '' },
      { type: 'text', name: 'author', message: 'Speaker', initial: '' },
      { type: 'text', name: 'venue', message: 'Venue (e.g. RailsConf 2026 — optional)', initial: '' },
      {
        type: 'text',
        name: 'githubRepo',
        message: 'GitHub repo (user/name, for Pages — leave blank to skip)',
        initial: ''
      },
      {
        type: 'select',
        name: 'palette',
        message: 'Palette',
        choices: Object.entries(PALETTES).map(([value, p]) => ({
          title: p.label,
          value
        })),
        initial: 0
      },
      {
        type: 'toggle',
        name: 'partykit',
        message: 'Phone ↔ laptop sync via PartyKit?',
        initial: false,
        active: 'yes',
        inactive: 'no'
      }
    ],
    { onCancel }
  );

  console.log();
  console.log(c.bold('  Now the talk itself.'));
  console.log(c.dim('  Answer plainly — these answers go into PROMPT.md so an LLM'));
  console.log(c.dim('  can read your context and finish drafting outline.js.'));
  console.log();

  // ── Phase 2: presenter interview ────────────────────────────────────────
  const talk = await interview({ onCancel });

  // ── validate destination ────────────────────────────────────────────────
  const dir = dirArg || setup.dir;
  const dest = path.resolve(process.cwd(), dir);
  if (fs.existsSync(dest) && fs.readdirSync(dest).length > 0) {
    console.error(c.red('✖ ') + `${dir} exists and is not empty`);
    process.exit(1);
  }

  // ── scaffold ────────────────────────────────────────────────────────────
  const palette = PALETTES[setup.palette] || PALETTES.parchment;

  scaffold({
    dest,
    dir,
    title: setup.title || 'Untitled Talk',
    kicker: setup.kicker || '',
    author: setup.author || '',
    venue: setup.venue || '',
    githubRepo: setup.githubRepo || '',
    palette,
    paletteName: setup.palette || 'parchment',
    partykit: !!setup.partykit,
    talk
  });

  console.log();
  console.log(c.green('  ✔ ') + `scaffolded into ${c.bold(dir)}`);
  console.log();
  console.log('  Next:');
  console.log(c.cyan(`    cd ${dir}`));
  console.log(c.cyan('    npm install'));
  console.log(c.cyan('    npm run dev'));
  console.log();
  console.log(c.dim('  PROMPT.md has your interview answers. Open the project in'));
  console.log(c.dim('  Claude Code or Cursor and ask it to fill in src/lib/outline.js.'));
  console.log();
  if (setup.partykit) {
    console.log(c.dim('  PartyKit: `npm run party:deploy` to publish the sync room,'));
    console.log(c.dim('  then set VITE_PARTYKIT_HOST in .env.local.'));
    console.log();
  }
  console.log(c.dim('  qrgen (static SVG QR codes for handouts / posters):'));
  console.log(c.cyan('    npm run qr -- "https://your-talk.example" > static/qr.svg'));
  console.log();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
