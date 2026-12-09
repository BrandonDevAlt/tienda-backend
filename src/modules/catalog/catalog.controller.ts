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
import { CatalogPolicy } from './catalog.policy.js';
import {
  createProductSchema,
  createVariantSchema,
  listProductsSchema,
  listVariantsSchema,
  updateProductSchema,
  updateVariantSchema,
} from './catalog.schemas.js';
import {
  CreateProductCommand,
  CreateVariantCommand,
  DeleteProductCommand,
  DeleteVariantCommand,
  UpdateProductCommand,
  UpdateVariantCommand,
} from './commands/catalog.commands.js';
import {
  GetProductQuery,
  GetVariantQuery,
  ListProductsQuery,
  ListVariantsQuery,
} from './queries/catalog.queries.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

@ApiTags(API_TAGS.catalog)
@Controller('products')
export class ProductsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(CatalogPolicy, 'view')
  @ApiOperation({ summary: 'Lista los modelos del catálogo' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listProductsSchema })
    { q, category, ...pagination }: z.infer<typeof listProductsSchema>,
  ) {
    return this.queries.execute(
      new ListProductsQuery(requireTenantId(user), pagination, {
        q,
        category,
      }),
    );
  }

  @Get(':id')
  @Can(CatalogPolicy, 'view')
  @ApiOperation({ summary: 'Obtiene un modelo con sus variantes' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ) {
    return this.queries.execute(new GetProductQuery(requireTenantId(user), id));
  }

  @Post()
  @Can(CatalogPolicy, 'manage')
  @ApiOperation({ summary: 'Crea un modelo (producto)' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createProductSchema })
    input: z.infer<typeof createProductSchema>,
  ) {
    return this.commands.execute(
      new CreateProductCommand(requireTenantId(user), input),
    );
  }

  @Patch(':id')
  @Can(CatalogPolicy, 'manage')
  @ApiOperation({ summary: 'Actualiza un modelo' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
    @Body({ schema: updateProductSchema })
    changes: z.infer<typeof updateProductSchema>,
  ) {
    return this.commands.execute(
      new UpdateProductCommand(requireTenantId(user), id, changes),
    );
  }

  @Delete(':id')
  @Can(CatalogPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Elimina un modelo y sus variantes (baja lógica)',
  })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new DeleteProductCommand(requireTenantId(user), id),
    );
  }

  @Post(':id/variants')
  @Can(CatalogPolicy, 'manage')
  @ApiOperation({
    summary: 'Agrega una variante (talla, color, SKU) al modelo',
  })
  createVariant(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
    @Body({ schema: createVariantSchema })
    input: z.infer<typeof createVariantSchema>,
  ) {
    return this.commands.execute(
      new CreateVariantCommand(requireTenantId(user), id, input),
    );
  }
}

@ApiTags(API_TAGS.catalog)
@Controller('variants')
export class VariantsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(CatalogPolicy, 'view')
  @ApiOperation({
    summary: 'Catálogo de variantes filtrable por modelo, talla y color',
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listVariantsSchema })
    { page, pageSize, ...filter }: z.infer<typeof listVariantsSchema>,
  ) {
    return this.queries.execute(
      new ListVariantsQuery(requireTenantId(user), { page, pageSize }, filter),
    );
  }

  @Get(':id')
  @Can(CatalogPolicy, 'view')
  @ApiOperation({ summary: 'Obtiene una variante' })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ) {
    return this.queries.execute(new GetVariantQuery(requireTenantId(user), id));
  }

  @Patch(':id')
  @Can(CatalogPolicy, 'manage')
  @ApiOperation({ summary: 'Actualiza una variante (el SKU no cambia)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
    @Body({ schema: updateVariantSchema })
    changes: z.infer<typeof updateVariantSchema>,
  ) {
    return this.commands.execute(
      new UpdateVariantCommand(requireTenantId(user), id, changes),
    );
  }

  @Delete(':id')
  @Can(CatalogPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina una variante (baja lógica)' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new DeleteVariantCommand(requireTenantId(user), id),
    );
  }
}
