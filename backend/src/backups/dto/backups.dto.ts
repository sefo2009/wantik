import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export const INTERVALS = [2, 4, 6, 12, 24] as const;

export class ScheduleDto {
  @IsBoolean() enabled!: boolean;
  @IsIn(INTERVALS) intervalHours!: number;
}

export class BackupsQuery {
  @IsOptional() @IsUUID() serverId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) pageSize?: number;
}