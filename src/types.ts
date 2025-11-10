import { AirweaveSDKClient } from '@airweave/sdk';
import { z } from 'zod';

// Zod schemas for Airweave data structures

export const zSearchResult = z.object({
  id: z.string().describe('Unique identifier for the search result'),
  content: z.string().describe('The content/text of the search result'),
  metadata: z.record(z.unknown()).optional().describe('Additional metadata about the result'),
  source: z.string().optional().describe('Source identifier where this content came from'),
  score: z.number().optional().describe('Relevance score for the search result'),
  url: z.string().url().optional().describe('URL to the original content'),
});

export type SearchResult = z.infer<typeof zSearchResult>;

export const zCollection = z.object({
  id: z.string().describe('Unique identifier for the collection'),
  readable_id: z.string().describe('Human-readable identifier for the collection'),
  name: z.string().describe('Name of the collection'),
  description: z.string().optional().describe('Description of the collection'),
  created_at: z.string().optional().describe('ISO 8601 timestamp of when the collection was created'),
  updated_at: z.string().optional().describe('ISO 8601 timestamp of when the collection was last updated'),
  source_count: z.number().optional().describe('Number of data sources connected to this collection'),
  entity_count: z.number().optional().describe('Total number of entities/documents in the collection'),
});

export type Collection = z.infer<typeof zCollection>;

export const zSourceConnection = z.object({
  id: z.string().describe('Unique identifier for the source connection'),
  collection_id: z.string().describe('ID of the collection this source belongs to'),
  source_type: z.string().describe('Type of data source (e.g., notion, slack, github)'),
  status: z.string().describe('Current status of the source connection'),
  last_sync_at: z.string().optional().describe('ISO 8601 timestamp of the last successful sync'),
  created_at: z.string().optional().describe('ISO 8601 timestamp of when the source was created'),
});

export type SourceConnection = z.infer<typeof zSourceConnection>;

// Server context interface
export interface ServerContext extends Record<string, unknown> {
  airweaveClient: AirweaveSDKClient;
  baseUrl: string;
}

// Input/Output schemas for MCP tools

export const searchCollectionsInputSchema = {
  collection_id: z.string().min(1).describe('The readable ID of the collection to search'),
  query: z.string().min(1).describe('The search query text'),
  search_type: z
    .enum(['semantic', 'hybrid', 'keyword'])
    .optional()
    .describe('Type of search to perform (default: semantic)'),
  limit: z
    .number()
    .min(1)
    .max(50)
    .optional()
    .describe('Maximum number of results to return (default: 10, max: 50)'),
  enable_query_expansion: z
    .boolean()
    .optional()
    .describe('Enable query expansion for broader results'),
  enable_reranking: z
    .boolean()
    .optional()
    .describe('Enable result reranking for better relevance'),
  recency_bias: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe('Bias towards recent results, 0.0-1.0 (0=no bias, 1=maximum bias)'),
  response_type: z
    .enum(['results', 'completion'])
    .optional()
    .describe('Return raw results or AI-generated completion answer (default: results)'),
};

export const searchCollectionsOutputSchema = {
  results: z
    .array(zSearchResult)
    .describe('Array of search results matching the query'),
  query: z.string().describe('The original search query'),
  total_results: z.number().optional().describe('Total number of results found'),
  completion: z.string().optional().describe('AI-generated completion answer (if response_type=completion)'),
};

export const listCollectionsInputSchema = {
  limit: z
    .number()
    .min(1)
    .max(100)
    .optional()
    .describe('Maximum number of collections to return (default: 50)'),
  offset: z
    .number()
    .min(0)
    .optional()
    .describe('Number of collections to skip for pagination (default: 0)'),
};

export const listCollectionsOutputSchema = {
  collections: z
    .array(zCollection)
    .describe('Array of collections available for search'),
  total: z.number().optional().describe('Total number of collections available'),
};

export const getCollectionInputSchema = {
  collection_id: z.string().min(1).describe('The readable ID of the collection to retrieve'),
};

export const getCollectionOutputSchema = {
  collection: zCollection.describe('Detailed information about the collection'),
};
