import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideMockStore} from '@ngrx/store/testing';
import {provideRouter} from '@angular/router';
import {vi} from 'vitest';
import {ExperimentInfoExecutionComponent} from './experiment-info-execution.component';
import {AdminService} from '~/shared/services/admin.service';
import {CommonExperimentConverterService} from '@common/experiments/shared/services/common-experiment-converter.service';
import {IExecutionForm} from '~/features/experiments/shared/experiment-execution.model';
import {
  selectExperimentExecutionInfoData,
  selectIsExperimentSaving,
  selectIsSelectedExperimentInDev
} from '../../reducers';
import {selectIsExperimentEditable, selectShowExtraDataSpinner} from '~/features/experiments/reducers';
import {selectBackdropActive, selectHideRedactedArguments} from '@common/core/reducers/view.reducer';

describe('ExperimentInfoExecutionComponent', () => {
  let component: ExperimentInfoExecutionComponent;
  let fixture: ComponentFixture<ExperimentInfoExecutionComponent>;
  let isValidUri: ReturnType<typeof vi.fn>;

  const baseFormData = {
    source: {repository: '', entry_point: '', working_dir: '', binary: ''},
    requirements: {},
    diff: '',
    output: {destination: ''},
    queue: null
  } as unknown as IExecutionForm;

  const getWarningIcon = () => fixture.nativeElement.querySelector('.destination-warning-icon');

  // With currentLink at its default ('details') and minimized false, the SOURCE CODE and OUTPUT
  // sections are the only two sm-editable-section instances rendered - output is the second one.
  const getOutputSectionEl = () => fixture.nativeElement.querySelectorAll('sm-editable-section')[1] as HTMLElement;

  const configure = async (formData: IExecutionForm, editable = false, initiallyValid = true) => {
    isValidUri = vi.fn().mockReturnValue(initiallyValid);

    await TestBed.configureTestingModule({
      imports: [ExperimentInfoExecutionComponent],
      providers: [
        provideMockStore({
          selectors: [
            {selector: selectExperimentExecutionInfoData, value: formData},
            {selector: selectIsExperimentSaving, value: false},
            {selector: selectIsSelectedExperimentInDev, value: false},
            {selector: selectIsExperimentEditable, value: editable},
            {selector: selectShowExtraDataSpinner, value: false},
            {selector: selectBackdropActive, value: false},
            {selector: selectHideRedactedArguments, value: false}
          ]
        }),
        provideRouter([]),
        CommonExperimentConverterService,
        {provide: AdminService, useValue: {isValidUri}}
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ExperimentInfoExecutionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  it('should create', async () => {
    await configure(baseFormData);
    expect(component).toBeTruthy();
  });

  describe('output destination warning', () => {
    it('does not show a warning when there is no destination set', async () => {
      await configure(baseFormData);
      expect(getWarningIcon()).toBeFalsy();
    });

    it('shows a warning next to an already-saved destination that fails validation', async () => {
      await configure({...baseFormData, output: {destination: 'True'}}, false, false);

      expect(getWarningIcon()).toBeTruthy();
    });

    it('does not show a warning for an already-saved, resolvable destination', async () => {
      await configure({...baseFormData, output: {destination: 'https://example.com/output'}});
      expect(getWarningIcon()).toBeFalsy();
    });

    it('shows the warning while typing an invalid value, and hides it once the value is valid', async () => {
      await configure({...baseFormData, output: {destination: 'https://example.com/output'}}, true);

      (getOutputSectionEl().querySelector('[data-id="editSectionButton"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      const input = fixture.nativeElement.querySelector('[data-id="destinationFieldId"]') as HTMLInputElement;
      expect(input).toBeTruthy();

      isValidUri.mockReturnValue(false);
      input.value = 'True';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(getWarningIcon()).toBeTruthy();

      isValidUri.mockReturnValue(true);
      input.value = 'https://example.com/output';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(getWarningIcon()).toBeFalsy();
    });
  });
});
