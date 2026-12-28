import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { QueueService } from './queue.service';
import { QueueController } from './queue.controller';
import { QueueGateway } from './queue.gateway';
import { CounterPresence } from './counter-presence';
import { QueuePublisher } from './queue.publisher';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: '1h' },
    }),
  ],
  providers: [QueueService, QueuePublisher, CounterPresence, QueueGateway],
  controllers: [QueueController],
  exports: [QueuePublisher, QueueService, CounterPresence],
})
export class QueueModule {}
