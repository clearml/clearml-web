import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
import {marked} from 'marked';
import DOMPurify from 'dompurify';
import {MatExpansionModule} from '@angular/material/expansion';
import {splitSkillMd} from '@common/shared/skills/skill.model';

/**
 * Read-only render of a skill's SKILL.md.
 *
 * Skill content is read-only on every surface (DAG-20102 puts editing, forking and
 * per-tenant customization out of scope for this stage), so this deliberately does
 * NOT reuse `sm-markdown-editor` — that component pulls in ace and the ngx editor to
 * provide affordances no skills screen is allowed to offer.
 *
 * The YAML frontmatter is shown in a collapsed panel rather than fed to `marked`:
 * it carries the skill's identity and version, and a leading `---` would otherwise
 * render as a horizontal rule.
 */
@Component({
  selector: 'sm-skill-md-viewer',
  templateUrl: './skill-md-viewer.component.html',
  styleUrls: ['./skill-md-viewer.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatExpansionModule]
})
export class SkillMdViewerComponent {
  skillMd = input<string>('');
  /** Hide the frontmatter panel where the surrounding screen already shows the metadata. */
  showFrontmatter = input(true);

  protected readonly parsed = computed(() => splitSkillMd(this.skillMd()));

  protected readonly bodyHtml = computed(() => {
    const body = this.parsed().body;
    if (!body.trim()) {
      return '';
    }
    // `async: false` selects marked's synchronous overload, which returns a string.
    const raw = marked.parse(body, {async: false}) as string;
    const fragment = DOMPurify.sanitize(raw, {
      FORBID_TAGS: ['style', 'iframe'],
      FORBID_ATTR: ['action', 'style'],
      RETURN_DOM_FRAGMENT: true
    });
    contain(fragment);
    const container = document.createElement('div');
    container.appendChild(fragment);
    return container.innerHTML;
  });
}

/**
 * Keep a rendered skill from reaching outside the page it is shown in.
 *
 * Images become links: a SKILL.md is third-party content, and an `<img>` would load
 * from wherever it points the moment the skill is opened. Package-relative images
 * could not resolve here anyway, since no surface serves a skill's files.
 * Links open in a new tab, so following one never navigates away from the screen.
 */
function contain(fragment: DocumentFragment) {
  fragment.querySelectorAll('img').forEach(img => {
    const src = img.getAttribute('src') ?? '';
    const label = img.getAttribute('alt') || src || 'image';
    let replacement: Node = document.createTextNode(label);
    if (/^https?:\/\//i.test(src)) {
      const link = document.createElement('a');
      link.href = src;
      link.textContent = label;
      replacement = link;
    }
    img.replaceWith(replacement);
  });
  fragment.querySelectorAll('a[href]').forEach(link => {
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
  });
}
