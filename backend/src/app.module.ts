import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { JWT_SECRET } from './common/constants/app.constants';
import { limitsFor } from './common/limits/limits';
import { HealthController } from './health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { TicketsModule } from './tickets/tickets.module';
import { QueueModule } from './queue/queue.module';
import { CountersModule } from './counters/counters.module';
import { CommonModule } from './common/common.module';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [JwtModule.register({ secret: JWT_SECRET })],
      inject: [JwtService],
      useFactory: limitsFor,
    }),
    CommonModule,
    PrismaModule,
    AuthModule,
    TicketsModule,
    QueueModule,
    CountersModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
