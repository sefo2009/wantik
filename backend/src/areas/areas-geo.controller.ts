import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Put, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { IsInt, IsNumber, Max, Min } from 'class-validator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { AreasGeoService } from './areas-geo.service';
import type { AreaGeo } from './areas-geo.service';

class ViewDto {
  @IsNumber({ maxDecimalPlaces: 6 }) @Min(-90) @Max(90) lat!: number;
  @IsNumber({ maxDecimalPlaces: 6 }) @Min(-180) @Max(180) lng!: number;
  @IsInt() @Min(3) @Max(19) zoom!: number;
}

@Controller('areas')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin', 'technician')
export class AreasGeoController {
  constructor(private readonly geo: AreasGeoService) {}

  @Get('geo')
  @SkipThrottle()
  list(@Req() req: AuthedRequest): Promise<AreaGeo[]> {
    if (!req.user) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required.' });
    return this.geo.list(req.user);
  }

  @Put('geo/:id')
  @Roles('admin')
  @HttpCode(200)
  save(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ViewDto, @Req() req: AuthedRequest) {
    return this.geo.save(id, dto.lat, dto.lng, dto.zoom, req.user?.id ?? null, req.ip ?? null);
  }
}