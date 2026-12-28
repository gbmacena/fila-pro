import { ApiProperty } from '@nestjs/swagger';
import { CounterDto } from '../../counters/dto/counter.dto';

export class WaitingTicketDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'A006' })
  code: string;

  @ApiProperty({ description: 'Senha preferencial' })
  priority: boolean;

  @ApiProperty({ example: 1 })
  position: number;

  @ApiProperty({ description: 'Em minutos', example: 3 })
  estimatedWait: number;
}

export class NoShowTicketDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'A003' })
  code: string;

  @ApiProperty({ description: 'Senha preferencial' })
  priority: boolean;

  @ApiProperty({
    description: 'Última chamada',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  calledAt: Date | null;
}

export class StaffStateDto {
  @ApiProperty({ type: [CounterDto] })
  counters: CounterDto[];

  @ApiProperty({ description: 'As 20 próximas', type: [WaitingTicketDto] })
  next: WaitingTicketDto[];

  @ApiProperty({ description: 'Pessoas na fila', example: 15 })
  total: number;

  @ApiProperty({ description: 'Atendimento médio, em minutos', example: 8 })
  averageTime: number;

  @ApiProperty({
    description: 'Quem foi chamado hoje e não veio, até 20, o último primeiro',
    type: [NoShowTicketDto],
  })
  noShows: NoShowTicketDto[];
}

export class PanelCallDto {
  @ApiProperty({ example: 'A005' })
  code: string;

  @ApiProperty({ description: 'Número do balcão', example: 2 })
  counter: number;

  @ApiProperty({ description: 'Quantas vezes foi chamada', example: 1 })
  callCount: number;
}

export class PanelNextDto {
  @ApiProperty({ example: 'A006' })
  code: string;
}

export class PanelStateDto {
  @ApiProperty({
    description: 'Senhas de hoje em atendimento, a última chamada primeiro',
    type: [PanelCallDto],
  })
  calls: PanelCallDto[];

  @ApiProperty({ description: 'As 5 próximas', type: [PanelNextDto] })
  next: PanelNextDto[];

  @ApiProperty({ description: 'Pessoas na fila', example: 15 })
  total: number;
}
