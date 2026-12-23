"""Run integration tests against a disposable local PostgreSQL cluster.

Requires PostgreSQL server tools on PATH (or available via pg_config).
No production database or credentials are used.
"""
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
BIN = Path(subprocess.check_output(['pg_config', '--bindir'], text=True).strip())

with tempfile.TemporaryDirectory(prefix='lumio-agent-test-') as tmp:
    data = Path(tmp) / 'data'
    app_data = Path(tmp) / 'lumio-data'
    port = str(40000 + int.from_bytes(os.urandom(4), 'big') % 20000)
    subprocess.run([BIN / 'initdb', '-D', data, '-A', 'trust', '--no-locale', '-E', 'UTF8'], check=True, stdout=subprocess.DEVNULL)
    pg_log = Path(tmp) / 'log'
    try:
        subprocess.run([BIN / 'pg_ctl', '-D', data, '-l', pg_log, '-o', f"-h '' -k {tmp} -p {port}", '-w', 'start'], check=True)
    except subprocess.CalledProcessError:
        if pg_log.exists():
            print(pg_log.read_text(errors='replace')[-4000:], file=sys.stderr)
        raise
    try:
        psql = [BIN / 'psql', '-h', tmp, '-p', port, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1']
        subprocess.run(psql + ['-f', ROOT / 'database/tools/lumio.sql'], check=True, stdout=subprocess.DEVNULL)
        for _ in range(2):
            for migration in sorted((ROOT / 'database/migrations').glob('*.sql')):
                subprocess.run(psql + ['-f', migration], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(psql + ['-c', 'CREATE ROLE lumio_agent_test LOGIN; GRANT USAGE ON SCHEMA public TO lumio_agent_test; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lumio_agent_test; GRANT EXECUTE ON FUNCTION lumio_login(TEXT, TEXT), lumio_register(TEXT, TEXT, TEXT), lumio_get_credentials(TEXT), lumio_set_password(TEXT, TEXT) TO lumio_agent_test;'], check=True, stdout=subprocess.DEVNULL)
        env = {**os.environ, 'LUMIO_TEST_DATABASE_URL': f'host={tmp} port={port} dbname=postgres user=lumio_agent_test', 'LUMIO_DATA_DIR': str(app_data)}
        target = os.environ.get('LUMIO_TEST_TARGET')
        command = [sys.executable, '-m', 'unittest', 'discover', '-s', 'tests', '-v']
        if target:
            command.extend(['-k', target.rsplit('.', 1)[-1]])
        result = subprocess.run(command, cwd=ROOT / 'backend', env=env)
    finally:
        subprocess.run([BIN / 'pg_ctl', '-D', data, '-m', 'fast', '-w', 'stop'], check=True)
    sys.exit(result.returncode)
