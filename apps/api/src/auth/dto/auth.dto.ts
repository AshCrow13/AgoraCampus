import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { LoginInput, RegisterInput } from '@agora/shared';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto implements LoginInput {
  @ApiProperty({ example: 'presidencia@alumnos.uach.cl' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'AgoraDemo2026!' })
  @IsString()
  @MinLength(1)
  password: string;
}

export class RegisterDto implements RegisterInput {
  @ApiProperty({ example: 'cee-inf-uach' })
  @IsString()
  @MinLength(2)
  organizationSlug: string;

  @ApiProperty({ example: 'nuevo.estudiante@alumnos.uach.cl' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'MiClaveSegura2026' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @ApiProperty({ example: 'Lucas' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  firstName: string;

  @ApiProperty({ example: 'Valdivia' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  lastName: string;

  @ApiPropertyOptional({ example: 'clx123careerid' })
  @IsOptional()
  @IsString()
  careerId?: string;

  @ApiPropertyOptional({ example: '21.456.789-0' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  studentIdentifier?: string;
}
