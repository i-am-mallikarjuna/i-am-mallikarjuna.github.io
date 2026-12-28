import { Editor, Node } from '@tiptap/core';
import { DOMOutputSpec, DOMSerializer } from '@tiptap/pm/model';

export interface LinkPreview {
  title: string;
  description: string;
  image: string;
  site: string;
}

export const URL_PATTERN = /^https?:\/\/[^\s<>"]+$/i;

interface CardAttrs extends LinkPreview {
  url: string;
}

function cardSpec(attrs: CardAttrs): DOMOutputSpec {
  const text: DOMOutputSpec[] = [];
  if (attrs.site) text.push(['span', { class: 'link-card-site' }, attrs.site]);
  text.push(['span', { class: 'link-card-title' }, attrs.title || attrs.url]);
  if (attrs.description) text.push(['span', { class: 'link-card-desc' }, attrs.description]);
  const children: DOMOutputSpec[] = [];
  if (attrs.image) children.push(['img', { class: 'link-card-image', src: attrs.image, alt: '', loading: 'lazy' }]);
  children.push(['span', { class: 'link-card-text' }, ...text]);
  return ['a', { class: 'link-card', href: attrs.url, target: '_blank', rel: 'noopener noreferrer nofollow' }, ...children];
}

/** A rich preview (image, site, title, description) for a link, like chat apps show. */
export const LinkCard = Node.create({
  name: 'linkCard',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      url: { default: '' },
      title: { default: '' },
      description: { default: '' },
      image: { default: '' },
      site: { default: '' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'a.link-card',
        // Beats the Link mark, which also matches <a href>.
        priority: 100,
        getAttrs: (el) => {
          const text = (cls: string) => el.querySelector('.' + cls)?.textContent ?? '';
          return {
            url: el.getAttribute('href') ?? '',
            title: text('link-card-title'),
            description: text('link-card-desc'),
            image: el.querySelector('img')?.getAttribute('src') ?? '',
            site: text('link-card-site'),
          };
        },
      },
    ];
  },

  renderHTML({ node }) {
    return cardSpec(node.attrs as CardAttrs);
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const wrap = document.createElement('div');
      wrap.className = 'link-card-wrap';
      const { dom } = DOMSerializer.renderSpec(document, cardSpec(node.attrs as CardAttrs));
      // Clicking the card in the editor selects it instead of opening the site.
      dom.addEventListener('click', (e) => e.preventDefault());
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'link-card-remove';
      remove.title = 'Remove preview';
      remove.setAttribute('aria-label', 'Remove link preview');
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        const pos = getPos();
        if (typeof pos === 'number') editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
      });
      wrap.append(dom, remove);
      return { dom: wrap };
    };
  },
});

/**
 * Upgrades a pasted URL once its preview arrives: a URL alone on its line becomes a card,
 * a URL inside a sentence keeps the link but shows the page title instead.
 * Returns false when the URL is no longer in the document (e.g. the user deleted it).
 */
export function applyLinkPreview(editor: Editor, url: string, preview: LinkPreview): boolean {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found >= 0) return false;
    if (node.isText && node.text === url && node.marks.some((m) => m.type.name === 'link' && m.attrs['href'] === url)) {
      found = pos;
    }
    return true;
  });
  if (found < 0) return false;

  // The preview arrives while the user may still be typing elsewhere: keep their cursor where it is.
  const keepCursor = { updateSelection: false };
  const $pos = editor.state.doc.resolve(found);
  const line = $pos.parent;
  if (line.type.name === 'paragraph' && line.childCount === 1) {
    const from = $pos.before();
    return editor
      .chain()
      .insertContentAt({ from, to: from + line.nodeSize }, { type: LinkCard.name, attrs: { url, ...preview } }, keepCursor)
      .run();
  }
  if (!preview.title) return false;
  return editor
    .chain()
    .insertContentAt(
      { from: found, to: found + url.length },
      { type: 'text', text: preview.title, marks: [{ type: 'link', attrs: { href: url } }] },
      keepCursor,
    )
    .run();
}
