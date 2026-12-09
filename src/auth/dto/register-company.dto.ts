import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

// One form: company details + admin details
export class RegisterCompanyDto {
  // Company
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  companyName: string;

  @IsEmail()
  companyEmail: string;

  // IANA timezone, e.g. "Asia/Kolkata". Defaults to UTC.
  @IsOptional()
  @IsString()
  timezone?: string;

  // Admin
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  adminName: string;

  @IsEmail()
  adminEmail: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;
}
