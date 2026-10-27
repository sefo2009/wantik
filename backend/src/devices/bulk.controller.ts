import { Body, Controller, HttpCode, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { BulkService } from './bulk.service';
import type { BulkResult } from './bulk.service';
import { BulkDevicesDto } from '../dto/bulk.dto';

@Controller('devices')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class BulkController {
  constructor(private readonly bulk: BulkService) {}

  @Post('bulk')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  create(@Body() dto: BulkDevicesDto, @Req() req: AuthedRequest): Promise<BulkResult> {
    if (!req.user) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required.' });
    return this.bulk.create(dto, req.user, req.ip ?? null);
  }
}