import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';
import { paginationSchema } from '../../shared/common/pagination.js';

const quantity = z
  .number()
  .int()
  .min(1)
  .max(100_000)
  .meta(doc('Unidades a fabricar (entero mayor que 0)', 10));

const itemSchema = z
  .object({
    variantId: z
      .uuid()
      .meta(doc('Variante a fabricar (id de `GET /variants`)')),
    quantity,
  })
  .meta(
    model('ProductionItemInput', 'Variante y cantidad a fabricar', {
      quantity: 10,
    }),
  );

const itemsSchema = z
  .array(itemSchema)
  .min(1)
  .max(100)
  .refine(
    (items) =>
      new Set(items.map((item) => item.variantId)).size === items.length,
    { message: 'Cada variante solo puede aparecer una vez' },
  )
  .meta(
    doc('Variantes a fabricar (1 a 100); cada variante aparece una sola vez'),
  );

const notes = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .meta(doc('Notas de la orden (lote, prioridad)', 'Lote de temporada'));

export const createProductionOrderSchema = z
  .object({
    branchId: z
      .uuid()
      .meta(
        doc(
          'Sede donde se fabrica y a la que entra el producto terminado (id de `GET /branches`)',
        ),
      ),
    notes: notes.optional(),
    items: itemsSchema,
  })
  .meta(
    model(
      'CreateProductionOrder',
      'Orden de producción planificada. Se inicia con `POST /production-orders/{id}/start`',
      {
        branchId: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
        notes: 'Lote de temporada',
        items: [
          { variantId: '0f1e2d3c-4b5a-4c6d-8e7f-0a1b2c3d4e5f', quantity: 10 },
        ],
      },
    ),
  );

export const updateProductionOrderSchema = z
  .object({
    notes: notes.nullable(),
    items: itemsSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo',
  })
  .meta(
    model(
      'UpdateProductionOrder',
      'Cambios en una orden planificada; si envías `items` reemplazan a todos',
      { notes: 'Lote ajustado' },
    ),
  );

export const listProductionOrdersSchema = paginationSchema.extend({
  status: z
    .enum(['planned', 'in_progress', 'completed', 'cancelled'])
    .optional()
    .meta(
      doc(
        'Estado: `planned` planificada, `in_progress` en curso, `completed` completada, `cancelled` cancelada',
        'in_progress',
      ),
    ),
  branchId: z.uuid().optional().meta(doc('Filtra por sede')),
});

export const completeProductionSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            itemId: z
              .uuid()
              .meta(
                doc(
                  'Línea de la orden (id en `items` de `GET /production-orders/{id}`)',
                ),
              ),
            produced: z
              .number()
              .int()
              .min(0)
              .max(100_000)
              .meta(
                doc(
                  'Unidades buenas: son las que entran al stock de la sede',
                  9,
                ),
              ),
            defective: z
              .number()
              .int()
              .min(0)
              .max(100_000)
              .default(0)
              .meta(
                doc(
                  'Unidades defectuosas: se registran pero no entran al stock. Producidas + defectuosas no superan lo planificado',
                  1,
                ),
              ),
          })
          .meta(
            model(
              'ProductionItemResult',
              'Resultado de una línea de la orden',
              { produced: 9, defective: 1 },
            ),
          ),
      )
      .min(1)
      .max(100)
      .meta(doc('Resultado de **todas** las líneas de la orden')),
  })
  .meta(
    model(
      'CompleteProduction',
      'Cierra la orden: informa lo producido y lo defectuoso de cada línea',
      {
        items: [
          {
            itemId: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
            produced: 9,
            defective: 1,
          },
        ],
      },
    ),
  );

export const recipeSchema = z
  .object({
    lines: z
      .array(
        z
          .object({
            materialId: z.uuid().meta(doc('Material (id de `GET /materials`)')),
            quantityPerUnit: z
              .number()
              .positive()
              .max(1_000_000)
              .meta(
                doc(
                  'Cantidad de material por cada unidad de la variante (hasta 3 decimales)',
                  1.25,
                ),
              ),
          })
          .meta(
            model(
              'RecipeLine',
              'Un material de la receta y su cantidad por unidad',
              { quantityPerUnit: 1.25 },
            ),
          ),
      )
      .max(50)
      .refine(
        (lines) =>
          new Set(lines.map((line) => line.materialId)).size === lines.length,
        { message: 'Cada material solo puede aparecer una vez' },
      )
      .meta(
        doc(
          'Materiales de la receta (hasta 50); una lista vacía borra la receta',
        ),
      ),
  })
  .meta(
    model('SetRecipe', 'Receta (BOM) de una variante: reemplaza la anterior', {
      lines: [
        {
          materialId: '0f1e2d3c-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
          quantityPerUnit: 1.25,
        },
      ],
    }),
  );

export const listRecipesSchema = paginationSchema.extend({
  search: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .meta(doc('Busca por producto, SKU, talle o color', 'camiseta')),
});

export const variantParamSchema = z.object({
  variantId: z.uuid().meta(doc('Variante (id de `GET /variants`)')),
});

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
export type ListRecipesFilter = Omit<
  z.infer<typeof listRecipesSchema>,
  'page' | 'pageSize'
>;
export type RecipeInput = z.infer<typeof recipeSchema>;
