import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import {
  InventoryReportHandler,
  OperationsReportHandler,
  ProfitReportHandler,
  SalesReportHandler,
} from './reports.handlers.js';
import { ReportsController } from './reports.controller.js';
import { ReportsPolicy } from './reports.policy.js';
import { ReportsRepository } from './reports.repository.js';

@Module({
  imports: [CqrsModule],
  controllers: [ReportsController],
  providers: [
    ReportsPolicy,
    ReportsRepository,
    SalesReportHandler,
    ProfitReportHandler,
    InventoryReportHandler,
    OperationsReportHandler,
  ],
})
export class ReportsModule {}
