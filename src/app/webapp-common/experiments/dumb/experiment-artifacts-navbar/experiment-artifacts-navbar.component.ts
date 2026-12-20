import {Component, inject, input, computed} from '@angular/core';
import {ActiveSectionEnum} from '@common/experiments/experiment.consts';
import {Artifact} from '~/business-logic/model/tasks/artifact';
import {IModelInfo} from '../../shared/common-experiment-model.model';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {MatExpansionPanel, MatExpansionPanelHeader} from '@angular/material/expansion';
import {safeAngularUrlParameterPipe} from '@common/shared/pipes/safeAngularUrlParameter.pipe';
import {MatIcon} from '@angular/material/icon';
import {MatNavList} from '@angular/material/list';
import {NavListArrowKeyNavDirective} from '@common/shared/ui-components/directives/nav-list-arrow-key-nav.directive';

@Component({
    selector: 'sm-experiment-artifacts-navbar',
    templateUrl: './experiment-artifacts-navbar.component.html',
    styleUrls: ['./experiment-artifacts-navbar.component.scss'],
    imports: [
        MatExpansionPanel,
        MatExpansionPanelHeader,
        MatNavList,
        NavListArrowKeyNavDirective,
        RouterLink,
        safeAngularUrlParameterPipe,
        MatIcon
    ]
})
export class ExperimentArtifactsNavbarComponent {
  public route = inject(ActivatedRoute);

  readonly DATA_AUDIT_TABLE = 'data-audit-table';
  public ACTIVE_SECTIONS    = ActiveSectionEnum;

  artifacts = input<Artifact[]>();
  selectedArtifactKey = input();
  outputModels = input<IModelInfo[]>();
  inputModels = input<IModelInfo[]>();
  editable = input();
  activeSection = input<ActiveSectionEnum>();
  routerConfig = input<string[]>();

  noItemsMode = computed( () => this.outputModels()?.length === 0 && this.inputModels()?.length === 0);
  dataAuditArtifacts = computed( () => this.artifacts()?.filter(artifact => artifact.type === this.DATA_AUDIT_TABLE));
  otherArtifacts = computed( () => this.artifacts()?.filter(artifact => artifact.type !== this.DATA_AUDIT_TABLE));

  protected activateOnEnter(event: Event): void {
    (event.currentTarget as HTMLElement).click();
  }
}
