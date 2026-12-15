import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';
import { paginationSchema } from '../../shared/common/pagination.js';

export const idParamSchema = z.object({
  id: z
    .uuid()
    .meta(doc('Identificador (UUID)', '0f1e2d3c-4b5a-4c6d-8e7f-0a1b2c3d4e5f')),
});

export const listBranchesSchema = paginationSchema;

const branchName = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .meta(doc('Nombre visible de la sede', 'Sede Centro'));

export const createBranchSchema = z
  .object({
    name: branchName,
    code: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]{2,32}$/)
      .meta(
        doc(
          'Código corto único dentro del negocio: minúsculas, números y guiones (2 a 32)',
          'centro',
        ),
      ),
    address: z
      .string()
      .trim()
      .max(250)
      .optional()
      .meta(doc('Dirección de la sede (opcional)', 'Av. Central 100')),
  })
  .meta(
    model('CreateBranch', 'Datos de la nueva sede', {
      name: 'Sede Centro',
      code: 'centro',
      address: 'Av. Central 100',
    }),
  );

export const updateBranchSchema = z
  .object({
    name: branchName,
    address: z
      .string()
      .trim()
      .max(250)
      .nullable()
      .meta(doc('Dirección; `null` la borra', 'Av. Norte 250')),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  })
  .meta(
    model(
      'UpdateBranch',
      'Cambios parciales de una sede: envía solo lo que cambia',
      { name: 'Sede Centro 2' },
    ),
  );

export const assignableRoles = [
  'admin',
  'sales',
  'production',
  'delivery',
] as const;

export const setMemberRolesSchema = z
  .object({
    roles: z
      .array(z.enum(assignableRoles))
      .max(assignableRoles.length)
      .meta(
        doc(
          'Roles que tendrá la persona (reemplaza los anteriores): `admin` administración, `sales` ventas, `production` producción, `delivery` reparto. El propietario no se asigna aquí',
          ['sales', 'delivery'],
        ),
      ),
  })
  .meta(
    model('SetMemberRoles', 'Reemplaza los roles de un miembro del negocio', {
      roles: ['sales'],
    }),
  );

export const addMemberSchema = z
  .object({
    email: z
      .email()
      .trim()
      .toLowerCase()
      .meta(
        doc(
          'Correo de la persona (se guarda en minúsculas)',
          'rosa@norte.demo',
        ),
      ),
    roles: z
      .array(z.enum(assignableRoles))
      .min(1)
      .max(assignableRoles.length)
      .meta(
        doc('Roles que tendrá: `admin`, `sales`, `production`, `delivery`', [
          'sales',
        ]),
      ),
  })
  .meta(
    model(
      'AddMember',
      'Agrega una persona al negocio sin enviar correo: si la cuenta es nueva, la respuesta trae una contraseña temporal',
      { email: 'rosa@norte.demo', roles: ['sales'] },
    ),
  );

export const listMembersSchema = paginationSchema;

export const createTenantSchema = z
  .object({
    businessName: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .meta(doc('Nombre del negocio nuevo', 'Confecciones Sur')),
    branchName: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .meta(doc('Nombre de su primera sede', 'Taller Sur')),
    ownerEmail: z
      .email()
      .trim()
      .toLowerCase()
      .meta(
        doc(
          'Correo de quien será propietario; recibe una invitación',
          'dueno@confecciones-sur.com',
        ),
      ),
  })
  .meta(
    model(
      'CreateTenant',
      'Alta de un negocio desde la plataforma (solo superadmin)',
      {
        businessName: 'Confecciones Sur',
        branchName: 'Taller Sur',
        ownerEmail: 'dueno@confecciones-sur.com',
      },
    ),
  );
