import {
  parseSkillUploadErrors,
  SKILL_UPLOAD_MAX_FILE_BYTES,
  skillUploadLabels,
  validateSkillUploadFiles
} from './skill.model';

const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);

describe('skillUploadLabels', () => {
  it('labels a name that occurs once as-is', () => {
    expect(skillUploadLabels([file('a.zip'), file('b.md')])).toEqual(['a.zip', 'b.md']);
  });

  it('numbers repeated names in upload order, as the server does', () => {
    expect(skillUploadLabels([file('SKILL.md'), file('a.zip'), file('SKILL.md')]))
      .toEqual(['SKILL.md #1', 'a.zip', 'SKILL.md #2']);
  });
});

describe('validateSkillUploadFiles', () => {
  it('passes files within the limits', () => {
    expect(validateSkillUploadFiles([file('a.zip', SKILL_UPLOAD_MAX_FILE_BYTES)])).toEqual([]);
  });

  it('rejects an over-size file in the server wording, under its server label', () => {
    expect(validateSkillUploadFiles([file('SKILL.md'), file('SKILL.md', SKILL_UPLOAD_MAX_FILE_BYTES + 1)]))
      .toEqual([{file: 'SKILL.md #2', message: 'exceeds the 5 MB per-file limit'}]);
  });

  it('rejects more than 20 files with no file to blame', () => {
    const files = Array.from({length: 21}, (_, i) => file(`${i}.md`));
    expect(validateSkillUploadFiles(files)).toEqual([{message: 'at most 20 files per upload (21 selected)'}]);
  });
});

describe('parseSkillUploadErrors', () => {
  it('returns one entry per offending file', () => {
    const err = {
      error: {
        meta: {
          result_msg: 'joined',
          error_data: {errors: [{file: 'a.md', msg: 'bad name'}, {file: 'b.zip', msg: 'not a zip'}]}
        }
      }
    };
    expect(parseSkillUploadErrors(err)).toEqual([
      {file: 'a.md', message: 'bad name'},
      {file: 'b.zip', message: 'not a zip'}
    ]);
  });

  it('falls back to result_msg when there is no per-file list', () => {
    const err = {error: {meta: {result_msg: 'skills upload rejected: at most 20 files per upload (21 passed)'}}};
    expect(parseSkillUploadErrors(err))
      .toEqual([{message: 'skills upload rejected: at most 20 files per upload (21 passed)'}]);
  });
});
