import { Controller, Get, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { FieldService } from './field.service';
import type { FieldDevice, FieldSummary } from './field.service';

@Controller('field')
@UseGuards(SessionGuard, RolesGuard)
@Roles('technician')
@SkipThrottle()
export class FieldController {
  constructor(private readonly field: FieldService) {}

  @Get('summary')
  summary(@Req() req: AuthedRequest): Promise<FieldSummary> {
    if (!req.user) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required.' });
    return this.field.summary(req.user);
  }

  @Get('devices')
  devices(@Req() req: AuthedRequest): Promise<FieldDevice[]> {
    if (!req.user) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required.' });
    return this.field.devices(req.user);
  }
}