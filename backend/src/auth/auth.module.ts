import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionsService } from './sessions.service';
import { SessionGuard } from './session.guard';
import { RolesGuard } from './roles.guard';

@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionsService, SessionGuard, RolesGuard],
  exports: [SessionsService, SessionGuard, RolesGuard],
})
export class AuthModule {}