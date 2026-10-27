import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class SendDto {
  @IsOptional() @IsString() @MaxLength(2000) text?: string;
  @IsOptional() @IsUUID() attachmentId?: string;
}

export class AfterQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) after?: number;
}

export class UploadQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(600000) duration?: number;
}