import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { API_PREFIX } from '../../constants/project.constant';
import { AlertStormDto, DispatcherConflictDto, RetryStormDto, SurgeDto } from './dto/run-simulation.dto';
import { SimulationService } from './simulation.service';

@ApiTags('Simulator')
@Controller(`${API_PREFIX}/simulations`)
export class SimulationController {
  constructor(private readonly simulationService: SimulationService) {}

  @ApiOperation({ summary: 'Reset data, then have many partners book the last slots at once' })
  @HttpCode(HttpStatus.OK)
  @Post('surge')
  async surge(@Body() { requests }: SurgeDto) {
    return await this.simulationService.surge(requests);
  }

  @ApiOperation({ summary: 'Reset data, then send one booking many times at once' })
  @HttpCode(HttpStatus.OK)
  @Post('retry-storm')
  async retryStorm(@Body() { copies }: RetryStormDto) {
    return await this.simulationService.retryStorm(copies);
  }

  @ApiOperation({ summary: 'Reset data, then flood one truck with breakdown alerts' })
  @HttpCode(HttpStatus.OK)
  @Post('alert-storm')
  async alertStorm(@Body() { alerts }: AlertStormDto) {
    return await this.simulationService.alertStorm(alerts);
  }

  @ApiOperation({ summary: 'Reset data, then have many managers approve competing plans at once' })
  @HttpCode(HttpStatus.OK)
  @Post('dispatcher-conflict')
  async dispatcherConflict(@Body() { managers }: DispatcherConflictDto) {
    return await this.simulationService.dispatcherConflict(managers);
  }

  @ApiOperation({ summary: 'Replace all data with fresh demo data' })
  @HttpCode(HttpStatus.OK)
  @Post('reset')
  async reset() {
    await this.simulationService.reset();
    return { status: 'ok' };
  }
}
