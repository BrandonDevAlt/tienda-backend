import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
  MemoryHealthIndicator,
} from '@nestjs/terminus';
import { sql } from 'drizzle-orm';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Database } from '../database/database.js';
import { API_TAGS } from '../docs/api-tags.js';

@ApiTags(API_TAGS.health)
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicators: HealthIndicatorService,
    private readonly memory: MemoryHealthIndicator,
    @InjectDrizzle() private readonly database: Database,
  ) {}

  @Get()
  @Public()
  @Can.Anyone()
  @HealthCheck()
  @ApiOperation({ summary: 'Comprueba la salud de la API y sus dependencias' })
  check() {
    return this.health.check([
      () =>
        this.indicators
          .check('database')
          .attempt(() => this.database.execute(sql`select 1`))
          .withSuccessData({ connected: true })
          .withTimeout('2s'),
      () => this.memory.checkHeap('memory_heap', 256 * 1024 * 1024),
    ]);
  }
}
