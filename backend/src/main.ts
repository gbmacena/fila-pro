// Antes de tudo: os módulos leem as variáveis ao serem importados.
import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupApp } from './app.setup';
import { AppLogger } from './common/logging/request-log';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: new AppLogger() });
  setupApp(app);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  new Logger('FilaPro').log(
    `API em http://localhost:${port}, documentação em /api`,
  );
}
void bootstrap();
