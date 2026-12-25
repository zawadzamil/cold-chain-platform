import { PageRequest } from './page-request.dto';

export interface PaginatedResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export function createPaginatedResponse<T>(content: T[], total: number, { page, size }: PageRequest): PaginatedResponse<T> {
  return { content, totalElements: total, totalPages: Math.ceil(total / size), number: page, size };
}
