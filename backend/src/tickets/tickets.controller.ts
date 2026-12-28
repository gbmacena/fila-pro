import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { QueueService } from '../queue/queue.service';
import { QueuePublisher } from '../queue/queue.publisher';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UserId } from '../common/decorators/user-id.decorator';
import { ApiData } from '../common/decorators/api-data.decorator';
import { CreateTicketDto, CreateTicketResponseDto } from './dto/ticket.dto';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

@ApiTags('tickets')
@ApiBearerAuth('JWT-auth')
@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly ticketsService: TicketsService,
    private readonly queueService: QueueService,
    private readonly publisher: QueuePublisher,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Criar nova senha/ticket na fila' })
  @ApiData(201, CreateTicketResponseDto, {
    description: 'Ticket criado com sucesso',
  })
  @ApiResponse({ status: 400, description: 'Dados inválidos' })
  @ApiResponse({ status: 401, description: 'Não autorizado' })
  async create(
    @UserId() userId: string,
    @Body() { priority }: CreateTicketDto,
  ): Promise<CreateTicketResponseDto> {
    const ticket = await this.ticketsService.createTicket(
      userId,
      priority ?? false,
    );

    this.publisher.notify(userId);

    return {
      code: ticket.code,
      priority: ticket.priority,
      publicToken: ticket.publicToken!,
      ...(await this.queueService.getWaitEstimate(ticket)),
    };
  }
}
