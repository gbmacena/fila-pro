import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiData } from '../common/decorators/api-data.decorator';
import { LimitByIp } from '../common/limits/limits';
import { UserId } from '../common/decorators/user-id.decorator';
import { PanelStateDto, StaffStateDto } from './dto/queue.dto';
import { QueueService } from './queue.service';

@ApiTags('queue')
@Controller('queue')
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  @Get('state')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Fila e balcões, para o painel do atendente' })
  @ApiData(200, StaffStateDto)
  @ApiResponse({ status: 401, description: 'Não autorizado' })
  async getState(@UserId() userId: string): Promise<StaffStateDto> {
    return (await this.queueService.getSnapshot(userId)).staff;
  }

  @Get('public-state/:userId')
  @LimitByIp(300)
  @ApiOperation({ summary: 'Chamadas e próximas senhas, para a tela pública' })
  @ApiParam({ name: 'userId', description: 'ID do estabelecimento' })
  @ApiData(200, PanelStateDto)
  async getPublicState(
    @Param('userId') userId: string,
  ): Promise<PanelStateDto> {
    return (await this.queueService.getSnapshot(userId)).panel;
  }
}
