import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
  CreateExpenseCommand,
  VoidExpenseCommand,
} from './commands/expense.commands.js';
import { FinancePolicy } from './finance.policy.js';
import { createExpenseSchema, listExpensesSchema } from './finance.schemas.js';
import {
  GetExpenseQuery,
  ListExpensesQuery,
} from './queries/expense.queries.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

type IdParam = z.infer<typeof idParamSchema>;

@ApiTags(API_TAGS.expenses)
@Controller('expenses')
export class ExpensesController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(FinancePolicy, 'view')
  @ApiOperation({
    summary: 'Lista gastos (sin anulados salvo includeVoided=true)',
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listExpensesSchema })
    { page, pageSize, ...filter }: z.infer<typeof listExpensesSchema>,
  ) {
    return this.queries.execute(
      new ListExpensesQuery(requireTenantId(user), { page, pageSize }, filter),
    );
  }

  @Post()
  @Can(FinancePolicy, 'manage')
  @ApiOperation({
    summary:
      'Registra un gasto operativo en centavos USD (no se edita: se anula)',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createExpenseSchema })
    input: z.infer<typeof createExpenseSchema>,
  ) {
    return this.commands.execute(
      new CreateExpenseCommand(requireTenantId(user), user.id, input),
    );
  }

  @Get(':id')
  @Can(FinancePolicy, 'view')
  @ApiOperation({ summary: 'Detalle de un gasto' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.queries.execute(new GetExpenseQuery(requireTenantId(user), id));
  }

  @Post(':id/void')
  @Can(FinancePolicy, 'manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Anula un gasto registrado por error (queda fuera de los reportes)',
  })
  voidExpense(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new VoidExpenseCommand(requireTenantId(user), user.id, id),
    );
  }
}
