import { Module } from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { TicketsController } from './tickets.controller';
import { PublicTicketsController } from './public-tickets.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { QueueModule } from '../queue/queue.module';

@Module({
  imports: [PrismaModule, QueueModule],
  providers: [TicketsService],
  controllers: [TicketsController, PublicTicketsController],
})
export class TicketsModule {}
