import { IsOptional, IsString } from 'class-validator';
import { PageRequest } from '../../../common/dto/page-request.dto';

export class AuditQueryDto extends PageRequest {
  @IsOptional()
  @IsString({ message: 'entityId must be text' })
  entityId?: string;
}
