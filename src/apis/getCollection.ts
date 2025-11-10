import { ApiFactory, log } from '@tigerdata/mcp-boilerplate';
import {
  getCollectionInputSchema,
  getCollectionOutputSchema,
  ServerContext,
} from '../types.js';

export const getCollection: ApiFactory<
  ServerContext,
  typeof getCollectionInputSchema,
  typeof getCollectionOutputSchema
> = ({ airweaveClient }) => ({
  name: 'get_collection',
  method: 'get',
  route: '/collections/:id',
  config: {
    title: 'Get Collection',
    description: `
Get detailed information about a specific Airweave collection.

This tool retrieves detailed metadata about a single collection, including its name,
description, readable ID, connected data sources count, total entity count, and timestamps.

Use this tool when you need more information about a specific collection before searching
or to verify that a collection exists.
`.trim(),
    inputSchema: getCollectionInputSchema,
    outputSchema: getCollectionOutputSchema,
  },
  fn: async ({ collection_id }) => {
    try {
      log.info('Getting collection', { collection_id });

      // Call Airweave SDK to get collection details
      const response = await airweaveClient.collections.getCollection(collection_id);

      // Extract collection data from response
      const item = (response as any).collection || (response as any);

      const collection = {
        id: item.id || '',
        readable_id: item.readable_id || item.readableId || item.id || '',
        name: item.name || '',
        description: item.description || undefined,
        created_at: item.created_at || item.createdAt || undefined,
        updated_at: item.updated_at || item.updatedAt || undefined,
        source_count: item.source_count || item.sourceCount || 0,
        entity_count: item.entity_count || item.entityCount || 0,
      };

      return {
        collection,
      };
    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      log.error(
        `Error getting collection ${collection_id}: ${errorMessage}`,
      );

      throw new Error(
        `Failed to get collection "${collection_id}": ${errorMessage}. Make sure the collection exists and the readable_id is correct.`,
      );
    }
  },
});
