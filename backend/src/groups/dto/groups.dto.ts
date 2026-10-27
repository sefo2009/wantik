import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class GroupDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsUUID() serverId?: string | null;
}