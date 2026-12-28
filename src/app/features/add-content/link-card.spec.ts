import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { applyLinkPreview, LinkCard } from './link-card';

const URL = 'https://example.com/post';
const PREVIEW = { title: 'A <great> post', description: 'Worth reading', image: 'https://example.com/a.png', site: 'Example' };
const link = `<a href="${URL}">${URL}</a>`;

function editorWith(html: string) {
  return new Editor({ element: document.createElement('div'), extensions: [StarterKit, LinkCard], content: html });
}

describe('applyLinkPreview', () => {
  it('turns a URL on its own line into a preview card', () => {
    const editor = editorWith(`<p>Intro</p><p>${link}</p>`);
    expect(applyLinkPreview(editor, URL, PREVIEW)).toBe(true);
    const html = editor.getHTML();
    expect(html).toContain('<p>Intro</p><a class="link-card" href="https://example.com/post" target="_blank" rel="noopener noreferrer nofollow">');
    expect(html).toContain('<img class="link-card-image" src="https://example.com/a.png"');
    expect(html).toContain('<span class="link-card-title">A &lt;great&gt; post</span>');
    expect(html).not.toContain(`>${URL}<`);
    editor.destroy();
  });

  it('shows the page title for a URL inside a sentence', () => {
    const editor = editorWith(`<p>Read ${link} today</p>`);
    expect(applyLinkPreview(editor, URL, PREVIEW)).toBe(true);
    expect(editor.getHTML()).toMatch(/<p>Read <a [^>]*href="https:\/\/example\.com\/post"[^>]*>A &lt;great&gt; post<\/a> today<\/p>/);
    editor.destroy();
  });

  it('keeps the cursor where the user is typing', () => {
    const editor = editorWith(`<p>${link}</p><p>Still typing</p>`);
    editor.commands.focus('end');
    applyLinkPreview(editor, URL, PREVIEW);
    editor.commands.insertContent('!');
    expect(editor.getHTML()).toMatch(/^<a class="link-card"[^]*<\/a><p>Still typing!<\/p>$/);
    editor.destroy();
  });

  it('does nothing when the URL was removed meanwhile', () => {
    const editor = editorWith('<p>Changed my mind</p>');
    expect(applyLinkPreview(editor, URL, PREVIEW)).toBe(false);
    expect(editor.getHTML()).toBe('<p>Changed my mind</p>');
    editor.destroy();
  });

  it('reads a saved card back as a card', () => {
    const editor = editorWith(`<p>${link}</p>`);
    applyLinkPreview(editor, URL, PREVIEW);
    const again = editorWith(editor.getHTML());
    expect(again.getJSON().content?.[0]).toEqual({ type: 'linkCard', attrs: { url: URL, ...PREVIEW } });
    editor.destroy();
    again.destroy();
  });
});
