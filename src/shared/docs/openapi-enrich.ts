import type { OpenAPIObject } from '@nestjs/swagger';
import { ENDPOINT_DOCS, type EndpointDoc } from './endpoint-docs.js';

const PARAM_DESCRIPTIONS: Record<string, string> = {
  id: 'Identificador (UUID) del recurso; sale de la lista correspondiente (`GET`)',
  variantId: 'Identificador (UUID) de la variante (`GET /variants`)',
};

const RESPONSE_DESCRIPTIONS: Record<string, string> = {
  '200': 'Operación exitosa',
  '201': 'Recurso creado',
  '204': 'Sin contenido: operación exitosa',
};

const ERROR_RESPONSES: Record<string, string> = {
  '400': 'Datos mal formados: el detalle indica cada campo inválido',
  '401': 'No autenticado: falta la sesión o expiró',
  '403': 'Sin permiso: tu rol no permite esta acción',
  '404': 'No existe, o pertenece a otro negocio',
};

const ERROR_SCHEMA = {
  type: 'object',
  description: 'Formato único de error de la API',
  properties: {
    error: {
      type: 'object',
      properties: {
        code: { type: 'string', example: 'VALIDATION_ERROR' },
        message: {
          type: 'string',
          example: 'Los datos enviados no son válidos',
        },
        details: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              path: { type: 'string', example: 'name' },
              message: { type: 'string' },
            },
          },
        },
        requestId: {
          type: 'string',
          description: 'Identificador para rastrear el error',
        },
      },
    },
  },
};

function description(entry: EndpointDoc): string {
  return [
    entry.intro,
    `**Necesarios:**\n${entry.needs.map((need) => `- ${need}`).join('\n')}`,
    `**Ejemplo:**\n\`\`\`http\n${entry.example}\n\`\`\``,
  ].join('\n\n');
}

type Operation = NonNullable<OpenAPIObject['paths'][string]['get']>;

/** Merges the hand-written endpoint docs, response descriptions and security into the generated document. */
export function enrichDocument(document: OpenAPIObject): string[] {
  const missing: string[] = [];
  document.components ??= {};
  document.components.schemas ??= {};
  document.components.schemas['ErrorResponse'] = ERROR_SCHEMA;

  for (const [path, item] of Object.entries(document.paths)) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
      const operation: Operation | undefined = item[method];
      if (!operation) {
        continue;
      }
      const entry = ENDPOINT_DOCS[`${method.toUpperCase()} ${path}`];
      if (!entry) {
        missing.push(`${method.toUpperCase()} ${path}`);
        continue;
      }

      operation.description = description(entry);
      for (const parameter of operation.parameters ?? []) {
        if (
          'name' in parameter &&
          parameter.in === 'path' &&
          !parameter.description
        ) {
          parameter.description =
            PARAM_DESCRIPTIONS[parameter.name] ?? 'Identificador del recurso';
        }
      }

      const hasInput =
        Boolean(operation.requestBody) ||
        (operation.parameters ?? []).some(
          (parameter) => 'in' in parameter && parameter.in === 'query',
        );
      const hasPathParam = path.includes('{');
      operation.responses ??= {};
      for (const [status, response] of Object.entries(operation.responses)) {
        if (response && 'description' in response && !response.description) {
          response.description = RESPONSE_DESCRIPTIONS[status] ?? 'Respuesta';
        }
      }
      const errors: string[] = [];
      if (hasInput || hasPathParam) errors.push('400');
      if (!entry.public) errors.push('401', '403');
      if (hasPathParam) errors.push('404');
      for (const status of errors) {
        operation.responses[status] ??= {
          description: ERROR_RESPONSES[status] ?? 'Error',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
            },
          },
        };
      }

      if (!entry.public) {
        operation.security = [{ cookie: [] }, { bearer: [] }];
      }
    }
  }

  return missing;
}
