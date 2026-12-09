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
import { idParamSchema } from '../../shared/common/stock.schemas.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';
import { requireTenantId } from '../tenants/tenant-scope.js';
import {
  CreateSupplierCommand,
  DeleteSupplierCommand,
  UpdateSupplierCommand,
} from './commands/supplier.commands.js';
import {
  GetSupplierQuery,
  ListSuppliersQuery,
} from './queries/supplier.queries.js';
import {
  createSupplierSchema,
  listSuppliersSchema,
  updateSupplierSchema,
} from './suppliers.schemas.js';
import { SuppliersPolicy } from './suppliers.policy.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

@ApiTags(API_TAGS.suppliers)
@Controller('suppliers')
export class SuppliersController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(SuppliersPolicy, 'view')
  @ApiOperation({ summary: 'Lista los proveedores del negocio activo' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listSuppliersSchema })
    { q, ...pagination }: z.infer<typeof listSuppliersSchema>,
  ) {
    return this.queries.execute(
      new ListSuppliersQuery(requireTenantId(user), pagination, q),
    );
  }

  @Get(':id')
  @Can(SuppliersPolicy, 'view')
  @ApiOperation({ summary: 'Obtiene un proveedor' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ) {
    return this.queries.execute(
      new GetSupplierQuery(requireTenantId(user), id),
    );
  }

  @Post()
  @Can(SuppliersPolicy, 'manage')
  @ApiOperation({ summary: 'Registra un proveedor' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createSupplierSchema })
    input: z.infer<typeof createSupplierSchema>,
  ) {
    return this.commands.execute(
      new CreateSupplierCommand(requireTenantId(user), input),
    );
  }

  @Patch(':id')
  @Can(SuppliersPolicy, 'manage')
  @ApiOperation({ summary: 'Actualiza un proveedor' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
    @Body({ schema: updateSupplierSchema })
    changes: z.infer<typeof updateSupplierSchema>,
  ) {
    return this.commands.execute(
      new UpdateSupplierCommand(requireTenantId(user), id, changes),
    );
  }

  @Delete(':id')
  @Can(SuppliersPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina un proveedor (baja lógica)' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new DeleteSupplierCommand(requireTenantId(user), id),
    );
  }
}
