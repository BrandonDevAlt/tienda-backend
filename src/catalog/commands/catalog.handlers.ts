import { ConflictException, NotFoundException } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { CatalogRepository, type VariantWrite } from '../catalog.repository.js';
import {
  CreateProductCommand,
  CreateVariantCommand,
  DeleteProductCommand,
  DeleteVariantCommand,
  UpdateProductCommand,
  UpdateVariantCommand,
} from './catalog.commands.js';

function unwrap(result: VariantWrite) {
  switch (result.status) {
    case 'ok':
      return result.variant;
    case 'product_not_found':
      throw new NotFoundException('Producto no encontrado');
    case 'sku_taken':
      throw new ConflictException('Ya existe una variante con ese SKU');
    case 'combination_taken':
      throw new ConflictException(
        'El producto ya tiene una variante con esa talla y color',
      );
  }
}

@CommandHandler(CreateProductCommand)
export class CreateProductHandler implements ICommandHandler<CreateProductCommand> {
  constructor(private readonly repository: CatalogRepository) {}

  execute({ tenantId, input }: CreateProductCommand) {
    return this.repository.createProduct(tenantId, input);
  }
}

@CommandHandler(UpdateProductCommand)
export class UpdateProductHandler implements ICommandHandler<UpdateProductCommand> {
  constructor(private readonly repository: CatalogRepository) {}

  async execute({ tenantId, id, changes }: UpdateProductCommand) {
    const product = await this.repository.updateProduct(tenantId, id, changes);
    if (!product) {
      throw new NotFoundException('Producto no encontrado');
    }

    return product;
  }
}

@CommandHandler(DeleteProductCommand)
export class DeleteProductHandler implements ICommandHandler<DeleteProductCommand> {
  constructor(private readonly repository: CatalogRepository) {}

  async execute({ tenantId, id }: DeleteProductCommand): Promise<void> {
    if (!(await this.repository.softDeleteProduct(tenantId, id))) {
      throw new NotFoundException('Producto no encontrado');
    }
  }
}

@CommandHandler(CreateVariantCommand)
export class CreateVariantHandler implements ICommandHandler<CreateVariantCommand> {
  constructor(private readonly repository: CatalogRepository) {}

  async execute({ tenantId, productId, input }: CreateVariantCommand) {
    return unwrap(
      await this.repository.createVariant(tenantId, productId, input),
    );
  }
}

@CommandHandler(UpdateVariantCommand)
export class UpdateVariantHandler implements ICommandHandler<UpdateVariantCommand> {
  constructor(private readonly repository: CatalogRepository) {}

  async execute({ tenantId, id, changes }: UpdateVariantCommand) {
    const result = await this.repository.updateVariant(tenantId, id, changes);
    if (!result) {
      throw new NotFoundException('Variante no encontrada');
    }

    return unwrap(result);
  }
}

@CommandHandler(DeleteVariantCommand)
export class DeleteVariantHandler implements ICommandHandler<DeleteVariantCommand> {
  constructor(private readonly repository: CatalogRepository) {}

  async execute({ tenantId, id }: DeleteVariantCommand): Promise<void> {
    if (!(await this.repository.softDeleteVariant(tenantId, id))) {
      throw new NotFoundException('Variante no encontrada');
    }
  }
}
