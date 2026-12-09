import { z } from 'zod';
import { doc } from '../../shared/common/api-meta.js';
import { dateRangeFields } from '../../shared/common/date-range.js';

const branchId = z
  .uuid()
  .optional()
  .meta(doc('Limita el reporte a una sede (id de `GET /branches`)'));

export const periodReportSchema = z.object({
  ...dateRangeFields,
  branchId,
});

export const salesReportSchema = periodReportSchema.extend({
  groupBy: z
    .enum(['day', 'month'])
    .default('day')
    .meta(doc('Agrupa la serie por `day` (día) o `month` (mes)', 'day')),
});

export const operationsReportSchema = z.object({ branchId });

export type PeriodReportQuery = z.infer<typeof periodReportSchema>;
export type SalesReportQuery = z.infer<typeof salesReportSchema>;
export type OperationsReportQuery = z.infer<typeof operationsReportSchema>;
