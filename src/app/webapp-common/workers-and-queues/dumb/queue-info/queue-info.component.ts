import {
  ChangeDetectorRef,
  Component,
  computed,
  HostListener,
  input,
  output,
  inject,
  signal,
} from '@angular/core';
import {CdkDragDrop} from '@angular/cdk/drag-drop';
import {MatDialog} from '@angular/material/dialog';
import {Queue} from '../../actions/queues.actions';
import {BlTasksService} from '~/business-logic/services/tasks.service';
import {SelectQueueComponent} from '@common/experiments/shared/components/select-queue/select-queue.component';
import {Task} from '~/business-logic/model/tasks/task';
import {MenuItemComponent} from '@common/shared/ui-components/panel/menu-item/menu-item.component';
import {MenuComponent} from '@common/shared/ui-components/panel/menu/menu.component';
import {RouterLink} from '@angular/router';
import {KliqueViewNavigationService} from '~/shared/services/klique-view-navigation.service';
import {SimpleTableComponent} from '@common/shared/ui-components/data/simple-table/simple-table.component';
import {
  ShowTooltipIfEllipsisDirective
} from '@common/shared/ui-components/indicators/tooltip/show-tooltip-if-ellipsis.directive';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {MatIconButton} from '@angular/material/button';
import {MatTab, MatTabGroup} from '@angular/material/tabs';
import {MatIconModule} from '@angular/material/icon';
import {ReplicaBadgeComponent} from '@common/shared/components/replica-badge/replica-badge.component';
import {badgesInView, groupsInView, TaskInView} from '@common/shared/components/replica-badge/replica-attribution';

@Component({
  selector: 'sm-queue-info',
  templateUrl: './queue-info.component.html',
  styleUrls: ['./queue-info.component.scss'],
  imports: [
    MenuItemComponent,
    MenuComponent,
    RouterLink,
    SimpleTableComponent,
    MatIconModule,
    ShowTooltipIfEllipsisDirective,
    TooltipDirective,
    MatIconButton,
    MatTab,
    MatTabGroup,
    ReplicaBadgeComponent
  ]
})
export class QueueInfoComponent {
  private changeDetector = inject(ChangeDetectorRef);
  private blTaskService = inject(BlTasksService);
  private dialog = inject(MatDialog);
  private kliqueNav = inject(KliqueViewNavigationService);

  selectedQueue = input<Queue>();
  queues = input<Queue[]>();
  // which copy of a scaled app each waiting task and each worker's task is (DAG-20857)
  private entryTasks = computed(() => (this.selectedQueue()?.entries ?? []).map(entry => entry.task as unknown as TaskInView));
  private workerTasks = computed(() =>
    (this.selectedQueue()?.workers ?? []).map(worker => (worker as unknown as {task?: TaskInView}).task));
  // one colour per app over both tabs, so a group reads the same in the tasks and the workers
  private groupColors = computed(() => groupsInView([...this.entryTasks(), ...this.workerTasks()]).color);
  protected entryBadges = computed(() => badgesInView(this.entryTasks(), {colors: this.groupColors()}));
  protected workerBadges = computed(() => badgesInView(this.workerTasks(), {colors: this.groupColors()}));
  deselectQueue = output();
  moveExperimentToTopOfQueue = output<Task>();
  moveExperimentToBottomOfQueue = output<Task>();
  moveExperimentToOtherQueue = output<{ queue: Queue, task: Task }>();
  removeExperimentFromQueue = output<Task>();
  moveExperimentInQueue = output<{
    task: string;
    current: number;
    previous: number;
  }>();

  public menuSelectedExperiment: Task;
  public menuOpen = signal(false);
  public menuPosition = signal<{ x: number; y: number }>(null);
  public readonly experimentsCols = [
    {header: '', class: ''},
    {header: '', class: ''}
  ];
  public readonly workersCols = [
    {header: 'NAME', class: ''},
    {header: 'IP', class: ''},
    {header: 'CURRENTLY EXECUTING', class: ''}
  ];

  @HostListener('document:click', ['$event'])
  clickHandler(event: MouseEvent) {
    if (event.button != 2) { // Bug in firefox: right click triggers `click` event
      this.menuOpen.set(false);
    }
  }

  get routerTab() {
    const url = new URL(window.location.href);
    return url.searchParams.get('tab');
  }

  findQueueById(id: string) {
    return this.queues().find(queue => queue.id === id);
  }

  deselectQueueClicked() {
    this.deselectQueue.emit();
  }

  openTaskLink(task: {id?: string; project?: {id?: string}}, event: MouseEvent) {
    event.preventDefault();
    if (!task?.id) {
      return;
    }
    this.kliqueNav.navigate(['/projects', task.project?.id ?? '*', 'tasks', task.id]);
  }

  experimentDropped(event: CdkDragDrop<unknown>) {
    this.moveExperimentInQueue.emit({
      task: (this.selectedQueue().entries[event.previousIndex].task as Task).id,
      current: event.currentIndex,
      previous: event.previousIndex
    });
  }

  openContextMenu(e: MouseEvent, task: Task) {
    this.menuSelectedExperiment = task;
    e.preventDefault();
    this.menuOpen.set(false);
    setTimeout(() => {
      this.menuPosition.set({x: e.clientX, y: e.clientY});
      this.menuOpen.set(true);
      this.changeDetector.detectChanges();
    }, 0);
  }

  moveToTop() {
    this.moveExperimentToTopOfQueue.emit(this.menuSelectedExperiment);
  }

  moveToBottom() {
    this.moveExperimentToBottomOfQueue.emit(this.menuSelectedExperiment);

  }

  moveToQueue() {
    this.enqueuePopup();
  }

  removeFromQueue() {
    this.removeExperimentFromQueue.emit(this.menuSelectedExperiment);
  }

  enqueuePopup() {
    this.dialog.open<SelectQueueComponent, unknown, { confirmed?: boolean; queue: Queue }>(SelectQueueComponent, {
      data: {
        taskIds: [this.menuSelectedExperiment.id],
        reference: this.menuSelectedExperiment.name
      },
      panelClass: 'dialog-md'
    }).afterClosed()
      .subscribe((res) => {
        if (res?.confirmed) {
          this.moveExperimentToOtherQueue.emit({queue: res.queue, task: this.menuSelectedExperiment});
          this.blTaskService.setPreviouslyUsedQueue(res.queue);
        }
      });
  }
}
