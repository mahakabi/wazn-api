import { type StaffAccess } from '../staff-access';

export interface StaffAccessReader {
  accessesOf(userId: string): Promise<StaffAccess[]>;
}

export const STAFF_ACCESS_READER = Symbol('STAFF_ACCESS_READER');
