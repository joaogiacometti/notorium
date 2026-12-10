import { EventEmitter } from "node:events";
import { vi } from "vitest";

/**
 * Stands in for a node-redis client. It is a real EventEmitter, so an "error"
 * event nobody listens to throws, just as it does on the real client.
 */
export function fakeNodeRedisClient<Commands extends object>(
  commands: Commands,
) {
  return Object.assign(
    new EventEmitter(),
    { connect: vi.fn().mockResolvedValue(undefined) },
    commands,
  );
}
