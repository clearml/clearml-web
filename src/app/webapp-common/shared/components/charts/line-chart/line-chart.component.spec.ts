import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import { Directive, Input } from '@angular/core';
import { BaseChartDirective } from 'ng2-charts';

import {LineChartComponent} from './line-chart.component';

@Directive({
  selector: 'canvas[baseChart]',
  standalone: true
})
class MockBaseChartDirective {
  @Input() type: any;
  @Input() data: any;
  @Input() options: any;
  @Input() plugins: any;
  update() {}
}

describe('LineChartComponent', () => {
  let component: LineChartComponent;
  let fixture: ComponentFixture<LineChartComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LineChartComponent],
      providers: [provideMockStore({})]
    })
    .overrideComponent(LineChartComponent, {
      remove: { imports: [BaseChartDirective] },
      add: { imports: [MockBaseChartDirective] }
    })
      .compileComponents();
  });

  beforeEach(() => {
    fixture   = TestBed.createComponent(LineChartComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('titles the right axis "Total" unless secondAxisLabel says otherwise', () => {
    const date = '2026-10-16T11:00:00.000Z';
    fixture.componentRef.setInput('data', [
      {topicID: 'cpu', topicName: 'CPU', topic: 0, dates: [{date, value: 60}]},
      {topicID: 'n', topicName: 'Instances reporting', topic: 1, secondAxis: true, dates: [{date, value: 3}]},
    ]);
    const rightAxisTitle = () => (component.lineChartOptions().scales['y1'].title as {text: string}).text;
    expect(rightAxisTitle()).toBe('Total');
    fixture.componentRef.setInput('secondAxisLabel', 'Instances');
    expect(rightAxisTitle()).toBe('Instances');
  });

  it('shows a point\'s tooltipValue in the tooltip instead of its formatted value', () => {
    fixture.componentRef.setInput('unit', '%');
    component['externalTooltipHandler']({
      chart: {canvas: {getBoundingClientRect: () => ({left: 0, top: 0})}},
      tooltip: {
        opacity: 1, title: [], caretX: 0, caretY: 0, height: 10, labelColors: [{}, {}],
        dataPoints: [
          {datasetIndex: 0, dataset: {}, raw: {date: '2026-10-16T11:00:00.000Z', value: 60, tooltipValue: '50% (1 of 2 instances)'}},
          {datasetIndex: 1, dataset: {}, raw: {date: '2026-10-16T11:00:00.000Z', value: 80}},
        ],
      },
    } as unknown as Parameters<LineChartComponent['externalTooltipHandler']>[0]);
    expect(component['tooltipData']().dataPoints.map(point => point.formattedValue))
      .toEqual(['50% (1 of 2 instances)', '80 %']);
  });
});
