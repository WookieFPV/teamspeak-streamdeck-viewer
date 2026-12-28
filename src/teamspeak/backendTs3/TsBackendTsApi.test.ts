import { expect, test } from "bun:test";
import type { TeamSpeak } from "ts3-nodejs-library";
import type { TsConnectionHooks } from "./getTsInstance";
import { TsBackendTsApi } from "./TsBackendTsApi";

const setup = () => {
  const connections: {
    hooks: TsConnectionHooks;
    quits: number;
    hang: boolean;
    open: () => void;
  }[] = [];
  let slowConnect = false;
  const vars = {} as ConstructorParameters<typeof TsBackendTsApi>[0];
  const backend = new TsBackendTsApi(vars, {
    timeoutMs: 30,
    connect: (_vars, hooks) =>
      new Promise((resolve) => {
        const ts = {
          clientList: () =>
            connection.hang ? new Promise(() => {}) : Promise.resolve([]),
          forceQuit: () => {
            connection.quits++;
          },
        } as unknown as TeamSpeak;
        const connection = {
          hooks,
          quits: 0,
          hang: false,
          open: () => resolve(ts),
        };
        connections.push(connection);
        if (!slowConnect) connection.open();
      }),
  });
  return {
    backend,
    connections,
    setSlowConnect: (slow: boolean) => {
      slowConnect = slow;
    },
  };
};

test("a late close of a dropped connection keeps the new one", async () => {
  const { backend, connections } = setup();
  await backend.getClients();
  const first = connections[0];
  if (!first) throw new Error("not connected");
  first.hang = true;
  await expect(backend.getClients()).rejects.toThrow("timed out");
  expect(first.quits).toBe(1);

  await backend.getClients();
  expect(connections).toHaveLength(2);
  first.hooks.onConnectionLost();
  await backend.getClients();
  expect(connections).toHaveLength(2);

  // the current connection closing does reconnect
  connections[1]?.hooks.onConnectionLost();
  await backend.getClients();
  expect(connections).toHaveLength(3);
});

test("a connection that opens after the timeout is closed again", async () => {
  const { backend, connections, setSlowConnect } = setup();
  setSlowConnect(true);
  await expect(backend.getClients()).rejects.toThrow("timed out");
  setSlowConnect(false);
  await backend.getClients();

  connections[0]?.open();
  await Bun.sleep(1);
  expect(connections.map((c) => c.quits)).toEqual([1, 0]);
});
