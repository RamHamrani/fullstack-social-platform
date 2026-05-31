import { useCallback, useRef, useState } from 'react';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { AutoLinkPlugin } from '@lexical/react/LexicalAutoLinkPlugin';
import { HashtagPlugin } from '@lexical/react/LexicalHashtagPlugin';
import { ClearEditorPlugin } from '@lexical/react/LexicalClearEditorPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { $getRoot, CLEAR_EDITOR_COMMAND, type EditorState, type LexicalEditor } from 'lexical';
import { lexicalConfig } from './lexicalConfig';
import { PostEditorToolbar } from './PostEditorToolbar';
import { CharacterLimitPlugin } from './plugins/CharacterLimitPlugin';
import { EditorRefPlugin } from './plugins/EditorRefPlugin';
import './PostEditor.css';

// ─── Constants ────────────────────────────────────────────────────────────────
const MAX_CHARS = 280;

// ─── AutoLinkPlugin matcher shape ─────────────────────────────────────────────
interface AutoLinkMatch {
  index: number;
  length: number;
  text: string;
  url: string;
  attributes?: Record<string, string>;
}

// ─── URL matcher (stateless regex, reset lastIndex each call) ─────────────────
const URL_RE =
  /((https?:\/\/(www\.)?)|(www\.))[-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_+.~#?&/=]*)/gi;

const matchers: Array<(text: string) => AutoLinkMatch | null> = [
  (text) => {
    URL_RE.lastIndex = 0;
    const match = URL_RE.exec(text);
    if (match === null) return null;
    const raw = match[0];
    return {
      index: match.index,
      length: raw.length,
      text: raw,
      url: raw.startsWith('http') ? raw : `https://${raw}`,
      attributes: { rel: 'noopener noreferrer', target: '_blank' },
    };
  },
];

// ─── Props ────────────────────────────────────────────────────────────────────
interface PostEditorProps {
  onSubmit: (content: string) => void;
  disabled?: boolean;
}

// ─── Component ────────────────────────────────────────────────────────────────
export function PostEditor({ onSubmit, disabled = false }: PostEditorProps) {
  const [charCount, setCharCount] = useState(0);
  const [content, setContent] = useState('');
  const editorRef = useRef<LexicalEditor | null>(null);

  const isOverLimit = charCount > MAX_CHARS;
  const isNearLimit = charCount >= Math.floor(MAX_CHARS * 0.9) && !isOverLimit;
  const remaining = MAX_CHARS - charCount;

  const handleChange = useCallback((editorState: EditorState) => {
    editorState.read(() => {
      setContent($getRoot().getTextContent());
    });
  }, []);

  const handleSubmit = () => {
    if (!content.trim() || isOverLimit || disabled) return;
    onSubmit(content);
    editorRef.current?.dispatchCommand(CLEAR_EDITOR_COMMAND, undefined);
  };

  const counterClass = [
    'pe-counter',
    isOverLimit && 'pe-counter--error',
    isNearLimit && 'pe-counter--warning',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="pe-wrapper">
      <LexicalComposer initialConfig={lexicalConfig}>
        <div className="pe-container">
          <PostEditorToolbar />

          <div className="pe-body">
            <RichTextPlugin
              contentEditable={
                <ContentEditable
                  className="pe-input"
                  aria-label="Post content"
                  aria-multiline="true"
                />
              }
              placeholder={
                <div className="pe-placeholder" aria-hidden="true">
                  What&apos;s on your mind?
                </div>
              }
              ErrorBoundary={LexicalErrorBoundary}
            />
          </div>

          <div className="pe-footer">
            <span
              className={counterClass}
              aria-live="polite"
              aria-label={`${charCount} of ${MAX_CHARS} characters used`}
            >
              {isOverLimit ? remaining : `${charCount} / ${MAX_CHARS}`}
            </span>

            <button
              type="button"
              className="pe-submit"
              onClick={handleSubmit}
              disabled={!content.trim() || isOverLimit || disabled}
            >
              Publish
            </button>
          </div>
        </div>

        {/* Plugins — must live inside LexicalComposer */}
        <HistoryPlugin />
        <ClearEditorPlugin />
        <OnChangePlugin onChange={handleChange} ignoreSelectionChange />
        <AutoLinkPlugin matchers={matchers} />
        <HashtagPlugin />
        <CharacterLimitPlugin maxChars={MAX_CHARS} onCountChange={setCharCount} />
        <EditorRefPlugin editorRef={editorRef} />
      </LexicalComposer>
    </div>
  );
}

export default PostEditor;
