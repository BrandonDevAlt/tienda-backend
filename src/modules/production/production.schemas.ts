import { z } from 'zod';
import { paginationSchema } from '../../shared/common/pagination.js';

const quantity = z.number().int().min(1).max(100_000);

const itemSchema = z.object({ variantId: z.uuid(), quantity });

const itemsSchema = z
  .array(itemSchema)
  .min(1)
  .max(100)
  .refine(
    (items) =>
      new Set(items.map((item) => item.variantId)).size === items.length,
    { message: 'Cada variante solo puede aparecer una vez' },
  );

export const createProductionOrderSchema = z.object({
  branchId: z.uuid(),
  notes: z.string().trim().min(1).max(1000).optional(),
  items: itemsSchema,
});

export const updateProductionOrderSchema = z
  .object({
    notes: z.string().trim().min(1).max(1000).nullable(),
    items: itemsSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo',
  });

export const listProductionOrdersSchema = paginationSchema.extend({
  status: z
    .enum(['planned', 'in_progress', 'completed', 'cancelled'])
    .optional(),
  branchId: z.uuid().optional(),
});

export const completeProductionSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.uuid(),
        produced: z.number().int().min(0).max(100_000),
        defective: z.number().int().min(0).max(100_000).default(0),
      }),
    )
    .min(1)
    .max(100),
});

export const recipeSchema = z.object({
  lines: z
    .array(
      z.object({
        materialId: z.uuid(),
        quantityPerUnit: z.number().positive().max(1_000_000),
      }),
    )
    .max(50)
    .refine(
      (lines) =>
        new Set(lines.map((line) => line.materialId)).size === lines.length,
      { message: 'Cada material solo puede aparecer una vez' },
    ),
});

export const variantParamSchema = z.object({ variantId: z.uuid() });

export type CreateProductionOrderInput = z.infer<
  typeof createProductionOrderSchema
>;
export type UpdateProductionOrderInput = z.infer<
  typeof updateProductionOrderSchema
>;
export type ListProductionOrdersFilter = Omit<
  z.infer<typeof listProductionOrdersSchema>,
  'page' | 'pageSize'
>;
export type CompleteProductionInput = z.infer<typeof completeProductionSchema>;
export type RecipeInput = z.infer<typeof recipeSchema>;
