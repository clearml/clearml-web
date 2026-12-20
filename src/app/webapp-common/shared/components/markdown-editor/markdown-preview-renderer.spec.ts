import {marked} from 'marked';
import {installMarkedShim, renderMarkdownPreview} from './markdown-preview-renderer';

/**
 * These assertions are the contract between `marked` and the preview pane: the class names and
 * inline styles below are what `markdown-editor.component.scss` styles, and `ngx-markdown-editor`
 * reaches the renderer only through the `window.marked` shim. A marked upgrade that breaks either
 * should fail here rather than silently render `[object Object]` in a report.
 */
describe('markdown preview renderer', () => {
  it('renders images with the preview width cap', () => {
    const html = renderMarkdownPreview('![an alt](http://host/pic.png "a title")');

    expect(html).toContain('<img style="max-width: 100%;"');
    expect(html).toContain('src="http://host/pic.png"');
    expect(html).toContain('alt="an alt"');
    expect(html).toContain('title="a title"');
  });

  it('escapes quotes in image attributes', () => {
    const html = renderMarkdownPreview('![say "hi"](http://host/pic.png)');

    expect(html).toContain('alt="say &quot;hi&quot;"');
  });

  it('renders fenced code into the hljs hook the stylesheet targets', () => {
    const html = renderMarkdownPreview('```py\nprint(1)\n```');

    expect(html).toContain('<code class="hljs py">');
    expect(html).toContain('<pre style="padding: 0; border-radius: 0;">');
  });

  it('escapes code content that has no highlighter', () => {
    const html = renderMarkdownPreview('```\na < b & c\n```');

    expect(html).toContain('<code class="hljs">a &lt; b &amp; c</code>');
  });

  it('renders tables with the .table hook the stylesheet targets', () => {
    const html = renderMarkdownPreview('| a | b |\n| --- | --- |\n| 1 | 2 |');

    expect(html).toContain('<table class="table">');
    expect(html).toContain('<td>1</td>');
  });

  it('renders task lists as real checkboxes', () => {
    const html = renderMarkdownPreview('- [x] done\n- [ ] todo');

    expect(html).toContain('type="checkbox"');
    expect(html).toContain('checked');
  });

  it('leaves the shared marked defaults untouched for other consumers', () => {
    renderMarkdownPreview('| a |\n| --- |\n| 1 |');

    // sm-skill-md-viewer parses through the module-level marked and must not inherit
    // the editor's renderer.
    expect(marked.parse('| a |\n| --- |\n| 1 |', {async: false})).toContain('<table>');
  });

  describe('window.marked shim', () => {
    afterEach(() => delete (window as unknown as {marked?: unknown}).marked);

    it('satisfies the call shape ngx-markdown-editor depends on', () => {
      installMarkedShim();
      const globalMarked = (window as unknown as {
        marked: ((src: string) => string) & {Renderer: new () => unknown};
      }).marked;

      // The library does `new marked.Renderer()`, assigns pre-v13 positional overrides onto
      // it, then calls `marked(md, opts)` -- the overrides are discarded, the render still works.
      const renderer = new globalMarked.Renderer() as Record<string, unknown>;
      renderer['image'] = (href: string) => `<img src="${href}">`;

      expect(globalMarked('# hi')).toContain('<h1>hi</h1>');
      expect(globalMarked('![a](b.png)')).toContain('style="max-width: 100%;"');
    });

    it('does not reinstall over an existing global', () => {
      const existing = (() => 'untouched') as unknown as ((src: string) => string) & {Renderer: new () => unknown};
      (window as unknown as {marked?: unknown}).marked = existing;

      installMarkedShim();

      expect((window as unknown as {marked: unknown}).marked).toBe(existing);
    });
  });
});
