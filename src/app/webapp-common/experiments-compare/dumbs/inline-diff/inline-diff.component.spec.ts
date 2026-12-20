import {describe, expect, it} from 'vitest';
import {TestBed} from '@angular/core/testing';
import {Component} from '@angular/core';
import {InlineDiffComponent, inlineDiffSegments} from './inline-diff.component';

const changed = (value: unknown, origin: unknown) => inlineDiffSegments(value, origin)
  .filter(segment => segment.changed)
  .map(segment => segment.value);

const text = (value: unknown, origin: unknown) => inlineDiffSegments(value, origin)
  .map(segment => segment.value)
  .join('');

describe('inlineDiffSegments', () => {
  it('highlights the changed words of a row', () => {
    const origin = '    logger.report_scalar(title="unified graph", series="series A", iteration=i)';
    const value = '    logger.report_scalar(title="unified / graph", series="series A", iteration=i)';

    expect(changed(value, origin)).toEqual(['/ ']);
    expect(text(value, origin)).toBe(value);
  });

  it('highlights only the changed part of a value', () => {
    expect(changed('value=0.13', 'value=0.1')).toEqual(['13']);
    expect(text('value=0.13', 'value=0.1')).toBe('value=0.13');
    expect(changed('  "batch_size": 64,', '  "batch_size": 32,')).toEqual(['64']);
  });

  it('leaves an unchanged row as a single plain segment', () => {
    const row = 'index ba07df1d..f81e73c2 100644';

    expect(inlineDiffSegments(row, row)).toEqual([{value: row}]);
  });

  it('leaves the row alone when there is no base row to compare to', () => {
    expect(inlineDiffSegments('a row', undefined)).toEqual([{value: 'a row'}]);
    expect(inlineDiffSegments('a row', null)).toEqual([{value: 'a row'}]);
  });

  it('leaves values which are not text alone', () => {
    expect(inlineDiffSegments(42, 43)).toEqual([{value: 42}]);
    expect(inlineDiffSegments(undefined, 'a row')).toEqual([{value: undefined}]);
    expect(inlineDiffSegments(null, 'a row')).toEqual([{value: null}]);
  });

  // DAG-21445: an object row, such as a parsed model design object where another model has a value, is
  // interpolated, which throws for a null-prototype object
  it('shows an object row as JSON', () => {
    const parsed = Object.assign(Object.create(null), {x: '1'});

    expect(inlineDiffSegments({dataDictionary: true}, {dataDictionary: true})).toEqual([{value: '{"dataDictionary":true}'}]);
    expect(inlineDiffSegments(parsed, undefined)).toEqual([{value: '{"x":"1"}'}]);
    expect(inlineDiffSegments([parsed], '5')).toEqual([{value: '[{"x":"1"}]'}]);
  });

  it('does not highlight rows having too little in common', () => {
    const value = 'completely different content of a row';

    expect(inlineDiffSegments(value, 'index ba07df1d..f81e73c2 100644')).toEqual([{value}]);
  });

  it('does not highlight very long rows', () => {
    const value = `${'x'.repeat(3001)}a`;

    expect(inlineDiffSegments(value, `${'x'.repeat(3001)}b`)).toEqual([{value}]);
  });
});

@Component({
  // The row is rendered inside a <pre>, so any whitespace the component adds would show
  template: `<pre>{{ key }}<sm-inline-diff [value]="value" [origin]="origin"/></pre>`,
  imports: [InlineDiffComponent]
})
class TestRowComponent {
  key = '4 : ';
  value = 'value=0.13';
  origin = 'value=0.1';
}

describe('InlineDiffComponent', () => {
  it('renders the row without adding whitespace, highlighting the changed part', async () => {
    const fixture = TestBed.createComponent(TestRowComponent);
    fixture.detectChanges();
    const row = fixture.nativeElement.querySelector('pre') as HTMLElement;

    expect(row.textContent).toBe('4 : value=0.13');
    expect(Array.from(row.querySelectorAll('.changed')).map(el => el.textContent)).toEqual(['13']);
  });

  it('renders a null-prototype object row as JSON', () => {
    const fixture = TestBed.createComponent(TestRowComponent);
    (fixture.componentInstance as {value: unknown}).value = Object.assign(Object.create(null), {x: '1'});
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('pre') as HTMLElement).textContent).toBe('4 : {"x":"1"}');
  });

  it('renders an unchanged row with no highlight', () => {
    const fixture = TestBed.createComponent(TestRowComponent);
    fixture.componentInstance.value = 'value=0.1';
    fixture.detectChanges();
    const row = fixture.nativeElement.querySelector('pre') as HTMLElement;

    expect(row.textContent).toBe('4 : value=0.1');
    expect(row.querySelectorAll('.changed').length).toBe(0);
  });
});
