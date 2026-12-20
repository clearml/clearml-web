import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideMockStore} from '@ngrx/store/testing';
import {Queue} from '~/business-logic/model/queues/queue';
import {SearchResultQueueComponent} from './search-result-queue.component';
import {QueueWithBudgetState} from '@common/experiments/shared/components/select-queue/queue-policy-budget';

describe('SearchResultQueueComponent', () => {
  let fixture: ComponentFixture<SearchResultQueueComponent>;

  const render = (queue: Queue & QueueWithBudgetState) => {
    fixture.componentRef.setInput('entity', queue);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SearchResultQueueComponent],
      providers: [provideMockStore({})]
    }).compileComponents();
    fixture = TestBed.createComponent(SearchResultQueueComponent);
  });

  it('shows the autoscaler indication for a queue with an autoscaler_* system tag', () => {
    const el = render({id: 'q1', name: 'gpu', system_tags: ['Autoscaler_aws'], workers: [], entries_count: 0});
    expect(el.querySelector('[data-id="searchResultAutoscaler"]')?.textContent).toContain('Autoscaler');
  });

  it('shows the autoscaler indication even when the queue has no workers or entries', () => {
    const el = render({id: 'q1', name: 'gpu', system_tags: ['autoscaler_gcp']});
    expect(el.querySelector('[data-id="searchResultAutoscaler"]')).toBeTruthy();
  });

  it('does not show the autoscaler indication for a regular queue', () => {
    const el = render({id: 'q1', name: 'default', system_tags: ['default'], workers: [], entries_count: 2});
    expect(el.querySelector('[data-id="searchResultAutoscaler"]')).toBeNull();
    expect(el.querySelector('[data-id="searchResultQueueCount"]')?.textContent).toContain('2 in queue');
  });

  it('shows a near budget badge for a queue whose policy is near its time budget', () => {
    const el = render({id: 'q1', name: 'cv-train', workers: [], entries_count: 0, budget_state: 'near'});
    expect(el.querySelector('[data-id="searchResultNearBudget"]')?.textContent).toContain('Near budget');
    expect(el.querySelector('[data-id="searchResultBudgetExceeded"]')).toBeNull();
  });

  it('shows a budget exceeded badge from the queue itself, without the policy budgets', () => {
    const el = render({id: 'q1', name: 'gpu-pool', profile_connection: {policy: 'pol1', budget_exceeded: true}});
    expect(el.querySelector('[data-id="searchResultBudgetExceeded"]')?.textContent).toContain('Budget exceeded');
  });

  it('shows no budget badge for a queue without a policy budget state', () => {
    const el = render({id: 'q1', name: 'default', workers: [], entries_count: 2});
    expect(el.querySelector('[data-id="searchResultNearBudget"], [data-id="searchResultBudgetExceeded"]')).toBeNull();
  });
});
