import { AppLogger } from './app-logger.js';
import { runWithRequestContext } from './request-context.js';

function capture(run: () => void): string[] {
  const lines: string[] = [];
  const spy = vi
    .spyOn(process.stdout, 'write')
    .mockImplementation((chunk: string | Uint8Array) => {
      lines.push(String(chunk));
      return true;
    });
  try {
    run();
  } finally {
    spy.mockRestore();
  }
  return lines;
}

describe('AppLogger', () => {
  it('adds the request id to JSON records inside a request', () => {
    const logger = new AppLogger({ level: 'info', json: true });
    const [line] = capture(() =>
      runWithRequestContext({ requestId: 'req-1' }, () =>
        logger.log('hello', 'Test'),
      ),
    );

    expect(JSON.parse(line ?? '{}')).toMatchObject({
      level: 'log',
      message: 'hello',
      context: 'Test',
      requestId: 'req-1',
    });
  });

  it('omits the request id outside a request', () => {
    const logger = new AppLogger({ level: 'info', json: true });
    const [line] = capture(() => logger.log('boot'));

    expect(JSON.parse(line ?? '{}')).not.toHaveProperty('requestId');
  });

  it('honours the configured level', () => {
    const logger = new AppLogger({ level: 'warn', json: true });
    const lines = capture(() => {
      logger.log('ignored');
      logger.debug('ignored');
      logger.warn('kept');
    });

    expect(lines).toHaveLength(1);
  });
});
