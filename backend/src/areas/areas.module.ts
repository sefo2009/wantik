import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from '../audit/audit.service';
import { AreasController } from './areas.controller';
import { AreasService } from './areas.service';

@Module({
  imports: [AuthModule],
  controllers: [AreasController],
  providers: [AreasService, AuditService],
})
export class AreasModule {}