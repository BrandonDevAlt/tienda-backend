import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';
import { paginationSchema } from '../../shared/common/pagination.js';
import {
  manualMovementReasons,
  movementListSchema,
  movementTextFields,
  searchTerm,
  stockDirections,
} from '../../shared/common/stock.schemas.js';

export const materialUnits = [
  'unit',
  'meter',
  'kilogram',
  'gram',
  'liter',
] as const;

/** Up to three decimals (meters, kilograms). */
const quantity = z
  .number()
  .positive()
  .max(1_000_000_000)
  .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6, {
    message: 'Máximo tres decimales',
  })
  .meta(
    doc(
      'Cantidad en la unidad del material (hasta 3 decimales), mayor que 0',
      25.5,
    ),
  );

const baseMaterial = {
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9._-]{1,39}$/)
    .meta(
      doc(
        'Código único del material dentro del negocio (se guarda en mayúsculas; no se puede cambiar)',
        'TELA-DRY',
      ),
    ),
  name: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .meta(doc('Nombre del material', 'Tela dry-fit')),
  unit: z
    .enum(materialUnits)
    .meta(
      doc(
        'Unidad de medida: `unit` unidad, `meter` metro, `kilogram` kilo, `gram` gramo, `liter` litro',
        'meter',
      ),
    ),
  unitCostCents: z
    .number()
    .int()
    .min(0)
    .max(2_000_000_000)
    .meta(
      doc(
        'Costo por unidad en centavos de USD (450 = 4,50 USD); alimenta el costo de producción',
        450,
      ),
    ),
  minStock: z
    .number()
    .min(0)
    .max(1_000_000_000)
    .meta(
      doc('Stock mínimo: al llegar a este nivel aparece en las alertas', 50),
    ),
};

const supplierId = z
  .uuid()
  .meta(doc('Proveedor habitual (id de `GET /suppliers`)'));

export const createMaterialSchema = z
  .object({
    ...baseMaterial,
    unitCostCents: baseMaterial.unitCostCents.default(0),
    minStock: baseMaterial.minStock.default(0),
    supplierId: supplierId.optional(),
  })
  .meta(
    model(
      'CreateMaterial',
      'Materia prima nueva (tela, hilo, cierre…). Código, nombre y unidad son obligatorios',
      {
        code: 'TELA-DRY',
        name: 'Tela dry-fit',
        unit: 'meter',
        unitCostCents: 450,
        minStock: 50,
      },
    ),
  );

export const updateMaterialSchema = z
  .object({ ...baseMaterial, supplierId: supplierId.nullable() })
  .omit({ code: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  })
  .meta(
    model(
      'UpdateMaterial',
      'Cambios parciales de un material (el código no cambia)',
      { unitCostCents: 480 },
    ),
  );

export const listMaterialsSchema = paginationSchema.extend({
  q: searchTerm,
  supplierId: z.uuid().optional().meta(doc('Filtra por proveedor')),
});

export const alertsSchema = paginationSchema;

export const recordMovementSchema = z
  .object({
    materialId: z.uuid().meta(doc('Material (id de `GET /materials`)')),
    branchId: z
      .uuid()
      .meta(doc('Sede donde se mueve el stock (id de `GET /branches`)')),
    direction: z
      .enum(stockDirections)
      .meta(
        doc('`in` suma stock, `out` lo resta (no puede quedar negativo)', 'in'),
      ),
    quantity,
    reason: z
      .enum(manualMovementReasons)
      .meta(
        doc(
          'Motivo: `purchase` compra, `consumption` consumo, `production` producción, `sale` venta, `return` devolución, `adjustment` ajuste de inventario',
          'purchase',
        ),
      ),
    ...movementTextFields,
  })
  .meta(
    model(
      'RecordMaterialMovement',
      'Entrada o salida de materia prima en una sede. Los movimientos no se editan: se revierten',
      {
        materialId: '0f1e2d3c-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
        branchId: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
        direction: 'in',
        quantity: 100,
        reason: 'purchase',
        reference: 'FAC-0012',
      },
    ),
  );

export const listMovementsSchema = movementListSchema.extend({
  materialId: z.uuid().optional().meta(doc('Filtra por material')),
});

export type CreateMaterialInput = z.infer<typeof createMaterialSchema>;
export type UpdateMaterialInput = z.infer<typeof updateMaterialSchema>;
export type RecordMovementInput = z.infer<typeof recordMovementSchema>;
export type ListMovementsFilter = z.infer<typeof listMovementsSchema>;
