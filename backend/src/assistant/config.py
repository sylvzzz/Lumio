"""Per-user provider configuration, with the original environment defaults."""
import base64
import hashlib
import os

from cryptography.fernet import Fernet

from ..qwen import Model

PROVIDERS = {
    'groq': ('https://api.groq.com/openai/v1', 'qwen/qwen3.8-27b'),
    'openai': ('https://api.openai.com/v1', 'gpt-4o-mini'),
    'deepseek': ('https://api.deepseek.com/v1', 'deepseek-chat'),
}


def cipher():
    key = hashlib.sha256(('lumio:provider:' + os.environ['SESSION_SECRET']).encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def configure(db, provider, api_key):
    if provider not in PROVIDERS or not api_key.strip() or len(api_key) > 4096:
        raise ValueError('Invalid provider configuration')
    encrypted = cipher().encrypt(api_key.strip().encode()).decode()
    db.execute('UPDATE users SET llm_provider = %s, llm_key_encrypted = %s WHERE id = %s', [provider, encrypted, db.user_id])


def model_for(db):
    config = db.fetch_one('SELECT llm_provider, llm_key_encrypted FROM users')
    if config and config['llm_provider'] in PROVIDERS and config['llm_key_encrypted']:
        url, model = PROVIDERS[config['llm_provider']]
        key = cipher().decrypt(config['llm_key_encrypted'].encode()).decode()
        return Model(model, api_key=key, base_url=url)
    return Model()
