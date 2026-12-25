import { HttpStatus } from '@nestjs/common';
import { BaseException } from './base.exception';

export class ResourceConflictException extends BaseException {
  constructor(message: string) {
    super(message, HttpStatus.CONFLICT);
  }
}
