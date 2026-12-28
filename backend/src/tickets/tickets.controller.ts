import { Controller, Post, UseGuards } from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { QueueService } from '../queue/queue.service';
import { QueuePublisher } from '../queue/queue.publisher';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UserId } from '../common/decorators/user-id.decorator';
import { ApiData } from '../common/decorators/api-data.decorator';
import { CreateTicketResponseDto } from './dto/ticket.dto';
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
  @ApiResponse({ status: 401, description: 'Não autorizado' })
  async create(@UserId() userId: string): Promise<CreateTicketResponseDto> {
    const ticket = await this.ticketsService.createTicket(userId);

    this.publisher.notify(userId);

    return {
      code: ticket.code,
      ...(await this.queueService.getWaitEstimate(ticket)),
    };
  }
}
