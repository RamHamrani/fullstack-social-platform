import { $getRoot, type LexicalEditor } from 'lexical';
import { $isHashtagNode } from '@lexical/hashtag';

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Replace misspelled words in every text node, keeping bold, italics, and links intact.
 * Hashtags are left alone. Returns how many words were replaced.
 */
export function applyCorrections(editor: LexicalEditor, corrections: Record<string, string>): number {
  const words = Object.keys(corrections);
  if (words.length === 0) return 0;

  const pattern = new RegExp(`\\b(${words.map(escapeRegExp).join('|')})\\b`, 'g');
  let fixed = 0;

  // discrete: apply synchronously so the count is final when this returns
  editor.update(
    () => {
      for (const node of $getRoot().getAllTextNodes()) {
        if ($isHashtagNode(node)) continue;
        const text = node.getTextContent();
        const next = text.replace(pattern, (word) => {
          fixed += 1;
          return corrections[word];
        });
        if (next !== text) node.setTextContent(next);
      }
    },
    { discrete: true },
  );

  return fixed;
}
