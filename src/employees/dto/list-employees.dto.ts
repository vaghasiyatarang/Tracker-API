import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ListEmployeesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;

  // Matches name or email
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  // active / inactive = registered employees, pending / revoked = invitations.
  // Leave empty to list all registered employees.
  @IsOptional()
  @IsIn(['active', 'inactive', 'pending', 'revoked'])
  status?: 'active' | 'inactive' | 'pending' | 'revoked';

  @IsOptional()
  @IsIn(['name', 'email', 'createdAt'])
  sortBy: 'name' | 'email' | 'createdAt' = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}
