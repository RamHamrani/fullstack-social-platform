import { useCallback, useEffect, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getRoot,
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_CRITICAL,
  FORMAT_TEXT_COMMAND,
  SELECTION_CHANGE_COMMAND,
} from 'lexical';
import { $isLinkNode, TOGGLE_LINK_COMMAND } from '@lexical/link';
import { mergeRegister } from '@lexical/utils';
import { spellcheck } from '../../api/api';
import { applyCorrections } from './spelling';

interface ToolbarState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  link: boolean;
}

/** Accepts http(s) URLs, adding https:// when the scheme is missing. Returns null otherwise. */
export function normalizeLinkUrl(input: string | null): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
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

function LinkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function SpellcheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 15l4-11 4 11" />
      <path d="M5.5 11h5" />
      <path d="M13 17l3 3 6-7" />
    </svg>
  );
}

export function PostEditorToolbar() {
  const [editor] = useLexicalComposerContext();
  const [spellStatus, setSpellStatus] = useState('');
  const [state, setState] = useState<ToolbarState>({
    bold: false,
    italic: false,
    underline: false,
    link: false,
  });

  const syncToolbar = useCallback(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) return;
    const node = selection.anchor.getNode();
    setState({
      bold: selection.hasFormat('bold'),
      italic: selection.hasFormat('italic'),
      underline: selection.hasFormat('underline'),
      link: $isLinkNode(node) || $isLinkNode(node.getParent()),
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

  const fixSpelling = async () => {
    const text = editor.getEditorState().read(() => $getRoot().getTextContent());
    if (!text.trim()) return;

    setSpellStatus('Checking spelling…');
    try {
      const { corrections } = await spellcheck(text);
      const fixed = applyCorrections(editor, corrections);
      setSpellStatus(fixed ? `Fixed ${fixed} word${fixed === 1 ? '' : 's'}` : 'No spelling mistakes found');
    } catch {
      setSpellStatus('Spell check is unavailable right now');
    }
  };

  const toggleLink = () => {
    if (state.link) {
      editor.dispatchCommand(TOGGLE_LINK_COMMAND, null);
      return;
    }
    const url = normalizeLinkUrl(window.prompt('Link URL (http or https):'));
    if (url) {
      editor.dispatchCommand(TOGGLE_LINK_COMMAND, { url, target: '_blank', rel: 'noopener noreferrer' });
    }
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
      <button
        type="button"
        className={`pe-toolbar-btn${state.link ? ' pe-toolbar-btn--active' : ''}`}
        onClick={toggleLink}
        aria-pressed={state.link}
        aria-label={state.link ? 'Remove link' : 'Insert link'}
        title={state.link ? 'Remove link' : 'Insert link (select text first)'}
      >
        <LinkIcon />
      </button>
      <button
        type="button"
        className="pe-toolbar-btn"
        onClick={fixSpelling}
        aria-label="Fix spelling"
        title="Fix spelling"
      >
        <SpellcheckIcon />
      </button>
      <span className="pe-toolbar-status" role="status" aria-live="polite">
        {spellStatus}
      </span>
    </div>
  );
}
