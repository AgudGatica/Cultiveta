import { PHOTO_CREDITS, PROBLEM_PHOTOS, type PhotoCredit, type ProblemPhoto } from '../../../data/plantProblemPhotos';

const files: Record<string, string> = import.meta.glob('../../../assets/diagnostico/*.webp', { eager: true, query: '?url', import: 'default' });

export interface ReferencePhoto extends ProblemPhoto {
  src: string;
  by: PhotoCredit;
}

const withFile = (p: ProblemPhoto): ReferencePhoto => ({ ...p, src: files[`../../../assets/diagnostico/${p.id}.webp`] || '', by: PHOTO_CREDITS[p.credit] });

/** Las fotos de un problema, primero la más clara. Las tiras (semana a semana) van aparte. */
export const photosOf = (problem: string): ReferencePhoto[] => PROBLEM_PHOTOS.filter((p) => p.problem === problem && p.view !== 'tira').map(withFile);

/** Cómo avanza la falta semana a semana, si hay una serie. */
export const stripOf = (problem: string): ReferencePhoto | undefined => PROBLEM_PHOTOS.filter((p) => p.problem === problem && p.view === 'tira').map(withFile)[0];
