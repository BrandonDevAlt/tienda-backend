import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { CurrentSession, CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Throttle } from '@nestjs/throttler';
import type { SessionRecord } from '@nestjs/authentication';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  refreshTokenSchema,
  revokeTokenSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  switchTenantSchema,
  verifyEmailSchema,
} from './auth.schemas.js';
import { AuthPolicy } from './auth.policy.js';
import { ChangePasswordCommand } from './commands/change-password.command.js';
import { SignInCommand } from './commands/sign-in.command.js';
import { SignOutCommand } from './commands/sign-out.command.js';
import { SignOutEverywhereCommand } from './commands/sign-out-everywhere.command.js';
import { SignUpCommand } from './commands/sign-up.command.js';
import {
  IssueTokensCommand,
  RefreshTokensCommand,
  RevokeTokenCommand,
} from './commands/token.commands.js';
import { RequestPasswordResetCommand } from './commands/request-password-reset.command.js';
import { ResetPasswordCommand } from './commands/reset-password.command.js';
import { SendVerificationCommand } from './commands/send-verification.command.js';
import { SwitchTenantCommand } from './commands/switch-tenant.command.js';
import { VerifyEmailCommand } from './commands/verify-email.command.js';
import { GetMeQuery } from './queries/get-me.query.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';

function requireSessionId(session: SessionRecord | null): string {
  if (!session) {
    throw new UnauthorizedException();
  }

  return session.id;
}

@ApiTags(API_TAGS.auth)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Post('sign-up')
  @Public()
  @Can.Anyone()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Registra un negocio y su usuario propietario' })
  signUp(@Body({ schema: signUpSchema }) input: z.infer<typeof signUpSchema>) {
    return this.commands.execute(new SignUpCommand(input));
  }

  @Post('sign-in')
  @Public()
  @Can.Anyone()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Inicia sesión con correo y contraseña' })
  signIn(@Body({ schema: signInSchema }) input: z.infer<typeof signInSchema>) {
    return this.commands.execute(
      new SignInCommand(input.email, input.password),
    );
  }

  @Post('token')
  @Public()
  @Can.Anyone()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Emite access y refresh token (clientes sin cookies)',
  })
  issueToken(
    @Body({ schema: signInSchema }) input: z.infer<typeof signInSchema>,
  ) {
    return this.commands.execute(
      new IssueTokensCommand(input.email, input.password),
    );
  }

  @Post('token/refresh')
  @Public()
  @Can.Anyone()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Rota el refresh token; con tenantId cambia el negocio activo',
  })
  refreshToken(
    @Body({ schema: refreshTokenSchema })
    input: z.infer<typeof refreshTokenSchema>,
  ) {
    return this.commands.execute(
      new RefreshTokensCommand(input.refreshToken, input.tenantId),
    );
  }

  @Post('token/revoke')
  @Public()
  @Can.Anyone()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoca un refresh token' })
  async revokeToken(
    @Body({ schema: revokeTokenSchema })
    input: z.infer<typeof revokeTokenSchema>,
  ): Promise<void> {
    await this.commands.execute(new RevokeTokenCommand(input.refreshToken));
  }

  @Post('verify-email')
  @Public()
  @Can.Anyone()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verifica el correo con un enlace de un solo uso' })
  verifyEmail(
    @Body({ schema: verifyEmailSchema })
    input: z.infer<typeof verifyEmailSchema>,
  ) {
    return this.commands.execute(new VerifyEmailCommand(input.token));
  }

  @Post('password/forgot')
  @Public()
  @Can.Anyone()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Solicita el enlace de recuperación de contraseña',
    description:
      'Responde 204 siempre, exista o no el correo, para no revelar cuentas.',
  })
  async forgotPassword(
    @Body({ schema: forgotPasswordSchema })
    input: z.infer<typeof forgotPasswordSchema>,
  ): Promise<void> {
    await this.commands.execute(new RequestPasswordResetCommand(input.email));
  }

  @Post('password/reset')
  @Public()
  @Can.Anyone()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Cambia la contraseña con un enlace de un solo uso',
  })
  async resetPassword(
    @Body({ schema: resetPasswordSchema })
    input: z.infer<typeof resetPasswordSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new ResetPasswordCommand(input.token, input.password),
    );
  }

  @Post('password/change')
  @Can(AuthPolicy, 'authenticated')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Cambia tu contraseña indicando la actual (sesión abierta)',
  })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: changePasswordSchema })
    input: z.infer<typeof changePasswordSchema>,
  ): Promise<void> {
    await this.commands.execute(
      new ChangePasswordCommand(
        user.id,
        user.email,
        input.currentPassword,
        input.newPassword,
      ),
    );
  }

  @Post('verification')
  @Can(AuthPolicy, 'authenticated')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Reenvía el enlace de verificación' })
  async resendVerification(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.commands.execute(
      new SendVerificationCommand(user.id, user.email, user.emailVerified),
    );
  }

  @Get('me')
  @Can(AuthPolicy, 'authenticated')
  @ApiOperation({ summary: 'Devuelve el usuario y el negocio activo' })
  me(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentSession() session: SessionRecord | null,
  ) {
    return this.queries.execute(
      new GetMeQuery(user.id, requireSessionId(session)),
    );
  }

  @Post('switch-tenant')
  @Can(AuthPolicy, 'authenticated')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cambia el negocio activo de la sesión' })
  switchTenant(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentSession() session: SessionRecord | null,
    @Body({ schema: switchTenantSchema })
    input: z.infer<typeof switchTenantSchema>,
  ) {
    return this.commands.execute(
      new SwitchTenantCommand(
        user.id,
        requireSessionId(session),
        input.tenantId,
        input.branchId,
      ),
    );
  }

  @Post('sign-out')
  @Can(AuthPolicy, 'authenticated')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cierra la sesión actual' })
  async signOut(): Promise<void> {
    await this.commands.execute(new SignOutCommand());
  }

  @Post('sign-out-everywhere')
  @Can(AuthPolicy, 'authenticated')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cierra todas las sesiones del usuario' })
  async signOutEverywhere(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.commands.execute(new SignOutEverywhereCommand(user.id));
  }
}
