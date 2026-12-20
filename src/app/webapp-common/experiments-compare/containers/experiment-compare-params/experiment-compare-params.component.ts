import {Component, DestroyRef, inject, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {selectExperimentsParams} from '../../reducers';
import {filter} from 'rxjs/operators';
import {ExperimentCompareTree, ExperimentCompareTreeSection, IExperimentDetail} from '~/features/experiments-compare/experiments-compare-models';
import {ExperimentParams} from '../../shared/experiments-compare-details.model';
import {convertDesignFromExperiments, convertExperimentsArraysParams, getAllKeysEmptyObject, isParamsConverted} from '../../jsonToDiffConvertor';
import {ExperimentCompareBase} from '../experiment-compare-base';
import {paramsActions} from '../../actions/experiments-compare-params.actions';
import {LIMITED_VIEW_LIMIT} from '@common/experiments-compare/experiments-compare.constants';
import {EntityTypeEnum} from '~/shared/constants/non-common-consts';
import {PortalComponent} from '@common/shared/portal/portal.component';
import {
  CompareCardListComponent
} from '@common/experiments-compare/dumbs/compare-card-list/compare-card-list.component';
import {
  ExperimentCompareGeneralDataComponent
} from '@common/experiments-compare/dumbs/experiment-compare-general-data/experiment-compare-general-data.component';
import {SearchComponent} from '@common/shared/ui-components/inputs/search/search.component';
import {PushPipe} from '@ngrx/component';
import {CdkFixedSizeVirtualScroll, CdkVirtualForOf, CdkVirtualScrollViewport} from '@angular/cdk/scrolling';
import {CompareCardHeaderDirective} from '@common/experiments-compare/dumbs/compare-card-header.directive';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {CompareCardBodyDirective} from '@common/experiments-compare/dumbs/compare-card-body.directive';
import {MatIconButton} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {InlineDiffComponent} from '@common/experiments-compare/dumbs/inline-diff/inline-diff.component';

@Component({
  selector: 'sm-experiment-compare-params',
  templateUrl: './experiment-compare-params.component.html',
  styleUrls: ['../experiment-compare-base.component.scss', './experiment-compare-params.component.scss', '../../cdk-drag.scss'],
  imports: [
    PortalComponent,
    CompareCardListComponent,
    ExperimentCompareGeneralDataComponent,
    SearchComponent,
    MatIconModule,
    PushPipe,
    CdkFixedSizeVirtualScroll,
    CompareCardHeaderDirective,
    TooltipDirective,
    CompareCardBodyDirective,
    CdkVirtualScrollViewport,
    CdkVirtualForOf,
    MatIconButton,
    InlineDiffComponent
  ]
})
export class ExperimentCompareParamsComponent extends ExperimentCompareBase implements OnInit {
  private destroyRef = inject(DestroyRef);

  protected readonly showEllipsis = signal(true);
  protected override entityType: EntityTypeEnum = this.activeRoute.snapshot.parent.parent.data.entityType;
  override experiments$ = this.store.select(selectExperimentsParams);

  ngOnInit() {
    this.onInit();

    this.taskIds$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(experimentIds => this.store.dispatch(paramsActions.experimentListUpdated({
        ids: experimentIds.slice(0, LIMITED_VIEW_LIMIT),
        entity: this.entityType
      })));

    this.experiments$
      .pipe(
        filter(experiments => !!experiments?.length),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(experiments => {
        this.extractTags(experiments);
        this.originalExperiments = experiments.reduce((acc, experiment) => {
          acc[experiment.id] = isParamsConverted(experiment.hyperparams) ? this.originalExperiments[experiment.id] : experiment;
          return acc;
        }, {} as Record<string, IExperimentDetail | ExperimentParams>);
        const experimentList = convertDesignFromExperiments(
          Object.values(this.originalExperiments)
            .map(experiment => convertExperimentsArraysParams(experiment, this.originalExperiments[experiments[0].id])));
        this.resetComponentState(experimentList);
        this.calculateTree(experimentList);
      });
  }

  buildCompareTree(experiments: ExperimentParams[]): ExperimentCompareTree {
    const mergedExperiment = getAllKeysEmptyObject(experiments);
    return experiments
      .reduce((acc, cur) => {
        (acc as Record<string, {'hyper-params': ExperimentCompareTreeSection}>)[cur.id] = {
          'hyper-params': this.buildSectionTree(cur, this.entityType === EntityTypeEnum.model ? 'design' : 'hyperparams', mergedExperiment)
        };

        return acc;
      }, {} as ExperimentCompareTree);
  }

  protected toggleEllipsis() {
    this.showEllipsis.update(showEllipsis => !showEllipsis);
  }
}
