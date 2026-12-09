import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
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
  CreateMaterialCommand,
  DeleteMaterialCommand,
  RecordMaterialMovementCommand,
  ReverseMaterialMovementCommand,
  UpdateMaterialCommand,
} from './commands/material.commands.js';
import { MaterialsPolicy } from './materials.policy.js';
import {
  alertsSchema,
  createMaterialSchema,
  listMaterialsSchema,
  listMovementsSchema,
  recordMovementSchema,
  updateMaterialSchema,
} from './materials.schemas.js';
import {
  GetMaterialQuery,
  ListMaterialAlertsQuery,
  ListMaterialMovementsQuery,
  ListMaterialsQuery,
} from './queries/material.queries.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

@ApiTags(API_TAGS.materials)
@Controller('materials')
export class MaterialsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(MaterialsPolicy, 'view')
  @ApiOperation({ summary: 'Lista materiales con su stock total' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listMaterialsSchema })
    { q, supplierId, ...pagination }: z.infer<typeof listMaterialsSchema>,
  ) {
    return this.queries.execute(
      new ListMaterialsQuery(requireTenantId(user), pagination, {
        q,
        supplierId,
      }),
    );
  }

  // Declared before `:id` so "alerts" is not parsed as an id.
  @Get('alerts')
  @Can(MaterialsPolicy, 'view')
  @ApiOperation({
    summary: 'Materiales agotados o bajo el mínimo, por sede',
  })
  alerts(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: alertsSchema }) query: z.infer<typeof alertsSchema>,
  ) {
    return this.queries.execute(
      new ListMaterialAlertsQuery(requireTenantId(user), query),
    );
  }

  @Get(':id')
  @Can(MaterialsPolicy, 'view')
  @ApiOperation({ summary: 'Obtiene un material con su stock por sede' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ) {
    return this.queries.execute(
      new GetMaterialQuery(requireTenantId(user), id),
    );
  }

  @Post()
  @Can(MaterialsPolicy, 'manage')
  @ApiOperation({ summary: 'Crea un material' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createMaterialSchema })
    input: z.infer<typeof createMaterialSchema>,
  ) {
    return this.commands.execute(
      new CreateMaterialCommand(requireTenantId(user), input),
    );
  }

  @Patch(':id')
  @Can(MaterialsPolicy, 'manage')
  @ApiOperation({ summary: 'Actualiza un material (el código no cambia)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
    @Body({ schema: updateMaterialSchema })
    changes: z.infer<typeof updateMaterialSchema>,
  ) {
    return this.commands.execute(
      new UpdateMaterialCommand(requireTenantId(user), id, changes),
    );
  }

  @Delete(':id')
  @Can(MaterialsPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina un material (baja lógica)' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new DeleteMaterialCommand(requireTenantId(user), id),
    );
  }
}

@ApiTags(API_TAGS.materials)
@Controller('material-movements')
export class MaterialMovementsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(MaterialsPolicy, 'view')
  @ApiOperation({ summary: 'Historial de movimientos de materia prima' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listMovementsSchema })
    { page, pageSize, ...filter }: z.infer<typeof listMovementsSchema>,
  ) {
    return this.queries.execute(
      new ListMaterialMovementsQuery(
        requireTenantId(user),
        { page, pageSize },
        filter,
      ),
    );
  }

  @Post()
  @Can(MaterialsPolicy, 'record')
  @ApiOperation({
    summary: 'Registra una entrada o salida; el stock no puede quedar negativo',
  })
  record(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: recordMovementSchema })
    input: z.infer<typeof recordMovementSchema>,
  ) {
    return this.commands.execute(
      new RecordMaterialMovementCommand(requireTenantId(user), user.id, input),
    );
  }

  @Post(':id/reverse')
  @Can(MaterialsPolicy, 'record')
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
      new ReverseMaterialMovementCommand(
        requireTenantId(user),
        user.id,
        id,
        note,
      ),
    );
  }
}
