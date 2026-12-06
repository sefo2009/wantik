import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import { HealthService } from './health.service';
import type { HealthItem } from './health.service';

@Controller('health')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  general(): Promise<HealthItem[]> {
    return this.health.general();
  }

  @Post('servers/:id')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  server(@Param('id', ParseUUIDPipe) id: string): Promise<HealthItem[]> {
    return this.health.server(id);
  }
}