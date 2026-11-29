/**
 * A Web Locks stand-in for one exclusive lock name, shared by every "tab" in
 * a test (happy-dom has no `navigator.locks`). It covers what the app uses:
 * `ifAvailable`, `steal` and an abort `signal` on a queued request.
 */
export class FakeLocks {
  private holder: { release: () => void; fail: (e: Error) => void } | null =
    null;
  private queue: (() => void)[] = [];

  get held(): boolean {
    return this.holder !== null;
  }

  request<T>(
    name: string,
    options: LockOptions,
    callback: (lock: Lock | null) => T | Promise<T>,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const grant = () => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          this.holder = null;
          this.queue.shift()?.();
        };
        this.holder = {
          release: finish,
          fail: (error) => {
            done = true;
            this.holder = null;
            reject(error);
          },
        };
        Promise.resolve(callback({ name, mode: 'exclusive' })).then(
          (value) => {
            finish();
            resolve(value);
          },
          (error: unknown) => {
            finish();
            reject(error as Error);
          },
        );
      };

      if (options.steal) {
        this.holder?.fail(new DOMException('Lock stolen', 'AbortError'));
        grant();
      } else if (!this.holder) {
        grant();
      } else if (options.ifAvailable) {
        Promise.resolve(callback(null)).then(resolve, reject);
      } else {
        this.queue.push(grant);
        options.signal?.addEventListener('abort', () => {
          this.queue = this.queue.filter((g) => g !== grant);
          reject(new DOMException('Aborted', 'AbortError'));
        });
      }
    });
  }
}
