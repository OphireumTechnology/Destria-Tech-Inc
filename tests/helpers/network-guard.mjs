// Test-only fail-closed egress safety. Provider requests must use injected
// mock transports; loopback HTTP/WebSocket integration fixtures are permitted.
import net from 'node:net';
import { syncBuiltinESMExports } from 'node:module';
const loopback = (host) => typeof host === 'string' &&
  ['127.0.0.1', '::1', '[::1]', '::ffff:127.0.0.1', 'localhost'].includes(host.toLowerCase());
const deny = () => Object.assign(new Error('External network access forbidden in automated tests'), { code: 'DTI_TEST_EGRESS_BLOCKED' });
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  let options = args[0];
  if (Array.isArray(options)) options = options[0];
  if (typeof options === 'object' && options !== null) {
    if (options.path || !loopback(options.host ?? 'localhost')) throw deny();
  } else if (typeof options === 'number') {
    if (!loopback(typeof args[1] === 'string' ? args[1] : 'localhost')) throw deny();
  } else {
    throw deny();
  }
  return Reflect.apply(originalConnect, this, args);
};
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async function (input, init) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (!loopback(url.hostname)) throw deny();
  return fetchOriginal(input, init);
};
syncBuiltinESMExports();
