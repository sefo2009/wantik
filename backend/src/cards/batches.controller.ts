import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import { BatchesService } from './batches.service';
import type { BatchView } from './batches.service';
import { CreateBatchDto, RefreshDto, RemoveQuery } from './dto/batches.dto';

@Controller('cards/batches')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin')
export class BatchesController {
  constructor(private readonly batches: BatchesService) {}

  private who = (req: AuthedRequest): [string | null, string | null] => [req.user?.id ?? null, req.ip ?? null];

  @Get()
  list(): Promise<BatchView[]> {
    return this.batches.list();
  }

  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  create(@Body() dto: CreateBatchDto, @Req() req: AuthedRequest) {
    return this.batches.create(dto, ...this.who(req));
  }

  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  refresh(@Body() dto: RefreshDto, @Req() req: AuthedRequest) {
    return this.batches.refresh(dto.batchId, ...this.who(req));
  }

  @Post(':id/push')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  push(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.batches.push(id, ...this.who(req));
  }

  @Get(':id/export')
  async exportCsv(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response): Promise<void> {
    const f = await this.batches.exportCsv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.end(f.csv);
  }

  @Delete(':id')
  @HttpCode(200)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: RemoveQuery,
    @Req() req: AuthedRequest,
  ): Promise<{ ok: true }> {
    await this.batches.remove(id, q.router === '1', ...this.who(req));
    return { ok: true };
  }
}