import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { BackupsQuery, ScheduleDto } from './dto/backups.dto';
import { BackupsService } from './backups.service';
import type { BackupItem, BackupServer } from './backups.service';

@Controller('backups')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class BackupsController {
  constructor(private readonly backups: BackupsService) {}

  private who = (req: AuthedRequest): [string | null, string | null] => [req.user?.id ?? null, req.ip ?? null];

  @Get('servers')
  @SkipThrottle()
  servers(): Promise<BackupServer[]> {
    return this.backups.servers();
  }

  @Put('servers/:id')
  schedule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ScheduleDto, @Req() req: AuthedRequest) {
    return this.backups.setSchedule(id, dto.enabled, dto.intervalHours, ...this.who(req));
  }

  @Post('servers/:id/run')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  run(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.backups.run(id, 'manual', ...this.who(req));
  }

  @Get()
  @SkipThrottle()
  list(@Query() q: BackupsQuery): Promise<BackupItem[]> {
    return this.backups.list(q.serverId, q.pageSize ?? 200);
  }

  @Get(':id/download')
  async download(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response): Promise<void> {
    const f = await this.backups.file(id);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(f.data.length));
    res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.end(f.data);
  }

  @Delete(':id')
  @HttpCode(200)
  async remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest): Promise<{ ok: true }> {
    await this.backups.remove(id, ...this.who(req));
    return { ok: true };
  }
}