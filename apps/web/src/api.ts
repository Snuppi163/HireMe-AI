import { createClient } from '@hireme/core';

export const api = createClient(import.meta.env.VITE_API_URL || '');
export const bundledResume = import.meta.env.BASE_URL + 'resume.pdf';
