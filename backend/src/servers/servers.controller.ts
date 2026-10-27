import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { CreateServerDto, UpdateServerDto } from './dto/servers.dto';
import type { RouterProbe } from './routeros.service';
import { ServersService } from './servers.service';
import type { ServerView } from './servers.service';

@Controller('servers')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class ServersController {
  constructor(private readonly servers: ServersService) {}

  @Get()
  list(): Promise<ServerView[]> {
    return this.servers.list();
  }

  @Post()
  create(@Body() dto: CreateServerDto, @Req() req: AuthedRequest): Promise<ServerView> {
    return this.servers.create(dto, req.user?.id ?? null, req.ip ?? null);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServerDto,
    @Req() req: AuthedRequest,
  ): Promise<ServerView> {
    return this.servers.update(id, dto, req.user?.id ?? null, req.ip ?? null);
  }

  @Post(':id/test')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  test(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest): Promise<RouterProbe> {
    return this.servers.testConnection(id, req.user?.id ?? null, req.ip ?? null);
  }

  @Delete(':id')
  @HttpCode(200)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthedRequest,
  ): Promise<{ ok: true }> {
    await this.servers.remove(id, req.user?.id ?? null, req.ip ?? null);
    return { ok: true };
  }
}