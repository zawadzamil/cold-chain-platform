export class ApiErrorResponse {
  constructor(
    readonly status: number,
    readonly message: string,
    readonly errors: string[],
    readonly path: string,
    readonly timestamp = new Date(),
  ) {}
}
