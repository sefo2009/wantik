import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Patch,
  Post,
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
import { CardServersService } from './card-servers.service';
import type { CardServer } from './card-servers.service';
import { DesignDto, PackageDto, SyncDto, WriteInstallDto } from './dto/cards.dto';
import { BG_MAX, DesignsService } from './designs.service';
import type { DesignView } from './designs.service';
import { PackagesService } from './packages.service';
import type { PackageView } from './packages.service';

// The upload is the raw file in the request body, read here with a hard size limit.
async function readBody(req: AuthedRequest, max: number): Promise<Buffer> {
  const tooLarge = () => new PayloadTooLargeException({ code: 'TOO_LARGE', message: 'File is too large.' });
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > max) throw tooLarge();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > max) throw tooLarge();
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

@Controller('cards')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class CardsController {
  constructor(
    private readonly servers: CardServersService,
    private readonly packages: PackagesService,
    private readonly designs: DesignsService,
  ) {}

  private who = (req: AuthedRequest): [string | null, string | null] => [req.user?.id ?? null, req.ip ?? null];

  @Get('servers')
  listServers(): Promise<CardServer[]> {
    return this.servers.list();
  }

  @Post('servers/:id/install')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  install(@Param('id', ParseUUIDPipe) id: string, @Body() dto: WriteInstallDto, @Req() req: AuthedRequest) {
    return this.servers.installCode(id, dto.systemIp, ...this.who(req));
  }

  @Post('servers/:id/test')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  test(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.servers.test(id, ...this.who(req));
  }

  @Get('packages')
  listPackages(): Promise<PackageView[]> {
    return this.packages.list();
  }

  @Post('packages')
  createPackage(@Body() dto: PackageDto, @Req() req: AuthedRequest): Promise<PackageView> {
    return this.packages.create(dto, ...this.who(req));
  }

  @Patch('packages/:id')
  updatePackage(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PackageDto, @Req() req: AuthedRequest) {
    return this.packages.update(id, dto, ...this.who(req));
  }

  @Delete('packages/:id')
  @HttpCode(200)
  async removePackage(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest): Promise<{ ok: true }> {
    await this.packages.remove(id, ...this.who(req));
    return { ok: true };
  }

  @Post('packages/:id/sync')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  syncPackage(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SyncDto, @Req() req: AuthedRequest) {
    return this.packages.sync(id, dto.serverId, ...this.who(req));
  }

  @Get('designs')
  listDesigns(): Promise<DesignView[]> {
    return this.designs.list();
  }

  @Post('designs')
  createDesign(@Body() dto: DesignDto, @Req() req: AuthedRequest): Promise<DesignView> {
    return this.designs.create(dto, ...this.who(req));
  }

  @Patch('designs/:id')
  updateDesign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DesignDto, @Req() req: AuthedRequest) {
    return this.designs.update(id, dto, ...this.who(req));
  }

  @Delete('designs/:id')
  @HttpCode(200)
  async removeDesign(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest): Promise<{ ok: true }> {
    await this.designs.remove(id, ...this.who(req));
    return { ok: true };
  }

  @Post('designs/:id/background')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async uploadBackground(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    const body = await readBody(req, BG_MAX);
    return this.designs.setBackground(id, body, ...this.who(req));
  }

  @Delete('designs/:id/background')
  @HttpCode(200)
  clearBackground(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.designs.clearBackground(id, ...this.who(req));
  }

  @Get('designs/:id/background')
  @SkipThrottle()
  async background(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response): Promise<void> {
    const b = await this.designs.background(id);
    res.setHeader('Content-Type', b.mime);
    res.setHeader('Content-Length', String(b.data.length));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    // The web app and the API run on different ports, so helmet's default would block the image.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.end(b.data);
  }
}