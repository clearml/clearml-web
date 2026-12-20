import {marked, Renderer, type Tokens} from 'marked';

/**
 * Markdown -> HTML for the `sm-markdown-editor` preview pane.
 *
 * `ngx-markdown-editor` (5.3.4, unmaintained) does not depend on `marked`: it resolves a bare
 * `marked` global at runtime, and in `ngOnInit` builds `new marked.Renderer()` whose `image` /
 * `code` / `table` / `listitem` it overrides with the **positional** signatures marked used up
 * to v12 (`image(href, title, text)`). marked v13 changed every renderer method to take a
 * single token object, so from v13 those overrides receive the token as their first argument
 * and emit markup like `src="[object Object]"`. The library also still passes the `highlight`
 * and `sanitize` options, dropped in marked v5 and v8 respectively.
 *
 * Instead of pinning `marked` to v12 forever, {@link installMarkedShim} hands the library a
 * stand-in that satisfies its two call sites and discards the legacy renderer it configures,
 * and the real conversion happens here against the current `marked` API. Nothing outside this
 * file depends on the marked major, so future upgrades are just a version bump.
 *
 * {@link PreviewRenderer} reproduces the markup the library used to emit, because
 * `markdown-editor.component.scss` styles the preview through `code.hljs`, `.table` and the
 * `<pre>` padding reset.
 */

/** highlight.js 9.15.9, loaded as a global `scripts` entry in angular.json (legacy API). */
interface HighlightJs {
  getLanguage(name: string): unknown;
  highlight(language: string, code: string): {value: string};
}

const getHighlightJs = () => (window as unknown as {hljs?: HighlightJs}).hljs;

const escapeHtml = (value: string) => {
  const el = document.createElement('div');
  el.textContent = value;
  return el.innerHTML;
};

const escapeAttribute = (value: string) => escapeHtml(value).replace(/"/g, '&quot;');

class PreviewRenderer extends Renderer {
  override code({text, lang}: Tokens.Code): string {
    const language = lang?.trim().split(/\s+/)[0] ?? '';
    const hljs = getHighlightJs();
    let body: string;
    try {
      body = language && hljs?.getLanguage(language) ? hljs.highlight(language, text).value : escapeHtml(text);
    } catch {
      // highlight.js 9 throws on syntax it considers illegal for the declared language.
      body = escapeHtml(text);
    }
    return `<pre style="padding: 0; border-radius: 0;"><code class="${`hljs ${language}`.trim()}">${body}</code></pre>`;
  }

  override image({href, title, text}: Tokens.Image): string {
    const titleAttribute = title ? ` title="${escapeAttribute(title)}"` : '';
    return `<img style="max-width: 100%;" src="${escapeAttribute(href)}" alt="${escapeAttribute(text)}"${titleAttribute}>`;
  }

  override table(token: Tokens.Table): string {
    return super.table(token).replace('<table>', '<table class="table">');
  }

  // `listitem` is deliberately not overridden. The library replaced task-list checkboxes with
  // Font Awesome `<i>` elements, but Font Awesome is not bundled here and the preview's FA
  // mapping in the SCSS only covers toolbar icons — so those checkboxes rendered as nothing.
  // marked's own `<input type="checkbox" disabled>` is visible and needs no icon font.
}

const previewRenderer = new PreviewRenderer();

/**
 * Passing `renderer` per call keeps this scoped to the editor preview — the module-level
 * `marked` defaults stay untouched for other callers (e.g. `sm-skill-md-viewer`).
 */
export const renderMarkdownPreview = (src: string): string =>
  marked.parse(src ?? '', {async: false, renderer: previewRenderer}) as string;

type MarkedShim = ((src: string) => string) & {Renderer: new () => unknown};

/**
 * Publish the `marked` global that `ngx-markdown-editor` expects. Must run before the first
 * `md-editor` reaches `ngOnInit`, which dereferences `marked.Renderer` unconditionally.
 */
export const installMarkedShim = () => {
  const globalScope = window as unknown as {marked?: MarkedShim};
  if (globalScope.marked) {
    return;
  }
  const shim = ((src: string) => renderMarkdownPreview(src)) as MarkedShim;
  // The library instantiates this, hangs pre-v13 positional overrides off it and passes it
  // back as `options.renderer`; the shim ignores those options, so it only has to construct.
  shim.Renderer = class {};
  globalScope.marked = shim;
};
