import { spawnSync } from 'child_process';
import { join } from 'path';

const run = (DATABASE_URL: string) =>
  spawnSync(process.execPath, [join(__dirname, 'check-database.js')], {
    env: { DATABASE_URL },
    encoding: 'utf8',
  });

describe('Trava do banco dos testes', () => {
  it('recusa um banco comum e a falta do endereço', () => {
    const common = run('postgresql://u:s@localhost:5432/fila_pro');
    expect(common.status).toBe(1);
    expect(common.stderr).toContain('O banco "fila_pro" não parece');
    expect(run('').status).toBe(1);
  });

  it('aceita banco com "test" ou "e2e" no nome', () => {
    expect(run('postgresql://u:s@localhost/test_db').status).toBe(0);
    expect(run('postgresql://u:s@localhost/fila_e2e?schema=x').status).toBe(0);
  });
});
