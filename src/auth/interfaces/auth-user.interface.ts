import { UserRole } from '../../users/schemas/user.schema.js';
import type { Request } from 'express';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  companyId: string;
}

export interface AuthRequest extends Request {
  user: AuthUser;
}
