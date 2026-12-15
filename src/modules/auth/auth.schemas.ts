import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';

const email = (example: string) =>
  z
    .email()
    .trim()
    .toLowerCase()
    .meta(doc('Correo electrónico (se guarda en minúsculas)', example));

const newPassword = z
  .string()
  .min(12)
  .max(128)
  .meta(
    doc('Contraseña nueva: entre 12 y 128 caracteres', 'una-clave-larga-123'),
  );

const opaqueToken = (description: string) =>
  z.string().min(1).max(512).meta(doc(description));

export const signUpSchema = z
  .object({
    email: email('maria@ropadeportiva.com'),
    password: newPassword,
    businessName: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .meta(
        doc('Nombre del negocio (tenant) que se crea', 'Ropa Deportiva Norte'),
      ),
    branchName: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .meta(doc('Nombre de la primera sede', 'Taller Central')),
    branchAddress: z
      .string()
      .trim()
      .max(250)
      .optional()
      .meta(doc('Dirección de la primera sede (opcional)', 'Av. Central 100')),
  })
  .meta(
    model(
      'SignUp',
      'Registro público: crea el negocio, su primera sede y deja a la persona como propietaria',
      {
        email: 'maria@ropadeportiva.com',
        password: 'una-clave-larga-123',
        businessName: 'Ropa Deportiva Norte',
        branchName: 'Taller Central',
      },
    ),
  );

export const signInSchema = z
  .object({
    email: email('owner@norte.demo'),
    password: z
      .string()
      .min(1)
      .max(128)
      .meta(doc('Contraseña de la cuenta', 'demo-password-123')),
  })
  .meta(
    model(
      'SignIn',
      'Credenciales para iniciar sesión (cookie de sesión) u obtener tokens',
      {
        email: 'owner@norte.demo',
        password: 'demo-password-123',
      },
    ),
  );

export const verifyEmailSchema = z
  .object({ token: opaqueToken('Token recibido en el correo de verificación') })
  .meta(
    model(
      'VerifyEmail',
      'Confirma el correo con el token que llegó por email',
      { token: 'tok_abc123' },
    ),
  );

export const switchTenantSchema = z
  .object({
    tenantId: z
      .uuid()
      .meta(
        doc(
          'Negocio al que quieres cambiar (de `memberships` en `GET /auth/me`)',
        ),
      ),
    branchId: z
      .uuid()
      .optional()
      .meta(doc('Sede activa dentro de ese negocio (opcional)')),
  })
  .meta(
    model(
      'SwitchTenant',
      'Cambia el negocio (y opcionalmente la sede) activo de la sesión',
    ),
  );

export const forgotPasswordSchema = z
  .object({ email: email('maria@ropadeportiva.com') })
  .meta(
    model(
      'ForgotPassword',
      'Pide el enlace de recuperación. La respuesta es la misma exista o no la cuenta',
      {
        email: 'maria@ropadeportiva.com',
      },
    ),
  );

export const resetPasswordSchema = z
  .object({
    token: opaqueToken('Token recibido en el correo de recuperación'),
    password: newPassword,
  })
  .meta(
    model(
      'ResetPassword',
      'Define una contraseña nueva con el token del correo',
      {
        token: 'tok_abc123',
        password: 'otra-clave-larga-456',
      },
    ),
  );

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1)
      .max(128)
      .meta(doc('Contraseña actual', 'la-clave-temporal')),
    newPassword,
  })
  .meta(
    model(
      'ChangePassword',
      'Cambia la contraseña de quien tiene la sesión abierta',
      {
        currentPassword: 'la-clave-temporal',
        newPassword: 'una-clave-larga-123',
      },
    ),
  );

export const refreshTokenSchema = z
  .object({
    refreshToken: opaqueToken('Refresh token entregado por `POST /auth/token`'),
    tenantId: z
      .uuid()
      .optional()
      .meta(
        doc(
          'Negocio para el nuevo access token (opcional; por defecto el actual)',
        ),
      ),
  })
  .meta(model('RefreshToken', 'Renueva el par de tokens'));

export const revokeTokenSchema = z
  .object({ refreshToken: opaqueToken('Refresh token a invalidar') })
  .meta(
    model(
      'RevokeToken',
      'Invalida un refresh token (cierre de sesión por tokens)',
    ),
  );
