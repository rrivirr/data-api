import { z } from "zod";
import {
  euiSchema,
  legacyReadingsQuerySchema,
} from "../handler/reading/legacy.schema";

export type QueryReadingsDto = Omit<
  z.infer<typeof legacyReadingsQuerySchema> & z.infer<typeof euiSchema>,
  "format"
>;
