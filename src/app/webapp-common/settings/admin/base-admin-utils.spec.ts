import {googleCloudUrlToHttps, isValidStorageUri} from './base-admin-utils';
import {HTTP} from '~/app.constants';

describe('isValidStorageUri', () => {
  let originalFileBaseUrl: string;

  beforeEach(() => {
    // In the running app this is populated from server config on bootstrap; pin it here so
    // isFileserverUrl() doesn't treat every string as a fileserver URL (empty prefix matches all).
    originalFileBaseUrl = HTTP.FILE_BASE_URL;
    HTTP.FILE_BASE_URL = 'https://files.example.com';
  });

  afterEach(() => {
    HTTP.FILE_BASE_URL = originalFileBaseUrl;
  });

  it('treats a plain non-URI string (e.g. "True") as invalid', () => {
    expect(isValidStorageUri('True')).toBe(false);
  });

  it('treats a well-formed URL whose scheme can run script as invalid', () => {
    expect(isValidStorageUri('javascript:alert(document.domain)')).toBe(false);
    expect(isValidStorageUri('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isValidStorageUri('vbscript:msgbox(1)')).toBe(false);
  });

  it('treats a well-formed http(s) URL as valid', () => {
    expect(isValidStorageUri('https://example.com/model.pt')).toBe(true);
  });

  it('treats an s3:// URL with a resolvable bucket/key as valid', () => {
    expect(isValidStorageUri('s3://my-bucket/path/to/model.pt')).toBe(true);
  });

  it('treats a gs:// URL as valid', () => {
    expect(isValidStorageUri('gs://my-bucket/path/to/model.pt')).toBe(true);
  });

  it('treats an azure:// URL as valid', () => {
    expect(isValidStorageUri('azure://account/container/model.pt')).toBe(true);
  });

  it('treats an empty/missing URL as valid (nothing to gate)', () => {
    expect(isValidStorageUri('')).toBe(true);
    expect(isValidStorageUri(undefined)).toBe(true);
  });

  it('treats any string as valid when isLocalFile is true', () => {
    expect(isValidStorageUri('not a real url', true)).toBe(true);
  });
});

describe('googleCloudUrlToHttps', () => {
  const taskId = '2495d58c90984a68a4fd5cc862afe425';
  const gcs = 'https://storage.cloud.google.com/';

  it('leaves a key with no special characters unchanged', () => {
    expect(googleCloudUrlToHttps('gs://bucket/project/task.id/metrics/loss/0/loss_0_00000000.jpeg'))
      .toBe(`${gcs}bucket/project/task.id/metrics/loss/0/loss_0_00000000.jpeg`);
  });

  describe('raw object keys (SDK <= 1.10 and >= 1.11.2)', () => {
    // clearml-web#187: the SDK quotes the task name "Model:1.0" into the key, so the key holds a literal '%3A'
    it('escapes a literal % in the key when nothing else in the path needs encoding', () => {
      expect(googleCloudUrlToHttps(`gs://bucket/prefix/project/Model%3A1.0.${taskId}/metrics/loss/0/loss_0_00000000.jpeg`))
        .toBe(`${gcs}bucket/prefix/project/Model%253A1.0.${taskId}/metrics/loss/0/loss_0_00000000.jpeg`);
    });

    it('escapes a literal % the same way when another segment has a space', () => {
      expect(googleCloudUrlToHttps(`gs://bucket/project/Model%3A1.0.${taskId}/metrics/Confidences - Histogram/0/x.jpeg`))
        .toBe(`${gcs}bucket/project/Model%253A1.0.${taskId}/metrics/Confidences%20-%20Histogram/0/x.jpeg`);
    });

    // DAG-13106: a task with '&' in its name, stored under 'test-gcs-%26-issue-2'
    it('escapes a quoted "&" folder name so GCS finds the key', () => {
      expect(googleCloudUrlToHttps(`gs://alex-test-clearml/a-new-project/test-gcs-%26-issue-2.${taskId}/models/LICENSE/license`))
        .toBe(`${gcs}alex-test-clearml/a-new-project/test-gcs-%2526-issue-2.${taskId}/models/LICENSE/license`);
    });

    it('escapes a task named with a literal "%" (quoted to "%25") without mistaking it for a pre-quoted link', () => {
      expect(googleCloudUrlToHttps(`gs://bucket/project/50%25.${taskId}/artifacts/data.csv`))
        .toBe(`${gcs}bucket/project/50%2525.${taskId}/artifacts/data.csv`);
    });

    // DAG-13106: characters the SDK leaves raw in a folder name
    it('encodes raw special characters per segment and keeps "/" as the separator', () => {
      expect(googleCloudUrlToHttps(`gs://bucket/autoencoder/[Cond] 2x contrasts with [60,110,40&50].${taskId}/models/best.ckpt`))
        .toBe(`${gcs}bucket/autoencoder/%5BCond%5D%202x%20contrasts%20with%20%5B60%2C110%2C40%2650%5D.${taskId}/models/best.ckpt`);
    });

    it('encodes ":", "#" and "?" so they are not read as a port, fragment or query', () => {
      expect(googleCloudUrlToHttps('gs://bucket/a:b/c#d/e?f.png'))
        .toBe(`${gcs}bucket/a%3Ab/c%23d/e%3Ff.png`);
    });

    it('encodes non-ASCII characters as UTF-8', () => {
      expect(googleCloudUrlToHttps('gs://bucket/פרויקט/תמונה.png'))
        .toBe(`${gcs}bucket/%D7%A4%D7%A8%D7%95%D7%99%D7%A7%D7%98/%D7%AA%D7%9E%D7%95%D7%A0%D7%94.png`);
    });
  });

  describe('links SDK 1.11.0-1.11.1 reported already URL-quoted (DAG-13854)', () => {
    it('passes through a quoted-twice folder name ("Model:1.0" -> key "Model%3A1.0" -> link "Model%253A1.0")', () => {
      const url = `gs://bucket/project/Model%253A1.0.${taskId}/metrics/loss/0/loss_0_00000000.jpeg`;
      expect(googleCloudUrlToHttps(url)).toBe(`${gcs}${url.slice('gs://'.length)}`);
    });

    it('passes through a link whose quoted characters the SDK never escapes in a key', () => {
      const url = `gs://bucket/my%20project/%5BCond%5D%202x.${taskId}/metrics/loss%20curve/0/x.jpeg`;
      expect(googleCloudUrlToHttps(url)).toBe(`${gcs}${url.slice('gs://'.length)}`);
    });

    it('still encodes a link with a raw character, since a quoted link cannot contain one', () => {
      expect(googleCloudUrlToHttps(`gs://bucket/project/Model%253A1.0.${taskId}/metrics/loss curve/0/x.jpeg`))
        .toBe(`${gcs}bucket/project/Model%25253A1.0.${taskId}/metrics/loss%20curve/0/x.jpeg`);
    });
  });
});
