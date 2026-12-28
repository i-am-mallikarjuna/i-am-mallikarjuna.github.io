import { afterNextRender, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ChainedCommands, Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import { Placeholder } from '@tiptap/extensions';
import { MAX_THOUGHT_LENGTH, ThoughtsService, UnauthorizedError } from '../../core/services/thoughts';
import { AuthService } from '../../core/services/auth';
import { applyLinkPreview, LinkCard, URL_PATTERN } from './link-card';

interface Tool {
  label: string;
  /** Material icon name, or short text when there's no good icon. */
  icon?: string;
  text?: string;
  run: (chain: ChainedCommands) => ChainedCommands;
  /** Name (and attributes) passed to editor.isActive to light the button up. */
  active?: [string, Record<string, unknown>?];
}

const DRAFT_KEY = 'thought_draft';

@Component({
  selector: 'app-add-content',
  standalone: true,
  imports: [RouterLink, MatIconModule],
  templateUrl: './add-content.html',
  styleUrl: './add-content.scss',
})
export class AddContent {
  isSaving = signal(false);
  error = signal('');
  isEmpty = signal(true);
  /** Labels of the toolbar buttons whose format applies at the cursor. */
  activeTools = signal<ReadonlySet<string>>(new Set());
  canUndo = signal(false);
  canRedo = signal(false);
  previewsLoading = signal(0);

  readonly toolGroups: Tool[][] = [
    [
      { label: 'Heading', text: 'H2', run: (c) => c.toggleHeading({ level: 2 }), active: ['heading', { level: 2 }] },
      { label: 'Subheading', text: 'H3', run: (c) => c.toggleHeading({ level: 3 }), active: ['heading', { level: 3 }] },
    ],
    [
      { label: 'Bold (Ctrl+B)', icon: 'format_bold', run: (c) => c.toggleBold(), active: ['bold'] },
      { label: 'Italic (Ctrl+I)', icon: 'format_italic', run: (c) => c.toggleItalic(), active: ['italic'] },
      { label: 'Underline (Ctrl+U)', icon: 'format_underlined', run: (c) => c.toggleUnderline(), active: ['underline'] },
      { label: 'Strikethrough', icon: 'format_strikethrough', run: (c) => c.toggleStrike(), active: ['strike'] },
      { label: 'Highlight', icon: 'highlight', run: (c) => c.toggleHighlight(), active: ['highlight'] },
      { label: 'Inline code', icon: 'code', run: (c) => c.toggleCode(), active: ['code'] },
    ],
    [
      { label: 'Bulleted list', icon: 'format_list_bulleted', run: (c) => c.toggleBulletList(), active: ['bulletList'] },
      { label: 'Numbered list', icon: 'format_list_numbered', run: (c) => c.toggleOrderedList(), active: ['orderedList'] },
      { label: 'Quote', icon: 'format_quote', run: (c) => c.toggleBlockquote(), active: ['blockquote'] },
      { label: 'Code block', icon: 'terminal', run: (c) => c.toggleCodeBlock(), active: ['codeBlock'] },
      { label: 'Divider', icon: 'horizontal_rule', run: (c) => c.setHorizontalRule() },
    ],
    [
      { label: 'Clear formatting', icon: 'format_clear', run: (c) => c.unsetAllMarks().clearNodes() },
    ],
  ];

  private editorHost = viewChild.required<ElementRef<HTMLDivElement>>('editorHost');
  private editor: Editor | null = null;
  private thoughtsService = inject(ThoughtsService);
  private auth = inject(AuthService);
  private router = inject(Router);

  constructor() {
    afterNextRender(() => this.createEditor());
    inject(DestroyRef).onDestroy(() => this.editor?.destroy());
  }

  private createEditor() {
    this.editor = new Editor({
      element: this.editorHost().nativeElement,
      extensions: [
        StarterKit.configure({
          heading: { levels: [2, 3] },
          link: {
            openOnClick: false,
            autolink: true,
            defaultProtocol: 'https',
            HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer nofollow' },
          },
        }),
        Highlight,
        LinkCard,
        Placeholder.configure({ placeholder: 'Write something… paste a link to show its preview.' }),
      ],
      content: this.loadDraft(),
      editorProps: {
        attributes: { class: 'rich-text', 'aria-label': 'Thought', role: 'textbox', 'aria-multiline': 'true' },
        handlePaste: (_view, event) => this.pasteUrl(event),
      },
      onTransaction: () => this.refreshState(),
      onUpdate: ({ editor }) => this.saveDraft(editor),
    });
    this.refreshState();
  }

  isActive(tool: Tool) {
    return this.activeTools().has(tool.label);
  }

  run(tool: Tool) {
    if (this.editor) tool.run(this.editor.chain().focus()).run();
  }

  undo() {
    this.editor?.chain().focus().undo().run();
  }

  redo() {
    this.editor?.chain().focus().redo().run();
  }

  /** Links the selected text, or inserts the URL (with a preview) when nothing is selected. */
  async addLink() {
    const editor = this.editor;
    if (!editor) return;
    const current = editor.getAttributes('link')['href'] as string | undefined;
    const input = window.prompt('Link URL (leave empty to remove the link):', current ?? 'https://');
    if (input === null) return;
    const url = input.trim();
    if (!url || url === 'https://') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    const href = /^https?:\/\//i.test(url) ? url : 'https://' + url;
    if (!URL_PATTERN.test(href)) {
      this.error.set('That doesn’t look like a web address.');
      return;
    }
    this.error.set('');
    if (!editor.state.selection.empty) {
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
      return;
    }
    this.insertUrl(href);
  }

  private pasteUrl(event: ClipboardEvent): boolean {
    const text = event.clipboardData?.getData('text/plain')?.trim() ?? '';
    // With text selected, the Link extension turns the selection into a link instead.
    if (!this.editor || !URL_PATTERN.test(text) || !this.editor.state.selection.empty) return false;
    this.insertUrl(text);
    return true;
  }

  private async insertUrl(url: string) {
    const editor = this.editor;
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] })
      .unsetMark('link')
      .run();
    this.previewsLoading.update((n) => n + 1);
    try {
      const preview = await this.thoughtsService.getLinkPreview(url);
      if (preview && !editor.isDestroyed) applyLinkPreview(editor, url, preview);
    } finally {
      this.previewsLoading.update((n) => n - 1);
    }
  }

  private refreshState() {
    const editor = this.editor;
    if (!editor) return;
    const active = new Set<string>();
    for (const tool of this.toolGroups.flat()) {
      if (tool.active && editor.isActive(...tool.active)) active.add(tool.label);
    }
    if (editor.isActive('link')) active.add('Link');
    this.activeTools.set(active);
    this.isEmpty.set(editor.isEmpty);
    this.canUndo.set(editor.can().undo());
    this.canRedo.set(editor.can().redo());
  }

  private loadDraft(): string {
    try {
      return localStorage.getItem(DRAFT_KEY) ?? '';
    } catch {
      return '';
    }
  }

  private saveDraft(editor: Editor) {
    try {
      if (editor.isEmpty) localStorage.removeItem(DRAFT_KEY);
      else localStorage.setItem(DRAFT_KEY, editor.getHTML());
    } catch {
      // Storage blocked: the draft just isn't kept.
    }
  }

  async save() {
    const editor = this.editor;
    if (!editor || editor.isEmpty || this.isSaving()) return;
    const html = editor.getHTML();
    if (html.length > MAX_THOUGHT_LENGTH) {
      this.error.set('This is too long to save. Please shorten it a little.');
      return;
    }
    this.isSaving.set(true);
    this.error.set('');
    // emitUpdate=false: an update event would write the draft back after it's cleared.
    editor.setEditable(false, false);
    try {
      await this.thoughtsService.saveContent(html);
      if (!editor.isDestroyed) editor.commands.clearContent(false);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // Storage blocked: there's no draft to clear.
      }
      this.router.navigate(['/thoughts']);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        // The draft stays in localStorage, so nothing is lost while signing in again.
        this.router.navigate(['/login'], { queryParams: { returnUrl: '/add' } });
        return;
      }
      console.error('Save failed', err);
      this.error.set('Could not save. Please try again.');
    } finally {
      this.isSaving.set(false);
      if (!editor.isDestroyed) editor.setEditable(true, false);
    }
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/']);
  }
}
