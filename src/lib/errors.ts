export class AppError extends Error {
  constructor(
    public readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = new.target.name;
  }
}
export class InvalidTransitionError extends AppError {
  constructor(from: string, to: string) {
    super('INVALID_TRANSITION', `Order cannot move from ${from} to ${to}`);
  }
}
export class ConflictError extends AppError {
  constructor() {
    super('ORDER_CONFLICT', 'This order was updated somewhere else. Refresh and try again.');
  }
}
