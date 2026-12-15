// 実ブラウザのテスト専用の差し替え。scripts/browser-test/run.mts が、テスト用のサーバー(next start)を起動するときだけ、
// NODE_OPTIONS=--require でこのファイルを読み込ませる。製品のコード(src/)はこのファイルを読まないし、製品のビルド(.next)にも入らない。
//
// 目的: テストの「偽の MyCRM」は手元の http の小さなサーバー。でも製品のコードは(本番ビルドなので)手元・http への通信を一切許さず、
//   「公開の名前 → 公開のアドレスを確かめる → そのアドレスに固定して https で繋ぐ」という本番と同じ経路を必ず通る。
//   その経路を変えずに、いちばん外側(名前の解決と https の接続)だけを差し替える:
//   ・名前が .test(予約された、実在しない名前)で終わるホストは、名前の解決が「公開に見えるアドレス(203.0.113.10。ドキュメント用)」を返す
//   ・その名前への https の接続は、手元(127.0.0.1)の同じ番号のポートへの http に替える(Host は元の名前のまま)
//   .test 以外の宛先は、今までどおり(何も替えない)。本物の外には通信しない
"use strict";
/* eslint-disable @typescript-eslint/no-require-imports -- Node の起動前に読み込む .cjs(require --require)なので、require を使う */
const dnsp = require("node:dns/promises");
const http = require("node:http");
const https = require("node:https");

const isTestHost = (h) => typeof h === "string" && /\.test$/i.test(h);

const origLookup = dnsp.lookup;
dnsp.lookup = function lookup(host, ...rest) {
  if (isTestHost(host)) {
    const a = { address: "203.0.113.10", family: 4 };
    const opts = rest[0];
    return Promise.resolve(opts && typeof opts === "object" && opts.all ? [a] : a);
  }
  return origLookup.call(this, host, ...rest);
};

const origRequest = https.request;
https.request = function request(...args) {
  const [options, cb] = args;
  if (options && typeof options === "object" && !(options instanceof URL) && isTestHost(options.host) && typeof cb === "function") {
    const { host, port, headers, ...rest } = options;
    delete rest.lookup; // 名前は引かない(確かめた公開のアドレスへの固定は、手元への接続では使わない)
    delete rest.servername;
    return http.request({ ...rest, host: "127.0.0.1", port, headers: { ...headers, host: port ? `${host}:${port}` : host }, agent: false }, cb);
  }
  return origRequest.apply(this, args);
};
