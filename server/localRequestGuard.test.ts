import test from 'node:test';
import assert from 'node:assert/strict';
import { isLoopbackHost, isTrustedLoopbackRequest } from './localRequestGuard';

test('allows same-origin loopback requests and safe local reads', () => {
  assert.equal(
    isTrustedLoopbackRequest({
      host: '127.0.0.1:3000',
      origin: 'http://127.0.0.1:3000',
      method: 'POST',
      port: 3000,
    }),
    true
  );
  assert.equal(
    isTrustedLoopbackRequest({
      host: 'localhost:3000',
      method: 'GET',
      port: 3000,
    }),
    true
  );
});

test('rejects DNS-rebinding hosts, cross-origin requests, and originless writes', () => {
  assert.equal(
    isTrustedLoopbackRequest({
      host: 'attacker.example:3000',
      origin: 'http://attacker.example:3000',
      method: 'GET',
      port: 3000,
    }),
    false
  );
  assert.equal(
    isTrustedLoopbackRequest({
      host: '127.0.0.1:3000',
      origin: 'https://attacker.example',
      method: 'POST',
      port: 3000,
    }),
    false
  );
  assert.equal(
    isTrustedLoopbackRequest({
      host: '127.0.0.1:3000',
      method: 'POST',
      port: 3000,
    }),
    false
  );
});

test('rejects malformed or mismatched loopback authority and origin values', () => {
  for (const host of ['', '127.0.0.1:3001', 'user@127.0.0.1:3000', '127.0.0.1:3000/path']) {
    assert.equal(
      isTrustedLoopbackRequest({
        host,
        origin: 'http://127.0.0.1:3000',
        method: 'GET',
        port: 3000,
      }),
      false
    );
  }
  assert.equal(
    isTrustedLoopbackRequest({
      host: '127.0.0.1:3000',
      origin: 'http://localhost:3000',
      method: 'GET',
      port: 3000,
    }),
    false
  );
  assert.equal(isLoopbackHost('127.42.0.1'), true);
  assert.equal(isLoopbackHost('::1'), true);
  assert.equal(isLoopbackHost('attacker.example'), false);
});
