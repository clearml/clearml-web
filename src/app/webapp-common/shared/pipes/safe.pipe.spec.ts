import {TestBed} from '@angular/core/testing';
import {DomSanitizer} from '@angular/platform-browser';
import {vi} from 'vitest';
import {SafePipe} from './safe.pipe';

describe('SafePipe url / resourceUrl', () => {
  let pipe: SafePipe;
  let bypass: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [SafePipe]});
    pipe = TestBed.inject(SafePipe);
    bypass = vi.spyOn(TestBed.inject(DomSanitizer), 'bypassSecurityTrustResourceUrl');
  });

  it.each(['url', 'resourceUrl'] as const)('trusts an http(s) URL as is (%s)', type => {
    pipe.transform('https://files.example.com/sample.html', type);
    expect(bypass).toHaveBeenCalledWith('https://files.example.com/sample.html');
  });

  it.each(['url', 'resourceUrl'] as const)('frames an empty page instead of a javascript: or data: URL (%s)', type => {
    pipe.transform('javascript:alert(document.domain)', type);
    pipe.transform('data:text/html,<script>alert(1)</script>', type);
    expect(bypass).toHaveBeenNthCalledWith(1, 'about:blank');
    expect(bypass).toHaveBeenNthCalledWith(2, 'about:blank');
  });

  it('passes an empty value through', () => {
    pipe.transform(null, 'url');
    expect(bypass).toHaveBeenCalledWith(null);
  });
});
