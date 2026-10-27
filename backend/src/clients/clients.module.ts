import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RouterosService } from '../servers/routeros.service';
import { ClientsController } from './clients.controller';
import { ClientsService } from './clients.service';

@Module({
  imports: [AuthModule],
  controllers: [ClientsController],
  providers: [ClientsService, RouterosService],
})
export class ClientsModule {}