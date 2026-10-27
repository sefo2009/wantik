import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { InstallDto, NotifyServerDto } from './dto/server-ops.dto';
import { ServerOpsService } from './server-ops.service';
import type { CheckSummary, InstallResult, ServerOverview } from './server-ops.service';

@Controller('servers')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class ServerOpsController {
  constructor(private readonly ops: ServerOpsService) {}

  @Get('overview')
  overview(): Promise<ServerOverview[]> {
    return this.ops.overview();
  }

  @Post('check')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  check(@Req() req: AuthedRequest): Promise<CheckSummary> {
    return this.ops.checkAll(req.user?.id ?? null, req.ip ?? null);
  }

  @Post(':id/notify')
  @HttpCode(200)
  notify(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NotifyServerDto,
    @Req() req: AuthedRequest,
  ): Promise<{ ok: true }> {
    return this.ops.setNotify(id, dto.enabled, req.user?.id ?? null, req.ip ?? null);
  }

  @Post(':id/install')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  install(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstallDto,
    @Req() req: AuthedRequest,
  ): Promise<InstallResult> {
    return this.ops.installCode(id, dto.systemIp, req.user?.id ?? null, req.ip ?? null);
  }
}