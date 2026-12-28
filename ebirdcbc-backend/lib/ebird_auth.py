"""
Tools for managing eBird credentials securely
"""

from cryptography.fernet import Fernet

from .config import SECRET_KEY

try:
    _fernet = Fernet(SECRET_KEY)
except ValueError as e:
    raise RuntimeError(
        "SECRET_KEY must be a Fernet key. Generate one with: "
        'python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"'
    ) from e


def encrypt_password(plain_password: str) -> str:
    return _fernet.encrypt(plain_password.encode("utf-8")).decode("utf-8")


def decrypt_password(cipher_password: str) -> str:
    return _fernet.decrypt(cipher_password).decode("utf-8")
