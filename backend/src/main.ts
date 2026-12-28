import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupApp } from './app.setup';
import * as winston from 'winston';

async function bootstrap() {
  const logger = winston.createLogger({
    level: 'info',
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json(),
    ),
    defaultMeta: { service: 'filapro-backend' },
    transports: [
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.colorize(),
          winston.format.simple(),
        ),
      }),
      new winston.transports.File({
        filename: 'logs/error.log',
        level: 'error',
      }),
      new winston.transports.File({ filename: 'logs/combined.log' }),
    ],
  });

  const app = await NestFactory.create(AppModule, {
    logger: {
      log: (message: any, context?: string) =>
        logger.info(message, { context }),
      error: (message: any, trace?: string, context?: string) =>
        logger.error(message, { trace, context }),
      warn: (message: any, context?: string) =>
        logger.warn(message, { context }),
      debug: (message: any, context?: string) =>
        logger.debug(message, { context }),
      verbose: (message: any, context?: string) =>
        logger.verbose(message, { context }),
    },
  });
  setupApp(app);

  await app.listen(process.env.PORT ?? 3000);
  console.log(
    `Application is running on: http://localhost:${process.env.PORT ?? 3000}`,
  );
  console.log(
    `Swagger documentation: http://localhost:${process.env.PORT ?? 3000}/api`,
  );
}
void bootstrap();
