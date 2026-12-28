import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { RawValue } from '../../common/decorators/raw-value.decorator';

export class CreateTicketDto {
  @ApiProperty({
    description: 'Senha preferencial: numeração própria e chamada antes',
    required: false,
    default: false,
  })
  @RawValue()
  @IsOptional()
  @IsBoolean({ message: 'Informe se a senha é preferencial.' })
  priority?: boolean;
}

export class CreateTicketResponseDto {
  @ApiProperty({
    description: 'Código único da senha gerada',
    example: 'A001',
  })
  code: string;

  @ApiProperty({ description: 'Senha preferencial' })
  priority: boolean;

  @ApiProperty({
    description: 'Segredo que abre a senha no celular: /s/<publicToken>',
    example: 'kJ8s0yQd3nXbV5tLr2aZ9w',
  })
  publicToken: string;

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
