import { z } from 'zod';

/**
 * Progress of the getting-started guide, per business. The tenant id is only a
 * label inside the user's own metadata (never used to read tenant data).
 */
export const onboardingMetadataSchema = z
  .record(
    z.uuid(),
    z.object({
      dismissed: z.boolean(),
      manualDone: z.array(z.string().max(40)).max(30),
    }),
  )
  .refine((value) => Object.keys(value).length <= 50, {
    message: 'Demasiados negocios',
  });

/**
 * The keys a client may store. Adding a key is a deliberate code change: add a
 * member here and nothing outside this union is ever written to
 * `users.metadata`. Each key replaces its whole value.
 */
export const setMetadataSchema = z.discriminatedUnion('key', [
  z.object({ key: z.literal('onboarding'), value: onboardingMetadataSchema }),
]);

export type SetMetadataInput = z.infer<typeof setMetadataSchema>;
