import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { AlertType } from '../../../enums/alert-type.enum';
import { TemperatureZone } from '../../../enums/temperature-zone.enum';

export class CreateAlertDto {
  /**
   * The sender's event id. Repeats are recognised and ignored.
   * @example 'iot-88213'
   */
  @IsString({ message: 'Event id must be text' })
  @IsNotEmpty({ message: 'Event id must not be empty' })
  @MaxLength(200, { message: 'Event id must not exceed 200 characters' })
  eventId: string;

  /** @example 'TRK-201' */
  @IsString({ message: 'Truck code must be text' })
  truckCode: string;

  @IsEnum(AlertType, { message: 'Type must be one of: TEMPERATURE, BREAKDOWN, TRAFFIC_DELAY' })
  type: AlertType;

  /** Required for TEMPERATURE */
  @ValidateIf(({ type }: CreateAlertDto) => type === AlertType.TEMPERATURE)
  @IsEnum(TemperatureZone, { message: 'A temperature alert needs a zone: FROZEN or CHILLED' })
  zone?: TemperatureZone;

  /** Required for TEMPERATURE */
  @ValidateIf(({ type }: CreateAlertDto) => type === AlertType.TEMPERATURE)
  @IsNumber({}, { message: 'A temperature alert needs temperatureC' })
  temperatureC?: number;

  /** Required for TRAFFIC_DELAY: total minutes behind schedule, not minutes since the last alert */
  @ValidateIf(({ type }: CreateAlertDto) => type === AlertType.TRAFFIC_DELAY)
  @IsInt({ message: 'A traffic delay needs delayMinutes as a whole number' })
  @Min(0, { message: 'delayMinutes must not be negative' })
  @Max(10_080, { message: 'delayMinutes must not exceed one week' })
  delayMinutes?: number;

  /** When the sender saw the event, in epoch milliseconds */
  @IsInt({ message: 'recordedAt must be in epoch milliseconds' })
  @Min(1_000_000_000_000, { message: 'recordedAt must be in epoch milliseconds, not seconds' })
  recordedAt: number;
}
