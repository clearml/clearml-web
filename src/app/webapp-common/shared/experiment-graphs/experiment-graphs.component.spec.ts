import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {provideRouter} from '@angular/router';
import {ExtFrame} from '@common/shared/single-graph/plotly-graph-base';
import {GroupedList} from '@common/tasks/tasks.model';
import {setGraphsPerRow} from '@common/experiments/actions/common-experiment-output.actions';
import {experimentOutputInitState} from '@common/experiments/reducers/experiment-output.reducer';
import {ExperimentGraphsComponent} from './experiment-graphs.component';

const defaultGraphHeight = 450;
const defaultGraphsPerRow = 2;

const frame = (metric: string, variant: string): ExtFrame => ({
  metric,
  variant,
  iter: 0,
  data: [{x: [1, 2], y: [1, 2], type: 'scatter'}],
  layout: {title: {text: variant}}
} as unknown as ExtFrame);

// two metrics, the first holding two variants - the shape that renders more than one
// .single-graph-container inside a single .single-graph while grouped
const splitMetrics: Record<string, ExtFrame[]> = {
  'Session :monitor:machine': [frame('Session :monitor:machine', 'cpu_0'), frame('Session :monitor:machine', 'cpu_1')],
  Latency: [frame('Latency', 'p50')]
};

const list = {'Session :monitor:machine': {cpu_0: {}, cpu_1: {}}, Latency: {p50: {}}} as unknown as GroupedList;

const initialState = {
  experiments: {output: experimentOutputInitState},
  router: {params: {experimentId: 'task-1', projectId: 'proj-1'}},
  views: {plotlyReady: false},
  experimentsCompare: {charts: {}},
  auth: {}
};

describe('ExperimentGraphsComponent', () => {
  let fixture: ComponentFixture<ExperimentGraphsComponent>;
  let component: ExperimentGraphsComponent;
  let store: MockStore;

  const create = (metrics: Record<string, ExtFrame[]> | undefined, grouped: boolean) => {
    fixture = TestBed.createComponent(ExperimentGraphsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('list', list);
    fixture.componentRef.setInput('hiddenList', []);
    fixture.componentRef.setInput('isGroupGraphs', grouped);
    fixture.componentRef.setInput('groupBy', grouped ? 'none' : 'metric');
    fixture.componentRef.setInput('metrics', metrics);
    fixture.detectChanges();
  };

  const switchMode = (grouped: boolean) => {
    fixture.componentRef.setInput('isGroupGraphs', grouped);
    fixture.componentRef.setInput('groupBy', grouped ? 'none' : 'metric');
    fixture.detectChanges();
  };

  const query = (selector: string) =>
    Array.from(fixture.nativeElement.querySelectorAll(selector)) as HTMLElement[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ExperimentGraphsComponent],
      providers: [provideRouter([]), provideMockStore({initialState})]
    });
    store = TestBed.inject(MockStore);
  });

  it('renders one container per frame in each layout', () => {
    create(splitMetrics, true);
    expect(query('.metric-group-container').length).toBe(2);
    expect(query('.single-graph-container').length).toBe(3);
    expect(query('.metric-group-header').length).toBe(2);
  });

  describe('layout state on a groupBy switch', () => {
    it('clears inline sizes from both container types', () => {
      create(splitMetrics, true);
      // a user resize writes inline sizes on the element the current layout sizes
      query('.single-graph-container').forEach(el => {
        el.style.width = '800px';
        el.style.height = '700px';
      });
      query('.metric-group-container').forEach(el => {
        el.style.width = '800px';
        el.style.height = '700px';
      });

      switchMode(false);

      [...query('.metric-group-container'), ...query('.single-graph-container')].forEach(el => {
        expect(el.style.width).toBe('');
        expect(el.style.height).toBe('');
      });
    });

    it('resets graphsPerRow to the default and reports it to the store', () => {
      create(splitMetrics, true);
      component['graphsPerRow'].set(1);
      const dispatch = vi.spyOn(store, 'dispatch');

      switchMode(false);

      expect(component['graphsPerRow']()).toBe(defaultGraphsPerRow);
      expect(dispatch).toHaveBeenCalledWith(setGraphsPerRow({graphsPerRow: defaultGraphsPerRow}));
    });

    it('resets a resized height to the default', () => {
      create(splitMetrics, true);
      component.height = 800;

      switchMode(false);

      expect(component.height).toBe(defaultGraphHeight);
    });

    it('expands groups collapsed in the grouped layout', () => {
      create(splitMetrics, true);
      // group headers only exist while grouped, so a collapsed group would stay hidden forever
      const group = query('.metric-group-container .graph-id > div')[0];
      component.collapseGroup(group as HTMLDivElement);
      expect(group.classList).toContain('group-collapsed');

      switchMode(false);

      expect(query('.group-collapsed').length).toBe(0);
    });
  });

  describe('resize ghosts', () => {
    // angular-resizable-element clones the dragged container into a plain DOM ghost and only
    // removes it on resizeEnd; a re-render mid drag strands the clone inside .single-graph
    const plantGhost = () => {
      const container = query('.single-graph-container')[0];
      const ghost = container.cloneNode(true) as HTMLElement;
      ghost.classList.add('resize-ghost-element', 'resize-active');
      container.style.visibility = 'hidden';
      container.classList.add('resize-active');
      container.parentElement.appendChild(ghost);
      return container;
    };

    it('drops a stranded ghost on a mode change and restores the source container', () => {
      create(splitMetrics, true);
      const container = plantGhost();
      expect(query('.resize-ghost-element').length).toBe(1);

      switchMode(false);

      expect(query('.resize-ghost-element').length).toBe(0);
      expect(container.style.visibility).toBe('');
      expect(container.classList).not.toContain('resize-active');
      expect(component.activeResizeElement).toBeNull();
    });

    it('drops a ghost whose dragged element is gone when the data changes', () => {
      create(splitMetrics, true);
      plantGhost();
      // the source element was destroyed by the re-render, so resizeEnd will never fire
      component.activeResizeElement = document.createElement('div');

      fixture.componentRef.setInput('metrics', {...splitMetrics, Extra: [frame('Extra', 'v')]});
      fixture.detectChanges();

      expect(query('.resize-ghost-element').length).toBe(0);
      expect(component.activeResizeElement).toBeNull();
    });

    it('keeps the ghost of a live drag when the data changes', () => {
      create(splitMetrics, true);
      const container = plantGhost();
      component.activeResizeElement = container as HTMLDivElement;

      fixture.componentRef.setInput('metrics', {...splitMetrics, Extra: [frame('Extra', 'v')]});
      fixture.detectChanges();

      expect(query('.resize-ghost-element').length).toBe(1);
      expect(component.activeResizeElement).toBe(container);
    });
  });

  describe('user-defined chart size', () => {
    it('keeps the default height when there is no data', () => {
      create(undefined, false);

      expect(component.height).toBe(defaultGraphHeight);
      expect(Number.isFinite(component.height)).toBe(true);
    });

    it('keeps the default height when the data carries no layout size', () => {
      create(splitMetrics, true);

      expect(component.height).toBe(defaultGraphHeight);
      expect(component['maxUserWidth']()).toBe(0);
      expect(component['maxUserHeight']()).toBe(0);
    });

    it('takes the height from the data when charts define one', () => {
      const sized = {Latency: [{...frame('Latency', 'p50'), layout: {title: {text: 'p50'}, height: 555}} as unknown as ExtFrame]};
      create(sized, true);

      expect(component.height).toBe(555);
    });
  });
});
