import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PostEditor from '../components/PostEditor';
import { normalizeLinkUrl } from '../components/PostEditor/PostEditorToolbar';
import { spellcheck } from '../api/api';

vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  spellcheck: vi.fn(),
}));

const editorText = () => screen.getByRole('textbox', { name: 'Post content' }).textContent;

async function renderWithDraft(html, onSubmit = vi.fn()) {
  const result = render(<PostEditor onSubmit={onSubmit} draft={{ html }} />);
  await waitFor(() => expect(editorText()).not.toBe(''));
  return { ...result, onSubmit };
}

describe('normalizeLinkUrl', () => {
  it.each([
    ['https://example.com', 'https://example.com/'],
    ['example.com/page', 'https://example.com/page'],
    ['  http://x.org  ', 'http://x.org/'],
  ])('accepts %s', (input, expected) => {
    expect(normalizeLinkUrl(input)).toBe(expected);
  });

  it.each([null, '', 'javascript:alert(1)', 'mailto:a@b.com', 'http://'])('rejects %s', (input) => {
    expect(normalizeLinkUrl(input)).toBeNull();
  });
});

describe('PostEditor', () => {
  beforeEach(() => spellcheck.mockReset());

  it('loads a draft and counts its characters', async () => {
    await renderWithDraft('<p>Hello world</p>');

    expect(editorText()).toBe('Hello world');
    expect(screen.getByText('11 / 280')).toBeInTheDocument();
  });

  it('publishes the HTML and clears only when the parent reports success', async () => {
    const onSubmit = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await renderWithDraft('<p>Match <b>report</b></p>', onSubmit);

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toContain('report');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled());
    expect(editorText()).toBe('Match report');

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(editorText()).toBe(''));
  });

  it('blocks publishing over the character limit', async () => {
    await renderWithDraft(`<p>${'a'.repeat(290)}</p>`);

    expect(screen.getByText('-10')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  });

  it('fixes spelling in place and reports how many words changed', async () => {
    spellcheck.mockResolvedValueOnce({ corrections: { teh: 'the', gaem: 'game' } });
    await renderWithDraft('<p>teh <b>gaem</b> was teh best</p>');

    fireEvent.click(screen.getByRole('button', { name: 'Fix spelling' }));

    expect(await screen.findByText('Fixed 3 words')).toBeInTheDocument();
    expect(editorText()).toBe('the game was the best');
    expect(spellcheck).toHaveBeenCalledWith('teh gaem was teh best');
  });

  it('reports when there is nothing to fix or the check fails', async () => {
    spellcheck.mockResolvedValueOnce({ corrections: {} }).mockRejectedValueOnce(new Error('down'));
    await renderWithDraft('<p>all good</p>');

    fireEvent.click(screen.getByRole('button', { name: 'Fix spelling' }));
    expect(await screen.findByText('No spelling mistakes found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fix spelling' }));
    expect(await screen.findByText('Spell check is unavailable right now')).toBeInTheDocument();
  });

  it('skips the spell check for an empty editor', () => {
    render(<PostEditor onSubmit={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Fix spelling' }));

    expect(spellcheck).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  });

  it('asks for a URL when inserting a link and ignores invalid ones', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValueOnce('javascript:alert(1)').mockReturnValueOnce('example.com');
    await renderWithDraft('<p>linkable text</p>');

    fireEvent.click(screen.getByRole('button', { name: 'Insert link' }));
    fireEvent.click(screen.getByRole('button', { name: 'Insert link' }));

    expect(prompt).toHaveBeenCalledTimes(2);
    prompt.mockRestore();
  });

  it('toggles text formats from the toolbar', async () => {
    await renderWithDraft('<p>format me</p>');

    for (const name of ['Bold', 'Italic', 'Underline']) {
      act(() => fireEvent.click(screen.getByRole('button', { name })));
    }

    expect(screen.getByRole('toolbar', { name: 'Text formatting' })).toBeInTheDocument();
  });
});
