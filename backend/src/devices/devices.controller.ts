import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import type { SessionUser } from '../auth/auth.service';
import {
  CreateDeviceDto,
  CreateDraftDto,
  UpdateDeviceDto,
  UpdateLocationDto,
} from './dto/devices.dto';
import { CheckDto, DeleteManyDto, DevicesQuery, ImportDto } from './dto/list-devices.dto';
import { NotifyDto } from './dto/monitor.dto';
import { DevicesService } from './devices.service';
import type { AdminDeviceView, DeviceView, FieldDeviceView } from './devices.service';
import { DevicesQueryService } from './devices.query';
import type { RowsPage } from './devices.query';
import { MonitorService } from './monitor.service';
import type { Outcome } from './monitor.service';

function actor(req: AuthedRequest): SessionUser {
  if (!req.user) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required.' });
  return req.user;
}

@Controller('devices')
@UseGuards(SessionGuard, RolesGuard)
export class DevicesController {
  constructor(
    private readonly devices: DevicesService,
    private readonly query: DevicesQueryService,
    private readonly monitor: MonitorService,
  ) {}

  @Get()
  list(@Query() q: DevicesQuery, @Req() req: AuthedRequest): Promise<RowsPage> {
    return this.query.list(actor(req), q);
  }

  // Fixed paths must be declared before ':id' routes.
  @Get('export')
  @Roles('admin')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="wantik-devices.csv"')
  exportCsv(): Promise<string> {
    return this.query.exportCsv();
  }

  @Post('check')
  @Roles('admin')
  @HttpCode(200)
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  check(@Body() dto: CheckDto, @Req() req: AuthedRequest) {
    return this.monitor.checkNow(dto, actor(req), req.ip ?? null);
  }

  @Post('notify')
  @Roles('admin')
  @HttpCode(200)
  notify(@Body() dto: NotifyDto, @Req() req: AuthedRequest): Promise<{ updated: number }> {
    return this.query.setNotify(dto.ids, dto.enabled, actor(req), req.ip ?? null);
  }

  @Post('import')
  @Roles('admin')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  importDevices(@Body() dto: ImportDto, @Req() req: AuthedRequest): Promise<{ created: number }> {
    return this.query.importRows(dto.rows, actor(req), req.ip ?? null);
  }

  @Post('delete-many')
  @Roles('admin')
  @HttpCode(200)
  deleteMany(@Body() dto: DeleteManyDto, @Req() req: AuthedRequest): Promise<{ deleted: number }> {
    return this.query.removeMany(dto.ids, actor(req), req.ip ?? null);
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