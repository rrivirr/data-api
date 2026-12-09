import { z } from "zod";

const getPaginationSchema = (
  orderByAllowedFields: [string, ...string[]],
  defaultOrderByValue: string,
) =>
  z.strictObject({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .optional()
      .default(100000),
    offset: z.coerce.number().int().min(0).max(100000).optional().default(0),
    order: z.enum(["asc", "desc"]).optional().default("desc"),
    orderBy: z
      .enum(orderByAllowedFields)
      .optional()
      .default(defaultOrderByValue),
  });

export const euiSchema = z.strictObject({ eui: z.string() });

export const legacyReadingsQuerySchema = z
  .strictObject({
    format: z.enum(["csv", "json"]).default("json"),
    rangeStart: z.coerce.date().default(new Date(Date.now() - 5 * 60 * 1000)),
    rangeEnd: z.coerce.date().optional(),
    ...getPaginationSchema(["createdAt"], "createdAt").shape,
  })
  .check((ctx) => {
    const { rangeStart, rangeEnd } = ctx.value;
    if (rangeEnd && +rangeEnd < +rangeStart) {
      ctx.issues.push({
        code: "custom",
        message: `Date Range Validation Failed; start ${rangeStart.toISOString()}, end ${rangeEnd.toISOString()}`,
        input: ctx.value,
        path: ["rangeStart", "rangeEnd"],
      });
    }
  });

export type LegacyReadingsQuery = z.infer<typeof legacyReadingsQuerySchema>;
