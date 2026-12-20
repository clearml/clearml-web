import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild
} from '@angular/core';
import {Store} from '@ngrx/store';
import {
  selectSelectedExperimentFromRouter
} from '../../reducers';
import {filter} from 'rxjs/operators';
import {IExperimentInfo} from '~/features/experiments/shared/experiment-info.model';
import {selectSelectedExperiment} from '~/features/experiments/reducers';
import {
  resetOutput,
} from '../../actions/common-experiment-output.actions';
import {ExperimentLogInfoComponent} from '../../dumb/experiment-log-info/experiment-log-info.component';
import {RefreshService} from '@common/core/services/refresh.service';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {selectThemeMode} from '@common/core/reducers/view.reducer';
import {MatFormField} from '@angular/material/form-field';
import {MatIcon} from '@angular/material/icon';
import {MatButton} from '@angular/material/button';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {MatInput} from '@angular/material/input';
import {
  ShowTooltipIfEllipsisDirective
} from '@common/shared/ui-components/indicators/tooltip/show-tooltip-if-ellipsis.directive';
import {injectDispatch} from '@ngrx/signals/events';
import {
  experimentOutputLogEvents,
  ExperimentOutputLogStore
} from './experiment-output-log.store';

@Component({
  selector: 'sm-experiment-output-log',
  templateUrl: './experiment-output-log.component.html',
  styleUrls: ['./experiment-output-log.component.scss'],
  providers: [ExperimentOutputLogStore],
  imports: [
    ExperimentLogInfoComponent,
    MatFormField,
    MatIcon,
    MatButton,
    TooltipDirective,
    MatInput,
    ShowTooltipIfEllipsisDirective
  ]
})
export class ExperimentOutputLogComponent {
  private store = inject(Store);
  private refresh = inject(RefreshService);
  private readonly destroy = inject(DestroyRef);
  protected readonly logStore = inject(ExperimentOutputLogStore);
  private readonly dispatcher = injectDispatch(experimentOutputLogEvents);

  showHeader = input(true);
  experiment = input<IExperimentInfo>();

  scrolledToBottom = output();


  protected log = this.logStore.log;
  protected logBeginning = this.logStore.beginningOfLog;
  protected filter = this.logStore.logFilter;
  protected fetching = this.logStore.loading;

  private selectedExperiment = this.store.selectSignal(selectSelectedExperiment);
  private experimentId = this.store.selectSignal(selectSelectedExperimentFromRouter);
  protected theme = this.store.selectSignal(selectThemeMode);

  protected creator = this.logStore.creator;
  protected hasLog = this.logStore.hasLog;
  private logRef = viewChild(ExperimentLogInfoComponent);
  protected logState = computed(() => ({
    log: this.log(),
    loading: this.fetching
  }));

  protected currExperiment = computed(() => {
    if (this.experiment()) {
      return this.experiment();
    } else {
      if (this.experimentId() === this.selectedExperiment()?.id) {
        return this.selectedExperiment();
      } else if (this.experimentId()) {
        return {id: this.experimentId()};
      } else return null;
    }
  });

  protected currExperimentId = computed((): string => this.experiment()?.id ?? this.experimentId());
  protected currExperimentStartedTime = computed(() => this.currExperiment()?.started);
  private prevStartedTime: string;

  constructor() {
    effect(() => {
      if (this.currExperimentId()) {
        this.prevStartedTime = null;
        untracked(() => {
          this.fetchLog(this.currExperimentId());
        });
      } else {
        untracked(() => {
          this.dispatcher.resetLog();
        });
      }
    });

    effect(() => {
      // `started` is cleared by tasks.reset and rewritten by a re-run, so a change to it means
      // "the log we are showing is no longer this task's log". Normalising to null matters: a
      // reset drops the field, and the previous `&& currExperimentStartedTime()` guard turned
      // exactly that case into a no-op, leaving the killed run's log on screen (DAG-20264).
      const startedTime = this.currExperimentStartedTime() ?? null;
      if (!this.prevStartedTime) {
        // Nothing to compare against yet - the id effect above has already fetched for this task.
        this.prevStartedTime = startedTime;
      } else if (!startedTime) {
        untracked(() => {
          this.discardResetLog();
          this.prevStartedTime = null;
        });
      } else if (startedTime !== this.prevStartedTime) {
        // re-run: there is a new run to read, and its events are written, not deleted, so the
        // backend has them by the time it answers
        untracked(() => {
          this.fetchLog(this.currExperimentId());
          this.prevStartedTime = startedTime;
        });
      }
    });


    this.refresh.tick
      .pipe(
        takeUntilDestroyed(),
        filter(autoRefresh => autoRefresh !== null && !this.logState().loading() && !!this.currExperiment()?.id && (!this.logRef() || this.logRef().atEnd || autoRefresh === false)))
      .subscribe(() => this.dispatcher.getLogs({
          id: this.currExperiment().id,
          direction: 'prev',
          refresh: true
        })
);

    this.destroy.onDestroy(() => {
      this.dispatcher.resetLog();
      this.store.dispatch(resetOutput());
    });
  }


  fetchLog(id: string) {
    this.store.dispatch(resetOutput());
    this.dispatcher.getLogs({id, direction: null});
    this.logRef()?.reset();
  }

  /**
   * `started` went away, which only happens on tasks.reset. Deliberately does not re-read
   * events.get_task_log: the backend deletes the run's events asynchronously, so a fetch issued now
   * races that delete and usually returns the very log we are trying to drop. We already know the
   * answer - a task that has been reset has no log - so empty it locally, the way the scalars,
   * plots and debug-samples panes already do off resetOutput() (DAG-20264).
   */
  private discardResetLog() {
    this.store.dispatch(resetOutput());
    this.dispatcher.setLogEmpty();
  }

  public filterLog(event: KeyboardEvent) {
    this.dispatcher.setLogFilter({filter: (event.target as HTMLInputElement).value});
  }

  getLogs({direction, from}: { direction: string; from?: number }) {
    this.dispatcher.getLogs({id: this.currExperiment().id, direction, from, refresh: !from});
  }

  downloadLog() {
    this.dispatcher.downloadLog({id: this.currExperiment().id});
  }
}
