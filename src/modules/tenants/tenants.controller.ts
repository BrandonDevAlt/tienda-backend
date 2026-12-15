import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';
import {
  CreateBranchCommand,
  DeactivateBranchCommand,
  UpdateBranchCommand,
} from './commands/branch.commands.js';
import { CreateTenantCommand } from './commands/create-tenant.command.js';
import {
  AddMemberCommand,
  RemoveMemberCommand,
  ResetMemberPasswordCommand,
  SetMemberRolesCommand,
} from './commands/member.commands.js';
import { PlatformPolicy } from './platform.policy.js';
import {
  ListBranchesQuery,
  ListMembersQuery,
} from './queries/tenant.queries.js';
import { requireTenantId } from './tenant-scope.js';
import { TenantPolicy } from './tenant.policy.js';
import {
  addMemberSchema,
  createBranchSchema,
  createTenantSchema,
  idParamSchema,
  listBranchesSchema,
  listMembersSchema,
  setMemberRolesSchema,
  updateBranchSchema,
} from './tenants.schemas.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

@ApiTags(API_TAGS.branches)
@Controller('branches')
export class BranchesController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(TenantPolicy, 'view')
  @ApiOperation({ summary: 'Lista las sedes del negocio activo' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listBranchesSchema })
    query: z.infer<typeof listBranchesSchema>,
  ) {
    return this.queries.execute(
      new ListBranchesQuery(requireTenantId(user), query),
    );
  }

  @Post()
  @Can(TenantPolicy, 'manage')
  @ApiOperation({ summary: 'Crea una sede en el negocio activo' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createBranchSchema })
    input: z.infer<typeof createBranchSchema>,
  ) {
    return this.commands.execute(
      new CreateBranchCommand(requireTenantId(user), input),
    );
  }

  @Patch(':id')
  @Can(TenantPolicy, 'manage')
  @ApiOperation({ summary: 'Actualiza una sede' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
    @Body({ schema: updateBranchSchema })
    input: z.infer<typeof updateBranchSchema>,
  ) {
    return this.commands.execute(
      new UpdateBranchCommand(requireTenantId(user), id, input),
    );
  }

  @Delete(':id')
  @Can(TenantPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Desactiva una sede (el negocio conserva al menos una activa)',
  })
  async deactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new DeactivateBranchCommand(requireTenantId(user), id),
    );
  }
}

@ApiTags(API_TAGS.members)
@Controller('members')
export class MembersController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(TenantPolicy, 'manage')
  @ApiOperation({
    summary: 'Lista los miembros del negocio activo con sus roles',
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: listMembersSchema })
    query: z.infer<typeof listMembersSchema>,
  ) {
    return this.queries.execute(
      new ListMembersQuery(requireTenantId(user), query),
    );
  }

  @Post()
  @Can(TenantPolicy, 'manage')
  @ApiOperation({
    summary:
      'Agrega una persona al negocio sin correo (cuenta nueva: devuelve una contraseña temporal una sola vez)',
  })
  add(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: addMemberSchema })
    input: z.infer<typeof addMemberSchema>,
  ) {
    return this.commands.execute(
      new AddMemberCommand(requireTenantId(user), input.email, input.roles),
    );
  }

  @Put(':id/roles')
  @Can(TenantPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Reemplaza los roles de un miembro (no aplica al propietario)',
  })
  async setRoles(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
    @Body({ schema: setMemberRolesSchema })
    input: z.infer<typeof setMemberRolesSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new SetMemberRolesCommand(requireTenantId(user), id, input.roles),
    );
  }

  @Post(':id/reset-password')
  @Can(TenantPolicy, 'manage')
  @ApiOperation({
    summary:
      'Genera una contraseña temporal nueva (se devuelve una sola vez) y cierra las sesiones de esa persona; solo cuentas que pertenecen solo a este negocio',
  })
  resetPassword(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ) {
    return this.commands.execute(
      new ResetMemberPasswordCommand(requireTenantId(user), user.id, id),
    );
  }

  @Delete(':id')
  @Can(TenantPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Quita a una persona del negocio (no al propietario ni a ti mismo); su cuenta y sus datos históricos se conservan',
  })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param({ schema: idParamSchema }) { id }: z.infer<typeof idParamSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new RemoveMemberCommand(requireTenantId(user), user.id, id),
    );
  }
}

@ApiTags(API_TAGS.platform)
@Controller('admin/tenants')
export class AdminTenantsController {
  constructor(private readonly commands: CommandBus) {}

  @Post()
  @Can(PlatformPolicy, 'manage')
  @ApiOperation({
    summary:
      'Superadmin: crea un negocio y su propietario (recibe un enlace para fijar su contraseña)',
  })
  create(
    @Body({ schema: createTenantSchema })
    input: z.infer<typeof createTenantSchema>,
  ) {
    return this.commands.execute(new CreateTenantCommand(input));
  }
}
