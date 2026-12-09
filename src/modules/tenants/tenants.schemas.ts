import { z } from 'zod';
import { paginationSchema } from '../../shared/common/pagination.js';

export const idParamSchema = z.object({ id: z.uuid() });

export const listBranchesSchema = paginationSchema;

export const createBranchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,32}$/),
  address: z.string().trim().max(250).optional(),
});

export const updateBranchSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    address: z.string().trim().max(250).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  });

export const assignableRoles = [
  'admin',
  'sales',
  'production',
  'delivery',
] as const;

export const setMemberRolesSchema = z.object({
  roles: z.array(z.enum(assignableRoles)).max(assignableRoles.length),
});

export const listMembersSchema = paginationSchema;

export const createTenantSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  branchName: z.string().trim().min(2).max(120),
  ownerEmail: z.email().trim().toLowerCase(),
});
