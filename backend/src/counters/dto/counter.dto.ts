import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { RawValue } from '../../common/decorators/raw-value.decorator';
import { CONFLICT_MESSAGES } from '../../common/exceptions/custom.exceptions';

const MAX_INT = 2147483647;

export class CounterActionDto {
  @ApiProperty({
    description:
      'Versão do balcão que a tela estava mostrando. Se ele mudou desde então, a resposta é 409',
    example: 7,
  })
  @RawValue()
  @IsInt({ message: 'Informe a versão do balcão.' })
  @Min(0)
  @Max(MAX_INT)
  version: number;
}

export class UpdateCounterDto extends CounterActionDto {
  @ApiProperty({ description: 'Falso desativa o balcão', example: false })
  @RawValue()
  @IsBoolean({ message: 'Informe se o balcão fica ativo.' })
  active: boolean;
}

export class CallTicketDto extends CounterActionDto {
  @ApiProperty({ description: 'Uma das senhas de `noShows`' })
  @RawValue()
  @IsString({ message: 'Informe a senha.' })
  @IsNotEmpty({ message: 'Informe a senha.' })
  ticketId: string;
}

export class CurrentTicketDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'A005' })
  code: string;

  @ApiProperty({ description: 'Senha preferencial' })
  priority: boolean;

  @ApiProperty({ description: 'Quantas vezes foi chamada', example: 1 })
  callCount: number;

  @ApiProperty({
    description: 'Última chamada',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  calledAt: Date | null;

  @ApiProperty({ description: 'Senha de outro dia, ainda aberta' })
  stale: boolean;
}

export class CounterDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ description: 'Número do balcão', example: 2 })
  number: number;

  @ApiProperty()
  active: boolean;

  @ApiProperty({ description: 'Soma 1 a cada ação', example: 7 })
  version: number;

  @ApiProperty({ description: 'Há uma tela conectada neste balcão' })
  inUse: boolean;

  @ApiProperty({ type: CurrentTicketDto, nullable: true })
  current: CurrentTicketDto | null;
}

export class ConflictDto {
  @ApiProperty({ example: 409 })
  statusCode: number;

  @ApiProperty({ enum: Object.keys(CONFLICT_MESSAGES) })
  code: string;

  @ApiProperty({ example: CONFLICT_MESSAGES.COUNTER_CHANGED })
  message: string;

  @ApiProperty({
    description:
      'O balcão como está agora. Só em COUNTER_CHANGED e COUNTER_INACTIVE',
    type: CounterDto,
    required: false,
  })
  counter?: CounterDto;
}
