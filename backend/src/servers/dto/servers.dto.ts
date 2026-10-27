import {
  IsIn,
  IsInt,
  IsIP,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export const SERVER_API_MODES = ['none', 'api'] as const;

// Optional but never null: skipped only when the property is absent.
const Present = () => ValidateIf((_o: unknown, v: unknown) => v !== undefined);

export class CreateServerDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsIP('4') ipAddress?: string;
  @IsOptional() @IsInt() @Min(1) @Max(65535) winboxPort?: number;
  @IsOptional() @IsIn(SERVER_API_MODES) apiMode?: string;
  @IsOptional() @IsInt() @Min(1) @Max(65535) apiPort?: number;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) apiUsername?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(128) apiPassword?: string;
}

export class UpdateServerDto {
  @Present() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string | null;
  @IsOptional() @IsIP('4') ipAddress?: string | null;
  @Present() @IsInt() @Min(1) @Max(65535) winboxPort?: number;
  @Present() @IsIn(SERVER_API_MODES) apiMode?: string;
  @IsOptional() @IsInt() @Min(1) @Max(65535) apiPort?: number | null;
  @Present() @IsString() @MinLength(1) @MaxLength(60) apiUsername?: string;
  @Present() @IsString() @MinLength(1) @MaxLength(128) apiPassword?: string;
}