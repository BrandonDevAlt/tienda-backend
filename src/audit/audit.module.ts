import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { AuditRepository } from './audit.repository.js';
import {
  BusinessRegisteredAuditHandler,
  TenantSwitchedAuditHandler,
  UserSignedInAuditHandler,
} from './auth-audit.handlers.js';

@Module({
  imports: [CqrsModule],
  providers: [
    AuditRepository,
    BusinessRegisteredAuditHandler,
    UserSignedInAuditHandler,
    TenantSwitchedAuditHandler,
  ],
})
export class AuditModule {}
