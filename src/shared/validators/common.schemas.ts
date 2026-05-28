import { z } from "zod";

export const nonEmptyStringSchema = z.string().trim().min(1);

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  perPage: z.coerce.number().int().positive().max(100).default(20)
});
