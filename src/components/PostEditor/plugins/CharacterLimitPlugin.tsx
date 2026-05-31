import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot } from 'lexical';
import { mergeRegister } from '@lexical/utils';

interface CharacterLimitPluginProps {
  maxChars: number;
  onCountChange: (count: number) => void;
}

export function CharacterLimitPlugin({
  maxChars,
  onCountChange,
}: CharacterLimitPluginProps): null {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return mergeRegister(
      editor.registerUpdateListener(({ editorState }) => {
        editorState.read(() => {
          const text = $getRoot().getTextContent();
          onCountChange(text.length);
        });
      }),
    );
  }, [editor, maxChars, onCountChange]);

  return null;
}
