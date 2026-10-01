import { Ajv2020 } from 'ajv/dist/2020.js';
import formatsModule from 'ajv-formats';
import { document } from '@daromarket/api-contracts';
import type { FastifyRequest } from 'fastify';
import type { BrowserProof } from '../modules/identity/application.js';
export type JsonSchema = Record<string, unknown>;
interface Operation {
  operationId: string;
  'x-capabilities': string[];
  'x-if-match': boolean;
  parameters?: Array<{ in: string; name: string; required: boolean; schema: JsonSchema }>;
  requestBody?: { content: { 'application/json': { schema: JsonSchema } } };
  responses: Record<string, { content?: { 'application/json'?: { schema: JsonSchema } } }>;
}
interface Specification {
  components: { schemas: Record<string, JsonSchema> };
  paths: Record<string, Record<string, Operation>>;
}
export const spec = document as unknown as Specification;
export function refs(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(refs);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        k === '$ref' && typeof v === 'string'
          ? v.replace('#/components/schemas/', 'urn:daro:schema:')
          : refs(v),
      ]),
    );
  return value;
}
export const ajv = new Ajv2020({ strict: true, allErrors: true, coerceTypes: false });
formatsModule.default(ajv);
for (const [name, schema] of Object.entries(spec.components.schemas))
  ajv.addSchema(refs(schema) as JsonSchema, 'urn:daro:schema:' + name);
export function proof(request: FastifyRequest): BrowserProof {
  const header = (name: string) =>
    typeof request.headers[name] === 'string' ? request.headers[name] : '';
  return {
    cookie: header('cookie'),
    csrf: header('x-csrf-token'),
    origin: header('origin'),
    network: request.ip,
    requestId: request.id,
  };
}
export function canonicalResponse(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(canonicalResponse);
  if (input && typeof input === 'object')
    return Object.fromEntries(
      Object.entries(input).map(([k, v]) => [
        k,
        typeof v === 'string' &&
        [
          'createdAt',
          'updatedAt',
          'recordedAt',
          'occurredAt',
          'evaluatedAt',
          'validFrom',
          'validTo',
          'validUntil',
          'expiresAt',
        ].includes(k)
          ? new Date(v).toISOString()
          : canonicalResponse(v),
      ]),
    );
  return input;
}
