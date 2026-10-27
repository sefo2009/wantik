import { Controller, Get, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import { AreasOverviewService } from './areas-overview.service';
import type { AreaOverview } from './areas-overview.service';

@Controller('areas')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class AreasOverviewController {
  constructor(private readonly overview: AreasOverviewService) {}

  @Get('overview')
  list(): Promise<AreaOverview[]> {
    return this.overview.list();
  }
}