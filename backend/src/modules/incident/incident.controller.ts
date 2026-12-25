import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { API_PREFIX } from '../../constants/project.constant';
import { CreateAlertDto } from './dto/create-alert.dto';
import { IncidentQueryDto } from './dto/incident-query.dto';
import { IncidentService } from './incident.service';

@ApiTags('Incidents')
@Controller(API_PREFIX)
export class IncidentController {
  constructor(private readonly incidentService: IncidentService) {}

  @ApiOperation({ summary: 'Receive a truck alert. Safe to send more than once' })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post('alerts')
  async handleAlert(@Body() dto: CreateAlertDto) {
    return await this.incidentService.handleAlert(dto);
  }

  @ApiOperation({ summary: 'List incidents, newest first' })
  @Get('incidents')
  async findAll(@Query() query: IncidentQueryDto) {
    return await this.incidentService.findAll(query);
  }

  @ApiOperation({ summary: 'Get an incident with its rescue cases, plans and rejected trucks' })
  @Get('incidents/:id')
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return await this.incidentService.findOne(id);
  }
}
