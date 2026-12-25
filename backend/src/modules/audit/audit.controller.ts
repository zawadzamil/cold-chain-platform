import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { API_PREFIX } from '../../constants/project.constant';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto/audit-query.dto';

@ApiTags('Audit')
@Controller(`${API_PREFIX}/audit-logs`)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @ApiOperation({ summary: 'List accepted and refused decisions, newest first' })
  @Get()
  async findAll(@Query() query: AuditQueryDto) {
    return await this.auditService.findAll(query);
  }
}
