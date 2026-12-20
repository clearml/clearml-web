import {Component, computed, DestroyRef, effect, inject, signal} from '@angular/core';
import {MatButton} from '@angular/material/button';
import {MatIcon} from '@angular/material/icon';
import {MatTab, MatTabGroup} from '@angular/material/tabs';
import {Store} from '@ngrx/store';
import {generateMcpToken, resetMcpToken} from '@common/core/actions/common-auth.actions';
import {selectMcpToken, selectMcpTokenError} from '@common/core/reducers/common-auth-reducer';
import {ConfigurationService} from '@common/shared/services/configuration.service';
import {CopyClipboardComponent} from '@common/shared/ui-components/indicators/copy-clipboard/copy-clipboard.component';
import {DialogTemplateComponent} from '@common/shared/ui-components/overlay/dialog-template/dialog-template.component';

const DOCS_URL = 'https://klique.ai/docs/latest/docs/agentic_interface/';

@Component({
  selector: 'sm-mcp-server-help',
  templateUrl: './mcp-server-help.component.html',
  styleUrls: ['./mcp-server-help.component.scss'],
  imports: [
    DialogTemplateComponent,
    CopyClipboardComponent,
    MatTabGroup,
    MatTab,
    MatButton,
    MatIcon
  ]
})
export class McpServerHelpComponent {
  private configService = inject(ConfigurationService);
  private store = inject(Store);
  private destroyRef = inject(DestroyRef);

  protected readonly docsUrl = DOCS_URL;
  protected readonly brandName = computed(() => this.configService.configuration().brandName);

  /**
   * The MCP endpoint is served from the same domain as the webapp, so the origin
   * is all we need — no separate configuration entry.
   */
  protected readonly mcpUrl = `${window.location.origin}/mcp`;

  /** Name the server is registered under in the client's config. */
  protected readonly serverKey = computed(() =>
    (this.brandName() ?? 'clearml').toLowerCase().replace(/[^a-z0-9]/g, '')
  );

  protected readonly selectedTab = signal(0);
  protected readonly generating = signal(false);
  protected readonly token = this.store.selectSignal(selectMcpToken);
  protected readonly error = this.store.selectSignal(selectMcpTokenError);

  /** Snippets are only worth showing once there is a token to put in them. */
  protected readonly hasToken = computed(() => !!this.token());

  protected readonly claudeCodeSnippet = computed(() =>
    `claude mcp add \\
    --transport http \\
    ${this.serverKey()} \\
    ${this.mcpUrl} \\
    --header "Authorization: Bearer ${this.token()}"`
  );

  protected readonly cursorSnippet = computed(() => JSON.stringify({
    mcpServers: {
      [this.serverKey()]: {
        url: this.mcpUrl,
        headers: {Authorization: `Bearer ${this.token()}`}
      }
    }
  }, null, 2));

  constructor() {
    // The store round trip is the only thing that ends a pending request —
    // flip "generating" off once either a token or an error lands.
    effect(() => {
      if (this.token() || this.error()) {
        this.generating.set(false);
      }
    });
    this.destroyRef.onDestroy(() => this.store.dispatch(resetMcpToken()));
  }

  protected generateToken() {
    if (this.generating()) {
      return;
    }
    this.generating.set(true);
    // Brand-aware so the credentials list reads e.g. "Klique MCP Server"; the
    // effect keeps request handling generic.
    this.store.dispatch(generateMcpToken({label: `${this.brandName()} MCP Server`}));
  }
}
