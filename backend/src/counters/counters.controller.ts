import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiData } from '../common/decorators/api-data.decorator';
import { UserId } from '../common/decorators/user-id.decorator';
import { ConflictCode } from '../common/exceptions/custom.exceptions';
import { CountersService } from './counters.service';
import {
  CallTicketDto,
  ConflictDto,
  CounterActionDto,
  CounterDto,
  UpdateCounterDto,
} from './dto/counter.dto';

// Resposta e erros comuns a toda ação num balcão.
const ApiCounterAction = (summary: string, ...conflicts: ConflictCode[]) =>
  applyDecorators(
    ApiOperation({ summary }),
    ApiData(200, CounterDto, { description: 'O balcão depois da ação' }),
    ApiResponse({ status: 400, description: 'Dados inválidos' }),
    ApiResponse({
      status: 404,
      description: 'O balcão ou a senha não existe na conta',
    }),
    ApiResponse({
      status: 409,
      description: ['COUNTER_CHANGED', ...conflicts].join(', '),
      type: ConflictDto,
    }),
    ApiResponse({
      status: 503,
      description: 'Banco ocupado: nada foi gravado, pode repetir',
    }),
  );

@ApiTags('counters')
@ApiBearerAuth('JWT-auth')
@ApiResponse({ status: 401, description: 'Não autorizado' })
@UseGuards(JwtAuthGuard)
@Controller('counters')
export class CountersController {
  constructor(private readonly counters: CountersService) {}

  @Get()
  @ApiOperation({ summary: 'Listar os balcões da conta' })
  @ApiData(200, CounterDto, { isArray: true })
  list(@UserId() userId: string) {
    return this.counters.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Adicionar um balcão, com o próximo número' })
  @ApiData(201, CounterDto)
  @ApiResponse({ status: 409, description: 'COUNTER_LIMIT', type: ConflictDto })
  create(@UserId() userId: string) {
    return this.counters.create(userId);
  }

  @Patch(':id')
  @ApiCounterAction(
    'Desativar ou reativar um balcão',
    'COUNTER_INACTIVE',
    'COUNTER_BUSY',
  )
  update(
    @UserId() userId: string,
    @Param('id') counterId: string,
    @Body() { version, active }: UpdateCounterDto,
  ) {
    return this.counters.setActive({ userId, counterId, version }, active);
  }

  @Post(':id/call-next')
  @HttpCode(200)
  @ApiCounterAction(
    'Chamar a próxima senha, finalizando a atual deste balcão',
    'COUNTER_INACTIVE',
    'QUEUE_EMPTY',
  )
  callNext(
    @UserId() userId: string,
    @Param('id') counterId: string,
    @Body() { version }: CounterActionDto,
  ) {
    return this.counters.callNext({ userId, counterId, version });
  }

  @Post(':id/call-ticket')
  @HttpCode(200)
  @ApiCounterAction(
    'Chamar uma senha que não tinha vindo, finalizando a atual deste balcão',
    'COUNTER_INACTIVE',
    'TICKET_NOT_CALLABLE',
  )
  callTicket(
    @UserId() userId: string,
    @Param('id') counterId: string,
    @Body() { version, ticketId }: CallTicketDto,
  ) {
    return this.counters.callTicket({ userId, counterId, version }, ticketId);
  }

  @Post(':id/recall')
  @HttpCode(200)
  @ApiCounterAction(
    'Chamar de novo a senha atual',
    'COUNTER_INACTIVE',
    'NO_CURRENT_TICKET',
    'TICKET_EXPIRED',
  )
  recall(
    @UserId() userId: string,
    @Param('id') counterId: string,
    @Body() { version }: CounterActionDto,
  ) {
    return this.counters.recall({ userId, counterId, version });
  }

  @Post(':id/no-show')
  @HttpCode(200)
  @ApiCounterAction(
    'A pessoa não veio: libera o balcão e guarda a senha em `noShows`',
    'COUNTER_INACTIVE',
    'NO_CURRENT_TICKET',
  )
  noShow(
    @UserId() userId: string,
    @Param('id') counterId: string,
    @Body() { version }: CounterActionDto,
  ) {
    return this.counters.noShow({ userId, counterId, version });
  }

  @Post(':id/finish')
  @HttpCode(200)
  @ApiCounterAction(
    'Finalizar o atendimento deste balcão',
    'COUNTER_INACTIVE',
    'NO_CURRENT_TICKET',
  )
  finish(
    @UserId() userId: string,
    @Param('id') counterId: string,
    @Body() { version }: CounterActionDto,
  ) {
    return this.counters.finish({ userId, counterId, version });
  }
}
