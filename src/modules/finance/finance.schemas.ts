import { z } from 'zod';
import { dateRangeFields } from '../../shared/common/date-range.js';
import { paginationSchema } from '../../shared/common/pagination.js';

export const expenseCategories = [
  'salaries',
  'rent',
  'services',
  'transport',
  'marketing',
  'other',
] as const;

export const createExpenseSchema = z.object({
  category: z.enum(expenseCategories),
  description: z.string().trim().min(2).max(200),
  amountCents: z.number().int().min(1).max(2_000_000_000),
  occurredAt: z.iso.datetime().optional(),
  branchId: z.uuid().optional(),
});

export const listExpensesSchema = paginationSchema.extend({
  ...dateRangeFields,
  category: z.enum(expenseCategories).optional(),
  branchId: z.uuid().optional(),
  includeVoided: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type ListExpensesFilter = Omit<
  z.infer<typeof listExpensesSchema>,
  'page' | 'pageSize'
>;
