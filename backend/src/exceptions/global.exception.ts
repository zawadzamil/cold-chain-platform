import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { isPostgresError, PG_BAD_CHARACTER, PG_DEADLOCK, PG_LOCK_TIMEOUT } from '../common/utils/postgres-error.util';
import { ApiErrorResponse } from '../payloads/api-error.response';

@Catch()
export class CustomGlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(CustomGlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();
    const { status, errors } = this.describe(exception);

    if (status >= 500) this.logger.error(`${request.method} ${request.url}`, exception instanceof Error ? exception.stack : String(exception));
    response.status(status).json(new ApiErrorResponse(status, errors[0], errors, request.url));
  }

  private describe(exception: unknown): { status: number; errors: string[] } {
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      const message = typeof body === 'string' ? body : (body as { message?: string | string[] }).message;
      return { status: exception.getStatus(), errors: [message ?? exception.message].flat() };
    }
    if (isPostgresError(exception, PG_LOCK_TIMEOUT) || isPostgresError(exception, PG_DEADLOCK)) {
      return { status: HttpStatus.SERVICE_UNAVAILABLE, errors: ['The system is busy. Nothing was changed, so it is safe to retry.'] };
    }
    if (PG_BAD_CHARACTER.some((code) => isPostgresError(exception, code))) {
      return { status: HttpStatus.BAD_REQUEST, errors: ['The request contains a character that cannot be stored'] };
    }
    // Express reports an oversized body with its own error type.
    if ((exception as { type?: string } | null)?.type === 'entity.too.large') {
      return { status: HttpStatus.PAYLOAD_TOO_LARGE, errors: ['The request body is too large'] };
    }
    return { status: HttpStatus.INTERNAL_SERVER_ERROR, errors: ['Internal server error'] };
  }
}
