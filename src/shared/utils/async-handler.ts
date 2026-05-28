export type AsyncFn<TInput, TOutput> = (input: TInput) => Promise<TOutput>;

export function safeJsonParse<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
