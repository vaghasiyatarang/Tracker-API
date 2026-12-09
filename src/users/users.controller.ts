import {
  Controller,
  Get,
  NotFoundException,
  Req,
  UseGuards,
} from '@nestjs/common';

import { UsersService } from './users.service.js';
import { CompaniesService } from '../companies/companies.service.js';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { AuthRequest } from '../auth/interfaces/auth-user.interface.js';

@Controller('users')
export class UsersController {
  constructor(
    private usersService: UsersService,
    private companiesService: CompaniesService,
  ) {}

  // COMMON API: ADMIN AND EMPLOYEE (own profile only)
  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@Req() req: AuthRequest) {
    const user = await this.usersService.findById(req.user.id);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const company = await this.companiesService.findById(
      req.user.companyId,
    );

    return {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      company: company && {
        id: company._id,
        name: company.name,
        email: company.email,
        timezone: company.timezone,
      },
    };
  }
}
