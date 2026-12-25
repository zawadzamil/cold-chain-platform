import { IsEnum, IsOptional } from 'class-validator';
import { PageRequest } from '../../../common/dto/page-request.dto';
import { IncidentStatus } from '../../../enums/incident-status.enum';

export class IncidentQueryDto extends PageRequest {
  @IsOptional()
  @IsEnum(IncidentStatus, { message: 'Status must be one of: OPEN, RESOLVED' })
  status?: IncidentStatus;
}
