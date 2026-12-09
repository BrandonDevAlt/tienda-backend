import { z } from 'zod';

export const signUpSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(12).max(128),
  businessName: z.string().trim().min(2).max(120),
  branchName: z.string().trim().min(2).max(120),
  branchAddress: z.string().trim().max(250).optional(),
});

export const signInSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(1).max(128),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(1).max(512),
});

export const switchTenantSchema = z.object({
  tenantId: z.uuid(),
  branchId: z.uuid().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.email().trim().toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1).max(512),
  password: z.string().min(12).max(128),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1).max(512),
  tenantId: z.uuid().optional(),
});

export const revokeTokenSchema = z.object({
  refreshToken: z.string().min(1).max(512),
});
