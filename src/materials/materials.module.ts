import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import {
  CreateMaterialHandler,
  DeleteMaterialHandler,
  RecordMaterialMovementHandler,
  ReverseMaterialMovementHandler,
  UpdateMaterialHandler,
} from './commands/material.handlers.js';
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
})
export class MaterialsModule {}
