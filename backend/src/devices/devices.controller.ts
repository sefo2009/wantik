import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import type { SessionUser } from '../auth/auth.service';
import {
  CreateDeviceDto,
  CreateDraftDto,
  ListDevicesQuery,
  UpdateDeviceDto,
  UpdateLocationDto,
} from './dto/devices.dto';
import { DevicesService } from './devices.service';
import type { AdminDeviceView, DevicePage, DeviceView, FieldDeviceView } from './devices.service';

function actor(req: AuthedRequest): SessionUser {
  if (!req.user) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required.' });
  return req.user;
}

@Controller('devices')
@UseGuards(SessionGuard, RolesGuard)
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  list(@Query() q: ListDevicesQuery, @Req() req: AuthedRequest): Promise<DevicePage> {
    return this.devices.list(actor(req), q);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest): Promise<DeviceView> {
    return this.devices.get(actor(req), id);
  }

  @Post()
  @Roles('admin')
  create(@Body() dto: CreateDeviceDto, @Req() req: AuthedRequest): Promise<AdminDeviceView> {
    return this.devices.create(dto, actor(req), req.ip ?? null);
  }

  @Post('draft')
  @Roles('technician')
  createDraft(@Body() dto: CreateDraftDto, @Req() req: AuthedRequest): Promise<FieldDeviceView> {
    return this.devices.createDraft(dto, actor(req), req.ip ?? null);
  }

  @Patch(':id')
  @Roles('admin')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeviceDto,
    @Req() req: AuthedRequest,
  ): Promise<AdminDeviceView> {
    return this.devices.update(id, dto, actor(req), req.ip ?? null);
  }

  @Patch(':id/location')
  @Roles('admin', 'technician')
  updateLocation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLocationDto,
    @Req() req: AuthedRequest,
  ): Promise<FieldDeviceView> {
    return this.devices.updateLocation(actor(req), id, dto, req.ip ?? null);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(200)
  async remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest): Promise<{ ok: true }> {
    await this.devices.remove(id, actor(req), req.ip ?? null);
    return { ok: true };
  }
}