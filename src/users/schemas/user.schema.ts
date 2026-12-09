import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type UserDocument = User & Document;

export enum UserRole {
  ADMIN = 'admin',
  EMPLOYEE = 'employee',
}

@Schema({
  timestamps: true,
  versionKey: false,
})
export class User {
  @Prop({
    required: true,
    trim: true,
  })
  name: string;

  @Prop({
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  })
  email: string;

  @Prop({
    required: true,
    select: false,
  })
  password: string;

  @Prop({
    type: String,
    enum: UserRole,
    default: UserRole.EMPLOYEE,
  })
  role: UserRole;

  // The company this user belongs to. Not marked "required" only so that
  // users created before companies existed can still be loaded;
  // run migrations/001-add-company-to-existing-data.js to fill it in.
  @Prop({
    type: Types.ObjectId,
    ref: 'Company',
    index: true,
  })
  companyId: Types.ObjectId;

  @Prop({
    default: true,
  })
  isActive: boolean;
}

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.index({ companyId: 1, role: 1, isActive: 1 });
