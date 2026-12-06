import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { AreasModule } from './areas/areas.module';
import { ServersModule } from './servers/servers.module';
import { DevicesModule } from './devices/devices.module';
import { GroupsModule } from './groups/groups.module';
import { ClientsModule } from './clients/clients.module';
import { SupportModule } from './support/support.module';
import { DishesModule } from './dishes/dishes.module';
import { NotificationsModule } from './notifications/notifications.module';
import { TelegramModule } from './telegram/telegram.module';
import { BackupsModule } from './backups/backups.module';
import { HealthModule } from './health/health.module';
import { CardsModule } from './cards/cards.module';
import { CryptoModule } from './crypto/crypto.module';
import { FieldModule } from './field/field.module';
@Module({
  imports: [FieldModule,
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.getOrThrow<string>('DB_HOST'),
        port: Number(config.getOrThrow<string>('DB_PORT')),
        username: config.getOrThrow<string>('DB_USER'),
        password: config.getOrThrow<string>('DB_PASSWORD'),
        database: config.getOrThrow<string>('DB_NAME'),
        autoLoadEntities: true,
        synchronize: false,
      }),
    }),
    CryptoModule,
    AuthModule,
    AreasModule,
    ServersModule,
    DevicesModule,
    GroupsModule,
    ClientsModule,
    SupportModule,
    DishesModule,
        NotificationsModule,
            TelegramModule,
                BackupsModule,
                    HealthModule,
    CardsModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}