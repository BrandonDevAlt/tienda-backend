import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { InjectDrizzle } from '@nestjs/drizzle';
import { SkipThrottle } from '@nestjs/throttler';
import { sql } from 'drizzle-orm';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Database } from '../database/database.js';
import { API_TAGS } from '../docs/api-tags.js';

@ApiTags(API_TAGS.health)
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  /** Liveness: the process answers. It never touches a dependency. */
  @Get()
  @Public()
  @Can.Anyone()
  @ApiOperation({ summary: 'Liveness: el proceso responde' })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /**
   * Readiness: the API can serve traffic. Returns only up/down, never timings,
   * versions or memory figures, so it does not leak internals.
   */
  @Get('ready')
  @Public()
  @Can.Anyone()
  @ApiOperation({ summary: 'Readiness: la API y la base de datos responden' })
  async ready(): Promise<{ status: 'ok' }> {
    try {
      await this.database.execute(sql`select 1`);
    } catch {
      throw new ServiceUnavailableException('La API no está lista');
    }

    return { status: 'ok' };
  }
}
