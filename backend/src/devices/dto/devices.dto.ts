import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsIP,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export const PROTOCOLS = ['http', 'https'] as const;
export const CHECK_METHODS = ['icmp', 'tcp', 'http'] as const;
export const API_MODES = ['none', 'api', 'api-ssl'] as const;

const Port = () => applyDecorators(IsInt(), Min(1), Max(65535));
const Lat = () => applyDecorators(IsNumber({ maxDecimalPlaces: 6 }), Min(-90), Max(90));
const Lng = () => applyDecorators(IsNumber({ maxDecimalPlaces: 6 }), Min(-180), Max(180));
// Optional but never null: skipped only when the property is absent.
const Present = () => ValidateIf((_o: unknown, v: unknown) => v !== undefined);

export class CreateDeviceDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @Matches(/^[A-Za-z0-9._-]{1,60}$/) identifier?: string;
  @IsIP('4') ipAddress!: string;
  @IsUUID() areaId!: string;
  @IsOptional() @IsUUID() serverId?: string;
  @IsOptional() @IsUUID() groupId?: string;
  @Lat() latitude!: number;
  @Lng() longitude!: number;
  @IsOptional() @IsString() @MaxLength(40) deviceType?: string;
  @IsOptional() @IsIn(PROTOCOLS) protocol?: string;
  @IsOptional() @Port() port?: number;
  @IsOptional() @IsIn(CHECK_METHODS) checkMethod?: string;
  @IsOptional() @IsInt() @Min(10) @Max(3600) checkIntervalSec?: number;
  @IsOptional() @IsInt() @Min(1) @Max(20) failureThreshold?: number;
  @IsOptional() @IsBoolean() monitoringEnabled?: boolean;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @Port() winboxPort?: number;
  @IsOptional() @IsIn(API_MODES) apiMode?: string;
  @IsOptional() @Port() apiPort?: number;
}

export class UpdateDeviceDto {
  @Present() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @Matches(/^[A-Za-z0-9._-]{1,60}$/) identifier?: string | null;
  @Present() @IsIP('4') ipAddress?: string;
  @Present() @IsUUID() areaId?: string;
  @IsOptional() @IsUUID() serverId?: string | null;
  @IsOptional() @IsUUID() groupId?: string | null;
  @Present() @Lat() latitude?: number;
  @Present() @Lng() longitude?: number;
  @IsOptional() @IsString() @MaxLength(40) deviceType?: string | null;
  @Present() @IsIn(PROTOCOLS) protocol?: string;
  @Present() @Port() port?: number;
  @Present() @IsIn(CHECK_METHODS) checkMethod?: string;
  @Present() @IsInt() @Min(10) @Max(3600) checkIntervalSec?: number;
  @Present() @IsInt() @Min(1) @Max(20) failureThreshold?: number;
  @Present() @IsBoolean() monitoringEnabled?: boolean;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string | null;
  @Present() @Port() winboxPort?: number;
  @Present() @IsIn(API_MODES) apiMode?: string;
  @IsOptional() @Port() apiPort?: number | null;
}

export class CreateDraftDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @Lat() latitude!: number;
  @Lng() longitude!: number;
  @IsOptional() @IsString() @MaxLength(40) deviceType?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class UpdateLocationDto {
  @Present() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @Present() @Lat() latitude?: number;
  @Present() @Lng() longitude?: number;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string | null;
}

export class ListDevicesQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsUUID() areaId?: string;
  @IsOptional() @IsUUID() serverId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}