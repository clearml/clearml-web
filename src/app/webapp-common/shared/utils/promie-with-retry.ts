export const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

export const retryOperation = (operation: () => Promise<any>, delay: number, retries: number) => new Promise((resolve, reject) => {
  return operation()
    .then(resolve )
    .catch((reason: any) => {
      if (retries > 0) {
        return wait(delay)
          .then(retryOperation.bind(null, operation, delay, retries - 1))
          .then(resolve)
          .catch(reject);
      }
      return reject(reason);
    });
});
