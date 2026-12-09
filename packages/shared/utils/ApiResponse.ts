


/// A generic class that represents an API response with a success status, message, and optional data.
export class ApiResponse<T> {
  public success: boolean;
  public message: string;
  public data: T | null;

  constructor(
    message: string,
    data: T | null = null,
    success = true
  ) {
    this.success = success;
    this.message = message;
    this.data = data;
  }
}
