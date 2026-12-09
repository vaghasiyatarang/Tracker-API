import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';

import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';

import { UsersService } from '../../users/users.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET')!,
    });
  }

  // Runs on every request. Role and company are read from the database,
  // so deactivated users and role changes take effect immediately.
  async validate(payload: any) {
    const user = await this.usersService.findById(payload.sub);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account is inactive');
    }

    if (!user.companyId) {
      throw new UnauthorizedException(
        'Account is not linked to a company',
      );
    }

    return {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      companyId: user.companyId.toString(),
    };
  }
}
