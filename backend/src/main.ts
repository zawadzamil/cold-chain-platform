import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './configs/app.config';
import { SwaggerConfig } from './configs/swagger.config';
import { envConfig } from './constants/env.constant';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  SwaggerConfig.setup(app);
  await app.listen(envConfig.SERVER_PORT);
  new Logger('Bootstrap').log(`Application is running on: ${await app.getUrl()}`);
}

void bootstrap();
