import { ApiFactory, log } from '@tigerdata/mcp-boilerplate';
import {
  searchCollectionsInputSchema,
  searchCollectionsOutputSchema,
  ServerContext,
} from '../types.js';

export const searchCollections: ApiFactory<
  ServerContext,
  typeof searchCollectionsInputSchema,
  typeof searchCollectionsOutputSchema
> = ({ airweaveClient }) => ({
  name: 'search_collections',
  method: 'post',
  route: '/search',
  config: {
    title: 'Search Collections',
    description: `
Search across Airweave collections using semantic, hybrid, or keyword search.

This tool enables you to search through connected data sources (Notion, Slack, GitHub, etc.)
in a specific collection. Use semantic search for meaning-based queries, hybrid for combining
semantic and keyword matching, or keyword for exact text matching.

Results include relevant content snippets, metadata, source information, and relevance scores.
You can also request an AI-generated completion answer instead of raw results.

Always specify the collection_id (readable ID) of the collection you want to search.
`.trim(),
    inputSchema: searchCollectionsInputSchema,
    outputSchema: searchCollectionsOutputSchema,
  },
  fn: async ({
    collection_id,
    query,
    search_type = 'semantic',
    limit = 10,
    enable_query_expansion,
    enable_reranking,
    recency_bias,
    response_type = 'results',
  }) => {
    try {
      log.info('Searching collection', {
        collection_id,
        query,
        search_type,
        limit,
        response_type,
      });

      // Build search request parameters
      const searchParams: any = {
        query,
        limit,
      };

      // Add optional parameters if provided
      if (search_type) {
        searchParams.search_type = search_type;
      }
      if (enable_query_expansion !== undefined) {
        searchParams.enable_query_expansion = enable_query_expansion;
      }
      if (enable_reranking !== undefined) {
        searchParams.enable_reranking = enable_reranking;
      }
      if (recency_bias !== undefined) {
        searchParams.recency_bias = recency_bias;
      }
      if (response_type) {
        searchParams.response_type = response_type;
      }

      // Call Airweave SDK searchCollectionAdvanced method
      const response = await airweaveClient.collections.searchCollectionAdvanced(
        collection_id,
        searchParams,
      );

      // Parse the response based on response_type
      if (response_type === 'completion') {
        return {
          query,
          results: [],
          completion: (response as any).completion || '',
        };
      }

      // Extract results from the response
      const results = (response as any).results || [];
      const mappedResults = results.map((item: any) => ({
        id: item.id || '',
        content: item.content || item.text || '',
        metadata: item.metadata || {},
        source: item.source || item.source_type || '',
        score: item.score || item.relevance_score || 0,
        url: item.url || item.link || undefined,
      }));

      return {
        query,
        results: mappedResults,
        total_results: mappedResults.length,
      };
    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      log.error(
        `Error searching collection ${collection_id}: ${errorMessage}`,
      );

      throw new Error(
        `Failed to search collection "${collection_id}": ${errorMessage}`,
      );
    }
  },
});
