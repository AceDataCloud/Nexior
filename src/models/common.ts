export enum Status {
  Request = 'Request',
  Success = 'Success',
  Error = 'Error',
  None = 'None'
}

// Older endpoints omit continuation metadata. No list logic needs a total.
export interface TaskPage<T> {
  items: T[];
  has_more?: boolean;
  next_cursor?: string;
}
