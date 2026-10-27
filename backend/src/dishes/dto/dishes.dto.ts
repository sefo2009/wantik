import { IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export const DISH_KINDS = ['send', 'receive'] as const;

export class DishesQuery {
  @IsIn(DISH_KINDS) kind!: string;
}

export class DishDto {
  @IsIn(DISH_KINDS) kind!: string;
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsUUID() areaId?: string | null;
  @IsOptional() @IsString() @MaxLength(120) accountName?: string | null;
  @IsOptional() @IsString() @MaxLength(40) lineNumber?: string | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000) packageGb?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000) usedGb?: number;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) renewalDate?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string | null;
}