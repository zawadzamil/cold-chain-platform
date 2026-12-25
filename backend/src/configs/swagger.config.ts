import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export class SwaggerConfig {
  static setup(app: INestApplication): void {
    const config = new DocumentBuilder().setTitle('Cold-Chain Capacity & Rescue API').setVersion('1.0').build();
    SwaggerModule.setup('api-docs', app, SwaggerModule.createDocument(app, config));
  }
}
