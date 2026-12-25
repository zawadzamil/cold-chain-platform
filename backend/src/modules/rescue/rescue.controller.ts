import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { API_PREFIX } from '../../constants/project.constant';
import { ApproveRescueDto } from './dto/approve-rescue.dto';
import { RescueApprovalService } from './rescue-approval.service';
import { RescueCaseService } from './rescue-case.service';

@ApiTags('Rescue')
@Controller(`${API_PREFIX}/rescue-cases`)
export class RescueController {
  constructor(
    private readonly rescueCaseService: RescueCaseService,
    private readonly rescueApprovalService: RescueApprovalService,
  ) {}

  @ApiOperation({ summary: 'Approve a plan and move the cargo. Only the first valid approval counts' })
  @ApiResponse({ status: 409, description: 'Already approved, or the plan is out of date. Nothing was moved' })
  @HttpCode(HttpStatus.OK)
  @Post(':id/approve')
  async approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ApproveRescueDto) {
    return await this.rescueApprovalService.approve(id, dto);
  }

  @ApiOperation({ summary: 'Search for rescue trucks again' })
  @HttpCode(HttpStatus.OK)
  @Post(':id/replan')
  async replan(@Param('id', ParseUUIDPipe) id: string) {
    return await this.rescueCaseService.replanOnRequest(id);
  }
}
