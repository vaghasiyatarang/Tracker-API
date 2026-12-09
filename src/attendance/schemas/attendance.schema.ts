import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type AttendanceDocument = Attendance & Document;

export enum AttendanceStatus {
  WORKING = 'working',
  COMPLETED = 'completed',
}

@Schema({
  timestamps: true,
  versionKey: false,
})
export class Attendance {
  @Prop({
    type: Types.ObjectId,
    ref: 'Company',
    required: true,
  })
  companyId: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
  })
  employeeId: Types.ObjectId;

  // Work date "YYYY-MM-DD" in the company's timezone (date of clock-in)
  @Prop({
    required: true,
    index: true,
  })
  date: string;

  // Stored in UTC
  @Prop({
    required: true,
  })
  clockIn: Date;

  @Prop({
    type: Date,
    default: null,
  })
  clockOut: Date | null;

  @Prop({
    default: 0,
    min: 0,
  })
  totalWorkSeconds: number;

  @Prop({
    type: String,
    enum: AttendanceStatus,
    default: AttendanceStatus.WORKING,
  })
  status: AttendanceStatus;
}

export const AttendanceSchema = SchemaFactory.createForClass(Attendance);

AttendanceSchema.index({ employeeId: 1, date: 1 });

// Company dashboard queries
AttendanceSchema.index({ companyId: 1, date: 1 });

// Only one active (working) session per employee
AttendanceSchema.index(
  { employeeId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: AttendanceStatus.WORKING,
    },
  },
);
