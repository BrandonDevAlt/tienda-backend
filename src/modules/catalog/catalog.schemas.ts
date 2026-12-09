import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';
import { paginationSchema } from '../../shared/common/pagination.js';
import { searchTerm } from '../../shared/common/stock.schemas.js';

const text = (max: number, description: string, example: string) =>
  z.string().trim().min(1).max(max).meta(doc(description, example));

const size = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9 ./-]{0,15}$/)
  .meta(doc('Talla (se guarda en mayúsculas)', 'M'));
const color = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(40)
  .meta(doc('Color (se guarda en minúsculas)', 'azul'));

const productName = z
  .string()
  .trim()
  .min(2)
  .max(160)
  .meta(doc('Nombre del modelo', 'Camiseta deportiva'));

export const createProductSchema = z
  .object({
    name: productName,
    description: text(
      1000,
      'Descripción del modelo',
      'Camiseta dry-fit de manga corta',
    ).optional(),
    category: text(
      80,
      'Categoría para agrupar modelos',
      'Camisetas',
    ).optional(),
  })
  .meta(
    model(
      'CreateProduct',
      'Un modelo de ropa. Las tallas y colores se crean después como variantes',
      {
        name: 'Camiseta deportiva',
        category: 'Camisetas',
      },
    ),
  );

export const updateProductSchema = z
  .object({
    name: productName,
    description: text(
      1000,
      'Descripción; `null` la borra',
      'Camiseta dry-fit',
    ).nullable(),
    category: text(80, 'Categoría; `null` la borra', 'Camisetas').nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  })
  .meta(
    model('UpdateProduct', 'Cambios parciales de un modelo', {
      category: 'Running',
    }),
  );

export const listProductsSchema = paginationSchema.extend({
  q: searchTerm,
  category: text(80, 'Filtra por categoría', 'Camisetas').optional(),
});

const variantFields = {
  size,
  color,
  priceCents: z
    .number()
    .int()
    .min(0)
    .max(2_000_000_000)
    .meta(doc('Precio de venta en centavos de USD (2500 = 25,00 USD)', 2500)),
  costCents: z
    .number()
    .int()
    .min(0)
    .max(2_000_000_000)
    .meta(
      doc('Costo de fabricación estimado en centavos de USD (opcional)', 900),
    ),
  minStock: z
    .number()
    .int()
    .min(0)
    .max(1_000_000)
    .meta(
      doc(
        'Stock mínimo en unidades: al llegar a este nivel aparece en las alertas',
        5,
      ),
    ),
};

export const createVariantSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9._-]{2,39}$/)
      .meta(
        doc(
          'SKU único dentro del negocio (se guarda en mayúsculas)',
          'CAM-M-AZU',
        ),
      ),
    size: variantFields.size,
    color: variantFields.color,
    priceCents: variantFields.priceCents,
    costCents: variantFields.costCents.optional(),
    minStock: variantFields.minStock.default(0),
  })
  .meta(
    model(
      'CreateVariant',
      'Variante (talla + color + SKU + precio) de un modelo',
      {
        sku: 'CAM-M-AZU',
        size: 'M',
        color: 'azul',
        priceCents: 2500,
        costCents: 900,
        minStock: 5,
      },
    ),
  );

export const updateVariantSchema = z
  .object({
    ...variantFields,
    costCents: variantFields.costCents.nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  })
  .meta(
    model(
      'UpdateVariant',
      'Cambios parciales de una variante (el SKU no cambia)',
      { priceCents: 2700 },
    ),
  );

export const listVariantsSchema = paginationSchema.extend({
  q: searchTerm,
  productId: z
    .uuid()
    .optional()
    .meta(doc('Filtra por modelo (id de `GET /products`)')),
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
