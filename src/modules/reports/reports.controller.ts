import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';
import { requireTenantId } from '../tenants/tenant-scope.js';
import { ReportsPolicy } from './reports.policy.js';
import {
  InventoryReportQuery,
  OperationsReportQuery,
  ProfitReportQuery,
  SalesReportQuery,
} from './reports.queries.js';
import {
  operationsReportSchema,
  periodReportSchema,
  salesReportSchema,
} from './reports.schemas.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

@ApiTags(API_TAGS.reports)
@Controller('reports')
export class ReportsController {
  constructor(private readonly queries: QueryBus) {}

  @Get('sales')
  @Can(ReportsPolicy, 'sales')
  @ApiOperation({
    summary:
      'Ventas confirmadas y entregadas por período (from/to en días UTC, por defecto 30 días), serie por día o mes y productos más vendidos',
  })
  sales(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: salesReportSchema })
    filter: z.infer<typeof salesReportSchema>,
  ) {
    return this.queries.execute(
      new SalesReportQuery(requireTenantId(user), filter),
    );
  }

  @Get('profit')
  @Can(ReportsPolicy, 'finance')
  @ApiOperation({
    summary:
      'Ganancia estimada = pagos cobrados − gastos − materia prima consumida por producción',
  })
  profit(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: periodReportSchema })
    filter: z.infer<typeof periodReportSchema>,
  ) {
    return this.queries.execute(
      new ProfitReportQuery(requireTenantId(user), filter),
    );
  }

  @Get('inventory')
  @Can(ReportsPolicy, 'operations')
  @ApiOperation({
    summary:
      'Stock actual y cuántos productos y materiales están bajo mínimo o agotados',
  })
  inventory(@CurrentUser() user: AuthenticatedUser) {
    return this.queries.execute(
      new InventoryReportQuery(requireTenantId(user)),
    );
  }

  @Get('operations')
  @Can(ReportsPolicy, 'operations')
  @ApiOperation({
    summary: 'Pedidos, pagos pendientes, entregas y producción por estado',
  })
  operations(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: operationsReportSchema })
    filter: z.infer<typeof operationsReportSchema>,
  ) {
    return this.queries.execute(
      new OperationsReportQuery(requireTenantId(user), filter),
    );
  }
}
