import {Component, computed, inject, input, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {DatePipe} from '@angular/common';
import {catchError, map, of, Subject, switchMap} from 'rxjs';
import {RouterLink} from '@angular/router';
import {MatMenu, MatMenuTrigger} from '@angular/material/menu';
import {AppInstanceAttribution, REPLICA_MAIN_LOADER, ReplicaMain} from './replica-attribution';
import {TIME_FORMAT_STRING} from '@common/constants';

// the number of group-<n> colour pairs in the stylesheet
const GROUP_COLORS = 6;

/**
 * "Main · N instances" / "Replica n" next to a task of a scaled app (DAG-20857). Every replica
 * carries its main's name, so the badge says which copy a row is. Clicking it lists the whole
 * autoscale group, each task linked, without changing how the view lists its tasks.
 */
@Component({
  selector: 'sm-replica-badge',
  templateUrl: './replica-badge.component.html',
  styleUrls: ['./replica-badge.component.scss'],
  imports: [MatMenu, MatMenuTrigger, RouterLink, DatePipe],
})
export class ReplicaBadgeComponent {
  private loader = inject(REPLICA_MAIN_LOADER, {optional: true});

  attribution = input<AppInstanceAttribution>();
  /** The task of the row the badge is on: marked in the group list */
  taskId = input<string>();
  /**
   * Rows of the view that share the attribution's app instance. Given: the main shows the count
   * and only when it has replicas in view. Not given (a paged task list): the attribution of a
   * main is only passed for a main that has scaled, and the badge reads "Main".
   */
  groupSize = input<number>();
  /** Set where the main is not in view: "Replica n of <mainName>" */
  mainName = input<string>();
  /** The group's colour in the view (GroupsInView.color): the main and its replicas share it */
  color = input<number>();

  protected readonly timeFormat = TIME_FORMAT_STRING;
  protected interactive = !!this.loader;
  protected group = signal<ReplicaMain | null>(null);
  protected loading = signal(false);
  private loadedFor: string;
  private opened = new Subject<string>();

  /** The group's members as the list shows them */
  protected members = computed(() => (this.group()?.members ?? []).map(member => ({
    ...member,
    label: member.replica ? `Replica${member.number ? ` ${member.number}` : ''}` : 'Main',
    current: member.id === this.taskId(),
  })));

  protected colorClass = computed(() => this.color() === undefined ? '' : `group-${this.color() % GROUP_COLORS}`);
  protected isReplica = computed(() => !!this.attribution()?.replica);

  protected label = computed(() => {
    const attribution = this.attribution();
    if (!attribution?.app_instance) {
      return null;
    }
    if (attribution.replica) {
      const number = attribution.replica_number ? ` ${attribution.replica_number}` : '';
      return `Replica${number}${this.mainName() ? ` of ${this.mainName()}` : ''}`;
    }
    const size = this.groupSize();
    if (size === undefined) {
      return 'Main';
    }
    return size > 1 ? `Main · ${size} instances` : null;
  });

  constructor() {
    // a newer open supersedes a read still in flight
    this.opened.pipe(
      switchMap(mainId => this.loader(mainId).pipe(
        map(group => ({mainId, group})),
        catchError(() => of({mainId, group: undefined as ReplicaMain}))
      )),
      takeUntilDestroyed()
    ).subscribe(({mainId, group}) => {
      // the row may have been given another app instance since
      if (mainId !== this.attribution()?.app_instance) {
        return;
      }
      if (group !== undefined) {
        this.group.set(group);
      }
      this.loading.set(false);
    });
  }

  /** The group is read when the list opens, and again on every later open */
  protected load() {
    const mainId = this.attribution()?.app_instance;
    if (this.loadedFor !== mainId) {
      this.group.set(null);
    }
    this.loadedFor = mainId;
    this.loading.set(true);
    this.opened.next(mainId);
  }

  /** Clicks on the list's text keep it open; a link closes it as it navigates */
  protected keepOpen(event: MouseEvent) {
    if (!(event.target as Element)?.closest('a')) {
      event.stopPropagation();
    }
  }
}
