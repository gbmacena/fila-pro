import {
  ArgumentMetadata,
  BadRequestException,
  NotFoundException,
  PipeTransform,
} from '@nestjs/common';

export const hasNullCharacter = (value: unknown): boolean =>
  typeof value === 'string'
    ? value.includes('\0')
    : typeof value === 'object' &&
      value !== null &&
      Object.values(value).some(hasNullCharacter);

// O Postgres recusa o caractere nulo em texto. Vale para todo endereço e corpo de pedido.
export class NullCharacterPipe implements PipeTransform {
  transform(value: unknown, { type }: ArgumentMetadata) {
    if (!hasNullCharacter(value)) return value;
    // No endereço, é só um id que não existe.
    if (type === 'param') throw new NotFoundException();
    throw new BadRequestException('O texto tem um caractere inválido.');
  }
}
