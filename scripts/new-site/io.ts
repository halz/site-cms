// 質問と表示。人が動かすときは端末で質問し、Claude などが引数つきで動かすとき(--yes)は既定値で進める
import { createInterface, type Interface } from "node:readline/promises";
import { Writable } from "node:stream";

export type Choice<T extends string> = { value: T; label: string };

export class NeedAnswer extends Error {
  constructor(question: string, flag?: string) {
    super(`答えが必要です: ${question}${flag ? `(引数 ${flag} で渡せます)` : ""}`);
  }
}

export interface Io {
  readonly interactive: boolean;
  log(msg?: string): void;
  step(title: string): void;
  ask(question: string, o?: { default?: string; validate?: (v: string) => string | null; flag?: string }): Promise<string>;
  secret(question: string, o?: { flag?: string }): Promise<string>;
  confirm(question: string, o: { default: boolean; flag?: string }): Promise<boolean>;
  choose<T extends string>(question: string, choices: Choice<T>[], o?: { default?: T; flag?: string }): Promise<T>;
  close(): void;
}

/** 表示は stdout へ(秘密の値は渡さないこと) */
export class TerminalIo implements Io {
  private rl: Interface | null = null;
  private muted = false;
  constructor(
    readonly interactive: boolean,
    private out: NodeJS.WritableStream = process.stdout,
    private input: NodeJS.ReadableStream = process.stdin,
  ) {}

  private get readline(): Interface {
    if (!this.rl) {
      // パスワードの入力中は、打った文字を画面に出さない
      const output = new Writable({
        write: (chunk, _enc, cb) => {
          if (!this.muted) this.out.write(chunk);
          cb();
        },
      });
      this.rl = createInterface({ input: this.input, output, terminal: Boolean((this.input as NodeJS.ReadStream).isTTY) });
    }
    return this.rl;
  }

  log(msg = "") {
    this.out.write(`${msg}\n`);
  }
  step(title: string) {
    this.out.write(`\n━━ ${title}\n`);
  }

  async ask(question: string, o: { default?: string; validate?: (v: string) => string | null; flag?: string } = {}) {
    if (!this.interactive) {
      if (o.default === undefined) throw new NeedAnswer(question, o.flag);
      const problem = o.validate?.(o.default);
      if (problem) throw new Error(`${question}: ${problem}`);
      return o.default;
    }
    for (;;) {
      const v = (await this.readline.question(`${question}${o.default ? ` [${o.default}]` : ""}: `)).trim() || o.default || "";
      const problem = o.validate?.(v) ?? (v ? null : "入力してください");
      if (!problem) return v;
      this.log(`  → ${problem}`);
    }
  }

  async secret(question: string, o: { flag?: string } = {}) {
    if (!this.interactive) throw new NeedAnswer(question, o.flag);
    this.out.write(`${question}(入力した文字は表示されません): `);
    this.muted = true;
    try {
      return (await this.readline.question("")).trim();
    } finally {
      this.muted = false;
      this.out.write("\n");
    }
  }

  async confirm(question: string, o: { default: boolean; flag?: string }) {
    if (!this.interactive) return o.default;
    for (;;) {
      const v = (await this.readline.question(`${question} ${o.default ? "[Y/n]" : "[y/N]"}: `)).trim().toLowerCase();
      if (!v) return o.default;
      if (["y", "yes", "はい"].includes(v)) return true;
      if (["n", "no", "いいえ"].includes(v)) return false;
    }
  }

  async choose<T extends string>(question: string, choices: Choice<T>[], o: { default?: T; flag?: string } = {}) {
    if (choices.length === 1) return choices[0].value;
    if (!this.interactive) {
      if (o.default === undefined) throw new NeedAnswer(`${question}(${choices.map((c) => c.value).join(" / ")})`, o.flag);
      return o.default;
    }
    this.log(question);
    choices.forEach((c, i) => this.log(`  ${i + 1}. ${c.label}${c.value === o.default ? "(既定)" : ""}`));
    for (;;) {
      const v = (await this.readline.question("番号: ")).trim();
      if (!v && o.default !== undefined) return o.default;
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= choices.length) return choices[n - 1].value;
      const byValue = choices.find((c) => c.value === v);
      if (byValue) return byValue.value;
    }
  }

  close() {
    this.rl?.close();
  }
}
