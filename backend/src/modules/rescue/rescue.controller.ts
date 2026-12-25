import { Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { API_PREFIX } from '../../constants/project.constant';
import { RescueCaseService } from './rescue-case.service';

@ApiTags('Rescue')
@Controller(`${API_PREFIX}/rescue-cases`)
export class RescueController {
  constructor(private readonly rescueCaseService: RescueCaseService) {}

  @ApiOperation({ summary: 'Search for rescue trucks again' })
  @HttpCode(HttpStatus.OK)
  @Post(':id/replan')
  async replan(@Param('id', ParseUUIDPipe) id: string) {
    return await this.rescueCaseService.replanOnRequest(id);
  }
}
