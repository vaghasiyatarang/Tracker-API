import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import {
  Logger,
  ValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { AppModule } from './app.module.js';

const logger = new Logger('Bootstrap');

let appPromise: Promise<INestApplication> | undefined;

async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);

  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const allowedOrigins = (
    configService.get<string>('CORS_ORIGINS') ??
    'http://localhost:3001'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  await app.init();

  return app;
}

function getApp(): Promise<INestApplication> {
  if (!appPromise) {
    appPromise = createApp().catch((error) => {
      appPromise = undefined;
      throw error;
    });
  }

  return appPromise;
}

// Vercel serverless request handler
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const app = await getApp();

  const expressApp = app.getHttpAdapter().getInstance();

  expressApp(req, res);
}

// Local development and traditional server hosting
async function bootstrap() {
  const app = await getApp();

  const configService = app.get(ConfigService);

  app.enableShutdownHooks();

  const port = Number(
    configService.get('PORT') || 3000,
  );

  await app.listen(port, '0.0.0.0');

  logger.log(`Server running on port ${port}`);
}

if (process.env.VERCEL !== '1') {
  bootstrap().catch((error) => {
    logger.error('Application startup failed', error);
    process.exit(1);
  });
}