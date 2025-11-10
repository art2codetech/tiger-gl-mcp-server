import { searchCollections } from './searchCollections.js';
import { listCollections } from './listCollections.js';
import { getCollection } from './getCollection.js';

export const apiFactories = [
  searchCollections,
  listCollections,
  getCollection,
] as const;
