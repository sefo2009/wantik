import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import { EventsQuery } from './dto/monitor.dto';
import { MonitorService } from './monitor.service';

@Controller('monitoring')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class MonitorController {
  constructor(private readonly monitor: MonitorService) {}

  @Get('log')
  log(@Query() q: EventsQuery) {
    return this.monitor.listEvents(q);
  }
}