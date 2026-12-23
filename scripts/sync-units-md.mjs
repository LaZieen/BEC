import fs from 'node:fs';
import path from 'node:path';

const unitsDir = path.resolve('data/units');
const mdDir = path.resolve('data/units_md');
fs.mkdirSync(mdDir, { recursive: true });

const files = fs
  .readdirSync(unitsDir)
  .filter((f) => /^unit-\d+\.json$/i.test(f))
  .sort();

for (const file of files) {
  const raw = JSON.parse(fs.readFileSync(path.join(unitsDir, file), 'utf8'));
  const pad = String(raw.unit).padStart(2, '0');
  const lines = [];

  lines.push(`## Unit ${raw.unit}: ${raw.title}`);
  const pdfNote = Array.isArray(raw.pdfPages) && raw.pdfPages.length >= 2
    ? ` (PDF pp. ${raw.pdfPages[0]}–${raw.pdfPages[1]})`
    : '';
  lines.push(
    `> **Category:** ${raw.category} · **Book Pages:** pp. ${raw.bookTheoryPage}–${raw.bookExercisePage}${pdfNote}`
  );
  lines.push('');
  lines.push('### Part 1: Theory & Reading');
  lines.push('');

  for (const sec of raw.sections ?? []) {
    lines.push(`#### ${sec.letter}. ${sec.title}`);
    lines.push('');
    for (const para of sec.paragraphs ?? []) {
      lines.push(para.trim());
      lines.push('');
    }
  }

  if (Array.isArray(raw.footnotes) && raw.footnotes.length > 0) {
    lines.push('**Footnotes:**');
    for (const fn of raw.footnotes) {
      lines.push(`- ${fn}`);
    }
    lines.push('');
  }

  lines.push('### Part 2: Key Vocabulary');
  lines.push('');
  lines.push('| ID | Term | Sec | In Index | Inline Definition | Context |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const v of raw.vocabulary ?? []) {
    const def = (v.definition || '—').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
    const ctx = (v.context || '—').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
    lines.push(
      `| \`${v.id}\` | **${v.term}** | ${v.section || 'A'} | ${v.inIndex ? 'Yes' : 'No'} | ${def} | ${ctx} |`
    );
  }
  lines.push('');

  lines.push('### Part 3: Exercises & Answer Key');
  lines.push('');
  if (Array.isArray(raw.curatedExercises) && raw.curatedExercises.length > 0) {
    for (const ex of raw.curatedExercises) {
      lines.push(`#### Exercise ${ex.exerciseRef}`);
      lines.push('');
      lines.push(ex.instruction);
      lines.push('');
      if (ex.contextPassage) {
        lines.push(ex.contextPassage);
        lines.push('');
      }
      for (const q of ex.questions ?? []) {
        if (q.kind === 'table_fill' && Array.isArray(q.tableHeaders) && Array.isArray(q.tableRows)) {
          lines.push(`| ${q.tableHeaders.join(' | ')} |`);
          lines.push(`| ${q.tableHeaders.map(() => '---').join(' | ')} |`);
          for (const r of q.tableRows) {
            lines.push(`| ${r.join(' | ')} |`);
          }
          lines.push('');
        } else if (q.kind === 'pair_match' && Array.isArray(q.matchPairs)) {
          lines.push(`- Left: ${q.matchPairs.map((p) => p.left).join(' · ')}`);
          lines.push(`- Right: ${q.matchPairs.map((p) => p.right).join(' · ')}`);
          lines.push('');
        } else if (q.kind === 'ordering' && Array.isArray(q.correctOrder)) {
          lines.push(`**${q.numberLabel}.** ${q.prompt}`);
          q.correctOrder.forEach((item, idx) => {
            lines.push(`  - (${idx + 1}) ${item}`);
          });
          lines.push('');
        } else {
          lines.push(`${q.numberLabel}. ${q.prompt}`);
          if (Array.isArray(q.choices) && q.choices.length > 0 && !ex.sharedChoices) {
            for (const c of q.choices) {
              lines.push(`   - ${c.label}`);
            }
          }
          lines.push('');
        }
      }
      if (Array.isArray(ex.sharedChoices) && ex.sharedChoices.length > 0) {
        lines.push('**Options:**');
        for (const c of ex.sharedChoices) {
          lines.push(`- ${c.label}`);
        }
        lines.push('');
      }
      lines.push(`**Answer Key (${ex.exerciseRef}):**`);
      for (const q of ex.questions ?? []) {
        const ans =
          q.displayAnswer ||
          (Array.isArray(q.slots) && q.slots.length > 0 ? q.slots.join(', ') : '') ||
          q.correctChoice ||
          (Array.isArray(q.matchPairs) ? q.matchPairs.map((p) => `${p.left} ${p.right}`).join('; ') : '') ||
          (Array.isArray(q.correctOrder) ? q.correctOrder.join(' → ') : '');
        lines.push(`- ${q.numberLabel}: ${ans}`);
      }
      lines.push('');
    }
  } else {
    for (const ex of raw.exercises ?? []) {
      lines.push(`#### Exercise ${ex.exerciseRef}`);
      lines.push('');
      for (const l of ex.lines ?? []) {
        lines.push(l);
        lines.push('');
      }
      lines.push(`**Answer Key (${ex.exerciseRef}):**`);
      for (const a of ex.answerKey ?? []) {
        lines.push(`- ${a}`);
      }
      lines.push('');
    }
  }

  if (
    (Array.isArray(raw.overToYou) && raw.overToYou.length > 0) ||
    (Array.isArray(raw.overToYouSampleAnswer) && raw.overToYouSampleAnswer.length > 0)
  ) {
    lines.push('### Over to You');
    lines.push('');
    if (Array.isArray(raw.overToYou) && raw.overToYou.length > 0) {
      lines.push(raw.overToYou.join(' '));
      lines.push('');
    }
    if (Array.isArray(raw.overToYouSampleAnswer) && raw.overToYouSampleAnswer.length > 0) {
      lines.push('**Sample Answer:**');
      lines.push(
        raw.overToYouSampleAnswer
          .filter((l) => !/^over to you\s*\(sample answer\)/i.test(l.trim()))
          .join(' ')
      );
      lines.push('');
    }
  }

  fs.writeFileSync(path.join(mdDir, `unit-${pad}.md`), lines.join('\n'), 'utf8');
}

console.log(`Synced ${files.length} markdown files in data/units_md/.`);
