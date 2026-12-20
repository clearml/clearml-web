import {htmlTextShort} from './shared-utils';

/** Parse the output the way the confirm dialogs do (innerHTML) and return the rendered body. */
const render = (html: string) => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host;
};

describe('htmlTextShort', () => {
  it('escapes a short name', () => {
    expect(htmlTextShort('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('truncates a long name and keeps the full name in the title', () => {
    const name = 'a'.repeat(100);
    const span = render(htmlTextShort(name)).querySelector('span');
    expect(span.title).toBe(name);
    expect(span.textContent).toBe('a'.repeat(77) + '...');
  });

  it('does not let a long name break out of the title attribute', () => {
    const name = 'x" onmouseover="alert(1)" data-pwn="' + 'a'.repeat(100);
    const host = render(htmlTextShort(name));
    const span = host.querySelector('span');
    expect(span.getAttributeNames()).toEqual(['title']);
    expect(span.title).toBe(name);
  });

  it('does not let a long name inject elements', () => {
    const name = '"><img src=x onerror=alert(1)>' + 'a'.repeat(100);
    const host = render(htmlTextShort(name));
    expect(host.querySelector('img')).toBeNull();
    expect(host.children.length).toBe(1);
    expect(host.querySelector('span').title).toBe(name);
  });

  it('handles single quotes and ampersands in the title', () => {
    const name = `it's & "quoted" ` + 'a'.repeat(100);
    expect(render(htmlTextShort(name)).querySelector('span').title).toBe(name);
  });

  it('returns an empty string for a missing name', () => {
    expect(htmlTextShort(undefined)).toBe('');
  });
});
