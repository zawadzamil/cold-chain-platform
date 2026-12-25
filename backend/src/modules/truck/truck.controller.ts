import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { API_PREFIX } from '../../constants/project.constant';
import { TruckService } from './truck.service';

@ApiTags('Fleet')
@Controller(API_PREFIX)
export class TruckController {
  constructor(private readonly truckService: TruckService) {}

  @ApiOperation({ summary: 'List trucks with booked and total space per zone' })
  @Get('trucks')
  async findFleet() {
    return await this.truckService.findFleet();
  }

  @ApiOperation({ summary: 'Usable space and open problems across the fleet' })
  @Get('overview')
  async getOverview() {
    return await this.truckService.getOverview();
  }

  @ApiOperation({ summary: 'List hubs' })
  @Get('hubs')
  async findHubs() {
    return await this.truckService.findHubs();
  }
}
