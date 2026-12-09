import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import {
  CreateMaterialHandler,
  DeleteMaterialHandler,
  RecordMaterialMovementHandler,
  ReverseMaterialMovementHandler,
  UpdateMaterialHandler,
} from './commands/material.handlers.js';
import { MATERIALS_PORT } from '../../shared/contracts/ports/materials.port.js';
import { MaterialsAdapter } from './materials.adapter.js';
import {
  MaterialMovementsController,
  MaterialsController,
} from './materials.controller.js';
import { MaterialsPolicy } from './materials.policy.js';
import { MaterialsRepository } from './materials.repository.js';
import {
  GetMaterialHandler,
  ListMaterialAlertsHandler,
  ListMaterialMovementsHandler,
  ListMaterialsHandler,
} from './queries/material.query-handlers.js';

@Module({
  imports: [CqrsModule],
  controllers: [MaterialsController, MaterialMovementsController],
  providers: [
    MaterialsPolicy,
    MaterialsRepository,
    MaterialsAdapter,
    { provide: MATERIALS_PORT, useExisting: MaterialsAdapter },
    CreateMaterialHandler,
    UpdateMaterialHandler,
    DeleteMaterialHandler,
    RecordMaterialMovementHandler,
    ReverseMaterialMovementHandler,
    ListMaterialsHandler,
    GetMaterialHandler,
    ListMaterialAlertsHandler,
    ListMaterialMovementsHandler,
  ],
  exports: [MATERIALS_PORT],
})
export class MaterialsModule {}
