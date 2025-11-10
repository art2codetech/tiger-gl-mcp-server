import { ApiFactory, log } from '@tigerdata/mcp-boilerplate';
import {
  listCollectionsInputSchema,
  listCollectionsOutputSchema,
  ServerContext,
} from '../types.js';

export const listCollections: ApiFactory<
  ServerContext,
  typeof listCollectionsInputSchema,
  typeof listCollectionsOutputSchema
> = ({ airweaveClient }) => ({
  name: 'list_collections',
  method: 'get',
  route: '/collections',
  config: {
    title: 'List Collections',
    description: `
List all available Airweave collections.

This tool retrieves all collections that are available for searching. Each collection
represents a group of connected data sources (e.g., Notion, Slack, GitHub) that can be
searched together.

Use this tool to discover what collections are available before performing searches.
The response includes collection metadata such as name, description, readable ID,
source count, and entity count.
`.trim(),
    inputSchema: listCollectionsInputSchema,
    outputSchema: listCollectionsOutputSchema,
  },
  fn: async ({ limit = 50, offset = 0 }) => {
    try {
      log.info('Listing collections', { limit, offset });

      // Call Airweave SDK to list collections
      // Note: The SDK may not support offset parameter yet, so we pass only limit
      const response = await airweaveClient.collections.listCollections({
        limit,
      });

      // Extract collections from the response
      const collectionsData = (response as any).collections || (response as any).data || [];

      const collections = collectionsData.map((item: any) => ({
        id: item.id || '',
        readable_id: item.readable_id || item.readableId || item.id || '',
        name: item.name || '',
        description: item.description || undefined,
        created_at: item.created_at || item.createdAt || undefined,
        updated_at: item.updated_at || item.updatedAt || undefined,
        source_count: item.source_count || item.sourceCount || 0,
        entity_count: item.entity_count || item.entityCount || 0,
      }));

      return {
        collections,
        total: (response as any).total || collections.length,
      };
    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      log.error(`Error listing collections: ${errorMessage}`);

      throw new Error(`Failed to list collections: ${errorMessage}`);
    }
  },
});
