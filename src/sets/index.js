import { buildParisAtelier } from './paris_atelier.js';
import { buildParisCourtyard } from './paris_courtyard.js';
import { buildParisStreetside } from './paris_streetside.js';

export const SET_REGISTRY = {
  atelier: {
    id: 'atelier',
    label: 'Paris Atelier',
    build: buildParisAtelier
  },
  courtyard: {
    id: 'courtyard',
    label: 'Paris Courtyard',
    build: buildParisCourtyard
  },
  streetside: {
    id: 'streetside',
    label: 'Paris Street-Side',
    build: buildParisStreetside
  }
};

export function resolveSet(setKey) {
  const key = String(setKey || 'atelier').toLowerCase();
  return SET_REGISTRY[key] || SET_REGISTRY.atelier;
}
