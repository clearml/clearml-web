import {ComponentFixture, TestBed} from '@angular/core/testing';
import {SkillMdViewerComponent} from './skill-md-viewer.component';

describe('SkillMdViewerComponent', () => {
  let fixture: ComponentFixture<SkillMdViewerComponent>;

  const render = (skillMd: string) => {
    fixture.componentRef.setInput('skillMd', skillMd);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('[data-id="skillMdBody"]') as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({imports: [SkillMdViewerComponent]}).compileComponents();
    fixture = TestBed.createComponent(SkillMdViewerComponent);
  });

  it('renders images as links instead of loading them', () => {
    const body = render('![diagram](https://example.com/x.png)\n\n<img src="https://example.com/y.png" alt="raw">');
    expect(body.querySelectorAll('img').length).toBe(0);
    const links = Array.from(body.querySelectorAll('a')).map(a => [a.textContent, a.getAttribute('href')]);
    expect(links).toEqual([['diagram', 'https://example.com/x.png'], ['raw', 'https://example.com/y.png']]);
  });

  it('keeps a package-relative image as its alt text', () => {
    const body = render('![a diagram](assets/diagram.png)');
    expect(body.querySelector('img')).toBeNull();
    expect(body.querySelector('a')).toBeNull();
    expect(body.textContent.trim()).toBe('a diagram');
  });

  it('opens links in a new tab', () => {
    const body = render('[docs](https://example.com) and <a href="https://example.org">raw</a>');
    const links = Array.from(body.querySelectorAll('a'));
    expect(links.length).toBe(2);
    links.forEach(link => {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });
  });

  it('still strips scripts and event handlers', () => {
    const body = render('<script>alert(1)</script><p onclick="alert(2)">text</p>');
    expect(body.querySelector('script')).toBeNull();
    expect(body.querySelector('p').getAttribute('onclick')).toBeNull();
  });
});
