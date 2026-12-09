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
  CreateCustomerCommand,
  DeleteCustomerCommand,
  UpdateCustomerCommand,
} from './commands/customer.commands.js';
import {
  GetCustomerQuery,
  ListCustomersQuery,
} from './queries/customer.queries.js';
import {
  createCustomerSchema,
  listCustomersSchema,
  updateCustomerSchema,
} from './customers.schemas.js';
import { CustomersPolicy } from './customers.policy.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

@ApiTags(API_TAGS.customers)
@Controller('customers')
export class CustomersController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(CustomersPolicy, 'view')
  @ApiOperation({ summary: 'Lista los clientes del negocio activo' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listCustomersSchema })
    { q, ...pagination }: z.infer<typeof listCustomersSchema>,
  ) {
    return this.queries.execute(
      new ListCustomersQuery(requireTenantId(user), pagination, q),
    );
  }

  @Get(':id')
  @Can(CustomersPolicy, 'view')
  @ApiOperation({ summary: 'Obtiene un cliente' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ) {
    return this.queries.execute(
      new GetCustomerQuery(requireTenantId(user), id),
    );
  }

  @Post()
  @Can(CustomersPolicy, 'manage')
  @ApiOperation({ summary: 'Registra un cliente' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createCustomerSchema })
    input: z.infer<typeof createCustomerSchema>,
  ) {
    return this.commands.execute(
      new CreateCustomerCommand(requireTenantId(user), input),
    );
  }

  @Patch(':id')
  @Can(CustomersPolicy, 'manage')
  @ApiOperation({ summary: 'Actualiza un cliente' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
    @Body({ schema: updateCustomerSchema })
    changes: z.infer<typeof updateCustomerSchema>,
  ) {
    return this.commands.execute(
      new UpdateCustomerCommand(requireTenantId(user), id, changes),
    );
  }

  @Delete(':id')
  @Can(CustomersPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina un cliente (baja lógica)' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new DeleteCustomerCommand(requireTenantId(user), id),
    );
  }
}
