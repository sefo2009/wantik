import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from '../audit/audit.service';
import { TelegramModule } from '../telegram/telegram.module';
import { BackupsController } from './backups.controller';
import { BackupsService } from './backups.service';

@Module({
  imports: [AuthModule, TelegramModule],
  controllers: [BackupsController],
  providers: [BackupsService, AuditService],
})
export class BackupsModule {}