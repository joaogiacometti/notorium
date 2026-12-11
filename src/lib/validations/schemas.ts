import { z } from "zod";

export const idSchema = z.string().min(1);

/** Ids without repeats; may be empty. */
export const uniqueIdsSchema = z
  .array(idSchema)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: "IDs must be unique",
  });

export const bulkIdsSchema = uniqueIdsSchema.min(1);

export const optionalBulkIdsSchema = uniqueIdsSchema.optional();
