import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import {
  idParamSchema,
  reverseMovementSchema,
} from '../../shared/common/stock.schemas.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';
import { requireTenantId } from '../tenants/tenant-scope.js';
import {
  RecordInventoryMovementCommand,
  ReverseInventoryMovementCommand,
} from './commands/inventory.commands.js';
import { InventoryPolicy } from './inventory.policy.js';
import {
  alertsSchema,
  listMovementsSchema,
  recordMovementSchema,
  stockFilterSchema,
} from './inventory.schemas.js';
import {
  ListInventoryMovementsQuery,
  ListStockQuery,
} from './queries/inventory.queries.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

@ApiTags(API_TAGS.inventory)
@Controller('inventory')
export class InventoryController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get('stock')
  @Can(InventoryPolicy, 'view')
  @ApiOperation({
    summary: 'Stock por variante y sede (filtros por modelo, talla, color)',
  })
  stock(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: stockFilterSchema })
    { page, pageSize, ...filter }: z.infer<typeof stockFilterSchema>,
  ) {
    return this.queries.execute(
      new ListStockQuery(requireTenantId(user), { page, pageSize }, filter),
    );
  }

  @Get('alerts')
  @Can(InventoryPolicy, 'view')
  @ApiOperation({ summary: 'Variantes agotadas o bajo el mínimo, por sede' })
  alerts(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: alertsSchema })
    { page, pageSize, ...filter }: z.infer<typeof alertsSchema>,
  ) {
    return this.queries.execute(
      new ListStockQuery(
        requireTenantId(user),
        { page, pageSize },
        { ...filter, lowStock: true },
      ),
    );
  }

  @Get('movements')
  @Can(InventoryPolicy, 'view')
  @ApiOperation({ summary: 'Historial de movimientos de producto terminado' })
  movements(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listMovementsSchema })
    { page, pageSize, ...filter }: z.infer<typeof listMovementsSchema>,
  ) {
    return this.queries.execute(
      new ListInventoryMovementsQuery(
        requireTenantId(user),
        { page, pageSize },
        filter,
      ),
    );
  }

  @Post('movements')
  @Can(InventoryPolicy, 'record')
  @ApiOperation({
    summary:
      'Registra una entrada, salida o ajuste; el stock no puede quedar negativo',
  })
  record(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: recordMovementSchema })
    input: z.infer<typeof recordMovementSchema>,
  ) {
    return this.commands.execute(
      new RecordInventoryMovementCommand(requireTenantId(user), user.id, input),
    );
  }

  @Post('movements/:id/reverse')
  @Can(InventoryPolicy, 'record')
  @ApiOperation({
    summary: 'Compensa un movimiento con uno inverso (no se edita ni se borra)',
  })
  reverse(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
    @Body({ schema: reverseMovementSchema })
    { note }: z.infer<typeof reverseMovementSchema>,
  ) {
    return this.commands.execute(
      new ReverseInventoryMovementCommand(
        requireTenantId(user),
        user.id,
        id,
        note,
      ),
    );
  }
}
