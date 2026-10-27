import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import type { AuthedRequest } from '../auth/session.guard';
import type { SessionUser } from '../auth/auth.service';
import { AfterQuery, SendDto, UploadQuery } from './dto/support.dto';
import { IMAGE_MAX, SupportService } from './support.service';
import type { ChatMessage, ChatPage, Kind, ThreadItem } from './support.service';

function actor(req: AuthedRequest): SessionUser {
  if (!req.user) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required.' });
  return req.user;
}

// The upload is the raw file in the request body. It is read here with a hard size limit.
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

@Controller('support')
@UseGuards(SessionGuard, RolesGuard)
@Roles('admin', 'technician')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get('unread')
  @SkipThrottle()
  unread(@Req() req: AuthedRequest): Promise<{ unread: number }> {
    return this.support.unread(actor(req));
  }

  @Get('threads')
  @Roles('admin')
  @SkipThrottle()
  threads(): Promise<ThreadItem[]> {
    return this.support.threads();
  }

  @Get('areas/:areaId/messages')
  @SkipThrottle()
  messages(
    @Param('areaId', ParseUUIDPipe) areaId: string,
    @Query() q: AfterQuery,
    @Req() req: AuthedRequest,
  ): Promise<ChatPage> {
    return this.support.messages(actor(req), areaId, q.after);
  }

  @Post('areas/:areaId/messages')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  send(
    @Param('areaId', ParseUUIDPipe) areaId: string,
    @Body() dto: SendDto,
    @Req() req: AuthedRequest,
  ): Promise<ChatMessage> {
    return this.support.send(actor(req), areaId, dto);
  }

  @Post('areas/:areaId/attachments')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async upload(
    @Param('areaId', ParseUUIDPipe) areaId: string,
    @Query() q: UploadQuery,
    @Req() req: AuthedRequest,
  ): Promise<{ id: string; kind: Kind }> {
    const user = actor(req);
    await this.support.access(user, areaId);
    const body = await readBody(req, IMAGE_MAX);
    return this.support.saveAttachment(user, areaId, body, q.duration ?? null);
  }

  @Post('areas/:areaId/read')
  @HttpCode(200)
  @SkipThrottle()
  read(@Param('areaId', ParseUUIDPipe) areaId: string, @Req() req: AuthedRequest): Promise<{ ok: true }> {
    return this.support.markRead(actor(req), areaId);
  }

  @Get('attachments/:id')
  @SkipThrottle()
  async file(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest, @Res() res: Response): Promise<void> {
    const a = await this.support.attachment(actor(req), id);
    res.setHeader('Content-Type', a.mime);
    res.setHeader('Content-Length', String(a.data.length));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    // The web app and the API run on different ports, so helmet's default would block the image.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.end(a.data);
  }
}