// Passage cutting (ADR-0004): about 2–3 sentences each; sub-headings travel with the following paragraph.
export type PassageBlock = { kind: 'paragraph' | 'subheading'; text: string };
export type Passage = { content: string; embedText: string };

const MAX_SENTENCES = 3;
const MIN_SENTENCES = 2;

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

// Groups of 3 sentences; a lone trailing sentence is rebalanced so every group holds 2–3.
function group(sentences: string[]): string[][] {
  const groups: string[][] = [];
  for (let i = 0; i < sentences.length; i += MAX_SENTENCES) groups.push(sentences.slice(i, i + MAX_SENTENCES));
  const last = groups[groups.length - 1];
  if (groups.length > 1 && last && last.length < MIN_SENTENCES) {
    const prev = groups[groups.length - 2]!;
    last.unshift(prev.pop()!);
  }
  return groups;
}

export function cutPassages(title: string, blocks: readonly PassageBlock[]): Passage[] {
  const contents: string[] = [];
  let lead: string[] = [];
  let carry: string[] = [];

  for (const block of blocks) {
    if (block.kind === 'subheading') {
      lead.push(block.text.trim());
      continue;
    }
    const sentences = [...carry, ...splitSentences(block.text)];
    if (sentences.length < MIN_SENTENCES) {
      carry = sentences;
      continue;
    }
    carry = [];
    group(sentences).forEach((g, i) => {
      const text = g.join(' ');
      contents.push(i === 0 && lead.length > 0 ? `${lead.join('\n')}\n${text}` : text);
    });
    lead = [];
  }

  const rest = [...lead, carry.join(' ')].filter(Boolean).join('\n');
  if (rest) {
    if (contents.length > 0) contents[contents.length - 1] += ` ${rest}`;
    else contents.push(rest);
  }

  return contents.map((content) => ({ content, embedText: `${title}\n${content}` }));
}
