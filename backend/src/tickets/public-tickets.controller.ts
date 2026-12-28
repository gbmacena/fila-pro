import { Controller, Get, Header, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../common/decorators/api-data.decorator';
import { TicketNotFoundException } from '../common/exceptions/custom.exceptions';
import { LimitByIp } from '../common/limits/limits';
import { TicketViewDto } from '../queue/dto/queue.dto';
import { QueueService } from '../queue/queue.service';

@ApiTags('tickets')
@Controller('public/tickets')
export class PublicTicketsController {
  constructor(private readonly queue: QueueService) {}

  @Get(':token')
  @LimitByIp(300)
  // O endereço é o segredo: não vai para outro site, para buscador nem para cache.
  @Header('Referrer-Policy', 'no-referrer')
  @Header('X-Robots-Tag', 'noindex')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Acompanhar uma senha pelo celular, sem conta' })
  @ApiParam({ name: 'token', description: 'O `publicToken` da senha' })
  @ApiData(200, TicketViewDto)
  @ApiResponse({ status: 404, description: 'Senha não encontrada' })
  async find(@Param('token') token: string): Promise<TicketViewDto> {
    const ticket = await this.queue.findByPublicToken(token);
    const view =
      ticket &&
      (await this.queue.getTicketViews(ticket.userId, [ticket.id])).get(
        ticket.id,
      );
    if (!view) throw new TicketNotFoundException();
    return view;
  }
}
