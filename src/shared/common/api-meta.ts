/** Shortcut for `.meta()`: a description (Spanish) and an optional example shown in OpenAPI. */
export const doc = (description: string, example?: unknown) =>
  example === undefined ? { description } : { description, example };

/** Names the schema as an OpenAPI component and gives it a description and a full-body example. */
export const model = (id: string, description: string, example?: unknown) =>
  example === undefined ? { id, description } : { id, description, example };
