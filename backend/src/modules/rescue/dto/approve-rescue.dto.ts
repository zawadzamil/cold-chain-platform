import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class ApproveRescueDto {
  @IsUUID(undefined, { message: 'Plan id must be a valid UUID' })
  planId: string;

  /** The case version the manager was looking at */
  @IsInt({ message: 'Version must be a whole number' })
  version: number;

  /** @example 'Nadia' */
  @Transform(trim)
  @IsString({ message: 'Actor must be text' })
  @IsNotEmpty({ message: 'Actor must not be empty' })
  @MaxLength(100, { message: 'Actor must not exceed 100 characters' })
  actor: string;

  /** Required when choosing any plan other than rank 1 */
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Reason must be text' })
  @MaxLength(500, { message: 'Reason must not exceed 500 characters' })
  reason?: string;
}
