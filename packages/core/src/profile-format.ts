import type { Profile } from './schema';

export function profileDetails({ age, location }: Profile) {
  const suffix = age === undefined ? '' : age % 100 >= 11 && age % 100 <= 14 ? 'лет' :
    age % 10 === 1 ? 'год' : age % 10 >= 2 && age % 10 <= 4 ? 'года' : 'лет';
  return [age === undefined ? undefined : age + ' ' + suffix, location].filter(Boolean).join(' · ');
}
