import {InjectionToken} from '@angular/core';
import {Observable} from 'rxjs';

/** The time budget of a resource policy, as the enqueue dialog shows it for the policy's queues */
export interface QueuePolicyBudget {
  policyId: string;
  /** Budget hours per period */
  hours: number;
  /** Calendar period in UTC */
  period: 'day' | 'week' | 'month';
  usedHours: number;
  remainingHours: number;
  /** When the budget resets (UTC) */
  periodEnd: string;
  exceeded: boolean;
}

/**
 * Loads the time budgets of the policies the user may see. Provided by editions with resource policies:
 * without it the enqueue dialog shows no budget information
 */
export const QUEUE_POLICY_BUDGETS = new InjectionToken<() => Observable<QueuePolicyBudget[]>>('QueuePolicyBudgets');

/** A policy that spent this share of its budget is near it: the server's default threshold for its budget alarm */
export const NEAR_BUDGET_PERCENT = 80;

export type QueueBudgetState = 'near' | 'exceeded';

export interface QueueBudgetInfo extends QueuePolicyBudget {
  policyName: string;
  /** Share of the budget spent, 0-100 */
  percent: number;
  state: QueueBudgetState | null;
  /** "this month" */
  periodLabel: string;
}

const PERIOD_LABELS: Record<QueuePolicyBudget['period'], string> = {day: 'today', week: 'this week', month: 'this month'};

/** The budget of a queue's policy, or null for a queue without a policy, a budget, or one the user may not see */
export function queueBudgetInfo(
  connection: {policy?: string; policy_name?: string; budget_exceeded?: boolean},
  budgets: Record<string, QueuePolicyBudget>
): QueueBudgetInfo | null {
  const budget = connection?.policy ? budgets?.[connection.policy] : null;
  if (!budget || !(budget.hours > 0)) {
    return null;
  }
  const exceeded = budget.exceeded || !!connection.budget_exceeded;
  const percent = exceeded ? 100 : Math.min(100, Math.max(0, budget.usedHours * 100 / budget.hours));
  return {
    ...budget,
    exceeded,
    policyName: connection.policy_name ?? '',
    percent,
    state: exceeded ? 'exceeded' : percent >= NEAR_BUDGET_PERCENT ? 'near' : null,
    periodLabel: PERIOD_LABELS[budget.period] ?? `this ${budget.period}`,
  };
}

/** Near or over budget, for a queue's badge. Without the budgets, what the queue itself says: whether it is over budget */
export function queueBudgetState(
  connection: {policy?: string; policy_name?: string; budget_exceeded?: boolean},
  budgets: Record<string, QueuePolicyBudget>
): QueueBudgetState | null {
  return queueBudgetInfo(connection, budgets)?.state ?? (connection?.budget_exceeded ? 'exceeded' : null);
}

/** A queue as a drop-down lists it, with the badge state of its policy's time budget */
export interface QueueWithBudgetState {
  budget_state?: QueueBudgetState | null;
}

/** Per policy id */
export const policyBudgetsById = (budgets: QueuePolicyBudget[]): Record<string, QueuePolicyBudget> =>
  Object.fromEntries((budgets ?? []).map(budget => [budget.policyId, budget]));
