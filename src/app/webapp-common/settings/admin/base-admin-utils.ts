import {AmazonS3URI} from '@common/shared/utils/amazon-s3-uri';
import {Credentials} from '@common/core/reducers/common-auth-reducer';
import {isFileserverUrl} from '~/shared/utils/url';
import {isSafeNavigationUrl} from '@common/shared/utils/safe-url';

export const isS3Url = (src: string) => src?.startsWith('s3://');

export const isGoogleCloudUrl = (src: string) => src?.startsWith('gs://');

const GCS_BASE_URL = 'https://storage.cloud.google.com/';
// Only what Python's quote() emits for a path: unreserved characters, '/' and %XX escapes.
const FULLY_QUOTED_PATH = /^(?:[\w.~/-]|%[\dA-F]{2})*$/i;
// Escapes the SDK never writes into an object key: '%25XX' is an already-quoted folder name quoted again,
// and the rest decode to characters the SDK leaves raw when it names a project/task folder (' $\'()+,;=[]^{}').
const QUOTED_TWICE_EVIDENCE = /%25[\dA-F]{2}|%(?:20|24|27|28|29|2B|2C|3B|3D|5B|5D|5E|7B|7D)/i;

/**
 * Converts gs://bucket/key to a browser URL.
 * The path of a gs:// URI is the object key verbatim, so every segment is percent-encoded, including a literal '%'.
 * The SDK URL-quotes project/task names into the key, so a task named "Model:1.0" is stored under "Model%3A1.0"
 * and must be requested as "Model%253A1.0" (DAG-13106, clearml-web#187).
 * SDK 1.11.0-1.11.1 reported gs:// links that were already URL-quoted (DAG-13854); those are passed through as-is.
 */
export const googleCloudUrlToHttps = (url: string): string => {
  const path = url.slice('gs://'.length);
  if (FULLY_QUOTED_PATH.test(path) && QUOTED_TWICE_EVIDENCE.test(path)) {
    return GCS_BASE_URL + path;
  }
  return GCS_BASE_URL + path.split('/').map(segment => encodeURIComponent(segment)).join('/');
};

const replaceAll = (baseString: string, toReplace: string, replaceWith: string, ignore = false) =>
  baseString.replace(new RegExp(toReplace.replace(/([\/\,\!\\\^\$\{\}\[\]\(\)\.\*\+\?\|\<\>\-\&])/g, '\\$&'), (ignore ? 'gi' : 'g')), (typeof (replaceWith) == 'string') ? replaceWith.replace(/\$/g, '$$$$') : replaceWith);
const encodeSpecialCharacters = (src: string) => {
  src = replaceAll(src, '%', '%25');
  src = replaceAll(src, '#', '%23');
  src = replaceAll(src, '\\', '%5C');
  src = replaceAll(src, '^', '%5E');
  return src;
};
export const getBucketAndKeyFromSrc = (src: string) => {
  let key = '';
  if (src && src.includes('azure://')) {
    /* eslint-disable @typescript-eslint/naming-convention */
    return {
      Bucket: 'azure',
      Endpoint: 'azure',
      Key: 'azure',
      Secret: key
    };
    /* eslint-enable @typescript-eslint/naming-convention */
  }
  const srcArr = src.split('/');
  if(isGoogleCloudUrl(src)) {
    return {
      /* eslint-disable @typescript-eslint/naming-convention */
      Bucket: srcArr[2],
      Endpoint: 'https://storage.googleapis.com',
      Key: srcArr.slice(3).join('/')
      /* eslint-enable @typescript-eslint/naming-convention */
    };
  } else if (!isS3Url(src)) {
    return null;
  } else if (srcArr[2].includes(':')) {
    // We identify minio cae by it's port (:) and use same behavior in case user already set credentials for that endpoint
    srcArr.forEach((part: string, index: number) => {
      if (index > 3) {
        key += part + '/';
      }
    });
    key = key.slice(0, -1);
    /* eslint-disable @typescript-eslint/naming-convention */
    return {
      Bucket: srcArr[3],
      Endpoint: srcArr[2],
      Key: key,
    };
    /* eslint-enable @typescript-eslint/naming-convention */
  } else {
    try {
      src = encodeSpecialCharacters(src);
      const amazon = new AmazonS3URI(src);
      /* eslint-disable @typescript-eslint/naming-convention */
      return {
        Bucket: amazon.bucket,
        Key: amazon.key,
        Region: amazon.region,
        Endpoint: null as string | null
      };
      /* eslint-enable @typescript-eslint/naming-convention */
    } catch (err) {
      console.log(err);
      return null;
    }
  }
};
export const inBucket = (url: string, bucket: string, endpoint: string) => {
  const {Bucket: urlBucket, Endpoint: urlEndpoint} = getBucketAndKeyFromSrc(url);
  return urlBucket === bucket && urlEndpoint === endpoint;
};

export interface SignResponse {
  type: 'popup' | 'sign' | 'none';
  signed?: string;
  expires?: number;
  bucket?: Credentials;
  provider?: 's3' | 'azure' | 'gcs';
}

// Checks the URI is one of the forms this app can actually resolve/sign for download -
// fileserver, local file, s3://, gs://, azure://, or a well-formed absolute URL.
export const isValidStorageUri = (url: string, isLocalFile = false): boolean => {
  if (!url || isLocalFile || isFileserverUrl(url)) {
    return true;
  }
  if (isS3Url(url) || isGoogleCloudUrl(url) || url.startsWith('azure://')) {
    return !!getBucketAndKeyFromSrc(url);
  }
  // A well-formed URL is still refused when its scheme could run script (javascript:, data:...).
  return URL.canParse(url) && isSafeNavigationUrl(url);
};
