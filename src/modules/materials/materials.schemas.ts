import { z } from 'zod';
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
  });

const baseMaterial = {
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9._-]{1,39}$/),
  name: z.string().trim().min(2).max(120),
  unit: z.enum(materialUnits),
  unitCostCents: z.number().int().min(0).max(2_000_000_000),
  minStock: z.number().min(0).max(1_000_000_000),
};

export const createMaterialSchema = z.object({
  ...baseMaterial,
  unitCostCents: baseMaterial.unitCostCents.default(0),
  minStock: baseMaterial.minStock.default(0),
  supplierId: z.uuid().optional(),
});

export const updateMaterialSchema = z
  .object({ ...baseMaterial, supplierId: z.uuid().nullable() })
  .omit({ code: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  });

export const listMaterialsSchema = paginationSchema.extend({
  q: searchTerm,
  supplierId: z.uuid().optional(),
});

export const alertsSchema = paginationSchema;

export const recordMovementSchema = z.object({
  materialId: z.uuid(),
  branchId: z.uuid(),
  direction: z.enum(stockDirections),
  quantity,
  reason: z.enum(manualMovementReasons),
  ...movementTextFields,
});

export const listMovementsSchema = movementListSchema.extend({
  materialId: z.uuid().optional(),
});

export type CreateMaterialInput = z.infer<typeof createMaterialSchema>;
export type UpdateMaterialInput = z.infer<typeof updateMaterialSchema>;
export type RecordMovementInput = z.infer<typeof recordMovementSchema>;
export type ListMovementsFilter = z.infer<typeof listMovementsSchema>;
