import { useCallback, useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_CRITICAL,
  FORMAT_TEXT_COMMAND,
  SELECTION_CHANGE_COMMAND,
} from 'lexical';
import { mergeRegister } from '@lexical/utils';

interface ToolbarState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

function BoldIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
      <path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z" />
    </svg>
  );
}

function ItalicIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <line x1="19" y1="4" x2="10" y2="4" />
      <line x1="14" y1="20" x2="5" y2="20" />
      <line x1="15" y1="4" x2="9" y2="20" />
    </svg>
  );
}

function UnderlineIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M6 3v7a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3" />
      <line x1="4" y1="21" x2="20" y2="21" />
    </svg>
  );
}

export function PostEditorToolbar() {
  const [editor] = useLexicalComposerContext();
  const [state, setState] = useState<ToolbarState>({
    bold: false,
    italic: false,
    underline: false,
  });

  const syncToolbar = useCallback(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) return;
    setState({
      bold: selection.hasFormat('bold'),
      italic: selection.hasFormat('italic'),
      underline: selection.hasFormat('underline'),
    });
  }, []);

  useEffect(() => {
    return mergeRegister(
      editor.registerCommand(
        SELECTION_CHANGE_COMMAND,
        () => {
          syncToolbar();
          return false;
        },
        COMMAND_PRIORITY_CRITICAL,
      ),
      editor.registerUpdateListener(({ editorState }) => {
        editorState.read(syncToolbar);
      }),
    );
  }, [editor, syncToolbar]);

  const toggle = (format: 'bold' | 'italic' | 'underline') => {
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, format);
  };

  return (
    <div className="pe-toolbar" role="toolbar" aria-label="Text formatting">
      <button
        type="button"
        className={`pe-toolbar-btn${state.bold ? ' pe-toolbar-btn--active' : ''}`}
        onClick={() => toggle('bold')}
        aria-pressed={state.bold}
        aria-label="Bold"
        title="Bold (Ctrl+B)"
      >
        <BoldIcon />
      </button>
      <button
        type="button"
        className={`pe-toolbar-btn${state.italic ? ' pe-toolbar-btn--active' : ''}`}
        onClick={() => toggle('italic')}
        aria-pressed={state.italic}
        aria-label="Italic"
        title="Italic (Ctrl+I)"
      >
        <ItalicIcon />
      </button>
      <button
        type="button"
        className={`pe-toolbar-btn${state.underline ? ' pe-toolbar-btn--active' : ''}`}
        onClick={() => toggle('underline')}
        aria-pressed={state.underline}
        aria-label="Underline"
        title="Underline (Ctrl+U)"
      >
        <UnderlineIcon />
      </button>
    </div>
  );
}
