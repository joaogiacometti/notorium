/**
 * A promise a test settles by hand, to hold an async write in flight.
 *
 * @example
 * const save = createDeferred<SaveResult>();
 * saveMock.mockReturnValue(save.promise);
 */
export function createDeferred<T>() {
  let resolvePromise: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve;
  });

  return {
    promise,
    resolve: resolvePromise,
  };
}
