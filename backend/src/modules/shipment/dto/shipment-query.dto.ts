import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PageRequest } from '../../../common/dto/page-request.dto';
import { ShipmentStatus } from '../../../enums/shipment-status.enum';

export class ShipmentQueryDto extends PageRequest {
  @IsOptional()
  @IsEnum(ShipmentStatus, { message: 'Status must be one of: BOOKED, AT_RISK, RESCUED' })
  status?: ShipmentStatus;

  /** Matches part of the reference or customer name */
  @IsOptional()
  @IsString({ message: 'searchKey must be text' })
  searchKey?: string;
}
