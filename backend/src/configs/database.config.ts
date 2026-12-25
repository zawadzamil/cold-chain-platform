import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { envConfig } from '../constants/env.constant';

export const databaseConfig: TypeOrmModuleOptions = {
  type: 'postgres',
  host: envConfig.DB_HOST,
  port: envConfig.DB_PORT,
  username: envConfig.DB_USERNAME,
  password: envConfig.DB_PASSWORD,
  database: envConfig.DB_NAME,
  synchronize: false,
  migrationsRun: true,
  installExtensions: false,
  migrations: [__dirname + '/../migrations/*.migration{.ts,.js}'],
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  extra: { max: envConfig.DB_POOL_MAX },
};
