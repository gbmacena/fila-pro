import { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Express } from 'express';
import { CORS_ORIGINS } from './common/constants/app.constants';
import { requestLog } from './common/logging/request-log';

// Usado por main.ts e pelos testes: a aplicação testada é a mesma que vai ao ar.
export function setupApp(app: INestApplication): void {
  app.useWebSocketAdapter(new IoAdapter(app));

  // Quantos servidores repassam o pedido antes de chegar aqui. O IP dos limites depende disto.
  (app.getHttpAdapter().getInstance() as Express).set(
    'trust proxy',
    Number(process.env.TRUST_PROXY) || 0,
  );
  app.use(requestLog);

  app.enableCors({
    origin: CORS_ORIGINS,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    credentials: true,
  });

  const config = new DocumentBuilder()
    .setTitle('FilaPro API')
    .setDescription(
      'API para gerenciamento de filas de atendimento em tempo real',
    )
    .setVersion('1.0')
    .addTag('auth', 'Endpoints de autenticação')
    .addTag('tickets', 'Gerenciamento de tickets/senhas')
    .addTag('queue', 'Estado da fila')
    .addTag('counters', 'Balcões: chamar e finalizar')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'JWT',
        description: 'Enter JWT token',
        in: 'header',
      },
      'JWT-auth',
    )
    .build();

  SwaggerModule.setup('api', app, SwaggerModule.createDocument(app, config));
}
