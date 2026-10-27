import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from '../audit/audit.service';
import { BulkController } from './bulk.controller';
import { BulkService } from './bulk.service';
import { CheckerService } from './checker.service';
import { DevicesController } from './devices.controller';
import { DevicesQueryService } from './devices.query';
import { DevicesService } from './devices.service';
import { MonitorController } from './monitor.controller';
import { MonitorService } from './monitor.service';

@Module({
  imports: [AuthModule],
  controllers: [DevicesController, MonitorController, BulkController],
  providers: [DevicesService, DevicesQueryService, MonitorService, CheckerService, BulkService, AuditService],
})
export class DevicesModule {}