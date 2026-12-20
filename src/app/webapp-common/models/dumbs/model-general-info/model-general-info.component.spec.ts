import {ComponentFixture, TestBed} from '@angular/core/testing';
import {By} from '@angular/platform-browser';
import {provideMockStore} from '@ngrx/store/testing';
import {vi} from 'vitest';
import {ModelGeneralInfoComponent} from './model-general-info.component';
import {AdminService} from '~/shared/services/admin.service';
import {TooltipDirective} from '@common/shared/ui-components/indicators/tooltip/tooltip.directive';
import {SelectedModel} from '../../shared/models.model';

describe('ModelGeneralInfoComponent', () => {
  let component: ModelGeneralInfoComponent;
  let fixture: ComponentFixture<ModelGeneralInfoComponent>;
  let isLocalFile: ReturnType<typeof vi.fn>;
  let isValidUri: ReturnType<typeof vi.fn>;

  const setModel = (uri?: string, overrides: Partial<SelectedModel> = {}) => {
    fixture.componentRef.setInput('model', {id: 'model-1', name: 'my-model', uri, ...overrides} as SelectedModel);
    fixture.detectChanges();
  };

  const getDownloadButton = () =>
    fixture.nativeElement.querySelector('[data-id="downloadIcon"]') as HTMLButtonElement | null;

  const getDownloadTooltip = () =>
    fixture.debugElement.query(By.css('[data-id="downloadIcon"]'))?.parent?.injector.get(TooltipDirective);

  beforeEach(async () => {
    isLocalFile = vi.fn().mockReturnValue(false);
    isValidUri = vi.fn().mockReturnValue(true);

    await TestBed.configureTestingModule({
      imports: [ModelGeneralInfoComponent],
      providers: [
        provideMockStore({}),
        {provide: AdminService, useValue: {isLocalFile, isValidUri}}
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ModelGeneralInfoComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  describe('MODEL URL download action', () => {
    it('disables the download button and shows an error tooltip when the URL is invalid', () => {
      isValidUri.mockReturnValue(false);
      setModel('True');

      expect(isValidUri).toHaveBeenCalledWith('True');
      expect(getDownloadButton()?.disabled).toBe(true);
      const tooltip = getDownloadTooltip();
      expect(tooltip?.disabled).toBe(false);
      expect(tooltip?.message).toBe('This URL is not valid');
    });

    it('enables the download button and hides the tooltip when the URL is valid', () => {
      isValidUri.mockReturnValue(true);
      setModel('https://example.com/model.pt');

      expect(getDownloadButton()?.disabled).toBe(false);
      expect(getDownloadTooltip()?.disabled).toBe(true);
    });

    it('does not render a download button for local files, regardless of validity', () => {
      isLocalFile.mockReturnValue(true);
      isValidUri.mockReturnValue(false);
      setModel('not a real url');

      expect(getDownloadButton()).toBeFalsy();
    });

    it('does not render a download button when there is no uri', () => {
      setModel(undefined);

      expect(getDownloadButton()).toBeFalsy();
    });
  });
});
