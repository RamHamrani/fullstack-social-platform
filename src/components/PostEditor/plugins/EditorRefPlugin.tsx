import { useEffect, type RefObject } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import type { LexicalEditor } from 'lexical';

interface EditorRefPluginProps {
  editorRef: RefObject<LexicalEditor | null>;
}

/**
 * Assigns the Lexical editor instance to a ref so that code living outside
 * LexicalComposer (e.g. a submit handler) can dispatch commands into it.
 */
export function EditorRefPlugin({ editorRef }: EditorRefPluginProps): null {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    editorRef.current = editor;
    return () => {
      editorRef.current = null;
    };
  }, [editor, editorRef]);

  return null;
}
