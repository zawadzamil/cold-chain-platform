import { IsInt, Max, Min } from 'class-validator';

export class SurgeDto {
  /** Partners booking at the same moment */
  @IsInt({ message: 'Requests must be a whole number' })
  @Min(1, { message: 'Requests must be at least 1' })
  @Max(500, { message: 'Requests must not exceed 500' })
  requests: number = 200;
}

export class RetryStormDto {
  /** Times the same booking is sent */
  @IsInt({ message: 'Copies must be a whole number' })
  @Min(1, { message: 'Copies must be at least 1' })
  @Max(200, { message: 'Copies must not exceed 200' })
  copies: number = 100;
}

export class AlertStormDto {
  /** Alerts sent for one truck. Each alert is sent twice */
  @IsInt({ message: 'Alerts must be a whole number' })
  @Min(1, { message: 'Alerts must be at least 1' })
  @Max(500, { message: 'Alerts must not exceed 500' })
  alerts: number = 100;
}

export class DispatcherConflictDto {
  /** Managers approving competing plans at the same moment */
  @IsInt({ message: 'Managers must be a whole number' })
  @Min(2, { message: 'Managers must be at least 2' })
  @Max(50, { message: 'Managers must not exceed 50' })
  managers: number = 20;
}
