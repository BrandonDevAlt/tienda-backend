import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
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
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { idParamSchema } from '../../shared/common/stock.schemas.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';
import { requireTenantId } from '../tenants/tenant-scope.js';
import {
  CancelOrderCommand,
  ConfirmOrderCommand,
  CreateExchangeCommand,
  CreateOrderCommand,
  DeliverOrderCommand,
  RegisterPaymentCommand,
  UpdateOrderCommand,
} from './commands/order.commands.js';
import { OrdersPolicy } from './orders.policy.js';
import {
  createExchangeSchema,
  createOrderSchema,
  idempotencyKeySchema,
  listOrdersSchema,
  registerPaymentSchema,
  updateOrderSchema,
} from './orders.schemas.js';
import {
  GetOrderQuery,
  GetReceiptQuery,
  ListOrdersQuery,
} from './queries/order.queries.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

type IdParam = z.infer<typeof idParamSchema>;

@ApiTags(API_TAGS.orders)
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(OrdersPolicy, 'view')
  @ApiOperation({ summary: 'Lista pedidos con estado de pago y saldo' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listOrdersSchema })
    { page, pageSize, ...filter }: z.infer<typeof listOrdersSchema>,
  ) {
    return this.queries.execute(
      new ListOrdersQuery(requireTenantId(user), { page, pageSize }, filter),
    );
  }

  @Post()
  @Can(OrdersPolicy, 'manage')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Opcional (8-80 caracteres). Repetir la misma clave devuelve el pedido ya creado en lugar de duplicarlo.',
  })
  @ApiOperation({ summary: 'Crea un pedido en borrador con sus ítems' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createOrderSchema })
    input: z.infer<typeof createOrderSchema>,
    @Headers('idempotency-key') rawKey?: string,
  ) {
    let idempotencyKey: string | undefined;
    if (rawKey !== undefined) {
      const parsed = idempotencyKeySchema.safeParse(rawKey);
      if (!parsed.success) {
        throw new BadRequestException('Idempotency-Key inválida');
      }
      idempotencyKey = parsed.data;
    }

    return this.commands.execute(
      new CreateOrderCommand(
        requireTenantId(user),
        user.id,
        input,
        idempotencyKey,
      ),
    );
  }

  @Get(':id')
  @Can(OrdersPolicy, 'view')
  @ApiOperation({ summary: 'Detalle: ítems, pagos y cambios' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.queries.execute(new GetOrderQuery(requireTenantId(user), id));
  }

  @Get(':id/receipt')
  @Can(OrdersPolicy, 'view')
  @ApiOperation({
    summary:
      'Comprobante interno (sin validez tributaria) de un pedido confirmado',
  })
  receipt(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.queries.execute(new GetReceiptQuery(requireTenantId(user), id));
  }

  @Patch(':id')
  @Can(OrdersPolicy, 'manage')
  @ApiOperation({
    summary: 'Edita un pedido en borrador (si envía items, reemplaza todos)',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: updateOrderSchema })
    changes: z.infer<typeof updateOrderSchema>,
  ) {
    return this.commands.execute(
      new UpdateOrderCommand(requireTenantId(user), id, changes),
    );
  }

  @Post(':id/confirm')
  @Can(OrdersPolicy, 'manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Confirma: asigna el nº de comprobante y descuenta el stock de la sede',
  })
  confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new ConfirmOrderCommand(requireTenantId(user), user.id, id),
    );
  }

  @Post(':id/cancel')
  @Can(OrdersPolicy, 'manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Cancela un borrador o un pedido confirmado sin pagos (devuelve el stock)',
  })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new CancelOrderCommand(requireTenantId(user), user.id, id),
    );
  }

  @Post(':id/deliver')
  @Can(OrdersPolicy, 'deliver')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Entrega un pedido confirmado y pagado por completo',
  })
  deliver(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new DeliverOrderCommand(requireTenantId(user), user.id, id, false),
    );
  }

  @Post(':id/deliver-authorized')
  @Can(OrdersPolicy, 'authorize')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Entrega con saldo pendiente: solo administración, queda registrado quién autorizó',
  })
  deliverAuthorized(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new DeliverOrderCommand(requireTenantId(user), user.id, id, true),
    );
  }

  @Post(':id/payments')
  @Can(OrdersPolicy, 'manage')
  @ApiOperation({
    summary: 'Registra un pago (no puede superar el saldo pendiente)',
  })
  pay(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: registerPaymentSchema })
    input: z.infer<typeof registerPaymentSchema>,
  ) {
    return this.commands.execute(
      new RegisterPaymentCommand(requireTenantId(user), user.id, id, input),
    );
  }

  @Post(':id/exchanges')
  @Can(OrdersPolicy, 'manage')
  @ApiOperation({
    summary:
      'Cambio por talle o color (mismo modelo y precio): repone la variante devuelta y descuenta la nueva',
  })
  exchange(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: createExchangeSchema })
    input: z.infer<typeof createExchangeSchema>,
  ) {
    return this.commands.execute(
      new CreateExchangeCommand(requireTenantId(user), user.id, id, input),
    );
  }
}
