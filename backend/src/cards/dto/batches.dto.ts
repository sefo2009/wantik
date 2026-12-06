import { IsIn, IsInt, IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class CreateBatchDto {
  @IsUUID() serverId!: string;
  @IsOptional() @IsUUID() areaId?: string;
  @IsUUID() packageId!: string;
  @IsOptional() @IsUUID() designId?: string;
  @IsIn(['userpass', 'useronly']) cardType!: string;
  @IsIn([8, 10, 12, 14, 16]) usernameDigits!: number;
  @IsOptional() @IsInt() @Min(4) @Max(8) passwordDigits?: number;
  @IsInt() @Min(1) @Max(1000) count!: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1000000) price?: number;
}

export class RefreshDto {
  @IsOptional() @IsUUID() batchId?: string;
}

export class RemoveQuery {
  @IsOptional() @IsIn(['1']) router?: string;
}