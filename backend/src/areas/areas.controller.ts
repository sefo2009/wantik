import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { AreasService } from './areas.service';
import type { AreaView } from './areas.service';
import { CreateAreaDto, ResetPasswordDto, SetActiveDto } from './dto/areas.dto';

@Controller('areas')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  @Get()
  list(): Promise<AreaView[]> {
    return this.areas.list();
  }

  @Post()
  create(@Body() dto: CreateAreaDto, @Req() req: AuthedRequest): Promise<AreaView> {
    return this.areas.create(dto, req.user?.id ?? null, req.ip ?? null);
  }

  @Post(':id/password')
  @HttpCode(200)
  async resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResetPasswordDto,
    @Req() req: AuthedRequest,
  ): Promise<{ ok: true }> {
    await this.areas.resetPassword(id, dto.password, req.user?.id ?? null, req.ip ?? null);
    return { ok: true };
  }

  @Post(':id/active')
  @HttpCode(200)
  async setActive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetActiveDto,
    @Req() req: AuthedRequest,
  ): Promise<{ ok: true }> {
    await this.areas.setActive(id, dto.active, req.user?.id ?? null, req.ip ?? null);
    return { ok: true };
  }
}