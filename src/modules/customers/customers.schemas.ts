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
  .meta(doc('Nombre completo o razón social del cliente', 'Ana Pérez'));
const email = z
  .email()
  .trim()
  .toLowerCase()
  .meta(doc('Correo del cliente', 'ana.perez@cliente.com'));

export const createCustomerSchema = z
  .object({
    name,
    email: email.optional(),
    phone: text(40, 'Teléfono', '+1 555 0201').optional(),
    document: text(
      40,
      'Documento de identidad o identificación fiscal',
      'DOC-1234',
    ).optional(),
    address: text(
      250,
      'Dirección; se usa por defecto al crear una entrega',
      'Av. Central 100',
    ).optional(),
    notes: text(
      500,
      'Notas internas',
      'Prefiere entrega por la tarde',
    ).optional(),
  })
  .meta(
    model(
      'CreateCustomer',
      'Datos del cliente. Solo el nombre es obligatorio',
      {
        name: 'Ana Pérez',
        email: 'ana.perez@cliente.com',
        phone: '+1 555 0201',
        address: 'Av. Central 100',
      },
    ),
  );

export const updateCustomerSchema = z
  .object({
    name,
    email: email.nullable(),
    phone: text(40, 'Teléfono; `null` lo borra', '+1 555 0201').nullable(),
    document: text(40, 'Documento; `null` lo borra', 'DOC-1234').nullable(),
    address: text(
      250,
      'Dirección; `null` la borra',
      'Av. Central 100',
    ).nullable(),
    notes: text(
      500,
      'Notas; `null` las borra',
      'Prefiere entrega por la tarde',
    ).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  })
  .meta(
    model(
      'UpdateCustomer',
      'Cambios parciales de un cliente: envía solo lo que cambia',
      { phone: '+1 555 0299' },
    ),
  );

export const listCustomersSchema = paginationSchema.extend({ q: searchTerm });

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
