import {InjectionToken} from '@angular/core';
import {Observable} from 'rxjs';

/**
 * Which app instance a task belongs to, as workers.get_all and queues.get_all_ex return it on
 * the task of an app instance, its replicas and the worker of an app that runs its own
 * controller. Replicas carry their main's name, so this is what tells one scaled app from
 * several unrelated ones. Only the enterprise server returns it.
 */
export interface AppInstanceAttribution {
  /** the main instance id: the task's own id for the main */
  app_instance?: string;
  replica?: boolean;
  /** stable, never reused; absent on replicas created before numbering */
  replica_number?: number;
}

/** The task's own replica fields, read by the task lists (see EXTRA_TASK_LIST_ONLY_FIELDS) */
export interface TaskWithReplicaFields {
  id?: string;
  application?: {
    /** tasks.get_all_ex expands the reference to {id, name} */
    main_instance?: string | {id?: string; name?: string};
    replica_number?: number;
    /** on the main: how many replicas scale-out ever created */
    replicas_created?: number;
  };
}

/** The attribution of a task-list row: a replica, or a main that has scaled. Null otherwise. */
export const taskAttribution = (task: TaskWithReplicaFields): AppInstanceAttribution | null => {
  const app = task?.application;
  const mainInstance = typeof app?.main_instance === 'string' ? app.main_instance : app?.main_instance?.id;
  if (mainInstance) {
    return {app_instance: mainInstance, replica: true, replica_number: app.replica_number};
  }
  return app?.replicas_created ? {app_instance: task.id, replica: false} : null;
};

/** A task of a view, for its badge: the name only where a replica may stand without its main */
export interface TaskInView extends AppInstanceAttribution {
  id?: string;
  name?: string;
}

export interface GroupsInView {
  /** app instance -> how many rows of the view belong to it: its main and its replicas */
  size: Map<string, number>;
  /**
   * app instance -> the task of its main row. One per group: an app that runs its own controller
   * has two tasks that are not replicas, the instance and the worker it runs, and both are
   * attributed to the instance. The instance's own task is the main, as the group list has it.
   */
  mains: Map<string, string>;
  /**
   * app instance -> its colour in the view, by first appearance: a group's rows can be apart
   * (a view keeps its sort), and its badges share the colour so they read as one app
   */
  color: Map<string, number>;
}

export const groupsInView = (tasks: TaskInView[]): GroupsInView => {
  const mains = new Map<string, string>();
  for (const task of tasks) {
    if (task?.app_instance && !task.replica && (task.id === task.app_instance || !mains.has(task.app_instance))) {
      mains.set(task.app_instance, task.id);
    }
  }
  const size = new Map<string, number>();
  const color = new Map<string, number>();
  for (const task of tasks) {
    if (!inGroup(task, mains)) {
      continue;
    }
    size.set(task.app_instance, (size.get(task.app_instance) ?? 0) + 1);
    if (!color.has(task.app_instance)) {
      color.set(task.app_instance, color.size);
    }
  }
  return {size, mains, color};
};

/** A replica, or the main row of its group: the other task of a group that is not a replica has no badge */
const inGroup = (task: TaskInView, mains: Map<string, string>) =>
  !!task?.app_instance && (task.replica || mains.get(task.app_instance) === task.id);

/** What sm-replica-badge takes for one row */
export interface ReplicaBadge {
  attribution: AppInstanceAttribution;
  groupSize?: number;
  color?: number;
  mainName?: string;
}

/**
 * task id -> its badge, for the rows that have one. `sized`: the view lists whole groups, so the
 * main counts its group and a replica without its main is named after it. A paged task list is
 * not sized: its main reads "Main". `colors` overrides the view's own, to share them between views.
 */
export const badgesInView = (
  tasks: TaskInView[],
  {sized = true, colors}: {sized?: boolean; colors?: Map<string, number>} = {}
): Map<string, ReplicaBadge> => {
  const groups = groupsInView(tasks);
  const badges = new Map<string, ReplicaBadge>();
  for (const task of tasks) {
    if (!task?.id || !inGroup(task, groups.mains)) {
      continue;
    }
    const {app_instance, replica, replica_number} = task;
    badges.set(task.id, {
      attribution: {app_instance, replica, replica_number},
      groupSize: sized ? groups.size.get(app_instance) : undefined,
      color: (colors ?? groups.color).get(app_instance),
      mainName: sized && replica && !groups.mains.has(app_instance) ? task.name : undefined,
    });
  }
  return badges;
};

/** One task of an autoscale group, as the badge's group list shows it */
export interface ReplicaGroupMember {
  id: string;
  replica: boolean;
  /** the replica's number; absent on the main and on replicas created before numbering */
  number?: number;
  /** as the task lists label it */
  status?: string;
  /** the agent that runs it */
  machine?: string;
  /** router commands to the task */
  link: unknown[];
}

/** What a badge's group list shows: the main and its group */
export interface ReplicaMain {
  id: string;
  name: string;
  owner?: string;
  started?: string;
  running?: number;
  pending?: number;
  /** router commands to the main's instance page */
  link: unknown[];
  /** the main first, then the replicas by number */
  members?: ReplicaGroupMember[];
  /** the group had more members than were listed */
  truncated?: boolean;
}

/**
 * Loads an autoscale group by its main for the badge's group list. Provided by the enterprise
 * app (apps.get_instance_info, apps.get_instance_group_metrics): without it a badge is a plain
 * label.
 */
export const REPLICA_MAIN_LOADER = new InjectionToken<(mainId: string) => Observable<ReplicaMain | null>>('REPLICA_MAIN_LOADER');

/**
 * Task fields the task lists add to their only_fields for the badges. Provided by the enterprise
 * app only: a server without them refuses a projection on a field the Task does not have.
 */
export const EXTRA_TASK_LIST_ONLY_FIELDS = new InjectionToken<string[]>('EXTRA_TASK_LIST_ONLY_FIELDS');

export const REPLICA_TASK_ONLY_FIELDS = [
  'application.main_instance',
  'application.replica_number',
  'application.replicas_created',
];
