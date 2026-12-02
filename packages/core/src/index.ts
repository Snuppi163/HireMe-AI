import rawProfile from './profile.json';
import { profileSchema } from './schema';

export const defaultProfile = profileSchema.parse(rawProfile);
export * from './schema';
export * from './knowledge';
export * from './client';
