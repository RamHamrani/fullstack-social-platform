import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $generateNodesFromDOM } from '@lexical/html';
import { $getRoot, $insertNodes } from 'lexical';

export interface EditorDraft {
  html: string;
}

/** Replaces the editor content whenever a new draft object is passed (e.g. a suggested post). */
export function LoadHtmlPlugin({ draft }: { draft?: EditorDraft | null }): null {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    if (!draft) return;
    editor.update(() => {
      const dom = new DOMParser().parseFromString(draft.html, 'text/html');
      const nodes = $generateNodesFromDOM(editor, dom);
      const root = $getRoot();
      root.clear();
      root.select();
      $insertNodes(nodes);
    });
  }, [editor, draft]);

  return null;
}
