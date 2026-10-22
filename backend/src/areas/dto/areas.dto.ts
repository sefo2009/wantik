import { IsBoolean, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateAreaDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9._-]{3,60}$/)
  username!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class SetActiveDto {
  @IsBoolean()
  active!: boolean;
}