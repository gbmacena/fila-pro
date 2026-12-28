import { applyDecorators, Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiResponse,
  ApiResponseOptions,
  getSchemaPath,
} from '@nestjs/swagger';

// Documenta o que a API devolve mesmo: o conteúdo dentro do envelope { success, data, timestamp }.
export function ApiData(
  status: number,
  model: Type,
  { description = '', isArray = false } = {},
) {
  const item = { $ref: getSchemaPath(model) };
  const options: ApiResponseOptions = {
    status,
    description,
    schema: {
      type: 'object',
      required: ['success', 'data', 'timestamp'],
      properties: {
        success: { type: 'boolean', example: true },
        data: isArray ? { type: 'array', items: item } : item,
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  };
  return applyDecorators(ApiExtraModels(model), ApiResponse(options));
}
