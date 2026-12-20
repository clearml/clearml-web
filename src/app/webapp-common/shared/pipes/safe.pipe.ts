import { Pipe, PipeTransform, inject } from '@angular/core';
import {DomSanitizer, SafeHtml, SafeResourceUrl, SafeScript, SafeStyle, SafeUrl} from '@angular/platform-browser';
import DOMPurify from 'dompurify';
import {safeNavigationUrl} from '@common/shared/utils/safe-url';

@Pipe({
  name: 'safe',
  })
export class SafePipe implements PipeTransform {
  protected sanitizer = inject(DomSanitizer);


  public transform(value: any, type: 'html' | 'style' | 'script' | 'url' | 'resourceUrl'): SafeHtml | SafeStyle | SafeScript | SafeUrl | SafeResourceUrl {
    switch (type) {
      case 'html':
        return this.sanitizer.bypassSecurityTrustHtml(value);
      case 'style':
        return this.sanitizer.bypassSecurityTrustStyle(value);
      case 'script':
        return this.sanitizer.bypassSecurityTrustScript(value);
      case 'url':
      case 'resourceUrl':
        // Every caller frames a URL taken from user data (debug samples, task endpoints). Trusting a
        // javascript:/data: URL would run it in the frame, so those load an empty page instead.
        return this.sanitizer.bypassSecurityTrustResourceUrl(value ? (safeNavigationUrl(value) ?? 'about:blank') : value);
      default:
        throw new Error(`Invalid safe type specified: ${type}`);
    }
  }
}

@Pipe({
  name: 'purify',
  })
export class SaferPipe implements PipeTransform {
  protected sanitizer = inject(DomSanitizer);


  public transform(value: string, allowIFrames = false) {
    return this.sanitizer.bypassSecurityTrustHtml(allowIFrames ? DOMPurify.sanitize(value, {
      ALLOWED_TAGS: ['iframe'],
      ADD_ATTR: ['allow', 'allowfullscreen', 'frameborder', 'scrolling']
    }) : DOMPurify.sanitize(value));
  }
}
