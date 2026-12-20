import {untracked} from '@angular/core';
import {AbstractControl, ValidationErrors, ValidatorFn, Validators} from '@angular/forms';
import {BASE_REGEX, URI_REGEX} from '~/app.constants';

export const OutputDestPattern = `${URI_REGEX.S3_WITH_BUCKET}$|${URI_REGEX.S3_WITH_BUCKET_AND_HOST}$|${URI_REGEX.FILE}$|${URI_REGEX.NON_AWS_S3}$|${URI_REGEX.GS_WITH_BUCKET}$|${URI_REGEX.GS_WITH_BUCKET_AND_HOST}|${URI_REGEX.AZURE_WITH_BUCKET}`;

/**
 * Bucket names that break AWS naming rules but that S3-compatible storage (legacy Dell, older
 * us-east-1 buckets) accepts: upper case and underscores, up to 255 chars (GH#192, DAG-21096).
 */
const NON_STANDARD_S3_BUCKET_NAME = '[A-Za-z0-9_][A-Za-z0-9._-]{0,254}';

/**
 * A host name without dots (e.g. s3://host:9000/bucket). BASE_REGEX.DOMAIN needs at least one dot,
 * but in-network S3-compatible endpoints are often reached by a bare host name. Covers localhost.
 */
const SINGLE_LABEL_HOST = '[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?';

const NON_STANDARD_S3 = BASE_REGEX.S3_PROTOCOL + NON_STANDARD_S3_BUCKET_NAME + BASE_REGEX.PATH;
const NON_STANDARD_S3_WITH_HOST = BASE_REGEX.S3_PROTOCOL +
  '(' + BASE_REGEX.DOMAIN + '|' + SINGLE_LABEL_HOST + '|' + BASE_REGEX.IPV4 + '|' + BASE_REGEX.IPV6 + ')' +
  '(:\\d+)?\\/' +
  NON_STANDARD_S3_BUCKET_NAME +
  BASE_REGEX.PATH;

export const OutputDestNonStandardBucketPattern = `${OutputDestPattern}|${NON_STANDARD_S3}$|${NON_STANDARD_S3_WITH_HOST}$`;

const standardValidator = Validators.pattern(OutputDestPattern);
const nonStandardValidator = Validators.pattern(OutputDestNonStandardBucketPattern);

/** True when the destination is only valid once non-standard bucket names are allowed. */
export const needsNonStandardBucket = (value: string): boolean => {
  if (!value) {
    return false;
  }
  const control = {value} as AbstractControl;
  return !!standardValidator(control) && !nonStandardValidator(control);
};

/**
 * Output destination check that follows the "Allow non-standard bucket names" checkbox.
 * When the box is off and the destination would pass with it on, it also reports
 * `nonStandardBucket`, so the form can point the user at the checkbox.
 */
export const outputDestinationValidator = (allowNonStandardBucket: () => boolean): ValidatorFn =>
  (control: AbstractControl): ValidationErrors | null => {
    // untracked: forms often set values inside an effect(), which must not start tracking the checkbox
    if (untracked(allowNonStandardBucket)) {
      return nonStandardValidator(control);
    }
    const errors = standardValidator(control);
    return errors && needsNonStandardBucket(control.value) ? {...errors, nonStandardBucket: true} : errors;
  };
