import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { UsersModule } from '../users/users.module.js';
import { MailAdapterModule } from '../../shared/mail/mail.module.js';
import { AuthController } from './auth.controller.js';
import { AuthPolicy } from './auth.policy.js';
import { AppPasswordResetHandler } from './password-reset.handler.js';
import { AppEmailVerificationHandler } from './email-verification.handler.js';
import { DrizzleAuthenticationStore } from './authentication.store.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import {
  IssueTokensHandler,
  RefreshTokensHandler,
  RevokeTokenHandler,
} from './commands/token.handlers.js';
import { SessionAuthProvider } from './session-auth.provider.js';
import { ChangePasswordHandler } from './commands/change-password.handler.js';
import { RequestPasswordResetHandler } from './commands/request-password-reset.handler.js';
import { ResetPasswordHandler } from './commands/reset-password.handler.js';
import { SendVerificationHandler } from './commands/send-verification.handler.js';
import { SignInHandler } from './commands/sign-in.handler.js';
import { SignOutEverywhereHandler } from './commands/sign-out-everywhere.handler.js';
import { SignOutHandler } from './commands/sign-out.handler.js';
import { SignUpHandler } from './commands/sign-up.handler.js';
import { SwitchTenantHandler } from './commands/switch-tenant.handler.js';
import { VerifyEmailHandler } from './commands/verify-email.handler.js';
import { GetMeHandler } from './queries/get-me.handler.js';

@Module({
  imports: [CqrsModule, UsersModule, MailAdapterModule],
  controllers: [AuthController],
  providers: [
    AuthPolicy,
    AppEmailVerificationHandler,
    AppPasswordResetHandler,
    RequestPasswordResetHandler,
    ResetPasswordHandler,
    ChangePasswordHandler,
    DrizzleAuthenticationStore,
    SessionAuthProvider,
    JwtAuthProvider,
    IssueTokensHandler,
    RefreshTokensHandler,
    RevokeTokenHandler,
    SendVerificationHandler,
    SignInHandler,
    SignOutEverywhereHandler,
    SignOutHandler,
    SignUpHandler,
    SwitchTenantHandler,
    VerifyEmailHandler,
    GetMeHandler,
  ],
})
export class AuthModule {}
