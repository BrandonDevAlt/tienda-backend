import { z } from 'zod';
import { dateRangeFields } from '../../shared/common/date-range.js';

export const periodReportSchema = z.object({
  ...dateRangeFields,
  branchId: z.uuid().optional(),
});

export const salesReportSchema = periodReportSchema.extend({
  groupBy: z.enum(['day', 'month']).default('day'),
});

export const operationsReportSchema = z.object({
  branchId: z.uuid().optional(),
});

export type PeriodReportQuery = z.infer<typeof periodReportSchema>;
export type SalesReportQuery = z.infer<typeof salesReportSchema>;
export type OperationsReportQuery = z.infer<typeof operationsReportSchema>;
