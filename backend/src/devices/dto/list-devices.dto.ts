import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const SORT_KEYS = ['name', 'ip', 'status', 'protocol', 'server', 'area', 'lastCheck', 'group', 'notify'] as const;
export const STATUS_FILTERS = ['online', 'offline', 'unchecked', 'draft'] as const;

export class DevicesQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsUUID() areaId?: string;
  @IsOptional() @IsUUID() serverId?: string;
  @IsOptional() @IsIn(STATUS_FILTERS) status?: string;
  @IsOptional() @IsIn(SORT_KEYS) sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) dir?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) pageSize?: number;
}

export class CheckDto {
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsUUID('all', { each: true }) ids?: string[];
  @IsOptional() @IsUUID() afterId?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100) batch?: number;
}

export class DeleteManyDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsUUID('all', { each: true }) ids!: string[];
}

export class ImportRowDto {
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(200) identifier?: string;
  @IsOptional() @IsString() @MaxLength(200) ipAddress?: string;
  @IsOptional() @IsString() @MaxLength(200) area?: string;
  @IsOptional() @IsString() @MaxLength(200) server?: string;
  @IsOptional() @IsString() @MaxLength(200) deviceType?: string;
  @IsOptional() @IsString() @MaxLength(200) latitude?: string;
  @IsOptional() @IsString() @MaxLength(200) longitude?: string;
  @IsOptional() @IsString() @MaxLength(200) protocol?: string;
  @IsOptional() @IsString() @MaxLength(200) port?: string;
  @IsOptional() @IsString() @MaxLength(200) checkMethod?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class ImportDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => ImportRowDto)
  rows!: ImportRowDto[];
}