// Scaffold a slide-deck project from templates + interview answers.
//
// Layout:
//   templates/base/        — always copied
//   templates/partykit/    — copied if user opted in to phone↔laptop sync
//   qrgen/                 — Rust crate copied to project for static SVG QRs
//
// In addition to copying, we *generate* three files from the interview:
//   src/lib/outline.js     — stubs for each section divider + 1 content slide
//   PROMPT.md              — verbatim interview answers, formatted for an LLM
//   .env.local.example     — env vars for partykit / public URL

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const TEMPLATES = path.resolve(ROOT, 'templates');
const QRGEN_SRC = path.resolve(ROOT, 'qrgen');

function slug(s) {
  return String(s)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function substitute(text, ctx) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (key in ctx) return String(ctx[key]);
    return `{{${key}}}`;
  });
}

// Skip token substitution on files where {{...}} would be a Svelte/Handlebars-
// style template that isn't ours. None right now, but provides a hook.
const SKIP_SUBST = new Set([]);

function copyTree(srcDir, destRoot, ctx) {
  if (!fs.existsSync(srcDir)) return;
  const stack = [''];
  while (stack.length) {
    const rel = stack.pop();
    const abs = path.join(srcDir, rel);
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(abs);
      for (const name of entries) stack.push(path.join(rel, name));
    } else {
      const destRel = rel.replace(/__dot__/g, '.');
      const dest = path.join(destRoot, substitute(destRel, ctx));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const body = fs.readFileSync(abs, 'utf8');
      fs.writeFileSync(
        dest,
        SKIP_SUBST.has(rel) ? body : substitute(body, ctx)
      );
    }
  }
}

function copyDirRaw(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const name of fs.readdirSync(srcDir)) {
    const s = path.join(srcDir, name);
    const d = path.join(destDir, name);
    const stat = fs.statSync(s);
    if (stat.isDirectory()) {
      // Skip the cargo build output, if present.
      if (name === 'target' || name === 'node_modules') continue;
      copyDirRaw(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

export function scaffold(answers) {
  const {
    dest, dir, title, kicker, author, venue, githubRepo,
    palette, paletteName, partykit, talk
  } = answers;

  const projectSlug = slug(title || dir);
  const partykitRoom = projectSlug;

  const ctx = {
    dir,
    slug: projectSlug,
    title,
    titleEscaped: String(title).replace(/"/g, '\\"'),
    kicker,
    author,
    authorEscaped: String(author).replace(/"/g, '\\"'),
    venue,
    githubRepo,
    bg: palette.bg,
    ink: palette.ink,
    accent: palette.accent,
    paletteName,
    partykit: partykit ? 'true' : 'false',
    partykitRoom,
    talkMinutes: talk.minutes,
    year: new Date().getFullYear(),
    // partysocket dependency line gets injected/elided in package.json.
    partySocketDep: partykit ? '\n    "partysocket": "^1.0.3",' : '',
    partyKitDevDep: partykit ? '\n    "partykit": "^0.0.113",' : '',
    partyScripts: partykit
      ? ',\n    "party:dev": "partykit dev",\n    "party:deploy": "partykit deploy"'
      : ''
  };

  fs.mkdirSync(dest, { recursive: true });
  copyTree(path.join(TEMPLATES, 'base'), dest, ctx);
  if (partykit) copyTree(path.join(TEMPLATES, 'partykit'), dest, ctx);

  // ── Generated files driven by the interview ──────────────────────────────
  fs.writeFileSync(path.join(dest, 'src/lib/outline.js'), renderOutline(talk));
  fs.writeFileSync(path.join(dest, 'PROMPT.md'), renderPrompt({
    title, author, venue, kicker, talk
  }));
  fs.writeFileSync(path.join(dest, 'CLAUDE.md'), renderClaudeMd());
  fs.writeFileSync(
    path.join(dest, '.env.local.example'),
    renderEnvExample({ partykit, projectSlug })
  );

  // ── Bundle the qrgen Rust crate with the project ─────────────────────────
  copyDirRaw(path.join(QRGEN_SRC, 'crate'), path.join(dest, 'qrgen', 'crate'));
  copyDirRaw(path.join(QRGEN_SRC, 'bin'), path.join(dest, 'qrgen', 'bin'));
  fs.writeFileSync(
    path.join(dest, 'qrgen', 'README.md'),
    renderQrgenReadme()
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// outline.js: one divider + one placeholder content slide per section, with
// duration budgets pre-allocated. Real content is filled in by an LLM reading
// PROMPT.md (or by the speaker, by hand).

function renderOutline(talk) {
  const sectionsLit = JSON.stringify(
    talk.sections.map((s) => ({ id: s.id, label: s.label })),
    null, 2
  );

  // Budget: the divider eats 0.5 min; the body eats the remainder.
  const raw = [];
  for (const s of talk.sections) {
    raw.push({
      kind: 'divider',
      section: s.id,
      title: s.label,
      gist: '',
      duration: 0.5,
      notes: `Open ${s.label}. Set the beat in one breath, do not linger.`
    });
    const bodyMinutes = Math.max(0.5, +(s.budget - 0.5).toFixed(2));
    raw.push({
      kind: 'content',
      section: s.id,
      title: `${s.label} — placeholder`,
      gist: 'Replace with the slide gist (one line).',
      points: [
        'Replace this list with three or four points',
        'Each one short — fragments, not sentences',
        'See PROMPT.md for the talk\'s context'
      ],
      duration: bodyMinutes,
      notes: `Rehearsal notes for ${s.label}. These do not project — they sit below the fold.`
    });
  }

  // A close card with no time budget, for Q&A.
  raw.push({
    kind: 'close',
    section: talk.sections[talk.sections.length - 1]?.id || 'close',
    title: 'Thank you',
    gist: 'Replace with your contact + a link.',
    points: ['github.com/you/repo', '@yourhandle'],
    duration: 0,
    notes: 'Leave this slide up during Q&A. The QR stays live and links are visible.'
  });

  // Pretty-printed JS literal — keep it human-editable.
  const rawLit = jsLiteral(raw, 1);

  return `// ${escapeJsComment(talk.topic || 'Slide deck')}
//
// ${escapeJsComment('Talk length: ' + talk.minutes + ' min · ' + talk.sections.length + ' sections')}
//
// Each card has:
//   - num            two-digit slide id (assigned automatically below)
//   - section        id from the \`sections\` list below
//   - kind           'divider' | 'content' | 'code' | 'close'
//   - title          slide headline
//   - gist           one line under the title (optional)
//   - code           { lang, body } for code slides (optional)
//   - points         array of short bullets (optional)
//   - video          { provider, id, caption } (optional)
//   - duration       minutes budgeted to this card
//   - notes          rehearsal markdown — appears BELOW the fold, not projected
//
// Edit freely. Slide numbers reflow automatically by array order.

export const sections = ${sectionsLit};

const raw = ${rawLit};

let cumulative = 0;
export const flat = raw.map((s, i) => {
  const targetStart = cumulative;
  cumulative += s.duration;
  const num = String(i + 1).padStart(2, '0');
  return { ...s, num, orderIndex: i, targetStart, targetEnd: cumulative };
});

export const TALK_MINUTES = ${talk.minutes};

export function sectionOf(id) {
  return sections.find((s) => s.id === id);
}

export function next(num) {
  const i = flat.findIndex((s) => s.num === num);
  return i >= 0 && i < flat.length - 1 ? flat[i + 1] : null;
}

export function prev(num) {
  const i = flat.findIndex((s) => s.num === num);
  return i > 0 ? flat[i - 1] : null;
}
`;
}

function escapeJsComment(s) {
  return String(s).replace(/\*\//g, '*\\/').replace(/\n/g, ' ');
}

// Minimal JS literal printer — JSON for objects, but unquoted keys and
// proper handling of multiline strings would be nicer. JSON.stringify is
// good enough since we'll never feed it odd values.
function jsLiteral(value, indent = 0) {
  return JSON.stringify(value, null, 2)
    .split('\n')
    .map((l, i) => (i === 0 ? l : '  '.repeat(indent) + l))
    .join('\n');
}

// ─────────────────────────────────────────────────────────────────────────────
// PROMPT.md — the LLM context document. Verbatim interview answers, plus
// instructions about the file layout so the model knows where to write.

function renderPrompt({ title, author, venue, kicker, talk }) {
  const sectionLines = talk.sections
    .map((s) => `- **${s.label}** — ${s.budget} min (id \`${s.id}\`)`)
    .join('\n');

  return `# Prompt — ${title}

You're drafting a slide deck. The project was scaffolded from
\`create-sveltekitslides\`; everything you need to know about the talk
is below. Your job is to fill in **\`src/lib/outline.js\`** with real
slide content. Don't change file layout or chrome — only \`outline.js\`,
unless I explicitly ask for more.

## The talk

- **Title:** ${title}${kicker ? `\n- **Kicker:** ${kicker}` : ''}
- **Speaker:** ${author || '(not given)'}
- **Venue:** ${venue || '(not given)'}
- **Length:** ${talk.minutes} minutes
- **Audience:** ${talk.audience || '(not given)'}

## What it's about

${talk.topic || '(not given)'}

## Central claim

> ${talk.claim || '(not given)'}

## Single takeaway

${talk.takeaway || '(not given)'}

## Sections

${sectionLines}

## Demos

${talk.demos || '(none planned)'}

## Risks and fallback

${talk.risks || '(not given)'}

## Q&A — questions to be ready for

${talk.qa || '(not given)'}

## Voice

${talk.voice || 'terse, declarative, no marketing voice'}

---

## How outline.js works

\`outline.js\` exports a \`raw\` array of slide objects. Each one has:

- \`section\` — id from \`sections\` (already populated for you)
- \`kind\` — \`'divider' | 'content' | 'code' | 'close'\`
- \`title\` — the slide headline (one short line, projects huge)
- \`gist\` — one line under the title; supports inline markdown (\`**bold**\`, \`*em*\`, \`\`code\`\`)
- \`points\` — array of bullets; each bullet supports the same inline markdown
- \`code\` — \`{ lang: 'ruby', body: '…' }\` for code slides
- \`video\` — \`{ provider: 'youtube', id: '…', caption: '…' }\` (optional)
- \`attribution\`, \`wordmarks\` — optional flourishes (see the cfp/slides reference)
- \`duration\` — minutes budgeted to this slide. The cumulative sum is the talk length.
- \`notes\` — rehearsal markdown, multi-paragraph. **This is not projected.**
  It sits below the fold for the speaker to scroll through during practice
  or to share with someone reading the deck offline. Use it for the actual
  paragraph the speaker will say. Be expansive here — it costs nothing.

Slides come out as \`/01\`, \`/02\`, … in the URL — numbers are assigned by
array order, you don't write them.

## What "good" looks like

- Each \`title\` is one short, declarative line. Project at 5rem+. No filler.
- Each \`gist\` is one sentence that earns the slide.
- 3–5 points per content slide. Fragments, not sentences. Inline \`**bold**\`
  and \`\`code\`\` welcome.
- \`notes\` is where the *real* writing happens — what the speaker plans to
  *say*. Multiple paragraphs. Treat it like the script.
- Section dividers are short — a label, a one-line gist, no points.
- The close card is for contact info + links, projected during Q&A.

## What to avoid

- Putting whole sentences on the slide. The speaker *says* the sentences.
- Bullet bloat — six points on a slide is a wall. Cut to four.
- Decorative scare quotes around your own phrasing.
- Making notes redundant with bullets — notes should be the prose version.
- Drift from the central claim. Every slide should serve it.

When you've filled it in, the speaker can run \`npm run dev\`, hit the talk
timer, and rehearse straight from the browser.
`;
}

// ─────────────────────────────────────────────────────────────────────────────
// CLAUDE.md — short, project-local guidance for the LLM. PROMPT.md is the
// talk context; CLAUDE.md is "how this codebase works."

function renderClaudeMd() {
  return `# Working in this project

This is a SvelteKit slide deck scaffolded by \`create-sveltekitslides\`.

## Where things live

- \`src/lib/outline.js\` — **the deck content.** Edit this; the slide
  numbers and timing reflow automatically.
- \`src/routes/[slug]/+page.svelte\` — per-slide renderer (above-fold
  slide + below-fold notes). Edit if you need a new card kind.
- \`src/routes/+page.svelte\` — cover.
- \`src/routes/presenter/+page.svelte\` — presenter view (current + next
  slide + notes + timer in one window).
- \`src/lib/QrCode.svelte\` — runtime QR. Encodes \`window.location.origin\`.
- \`src/lib/PaceBar.svelte\` — the talk-timeline at the bottom of each slide.
- \`PROMPT.md\` — the talk's context (audience, claim, sections). Read
  this before drafting outline content.

## When the user asks you to write the deck

Read \`PROMPT.md\` end to end. Then edit \`src/lib/outline.js\`. Don't
touch chrome, gestures, or QR rendering unless asked.

## Conventions

- One short, declarative \`title\` per slide.
- 3–5 \`points\` max — fragments, not sentences.
- The \`notes\` field is the *prose* the speaker will deliver. Be
  expansive there; it doesn't project.
- Inline markdown in \`gist\` and \`points\`: \`**bold**\`, \`*em*\`, \`\`code\`\`.
- Block markdown in \`notes\`: paragraphs (blank-line separated) and
  \`-\` bullets are supported.

## Don't

- Don't add a build step or change adapter-static.
- Don't add a heavy CSS framework. The deck is hand-rolled CSS on purpose.
- Don't put the speaker's prose on the projected slide. It belongs in \`notes\`.
`;
}

// ─────────────────────────────────────────────────────────────────────────────

function renderEnvExample({ partykit, projectSlug }) {
  const lines = [
    '# Public URL — used by the QR code. If unset, the QR encodes whatever',
    '# `window.location.origin` is at runtime (which is fine for localhost +',
    '# most deployments).',
    '# VITE_PUBLIC_URL=https://your-talk.example',
    ''
  ];
  if (partykit) {
    lines.push(
      '# PartyKit host — set after `npm run party:deploy` prints it. If unset,',
      '# the site still works; just no cross-device sync.',
      `# VITE_PARTYKIT_HOST=${projectSlug}-sync.your-user.partykit.dev`,
      ''
    );
  }
  return lines.join('\n');
}

function renderQrgenReadme() {
  return `# qrgen (bundled)

Rust binary that produces SVG QR codes. Vendored into this project so you
don't depend on a global install.

## Build it once

\`\`\`sh
cargo build --release --manifest-path qrgen/crate/Cargo.toml
\`\`\`

Or use the \`npm run qr\` shortcut, which builds on first use.

## Use it

\`\`\`sh
npm run qr -- "https://your-talk.example" > static/qr.svg
\`\`\`

Flags (after \`--\`):

- \`--dark=#hex\` — foreground (default tuned to the deck palette)
- \`--light=#hex\` — background (default tuned to the deck palette)
- \`--size=<px>\` — minimum size in px (default 256)
- \`--ec=L|M|Q|H\` — error correction (default M; use H if printing small)

## When to use this vs the runtime QR

The runtime \`<QrCode />\` component renders QR on every slide using the
\`qrcode\` npm package. That's good for the live deck.

Use \`qrgen\` when you want a *static* SVG to:

- bake into a poster or handout
- inline into a Markdown blog post
- ship in \`static/\` so the QR is identical across deploys

You'll typically run it once before the talk and forget about it.
`;
}
