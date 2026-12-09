export interface PgErrorInfo {
  code: string;
  constraint?: string;
}

/** Walks the `cause` chain (Drizzle wraps the driver error) looking for a Postgres error. */
export function pgError(error: unknown): PgErrorInfo | undefined {
  let cause: unknown = error;
  while (cause && typeof cause === 'object') {
    if ('code' in cause && typeof cause.code === 'string') {
      return {
        code: cause.code,
        ...('constraint' in cause && typeof cause.constraint === 'string'
          ? { constraint: cause.constraint }
          : {}),
      };
    }

    cause = 'cause' in cause ? cause.cause : undefined;
  }

  return undefined;
}

export const isUniqueViolation = (error: unknown, constraint?: string) => {
  const info = pgError(error);
  return (
    info?.code === '23505' &&
    (constraint === undefined || info.constraint === constraint)
  );
};

export const isForeignKeyViolation = (error: unknown) =>
  pgError(error)?.code === '23503';

export const isCheckViolation = (error: unknown, constraint?: string) => {
  const info = pgError(error);
  return (
    info?.code === '23514' &&
    (constraint === undefined || info.constraint === constraint)
  );
};
