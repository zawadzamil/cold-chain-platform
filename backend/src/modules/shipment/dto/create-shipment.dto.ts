import { IsEnum, IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';
import { CargoType } from '../../../enums/cargo-type.enum';
import { TemperatureZone } from '../../../enums/temperature-zone.enum';

export class CreateShipmentDto {
  /**
   * The partner's own shipment number. Unique, so a retry with a new key still cannot book twice.
   * @example 'ERP-20451'
   */
  @IsString({ message: 'Reference must be text' })
  @IsNotEmpty({ message: 'Reference must not be empty' })
  @MaxLength(100, { message: 'Reference must not exceed 100 characters' })
  reference: string;

  /** @example 'Bay Fresh Exports' */
  @IsString({ message: 'Customer name must be text' })
  @IsNotEmpty({ message: 'Customer name must not be empty' })
  @MaxLength(200, { message: 'Customer name must not exceed 200 characters' })
  customerName: string;

  @IsEnum(CargoType, { message: 'Cargo type must be one of: PHARMA, SEAFOOD, FOOD' })
  cargoType: CargoType;

  @IsEnum(TemperatureZone, { message: 'Zone must be one of: FROZEN, CHILLED' })
  zone: TemperatureZone;

  /** @example 4 */
  @IsInt({ message: 'Pallets must be a whole number' })
  @Min(1, { message: 'Pallets must be at least 1' })
  @Max(500, { message: 'Pallets must not exceed 500' })
  pallets: number;

  /** @example 'DHK' */
  @IsString({ message: 'Origin hub code must be text' })
  originHubCode: string;

  /** @example 'SYL' */
  @IsString({ message: 'Destination hub code must be text' })
  destinationHubCode: string;

  /** When the cargo spoils, in epoch milliseconds */
  @IsInt({ message: 'Spoilage time must be in epoch milliseconds' })
  @Max(Number.MAX_SAFE_INTEGER, { message: 'Spoilage time is out of range' })
  spoilageAt: number;
}
