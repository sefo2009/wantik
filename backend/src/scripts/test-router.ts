import { RouterOSAPI } from 'node-routeros';
import { ask } from './prompt';

async function main(): Promise<void> {
  const host = (await ask('Router IP: ')).trim();
  const portText = (await ask('API port (Enter = 8728): ')).trim();
  const user = (await ask('Username (Enter = wantik-ro): ')).trim() || 'wantik-ro';
  const password = await ask('Password: ', true);
  const port = portText ? Number(portText) : 8728;

  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) throw new Error('Invalid IP address.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port.');

  const conn = new RouterOSAPI({ host, user, password, port, timeout: 8 });
  try {
    await conn.connect();
    const [identity] = await conn.write('/system/identity/print');
    const [resource] = await conn.write('/system/resource/print');

    console.log('\nConnected successfully.');
    console.log('Identity :', identity?.name);
    console.log('Version  :', resource?.version);
    console.log('Board    :', resource?.['board-name']);
    console.log('CPU load :', `${resource?.['cpu-load']}%`);
    console.log('Uptime   :', resource?.uptime);

    try {
      const active = await conn.write('/ip/hotspot/active/print');
      console.log('Hotspot active users:', active.length);
    } catch {
      console.log('Hotspot active users: not available on this router');
    }
  } finally {
    conn.close().catch(() => undefined);
  }
}

main().catch((e: Error) => {
  console.error('\nFailed:', e.message);
  process.exit(1);
});