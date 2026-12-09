import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type InvitationDocument = Invitation & Document;

export enum InvitationStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REVOKED = 'revoked',
}

@Schema({
  timestamps: true,
  versionKey: false,
})
export class Invitation {
  @Prop({
    type: Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true,
  })
  companyId: Types.ObjectId;

  @Prop({
    required: true,
    lowercase: true,
    trim: true,
  })
  email: string;

  @Prop({
    type: String,
    enum: InvitationStatus,
    default: InvitationStatus.PENDING,
  })
  status: InvitationStatus;

  // Admin who added the email
  @Prop({
    type: Types.ObjectId,
    ref: 'User',
  })
  invitedBy: Types.ObjectId;

  // Filled when the employee registers
  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    default: null,
  })
  userId: Types.ObjectId | null;

  @Prop({
    type: Date,
    default: null,
  })
  acceptedAt: Date | null;
}

export const InvitationSchema = SchemaFactory.createForClass(Invitation);

// One invitation per email per company
InvitationSchema.index({ companyId: 1, email: 1 }, { unique: true });

// Used by employee signup
InvitationSchema.index({ email: 1, status: 1 });
