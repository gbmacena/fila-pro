import { ApiProperty } from '@nestjs/swagger';

export class CreateTicketResponseDto {
  @ApiProperty({
    description: 'Código único da senha gerada',
    example: 'A001',
  })
  code: string;

  @ApiProperty({
    description: 'Posição atual na fila. Nula se não deu para calcular',
    example: 3,
    nullable: true,
    type: Number,
  })
  position: number | null;

  @ApiProperty({
    description:
      'Tempo estimado de espera em minutos. Nulo se não deu para calcular',
    example: 15,
    nullable: true,
    type: Number,
  })
  estimatedWait: number | null;
}
