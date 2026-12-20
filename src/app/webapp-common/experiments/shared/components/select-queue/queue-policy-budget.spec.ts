import {policyBudgetsById, QueuePolicyBudget, queueBudgetInfo, queueBudgetState} from './queue-policy-budget';

const budget = (overrides: Partial<QueuePolicyBudget> = {}): QueuePolicyBudget => ({
  policyId: 'pol1', hours: 600, period: 'month', usedHours: 300, remainingHours: 300,
  periodEnd: '2026-12-01T00:00:00Z', exceeded: false, ...overrides
});
const connection = {policy: 'pol1', policy_name: 'Vision'};

describe('queueBudgetInfo', () => {
  it('has nothing for a queue without a policy, a budget, or one the user may not see', () => {
    expect(queueBudgetInfo(null, {pol1: budget()})).toBeNull();
    expect(queueBudgetInfo({policy: 'pol2'}, {pol1: budget()})).toBeNull();
    expect(queueBudgetInfo(connection, {})).toBeNull();
    expect(queueBudgetInfo(connection, null)).toBeNull();
  });

  it('shows the share spent this period, with no state below the warning threshold', () => {
    expect(queueBudgetInfo(connection, {pol1: budget()})).toMatchObject({
      policyName: 'Vision', percent: 50, state: null, exceeded: false, periodLabel: 'this month'
    });
  });

  it('is near the budget from 80% spent', () => {
    expect(queueBudgetInfo(connection, {pol1: budget({usedHours: 479})}).state).toBeNull();
    expect(queueBudgetInfo(connection, {pol1: budget({usedHours: 480, period: 'week'})})).toMatchObject({
      state: 'near', percent: 80, periodLabel: 'this week'
    });
  });

  it('is exceeded when the policy or the queue says so, and caps the gauge at 100%', () => {
    expect(queueBudgetInfo(connection, {pol1: budget({usedHours: 612, exceeded: true})})).toMatchObject({state: 'exceeded', percent: 100});
    expect(queueBudgetInfo({...connection, budget_exceeded: true}, {pol1: budget({period: 'day'})}))
      .toMatchObject({state: 'exceeded', exceeded: true, periodLabel: 'today'});
  });
});

describe('queueBudgetState', () => {
  it('is the state of the policy budget, or what the queue says without one', () => {
    const budgets = policyBudgetsById([budget({usedHours: 500})]);
    expect(queueBudgetState(connection, budgets)).toBe('near');
    expect(queueBudgetState({policy: 'pol9', budget_exceeded: true}, budgets)).toBe('exceeded');
    expect(queueBudgetState({policy: 'pol9'}, budgets)).toBeNull();
    expect(queueBudgetState(null, budgets)).toBeNull();
  });
});
