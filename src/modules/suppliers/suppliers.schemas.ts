import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';
import { paginationSchema } from '../../shared/common/pagination.js';
import { searchTerm } from '../../shared/common/stock.schemas.js';

const text = (max: number, description: string, example: string) =>
  z.string().trim().min(1).max(max).meta(doc(description, example));

const name = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .meta(doc('Nombre o razón social del proveedor', 'Textiles del Valle'));
const email = z
  .email()
  .trim()
  .toLowerCase()
  .meta(doc('Correo de contacto', 'ventas@textilesvalle.com'));

export const createSupplierSchema = z
  .object({
    name,
    contactName: text(120, 'Persona de contacto', 'Marta Ríos').optional(),
    email: email.optional(),
    phone: text(40, 'Teléfono', '+1 555 0101').optional(),
    notes: text(
      500,
      'Notas internas (condiciones, plazos)',
      'Entrega en 48 h',
    ).optional(),
  })
  .meta(
    model('CreateSupplier', 'Datos del proveedor de materia prima', {
      name: 'Textiles del Valle',
      contactName: 'Marta Ríos',
      email: 'ventas@textilesvalle.com',
      phone: '+1 555 0101',
    }),
  );

export const updateSupplierSchema = z
  .object({
    name,
    contactName: text(
      120,
      'Persona de contacto; `null` la borra',
      'Marta Ríos',
    ).nullable(),
    email: email.nullable(),
    phone: text(40, 'Teléfono; `null` lo borra', '+1 555 0101').nullable(),
    notes: text(
      500,
      'Notas internas; `null` las borra',
      'Entrega en 48 h',
    ).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  })
  .meta(
    model(
      'UpdateSupplier',
      'Cambios parciales de un proveedor: envía solo lo que cambia',
      { phone: '+1 555 0199' },
    ),
  );

export const listSuppliersSchema = paginationSchema.extend({ q: searchTerm });

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
