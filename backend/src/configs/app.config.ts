import { INestApplication, ValidationPipe } from '@nestjs/common';

/** Settings shared by the real server and the integration tests. */
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();
}
