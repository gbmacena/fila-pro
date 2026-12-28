import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { QueueModule } from '../queue/queue.module';
import { CountersController } from './counters.controller';
import { CountersService } from './counters.service';

@Module({
  imports: [PrismaModule, QueueModule],
  providers: [CountersService],
  controllers: [CountersController],
})
export class CountersModule {}
