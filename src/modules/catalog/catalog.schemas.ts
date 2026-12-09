import { z } from 'zod';
import { paginationSchema } from '../../shared/common/pagination.js';
import { searchTerm } from '../../shared/common/stock.schemas.js';

const text = (max: number) => z.string().trim().min(1).max(max);

const size = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9 ./-]{0,15}$/);
const color = z.string().trim().toLowerCase().min(2).max(40);

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: text(1000).optional(),
  category: text(80).optional(),
});

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    description: text(1000).nullable(),
    category: text(80).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  });

export const listProductsSchema = paginationSchema.extend({
  q: searchTerm,
  category: text(80).optional(),
});

const variantFields = {
  size,
  color,
  priceCents: z.number().int().min(0).max(2_000_000_000),
  costCents: z.number().int().min(0).max(2_000_000_000),
  minStock: z.number().int().min(0).max(1_000_000),
};

export const createVariantSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9._-]{2,39}$/),
  size: variantFields.size,
  color: variantFields.color,
  priceCents: variantFields.priceCents,
  costCents: variantFields.costCents.optional(),
  minStock: variantFields.minStock.default(0),
});

export const updateVariantSchema = z
  .object({
    ...variantFields,
    costCents: variantFields.costCents.nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  });

export const listVariantsSchema = paginationSchema.extend({
  q: searchTerm,
  productId: z.uuid().optional(),
  size: size.optional(),
  color: color.optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateVariantInput = z.infer<typeof createVariantSchema>;
export type UpdateVariantInput = z.infer<typeof updateVariantSchema>;
export type ListVariantsFilter = Omit<
  z.infer<typeof listVariantsSchema>,
  'page' | 'pageSize'
>;
