import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {throwError} from 'rxjs';
import {Mock, vi} from 'vitest';
import {SKILL_UPLOAD_MAX_FILE_BYTES} from '@common/shared/skills/skill.model';
import {SkillUploadDialogComponent, SkillUploadDialogConfig} from './skill-upload-dialog.component';

const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);

const rejection = (meta: object) => throwError(() => ({error: {meta}}));

describe('SkillUploadDialogComponent', () => {
  let fixture: ComponentFixture<SkillUploadDialogComponent>;
  let element: HTMLElement;
  let upload: Mock<SkillUploadDialogConfig['upload']>;

  const select = (files: File[]) => {
    const input = element.querySelector<HTMLInputElement>('[data-id="skillUploadFileInput"]');
    Object.defineProperty(input, 'files', {value: files, configurable: true});
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const clickUpload = () => {
    element.querySelector<HTMLButtonElement>('[data-id="skillUploadButton"]').click();
    fixture.detectChanges();
  };
  const texts = (dataId: string) =>
    Array.from(element.querySelectorAll(`[data-id="${dataId}"]`)).map(el => el.textContent.trim());
  // The rows are the drop zone's; the dialog hands it the errors per file.
  const rowErrors = () => Array.from(element.querySelectorAll('[data-id="skillUploadFileList"] > li'))
    .map(row => Array.from(row.querySelectorAll('[data-id="skillUploadFileError"]')).map(el => el.textContent.trim()));

  beforeEach(async () => {
    upload = vi.fn<SkillUploadDialogConfig['upload']>();
    await TestBed.configureTestingModule({
      imports: [SkillUploadDialogComponent],
      providers: [
        {provide: MatDialogRef, useValue: {close: vi.fn()}},
        {
          provide: MAT_DIALOG_DATA,
          useValue: {title: 'Upload Skill', accept: '.zip,.md', multiple: true, upload} satisfies SkillUploadDialogConfig
        }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(SkillUploadDialogComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('blocks an over-size file on selection, without uploading', () => {
    select([file('ok.md'), file('big.md', SKILL_UPLOAD_MAX_FILE_BYTES + 1)]);

    expect(rowErrors()).toEqual([[], ['exceeds the 5 MB per-file limit']]);
    expect(element.querySelector<HTMLButtonElement>('[data-id="skillUploadButton"]').disabled).toBe(true);
    clickUpload();
    expect(upload).not.toHaveBeenCalled();
  });

  it('clears a pre-flight error when the offending file is removed', () => {
    select([file('ok.md'), file('big.md', SKILL_UPLOAD_MAX_FILE_BYTES + 1)]);
    element.querySelectorAll<HTMLButtonElement>('[data-id="skillUploadRemoveFileButton"]')[1].click();
    fixture.detectChanges();

    expect(rowErrors()).toEqual([[]]);
    expect(element.querySelector('.upload-errors')).toBeNull();
  });

  it('blocks a selection over 20 files in the general error area', () => {
    select(Array.from({length: 21}, (_, i) => file(`${i}.md`)));

    expect(texts('skillUploadErrorMessage')).toEqual(['at most 20 files per upload (21 selected)']);
    expect(rowErrors().flat()).toEqual([]);
    clickUpload();
    expect(upload).not.toHaveBeenCalled();
  });

  it('renders per-file rejections against their rows, numbered duplicates included', () => {
    upload.mockReturnValue(rejection({
      result_msg: 'joined',
      error_data: {errors: [{file: 'SKILL.md #2', msg: 'bad name'}, {file: 'x.zip', msg: 'not a zip'}]}
    }));
    select([file('SKILL.md'), file('x.zip'), file('SKILL.md')]);
    clickUpload();

    expect(rowErrors()).toEqual([[], ['not a zip'], ['bad name']]);
    expect(texts('skillUploadErrorsTitle')).toEqual(['Upload rejected — nothing was imported']);
    expect(texts('skillUploadErrorMessage')).toEqual([]);
  });

  it('keeps a rejection on its file when another row is removed and the labels renumber', () => {
    upload.mockReturnValue(rejection({error_data: {errors: [{file: 'SKILL.md #2', msg: 'bad name'}]}}));
    select([file('SKILL.md'), file('SKILL.md')]);
    clickUpload();
    element.querySelectorAll<HTMLButtonElement>('[data-id="skillUploadRemoveFileButton"]')[0].click();
    fixture.detectChanges();

    expect(rowErrors()).toEqual([['bad name']]);
  });

  it('falls back to result_msg in the general area when there is no per-file list', () => {
    upload.mockReturnValue(rejection({result_msg: 'skills upload rejected: at most 20 files per upload (21 passed)'}));
    select([file('a.md')]);
    clickUpload();

    expect(rowErrors()).toEqual([[]]);
    expect(texts('skillUploadErrorMessage')).toEqual(['skills upload rejected: at most 20 files per upload (21 passed)']);
  });

  it('pins a bundle member rejection on the bundle row, naming the member', () => {
    upload.mockReturnValue(rejection({error_data: {errors: [{file: 'bundle.zip:b.zip', msg: 'bad name'}]}}));
    select([file('a.md'), file('bundle.zip')]);
    clickUpload();

    expect(rowErrors()).toEqual([[], ['b.zip: bad name']]);
  });

  it('keeps a per-file rejection naming no listed file, labelled, in the general area', () => {
    upload.mockReturnValue(rejection({error_data: {errors: [{file: 'other.zip', msg: 'nope'}]}}));
    select([file('a.md')]);
    clickUpload();

    expect(texts('skillUploadErrorFile')).toEqual(['other.zip:']);
    expect(texts('skillUploadErrorMessage')).toEqual(['nope']);
  });
});
