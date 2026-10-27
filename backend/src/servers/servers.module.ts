import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from '../audit/audit.service';
import { CheckerService } from '../devices/checker.service';
import { RouterosService } from './routeros.service';
import { ServerOpsController } from './server-ops.controller';
import { ServerOpsService } from './server-ops.service';
import { ServersController } from './servers.controller';
import { ServersService } from './servers.service';

@Module({
  imports: [AuthModule],
  controllers: [ServersController, ServerOpsController],
  providers: [ServersService, ServerOpsService, RouterosService, CheckerService, AuditService],
})
export class ServersModule {}