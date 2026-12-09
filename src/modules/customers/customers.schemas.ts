import { z } from 'zod';
import { paginationSchema } from '../../shared/common/pagination.js';
import { searchTerm } from '../../shared/common/stock.schemas.js';

const optionalText = (max: number) => z.string().trim().min(1).max(max);

export const createCustomerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase().optional(),
  phone: optionalText(40).optional(),
  document: optionalText(40).optional(),
  address: optionalText(250).optional(),
  notes: optionalText(500).optional(),
});

export const updateCustomerSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.email().trim().toLowerCase().nullable(),
    phone: optionalText(40).nullable(),
    document: optionalText(40).nullable(),
    address: optionalText(250).nullable(),
    notes: optionalText(500).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  });

export const listCustomersSchema = paginationSchema.extend({ q: searchTerm });

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
