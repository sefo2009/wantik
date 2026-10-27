import { IsIn, IsInt, IsIP, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class BulkDevicesDto {
  @IsUUID() areaId!: string;
  @IsOptional() @IsUUID() serverId?: string;
  @IsOptional() @IsUUID() groupId?: string;
  @IsIP('4') startIp!: string;
  @IsIP('4') endIp!: string;
  @IsString() @MinLength(1) @MaxLength(100) namePrefix!: string;
  @IsInt() @Min(0) @Max(999999) startNumber!: number;
  @IsNumber({ maxDecimalPlaces: 6 }) @Min(-90) @Max(90) latitude!: number;
  @IsNumber({ maxDecimalPlaces: 6 }) @Min(-180) @Max(180) longitude!: number;
  @IsOptional() @IsString() @MaxLength(40) deviceType?: string;
  @IsOptional() @IsIn(['http', 'https']) protocol?: string;
  @IsOptional() @IsInt() @Min(1) @Max(65535) port?: number;
  @IsOptional() @IsIn(['icmp', 'tcp', 'http']) checkMethod?: string;
}