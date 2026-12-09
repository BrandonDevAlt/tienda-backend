import {
  Body,
  Controller,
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
  CancelDeliveryCommand,
  ConfirmReceptionCommand,
  CreateDeliveryCommand,
  DispatchDeliveryCommand,
  FailDeliveryCommand,
  UpdateDeliveryCommand,
} from './commands/delivery.commands.js';
import { DeliveriesPolicy, courierScope } from './deliveries.policy.js';
import {
  confirmReceptionSchema,
  createDeliverySchema,
  failDeliverySchema,
  listDeliveriesSchema,
  updateDeliverySchema,
} from './deliveries.schemas.js';
import {
  GetDeliveryQuery,
  ListCouriersQuery,
  ListDeliveriesQuery,
} from './queries/delivery.queries.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

type IdParam = z.infer<typeof idParamSchema>;

@ApiTags(API_TAGS.deliveries)
@Controller('deliveries')
export class DeliveriesController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(DeliveriesPolicy, 'view')
  @ApiOperation({
    summary: 'Lista entregas; un repartidor solo ve las asignadas a él',
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listDeliveriesSchema })
    { page, pageSize, ...filter }: z.infer<typeof listDeliveriesSchema>,
  ) {
    return this.queries.execute(
      new ListDeliveriesQuery(
        requireTenantId(user),
        { page, pageSize },
        filter,
        courierScope(user),
      ),
    );
  }

  @Get('couriers')
  @Can(DeliveriesPolicy, 'manage')
  @ApiOperation({ summary: 'Repartidores activos a los que se puede asignar' })
  couriers(@CurrentUser() user: AuthenticatedUser) {
    return this.queries.execute(new ListCouriersQuery(requireTenantId(user)));
  }

  @Post()
  @Can(DeliveriesPolicy, 'manage')
  @ApiOperation({
    summary:
      'Registra la entrega de un pedido confirmado (con o sin repartidor)',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createDeliverySchema })
    input: z.infer<typeof createDeliverySchema>,
  ) {
    return this.commands.execute(
      new CreateDeliveryCommand(requireTenantId(user), user.id, input),
    );
  }

  @Get(':id')
  @Can(DeliveriesPolicy, 'view')
  @ApiOperation({ summary: 'Detalle de una entrega' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.queries.execute(
      new GetDeliveryQuery(requireTenantId(user), id, courierScope(user)),
    );
  }

  @Patch(':id')
  @Can(DeliveriesPolicy, 'manage')
  @ApiOperation({
    summary:
      'Asigna o cambia repartidor, ruta, dirección o fecha (pendiente o asignada)',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: updateDeliverySchema })
    changes: z.infer<typeof updateDeliverySchema>,
  ) {
    return this.commands.execute(
      new UpdateDeliveryCommand(requireTenantId(user), id, changes),
    );
  }

  @Post(':id/dispatch')
  @Can(DeliveriesPolicy, 'operate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sale a reparto: requiere pedido pagado por completo',
  })
  dispatch(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new DispatchDeliveryCommand(
        requireTenantId(user),
        user.id,
        id,
        false,
        courierScope(user),
      ),
    );
  }

  @Post(':id/dispatch-authorized')
  @Can(DeliveriesPolicy, 'authorize')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Sale a reparto con saldo pendiente: solo administración, queda registrado quién autorizó',
  })
  dispatchAuthorized(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new DispatchDeliveryCommand(requireTenantId(user), user.id, id, true),
    );
  }

  @Post(':id/confirm')
  @Can(DeliveriesPolicy, 'operate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Confirma la recepción (quién recibió): entrega la orden. Solo si está en camino',
  })
  confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: confirmReceptionSchema })
    input: z.infer<typeof confirmReceptionSchema>,
  ) {
    return this.commands.execute(
      new ConfirmReceptionCommand(
        requireTenantId(user),
        user.id,
        id,
        input,
        courierScope(user),
      ),
    );
  }

  @Post(':id/fail')
  @Can(DeliveriesPolicy, 'operate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Marca una entrega en camino como fallida; el pedido sigue confirmado y puede reprogramarse',
  })
  fail(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: failDeliverySchema })
    input: z.infer<typeof failDeliverySchema>,
  ) {
    return this.commands.execute(
      new FailDeliveryCommand(
        requireTenantId(user),
        user.id,
        id,
        input,
        courierScope(user),
      ),
    );
  }

  @Post(':id/cancel')
  @Can(DeliveriesPolicy, 'manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancela una entrega pendiente o asignada' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new CancelDeliveryCommand(requireTenantId(user), id),
    );
  }
}
