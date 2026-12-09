import { z } from 'zod';
import { paginationSchema } from '../../shared/common/pagination.js';
import { searchTerm } from '../../shared/common/stock.schemas.js';

const optionalText = (max: number) => z.string().trim().min(1).max(max);

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactName: optionalText(120).optional(),
  email: z.email().trim().toLowerCase().optional(),
  phone: optionalText(40).optional(),
  notes: optionalText(500).optional(),
});

export const updateSupplierSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    contactName: optionalText(120).nullable(),
    email: z.email().trim().toLowerCase().nullable(),
    phone: optionalText(40).nullable(),
    notes: optionalText(500).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  });

export const listSuppliersSchema = paginationSchema.extend({ q: searchTerm });

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
