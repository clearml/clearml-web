import {FormControl} from '@angular/forms';
import {signal} from '@angular/core';
import {needsNonStandardBucket, outputDestinationValidator} from './output-destination.validator';

describe('outputDestinationValidator', () => {
  const allow = signal(false);
  const check = (value: string, allowed: boolean) => {
    allow.set(allowed);
    return new FormControl(value, outputDestinationValidator(allow)).errors;
  };

  const standard = [
    's3://my-bucket/path',
    's3://my-bucket',
    's3://my.bucket.s3.amazonaws.com/path',
    's3://minio.local:9000/my-bucket/path',
    'gs://bucket_name/path',
    'azure://account.blob.core.windows.net/container',
    'file:///mnt/data'
  ];
  const nonStandard = [
    's3://data_mlplat_entrypoint/path',
    's3://data_mlplat_entrypoint',
    's3://Legacy_Bucket/path',
    's3://dell-ecs.local:9020/data_mlplat_entrypoint/path',
    's3://10.0.0.5:9020/data_mlplat_entrypoint',
    's3://host:9000/data_mlplat_entrypoint/clearml',
    's3://localhost:9000/data_mlplat_entrypoint/clearml',
    's3://dell-ecs:9020/Legacy_Bucket'
  ];
  const invalid = ['not a uri', 'http://host/bucket', 's3://', 's3://bad bucket/path', 's3://host:9000/', 's3://host:port/bucket'];

  it.each(standard)('accepts %s whether the box is on or off', value => {
    expect(check(value, false)).toBeNull();
    expect(check(value, true)).toBeNull();
  });

  it.each(nonStandard)('rejects %s while the box is off and flags it as a non-standard bucket', value => {
    expect(check(value, false)).toEqual(expect.objectContaining({pattern: expect.anything(), nonStandardBucket: true}));
  });

  it.each(nonStandard)('accepts %s once the box is on', value => {
    expect(check(value, true)).toBeNull();
  });

  it.each(invalid)('rejects %s either way, without pointing at the checkbox', value => {
    expect(check(value, false)).toEqual({pattern: expect.anything()});
    expect(check(value, true)).toEqual({pattern: expect.anything()});
  });

  it('accepts an empty destination', () => {
    expect(check('', false)).toBeNull();
    expect(check(null, false)).toBeNull();
  });
});

describe('needsNonStandardBucket', () => {
  it('is true only for destinations the checkbox makes valid', () => {
    expect(needsNonStandardBucket('s3://data_mlplat_entrypoint/path')).toBe(true);
    expect(needsNonStandardBucket('s3://host:9000/data_mlplat_entrypoint/clearml')).toBe(true);
    expect(needsNonStandardBucket('s3://my-bucket/path')).toBe(false);
    expect(needsNonStandardBucket('not a uri')).toBe(false);
    expect(needsNonStandardBucket(null)).toBe(false);
  });
});
