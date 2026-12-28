import { Transform } from 'class-transformer';

// A validação global converte tipos sozinha: "false" viraria true e "" viraria 0.
// Aqui vale o que veio no pedido, e o validador recusa o tipo errado.
export const RawValue = () =>
  Transform(({ obj, key }) => (obj as Record<string, unknown>)[key]);
