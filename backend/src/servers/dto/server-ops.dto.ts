import { IsBoolean, IsIP } from 'class-validator';

export class InstallDto {
  @IsIP('4') systemIp!: string;
}

export class NotifyServerDto {
  @IsBoolean() enabled!: boolean;
}