import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MatDialogRef} from '@angular/material/dialog';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {generateMcpToken, resetMcpToken} from '@common/core/actions/common-auth.actions';
import {initAuth} from '@common/core/reducers/common-auth-reducer';

import {McpServerHelpComponent} from './mcp-server-help.component';

const buildState = (mcpToken: string = null, mcpTokenError: string = null) => ({
  auth: {...initAuth, mcpToken, mcpTokenError}
});

describe('McpServerHelpComponent', () => {
  let component: McpServerHelpComponent;
  let fixture: ComponentFixture<McpServerHelpComponent>;
  let store: MockStore;

  const configure = (mcpToken: string = null, mcpTokenError: string = null) => {
    TestBed.configureTestingModule({
      imports: [McpServerHelpComponent],
      providers: [
        {provide: MatDialogRef, useValue: {close: (): void => undefined}},
        provideMockStore({initialState: buildState(mcpToken, mcpTokenError)})
      ]
    });
    store = TestBed.inject(MockStore);
    fixture = TestBed.createComponent(McpServerHelpComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  it('should create', () => {
    configure();
    expect(component).toBeTruthy();
  });

  it('hides the snippets until the store carries a token', () => {
    configure();
    expect(component['hasToken']()).toBe(false);
  });

  it('dispatches generateMcpToken with the brand-specific label on click', () => {
    configure();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    component['generateToken']();

    expect(dispatchSpy).toHaveBeenCalledWith(generateMcpToken({label: 'Klique MCP Server'}));
  });

  it('points both snippets at /mcp on the current origin once a token is present', () => {
    configure('tok-abc123');
    const url = `${window.location.origin}/mcp`;

    expect(component['hasToken']()).toBe(true);
    expect(component['claudeCodeSnippet']()).toContain(url);
    expect(JSON.parse(component['cursorSnippet']()).mcpServers.klique.url).toBe(url);
  });

  it('embeds the store token in both snippets', () => {
    configure('tok-abc123');

    expect(component['claudeCodeSnippet']()).toContain('Bearer tok-abc123');
    expect(JSON.parse(component['cursorSnippet']()).mcpServers.klique.headers.Authorization)
      .toBe('Bearer tok-abc123');
  });

  // The shell snippet relies on trailing backslashes to continue across lines —
  // a stray escape here silently produces a command that won't run when pasted.
  it('continues every line but the last of the claude command', () => {
    configure('tok-abc123');
    const lines = component['claudeCodeSnippet']().split('\n');

    expect(lines).toHaveLength(5);
    lines.slice(0, -1).forEach(line => expect(line.endsWith(' \\')).toBe(true));
    expect(lines.at(-1)).toBe('    --header "Authorization: Bearer tok-abc123"');
  });

  it('surfaces the max-credentials error from the store and keeps the snippets hidden', () => {
    configure(null, 'Account reached the maximum number of credentials.');

    expect(component['error']()).toBe('Account reached the maximum number of credentials.');
    expect(component['hasToken']()).toBe(false);
  });

  it('resets the mcp token state on destroy so a reopen starts clean', () => {
    configure('tok-abc123');
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    fixture.destroy();

    expect(dispatchSpy).toHaveBeenCalledWith(resetMcpToken());
  });
});
