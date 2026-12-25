import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Post, Query, Res } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { API_PREFIX } from '../../constants/project.constant';
import { InvalidRequestException } from '../../exceptions';
import { CreateShipmentDto } from './dto/create-shipment.dto';
import { ShipmentQueryDto } from './dto/shipment-query.dto';
import { ShipmentService } from './shipment.service';

const MAX_KEY_LENGTH = 200;

@ApiTags('Shipments')
@Controller(`${API_PREFIX}/shipments`)
export class ShipmentController {
  constructor(private readonly shipmentService: ShipmentService) {}

  @ApiOperation({ summary: 'List shipments with their current trucks' })
  @Get()
  async findAll(@Query() query: ShipmentQueryDto) {
    return await this.shipmentService.findAll(query);
  }

  @ApiOperation({ summary: 'Book every pallet of a shipment, or none' })
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'Repeat the same key when retrying' })
  @ApiResponse({ status: 201, description: 'Booked. A retry gets the same body with the header Idempotency-Replayed: true' })
  @ApiResponse({ status: 409, description: 'Not enough space, or the reference is already booked' })
  @ApiResponse({ status: 422, description: 'The key was already used for a different request' })
  @HttpCode(HttpStatus.CREATED)
  @Post()
  async book(@Headers('idempotency-key') key: string | undefined, @Body() dto: CreateShipmentDto, @Res({ passthrough: true }) response: Response) {
    if (!key?.trim() || key.length > MAX_KEY_LENGTH)
      throw new InvalidRequestException(`The Idempotency-Key header is required, up to ${MAX_KEY_LENGTH} characters`);
    const { replayed, body } = await this.shipmentService.book(key, dto);
    if (replayed) response.setHeader('Idempotency-Replayed', 'true');
    return body;
  }
}
