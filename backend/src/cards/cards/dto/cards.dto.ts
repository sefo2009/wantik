import {
  IsBoolean,
  IsInt,
  IsIP,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PackageDto {
  @IsString() @MinLength(2) @MaxLength(60) name!: string;
  @IsString() @Matches(/^[A-Za-z0-9_-]{2,30}$/) profileName!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1000000) price!: number;
  @IsOptional() @IsInt() @Min(1) @Max(10000) downloadMbps?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(10000) uploadMbps?: number | null;
  @IsInt() @Min(1) @Max(100) sharedUsers!: number;
  @IsOptional() @IsInt() @Min(1) @Max(10000000) quotaMb?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(87600) uptimeHours?: number | null;
  @IsBoolean() macCookie!: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(365) macCookieDays?: number | null;
  @IsOptional() @IsString() @MaxLength(500) notes?: string | null;
}

export class SyncDto {
  @IsUUID() serverId!: string;
}

export class WriteInstallDto {
  @IsIP('4') systemIp!: string;
}

export class DesignDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsNumber({ maxDecimalPlaces: 1 }) @Min(30) @Max(300) widthMm!: number;
  @IsNumber({ maxDecimalPlaces: 1 }) @Min(20) @Max(300) heightMm!: number;
  @Matches(/^#[0-9a-fA-F]{6}$/) bgColor!: string;
  @IsOptional() @IsObject() layout?: Record<string, unknown>;
}