import type { InitialConfigType } from '@lexical/react/LexicalComposer';
import { AutoLinkNode, LinkNode } from '@lexical/link';
import { HashtagNode } from '@lexical/hashtag';

const theme = {
  text: {
    bold: 'pe-text--bold',
    italic: 'pe-text--italic',
    underline: 'pe-text--underline',
    strikethrough: 'pe-text--strikethrough',
    underlineStrikethrough: 'pe-text--underline-strikethrough',
  },
  link: 'pe-link',
  hashtag: 'pe-hashtag',
};

export const lexicalConfig: InitialConfigType = {
  namespace: 'PostEditor',
  theme,
  nodes: [AutoLinkNode, LinkNode, HashtagNode],
  onError(error: Error) {
    console.error('[PostEditor]', error);
  },
};
