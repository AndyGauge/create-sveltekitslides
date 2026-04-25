// The presenter interview. Answers are stuffed into PROMPT.md so an LLM
// (Claude Code, Cursor, etc.) has the full context of the talk when it
// drafts the slide outline.
//
// Keep prompts short and concrete — open-ended questions get long answers
// that *also* get stuffed into the LLM context, so length costs the user
// nothing and helps the model.

import prompts from 'prompts';

export async function interview({ onCancel }) {
  const a = await prompts(
    [
      {
        type: 'number',
        name: 'minutes',
        message: 'How many minutes is the talk?',
        initial: 30,
        min: 5,
        max: 240
      },
      {
        type: 'text',
        name: 'audience',
        message: 'Who is in the room? (one line)',
        initial: ''
      },
      {
        type: 'text',
        name: 'topic',
        message: 'What is the talk about, in one sentence?',
        initial: ''
      },
      {
        type: 'text',
        name: 'claim',
        message: 'What is the central claim — the line you want quoted?',
        initial: ''
      },
      {
        type: 'text',
        name: 'takeaway',
        message: 'What single thing should they remember a week later?',
        initial: ''
      },
      {
        type: 'list',
        name: 'sectionLabels',
        message: 'Section labels, comma-separated (default: Setup, Demo, Internals, Future, Close)',
        initial: 'Setup, Demo, Internals, Future, Close',
        separator: ','
      },
      {
        type: 'text',
        name: 'sectionBudgets',
        message: 'Section minutes — comma-separated, in same order (blank = even split)',
        initial: ''
      },
      {
        type: 'text',
        name: 'demos',
        message: 'Demos planned? Live, recorded, both, none — name them',
        initial: ''
      },
      {
        type: 'text',
        name: 'risks',
        message: 'What could go wrong, and what is your fallback?',
        initial: ''
      },
      {
        type: 'text',
        name: 'qa',
        message: 'Three questions you want to be ready for in Q&A',
        initial: ''
      },
      {
        type: 'text',
        name: 'voice',
        message: 'How should the slide copy *sound*? (terse / lyrical / academic / playful / …)',
        initial: 'terse, declarative, no marketing voice'
      }
    ],
    { onCancel }
  );

  // Normalize section labels + budgets.
  const labels = (a.sectionLabels || [])
    .map((s) => String(s).trim())
    .filter(Boolean);

  const rawBudgets = String(a.sectionBudgets || '').trim();
  let budgets;
  if (rawBudgets) {
    budgets = rawBudgets
      .split(',')
      .map((s) => parseFloat(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
  }
  if (!budgets || budgets.length !== labels.length) {
    const each = +(a.minutes / labels.length).toFixed(2);
    budgets = labels.map(() => each);
  }

  const sections = labels.map((label, i) => ({
    id: slugifySectionId(label, i),
    label,
    budget: budgets[i]
  }));

  return {
    minutes: a.minutes,
    audience: a.audience || '',
    topic: a.topic || '',
    claim: a.claim || '',
    takeaway: a.takeaway || '',
    demos: a.demos || '',
    risks: a.risks || '',
    qa: a.qa || '',
    voice: a.voice || '',
    sections
  };
}

function slugifySectionId(label, i) {
  const s = String(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || `section-${i + 1}`;
}
