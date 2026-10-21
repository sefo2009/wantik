import 'dotenv/config';
import { hash, argon2id } from 'argon2';
import dataSource from '../database/data-source';

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    let value = '';
    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch: string) => {
      if (ch === '\r' || ch === '\n') {
        stdin.setRawMode?.(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') {
        process.exit(1);
      } else if (ch === '\u007f' || ch === '\b') {
        if (value.length > 0) {
          value = value.slice(0, -1);
          if (hidden) process.stdout.write('\b \b');
        }
      } else {
        value += ch;
        process.stdout.write(hidden ? '*' : ch);
      }
    };
    stdin.on('data', onData);
  });
}

async function main(): Promise<void> {
  const username = (await ask('Admin username: ')).trim();
  const password = await ask('Admin password (min 12 chars): ', true);
  const again = await ask('Repeat password: ', true);

  if (!/^[A-Za-z0-9._-]{3,60}$/.test(username)) {
    throw new Error('Username: 3-60 chars, letters, digits, . _ - only.');
  }
  if (password.length < 12) throw new Error('Password must be at least 12 characters.');
  if (password !== again) throw new Error('Passwords do not match.');

  await dataSource.initialize();
  try {
    const existing = await dataSource.query(
      `SELECT 1 FROM users WHERE role = 'admin' AND deleted_at IS NULL LIMIT 1`,
    );
    if (existing.length > 0) throw new Error('An admin account already exists.');

    const passwordHash = await hash(password, { type: argon2id });
    await dataSource.query(
      `INSERT INTO users (username, password_hash, role, locale) VALUES ($1, $2, 'admin', 'ar')`,
      [username, passwordHash],
    );
    console.log('Admin account created successfully.');
  } finally {
    await dataSource.destroy();
  }
}

main().catch((e: Error) => {
  console.error('Error:', e.message);
  process.exit(1);
});