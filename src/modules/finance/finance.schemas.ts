import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';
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

const category = z
  .enum(expenseCategories)
  .meta(
    doc(
      'Categoría: `salaries` sueldos, `rent` alquiler, `services` servicios, `transport` transporte, `marketing`, `other` otros',
      'rent',
    ),
  );

export const createExpenseSchema = z
  .object({
    category,
    description: z
      .string()
      .trim()
      .min(2)
      .max(200)
      .meta(doc('Detalle del gasto', 'Alquiler del taller')),
    amountCents: z
      .number()
      .int()
      .min(1)
      .max(2_000_000_000)
      .meta(doc('Monto en centavos de USD (80000 = 800,00 USD)', 80000)),
    occurredAt: z.iso
      .datetime()
      .optional()
      .meta(
        doc(
          'Fecha del gasto (ISO 8601, UTC); por defecto ahora',
          '2026-12-01T10:00:00.000Z',
        ),
      ),
    branchId: z
      .uuid()
      .optional()
      .meta(doc('Sede a la que corresponde (opcional; id de `GET /branches`)')),
  })
  .meta(
    model(
      'CreateExpense',
      'Gasto operativo. No se edita: si hay un error se anula',
      {
        category: 'rent',
        description: 'Alquiler del taller',
        amountCents: 80000,
      },
    ),
  );

export const listExpensesSchema = paginationSchema.extend({
  ...dateRangeFields,
  category: category.optional(),
  branchId: z.uuid().optional().meta(doc('Filtra por sede')),
  includeVoided: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional()
    .meta(
      doc(
        '`true` incluye los gastos anulados (por defecto se ocultan)',
        'false',
      ),
    ),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type ListExpensesFilter = Omit<
  z.infer<typeof listExpensesSchema>,
  'page' | 'pageSize'
>;
