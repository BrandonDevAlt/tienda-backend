import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  count,
  eq,
  ilike,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { isUniqueViolation } from '../../shared/common/db-errors.js';
import { likePattern } from '../../shared/common/stock.schemas.js';
import type { Database } from '../../shared/database/database.js';
import {
  productVariants,
  products,
} from '../../shared/database/schema/index.js';
import type {
  CreateProductInput,
  CreateVariantInput,
  ListVariantsFilter,
  UpdateProductInput,
  UpdateVariantInput,
} from './catalog.schemas.js';

const variantColumns = {
  id: productVariants.id,
  productId: productVariants.productId,
  sku: productVariants.sku,
  size: productVariants.size,
  color: productVariants.color,
  priceCents: productVariants.priceCents,
  costCents: productVariants.costCents,
  minStock: productVariants.minStock,
};

const productColumns = {
  id: products.id,
  name: products.name,
  description: products.description,
  category: products.category,
};

export interface VariantView {
  id: string;
  productId: string;
  sku: string;
  size: string;
  color: string;
  priceCents: number;
  costCents: number | null;
  minStock: number;
}

export type VariantWrite =
  | { status: 'ok'; variant: VariantView }
  | { status: 'product_not_found' }
  | { status: 'sku_taken' }
  | { status: 'combination_taken' };

/** Every query is scoped by `tenant_id` and hides soft-deleted rows. */
export class CatalogRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async listProducts(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: { q?: string | undefined; category?: string | undefined },
  ) {
    const where = and(
      eq(products.tenantId, tenantId),
      isNull(products.deletedAt),
      filter.category ? eq(products.category, filter.category) : undefined,
      filter.q ? ilike(products.name, likePattern(filter.q)) : undefined,
    );
    const [rows, [total]] = await Promise.all([
      this.database
        .select({
          ...productColumns,
          variantCount: sql<number>`(select count(*) from product_variants pv where pv.tenant_id = products.tenant_id and pv.product_id = products.id and pv.deleted_at is null)::int`,
        })
        .from(products)
        .where(where)
        .orderBy(asc(products.name), asc(products.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.select({ value: count() }).from(products).where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }

  async findProduct(tenantId: string, id: string) {
    const [product] = await this.database
      .select(productColumns)
      .from(products)
      .where(this.productScope(tenantId, id))
      .limit(1);
    if (!product) {
      return undefined;
    }

    const variants = await this.database
      .select(variantColumns)
      .from(productVariants)
      .where(
        and(
          eq(productVariants.tenantId, tenantId),
          eq(productVariants.productId, id),
          isNull(productVariants.deletedAt),
        ),
      )
      .orderBy(asc(productVariants.size), asc(productVariants.color));

    return { ...product, variants };
  }

  async createProduct(tenantId: string, input: CreateProductInput) {
    const [row] = await this.database
      .insert(products)
      .values({ tenantId, ...input })
      .returning(productColumns);
    if (!row) {
      throw new Error('Product insert returned no row');
    }

    return { ...row, variants: [] };
  }

  async updateProduct(
    tenantId: string,
    id: string,
    changes: UpdateProductInput,
  ) {
    const rows = await this.database
      .update(products)
      .set({ ...changes, updatedAt: new Date() })
      .where(this.productScope(tenantId, id))
      .returning({ id: products.id });

    return rows.length > 0 ? this.findProduct(tenantId, id) : undefined;
  }

  /** Removing a model also retires its variants; their stock history stays. */
  async softDeleteProduct(tenantId: string, id: string): Promise<boolean> {
    return this.database.transaction(async (transaction) => {
      const now = new Date();
      const rows = await transaction
        .update(products)
        .set({ deletedAt: now, updatedAt: now })
        .where(this.productScope(tenantId, id))
        .returning({ id: products.id });
      if (rows.length === 0) {
        return false;
      }

      await transaction
        .update(productVariants)
        .set({ deletedAt: now, updatedAt: now })
        .where(
          and(
            eq(productVariants.tenantId, tenantId),
            eq(productVariants.productId, id),
            isNull(productVariants.deletedAt),
          ),
        );

      return true;
    });
  }

  async listVariants(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: ListVariantsFilter,
  ) {
    const where = and(
      eq(productVariants.tenantId, tenantId),
      isNull(productVariants.deletedAt),
      isNull(products.deletedAt),
      filter.productId
        ? eq(productVariants.productId, filter.productId)
        : undefined,
      filter.size ? eq(productVariants.size, filter.size) : undefined,
      filter.color ? eq(productVariants.color, filter.color) : undefined,
      filter.q
        ? or(
            ilike(productVariants.sku, likePattern(filter.q)),
            ilike(products.name, likePattern(filter.q)),
          )
        : undefined,
    );
    const join = and(
      eq(products.tenantId, productVariants.tenantId),
      eq(products.id, productVariants.productId),
    );
    const [rows, [total]] = await Promise.all([
      this.database
        .select({ ...variantColumns, productName: products.name })
        .from(productVariants)
        .innerJoin(products, join)
        .where(where)
        .orderBy(
          asc(products.name),
          asc(productVariants.size),
          asc(productVariants.color),
          asc(productVariants.id),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database
        .select({ value: count() })
        .from(productVariants)
        .innerJoin(products, join)
        .where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }

  async findVariant(tenantId: string, id: string) {
    const [row] = await this.database
      .select({ ...variantColumns, productName: products.name })
      .from(productVariants)
      .innerJoin(
        products,
        and(
          eq(products.tenantId, productVariants.tenantId),
          eq(products.id, productVariants.productId),
        ),
      )
      .where(this.variantScope(tenantId, id))
      .limit(1);

    return row;
  }

  async createVariant(
    tenantId: string,
    productId: string,
    input: CreateVariantInput,
  ): Promise<VariantWrite> {
    const [product] = await this.database
      .select({ id: products.id })
      .from(products)
      .where(this.productScope(tenantId, productId))
      .limit(1);
    if (!product) {
      return { status: 'product_not_found' };
    }

    try {
      const [row] = await this.database
        .insert(productVariants)
        .values({ tenantId, productId, ...input })
        .returning(variantColumns);
      if (!row) {
        throw new Error('Variant insert returned no row');
      }

      return { status: 'ok', variant: row };
    } catch (error) {
      return this.translateConflict(error);
    }
  }

  async updateVariant(
    tenantId: string,
    id: string,
    changes: UpdateVariantInput,
  ): Promise<VariantWrite | undefined> {
    try {
      const [row] = await this.database
        .update(productVariants)
        .set({ ...changes, updatedAt: new Date() })
        .where(
          and(
            eq(productVariants.tenantId, tenantId),
            eq(productVariants.id, id),
            isNull(productVariants.deletedAt),
          ),
        )
        .returning(variantColumns);

      return row ? { status: 'ok', variant: row } : undefined;
    } catch (error) {
      return this.translateConflict(error);
    }
  }

  async softDeleteVariant(tenantId: string, id: string): Promise<boolean> {
    const rows = await this.database
      .update(productVariants)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(productVariants.tenantId, tenantId),
          eq(productVariants.id, id),
          isNull(productVariants.deletedAt),
        ),
      )
      .returning({ id: productVariants.id });

    return rows.length > 0;
  }

  private translateConflict(error: unknown): VariantWrite {
    if (isUniqueViolation(error, 'product_variants_tenant_sku_unique')) {
      return { status: 'sku_taken' };
    }
    if (
      isUniqueViolation(error, 'product_variants_product_size_color_unique')
    ) {
      return { status: 'combination_taken' };
    }
    throw error;
  }

  private productScope(tenantId: string, id: string): SQL | undefined {
    return and(
      eq(products.tenantId, tenantId),
      eq(products.id, id),
      isNull(products.deletedAt),
    );
  }

  private variantScope(tenantId: string, id: string): SQL | undefined {
    return and(
      eq(productVariants.tenantId, tenantId),
      eq(productVariants.id, id),
      isNull(productVariants.deletedAt),
      isNull(products.deletedAt),
    );
  }
}
