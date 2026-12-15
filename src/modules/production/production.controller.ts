import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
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
  CancelProductionCommand,
  CompleteProductionCommand,
  CreateProductionOrderCommand,
  SetRecipeCommand,
  StartProductionCommand,
  UpdateProductionOrderCommand,
} from './commands/production.commands.js';
import { ProductionPolicy } from './production.policy.js';
import {
  completeProductionSchema,
  createProductionOrderSchema,
  listProductionOrdersSchema,
  listRecipesSchema,
  recipeSchema,
  updateProductionOrderSchema,
  variantParamSchema,
} from './production.schemas.js';
import {
  GetProductionOrderQuery,
  GetRecipeQuery,
  ListRecipesQuery,
  ListProductionOrdersQuery,
} from './queries/production.queries.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

type IdParam = z.infer<typeof idParamSchema>;

@ApiTags(API_TAGS.production)
@Controller('production-orders')
export class ProductionController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(ProductionPolicy, 'view')
  @ApiOperation({ summary: 'Lista órdenes de producción por estado y sede' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listProductionOrdersSchema })
    { page, pageSize, ...filter }: z.infer<typeof listProductionOrdersSchema>,
  ) {
    return this.queries.execute(
      new ListProductionOrdersQuery(
        requireTenantId(user),
        { page, pageSize },
        filter,
      ),
    );
  }

  @Post()
  @Can(ProductionPolicy, 'manage')
  @ApiOperation({
    summary: 'Planifica una orden de producción por variante y cantidad',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createProductionOrderSchema })
    input: z.infer<typeof createProductionOrderSchema>,
  ) {
    return this.commands.execute(
      new CreateProductionOrderCommand(requireTenantId(user), user.id, input),
    );
  }

  @Get(':id')
  @Can(ProductionPolicy, 'view')
  @ApiOperation({
    summary: 'Detalle: ítems, producido, defectuosos y materiales consumidos',
  })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.queries.execute(
      new GetProductionOrderQuery(requireTenantId(user), id),
    );
  }

  @Patch(':id')
  @Can(ProductionPolicy, 'manage')
  @ApiOperation({
    summary: 'Edita una orden planificada (si envía items, reemplaza todos)',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: updateProductionOrderSchema })
    changes: z.infer<typeof updateProductionOrderSchema>,
  ) {
    return this.commands.execute(
      new UpdateProductionOrderCommand(requireTenantId(user), id, changes),
    );
  }

  @Post(':id/start')
  @Can(ProductionPolicy, 'manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Inicia la confección: consume la materia prima según las recetas (409 si falta)',
  })
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new StartProductionCommand(requireTenantId(user), user.id, id),
    );
  }

  @Post(':id/complete')
  @Can(ProductionPolicy, 'manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Cierra la orden: ingresa lo producido al stock de la sede y registra los defectuosos',
  })
  complete(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
    @Body({ schema: completeProductionSchema })
    input: z.infer<typeof completeProductionSchema>,
  ) {
    return this.commands.execute(
      new CompleteProductionCommand(requireTenantId(user), user.id, id, input),
    );
  }

  @Post(':id/cancel')
  @Can(ProductionPolicy, 'manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Cancela una orden planificada o en curso (devuelve el material consumido)',
  })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: IdParam,
  ) {
    return this.commands.execute(
      new CancelProductionCommand(requireTenantId(user), user.id, id),
    );
  }
}

@ApiTags(API_TAGS.production)
@Controller('recipes')
export class RecipesController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(ProductionPolicy, 'view')
  @ApiOperation({
    summary: 'Lista las variantes que ya tienen receta, con sus materiales',
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listRecipesSchema })
    { page, pageSize, ...filter }: z.infer<typeof listRecipesSchema>,
  ) {
    return this.queries.execute(
      new ListRecipesQuery(requireTenantId(user), { page, pageSize }, filter),
    );
  }

  @Get(':variantId')
  @Can(ProductionPolicy, 'view')
  @ApiOperation({
    summary: 'Receta (BOM) de una variante: material por unidad',
  })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: variantParamSchema })
    { variantId }: z.infer<typeof variantParamSchema>,
  ) {
    return this.queries.execute(
      new GetRecipeQuery(requireTenantId(user), variantId),
    );
  }

  @Put(':variantId')
  @Can(ProductionPolicy, 'manage')
  @ApiOperation({
    summary: 'Reemplaza la receta de una variante (lista vacía la borra)',
  })
  set(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: variantParamSchema })
    { variantId }: z.infer<typeof variantParamSchema>,
    @Body({ schema: recipeSchema }) input: z.infer<typeof recipeSchema>,
  ) {
    return this.commands.execute(
      new SetRecipeCommand(requireTenantId(user), variantId, input),
    );
  }
}
