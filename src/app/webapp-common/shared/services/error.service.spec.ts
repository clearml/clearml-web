import {ErrorService, Error} from './error.service';

const validationError = (result_msg: string, error_data?: Record<string, unknown>): Error => ({
  meta: {result_code: 400, result_subcode: 12, result_msg, error_data},
  data: {}
});

describe('ErrorService', () => {
  const service = new ErrorService();

  describe('400/12 validation error', () => {
    it('uses error_data message and path for request-schema failures', () => {
      const error = validationError(
        `Validation error: message=3 is not of type 'string', path=(tags, 1), context=(), cause=None, validator=type`,
        {message: `3 is not of type 'string'`, path: ['tags', 1], context: [], cause: null, validator: 'type'}
      );
      expect(service.getErrorMsg(error)).toBe(`tags.1: 3 is not of type 'string'`);
    });

    it('uses error_data message alone when there is no path', () => {
      const error = validationError('Validation error: message=bad value, path=()', {message: 'bad value', path: []});
      expect(service.getErrorMsg(error)).toBe('bad value');
    });

    it('falls back to result_msg for hand-written checks', () => {
      const error = validationError('Validation error (Rule id is required)', {});
      expect(service.getErrorMsg(error)).toBe('Validation error (Rule id is required)');
    });

    it('falls back to a generic message when both are empty', () => {
      expect(service.getErrorMsg(validationError(''))).toBe('Invalid request data');
    });
  });
});
