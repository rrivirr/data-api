import type { ReadingsQuery } from "../handler/reading/schema";
import type { QueryReadingsDto } from "../types/reading.types";
import * as readingRepository from "../repository/reading.repository";

export const getReadings = async (query: QueryReadingsDto) => {
  return await readingRepository.getReadings(query);
};

export const getReadingsInWindows = async (
  query: Omit<ReadingsQuery, "format">,
) => {
  return await readingRepository.getReadingsInWindows(query);
};
