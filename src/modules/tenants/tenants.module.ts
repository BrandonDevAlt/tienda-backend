import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import {
  CreateBranchHandler,
  DeactivateBranchHandler,
  UpdateBranchHandler,
} from './commands/branch.handlers.js';
import { CreateTenantHandler } from './commands/create-tenant.handler.js';
import {
  AddMemberHandler,
  RemoveMemberHandler,
  ResetMemberPasswordHandler,
  SetMemberRolesHandler,
} from './commands/member.handlers.js';
import { PlatformPolicy } from './platform.policy.js';
import {
  ListBranchesHandler,
  ListMembersHandler,
} from './queries/tenant.query-handlers.js';
import {
  AdminTenantsController,
  BranchesController,
  MembersController,
} from './tenants.controller.js';
import { TenantPolicy } from './tenant.policy.js';
import { TenantsRepository } from './tenants.repository.js';

@Module({
  imports: [CqrsModule],
  controllers: [BranchesController, MembersController, AdminTenantsController],
  providers: [
    TenantPolicy,
    PlatformPolicy,
    TenantsRepository,
    CreateBranchHandler,
    UpdateBranchHandler,
    DeactivateBranchHandler,
    SetMemberRolesHandler,
    AddMemberHandler,
    RemoveMemberHandler,
    ResetMemberPasswordHandler,
    CreateTenantHandler,
    ListBranchesHandler,
    ListMembersHandler,
  ],
})
export class TenantsModule {}
