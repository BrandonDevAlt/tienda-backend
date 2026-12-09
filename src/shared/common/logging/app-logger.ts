import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { currentRequestId } from './request-context.js';

export type AppLogLevel = 'debug' | 'info' | 'warn' | 'error';

const levels: Record<AppLogLevel, LogLevel[]> = {
  debug: ['verbose', 'debug', 'log', 'warn', 'error', 'fatal'],
  info: ['log', 'warn', 'error', 'fatal'],
  warn: ['warn', 'error', 'fatal'],
  error: ['error', 'fatal'],
};

/**
 * Nest's `ConsoleLogger` plus the current request id on every JSON record.
 * No extra dependency: JSON in production, readable text elsewhere.
 */
export class AppLogger extends ConsoleLogger {
  constructor(options: { level: AppLogLevel; json: boolean }) {
    super({ logLevels: levels[options.level], json: options.json });
  }

  override getJsonLogObject(
    message: unknown,
    options: Parameters<ConsoleLogger['getJsonLogObject']>[1],
  ): ReturnType<ConsoleLogger['getJsonLogObject']> {
    const record = super.getJsonLogObject(message, options);
    const requestId = currentRequestId();
    return requestId ? { ...record, requestId } : record;
  }
}
