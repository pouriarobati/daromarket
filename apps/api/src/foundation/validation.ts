import { Ajv2020 } from 'ajv/dist/2020.js';
import formatsModule from 'ajv-formats';
import { document } from '@daromarket/api-contracts';
import { TechnicalError } from './problem.js';
const ajv = new Ajv2020({
  strict: true,
  allErrors: true,
  coerceTypes: false,
  removeAdditional: false,
  useDefaults: false,
});
formatsModule.default(ajv);
const query = ajv.compile(document.components.schemas.EmptyQuery);
const health = ajv.compile(document.components.schemas.Health);
const problem = ajv.compile(document.components.schemas.Problem);
export function validateHealthQuery(value: unknown): void {
  if (!query(value))
    throw new TechnicalError('ValidationError', [
      {
        path: '',
        code: 'InvalidQuery',
        message: 'This technical endpoint accepts no query parameters.',
      },
    ]);
}
export function validateHealthResponse(value: unknown): void {
  if (!health(value)) throw new TechnicalError('InternalError');
}
export function isProblem(value: unknown): boolean {
  return problem(value);
}
