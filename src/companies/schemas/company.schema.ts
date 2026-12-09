import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type CompanyDocument = Company & Document;

@Schema({
  timestamps: true,
  versionKey: false,
})
export class Company {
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

  // IANA timezone, e.g. "Asia/Kolkata". Used to decide the work date.
  @Prop({
    type: String,
    default: 'UTC',
  })
  timezone: string;

  @Prop({
    default: true,
  })
  isActive: boolean;
}

export const CompanySchema = SchemaFactory.createForClass(Company);
